// Spec: docs/specs/board-view.md
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/e2e/harness/board.html');
  await page.waitForFunction(() => window.ready === true);
});

const squareOrder = (page) =>
  page.locator('.board .sq').evaluateAll((els) => els.map((e) => e.dataset.square));

test('TC-E1 renders 64 squares and 32 pieces in white order', async ({ page }) => {
  await expect(page.locator('.board .sq')).toHaveCount(64);
  await expect(page.locator('.board .pc')).toHaveCount(32);
  const order = await squareOrder(page);
  expect(order[0]).toBe('a8');
  expect(order[7]).toBe('h8');
  expect(order[56]).toBe('a1');
  expect(order[63]).toBe('h1');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'white');
  await expect(page.locator('[data-square="e1"] .pc')).toHaveAttribute('data-piece', 'wK');
});

test('TC-E2 setOrientation(black) puts h1 at top-left', async ({ page }) => {
  await page.evaluate(() => window.board.setOrientation('black'));
  const order = await squareOrder(page);
  expect(order[0]).toBe('h1');
  expect(order[63]).toBe('a8');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'black');
  await expect(page.locator('.board .pc')).toHaveCount(32);
});

test('TC-E7 board fits a narrow viewport without horizontal scroll', async ({ page }) => {
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    bw: document.querySelector('.board').getBoundingClientRect().width,
    bh: document.querySelector('.board').getBoundingClientRect().height,
  }));
  expect(m.sw).toBeLessThanOrEqual(m.cw);
  expect(m.bw).toBeLessThanOrEqual(m.cw);
  expect(Math.abs(m.bw - m.bh)).toBeLessThan(1);
});

test('TC-E8 setMarks and setLastMove add and remove classes', async ({ page }) => {
  await page.evaluate(() => {
    window.board.setLastMove('e2', 'e4');
    window.board.setMarks([
      { square: 'a1', kind: 'correct' }, { square: 'a2', kind: 'wrong' },
      { square: 'a3', kind: 'hint' }, { square: 'a4', kind: 'check' },
      { square: 'a5', kind: 'target' },
    ]);
  });
  await expect(page.locator('[data-square="e2"]')).toHaveClass(/last-move/);
  await expect(page.locator('[data-square="e4"]')).toHaveClass(/last-move/);
  for (const [sq, kind] of [['a1', 'correct'], ['a2', 'wrong'], ['a3', 'hint'], ['a4', 'check'], ['a5', 'target']]) {
    await expect(page.locator(`[data-square="${sq}"]`)).toHaveClass(new RegExp(`mark-${kind}`));
  }
  await page.evaluate(() => {
    window.board.setLastMove(null, null);
    window.board.setMarks([{ square: 'h8', kind: 'hint' }]);
  });
  await expect(page.locator('.board .last-move')).toHaveCount(0);
  await expect(page.locator('[data-square="a1"]')).not.toHaveClass(/mark-/);
  await expect(page.locator('[data-square="h8"]')).toHaveClass(/mark-hint/);
});

// ---- Input (T-014) ----

const isMobile = (testInfo) => testInfo.project.name === 'mobile';

async function tapSquare(page, testInfo, sq) {
  const sel = `.board [data-square="${sq}"]`;
  if (isMobile(testInfo)) await page.tap(sel);
  else await page.click(sel);
}

async function squareCenter(page, sq) {
  const box = await page.locator(`.board [data-square="${sq}"]`).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Drags in small steps. On mobile this uses real touch input via CDP.
// `during` (optional) runs while the pointer is held at the destination.
async function dragSquare(page, testInfo, from, to, during) {
  const a = await squareCenter(page, from);
  const b = await squareCenter(page, to);
  const steps = 8;
  const pts = Array.from({ length: steps }, (_, i) => ({
    x: a.x + ((b.x - a.x) * (i + 1)) / steps,
    y: a.y + ((b.y - a.y) * (i + 1)) / steps,
  }));
  if (isMobile(testInfo)) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: p ? [{ x: p.x, y: p.y }] : [],
    });
    await touch('touchStart', a);
    for (const p of pts) await touch('touchMove', p);
    if (during) await during(b);
    await touch('touchEnd');
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (const p of pts) await page.mouse.move(p.x, p.y);
    if (during) await during(b);
    await page.mouse.up();
  }
}

const moves = (page) => page.evaluate(() => window.moves);

test('TC-E3 tap e2 then e4 emits the move', async ({ page }, testInfo) => {
  await tapSquare(page, testInfo, 'e2');
  await expect(page.locator('[data-square="e2"]')).toHaveClass(/selected/);
  await expect(page.locator('[data-square="e4"]')).toHaveClass(/mark-target/);
  await expect(page.locator('[data-square="e3"]')).toHaveClass(/mark-target/);
  await tapSquare(page, testInfo, 'e4');
  expect(await moves(page)).toEqual([{ from: 'e2', to: 'e4' }]);
  await expect(page.locator('.board .selected')).toHaveCount(0);
  await expect(page.locator('.board .mark-target')).toHaveCount(0);
});

test('TC-E4 tapping a square not in dests does not emit', async ({ page }, testInfo) => {
  await tapSquare(page, testInfo, 'e2');
  await tapSquare(page, testInfo, 'e5'); // empty, not a target -> deselect
  await expect(page.locator('.board .selected')).toHaveCount(0);
  await tapSquare(page, testInfo, 'e7'); // opponent piece
  await tapSquare(page, testInfo, 'e5');
  await tapSquare(page, testInfo, 'd1'); // own piece with no dests
  await tapSquare(page, testInfo, 'd3');
  // reselect and tap-again-to-deselect
  await tapSquare(page, testInfo, 'e2');
  await tapSquare(page, testInfo, 'd2');
  await expect(page.locator('[data-square="d2"]')).toHaveClass(/selected/);
  await expect(page.locator('[data-square="e2"]')).not.toHaveClass(/selected/);
  await tapSquare(page, testInfo, 'd2');
  await expect(page.locator('.board .selected')).toHaveCount(0);
  expect(await moves(page)).toEqual([]);
});

test('TC-E5 dragging g1 to f3 emits the move', async ({ page }, testInfo) => {
  await dragSquare(page, testInfo, 'g1', 'f3');
  expect(await moves(page)).toEqual([{ from: 'g1', to: 'f3' }]);
  await expect(page.locator('.board .ghost')).toHaveCount(0);
});

test('TC-E5b dropping off-target snaps back and keeps the selection', async ({ page }, testInfo) => {
  await dragSquare(page, testInfo, 'g1', 'g3');
  expect(await moves(page)).toEqual([]);
  await expect(page.locator('.board .ghost')).toHaveCount(0);
  await expect(page.locator('[data-square="g1"] .pc')).toHaveAttribute('data-piece', 'wN');
  await expect(page.locator('[data-square="g1"]')).toHaveClass(/selected/);
});

test('TC-E5c drag ghost stays aligned under the pointer', async ({ page }, testInfo) => {
  const sq = await page.locator('.board [data-square="g1"]').boundingBox();
  const start = await squareCenter(page, 'g1');
  await dragSquare(page, testInfo, 'g1', 'f4', async (p) => {
    // The press started at the centre of g1, so the ghost's top-left keeps that offset.
    // Touch moves are frame-aligned, so poll until the last one has been applied.
    await expect.poll(async () => {
      const g = await page.locator('.board .ghost').boundingBox();
      return Math.max(
        Math.abs(g.x - (p.x - (start.x - sq.x))),
        Math.abs(g.y - (p.y - (start.y - sq.y))),
        Math.abs(g.width - sq.width),
      );
    }).toBeLessThan(1.5);
  });
});

test('TC-E6 promotion picker emits the chosen piece', async ({ page }, testInfo) => {
  await page.evaluate(() => window.setup('k7/4P3/8/8/8/8/8/4K3 w - - 0 1', { e7: ['e8'] }, 'w'));
  await tapSquare(page, testInfo, 'e7');
  await tapSquare(page, testInfo, 'e8');
  const picker = page.locator('.board .promotion');
  await expect(picker).toBeVisible();
  await expect(picker.locator('[data-promotion]')).toHaveCount(4);
  expect(await moves(page)).toEqual([]);
  const choose = '.board .promotion [data-promotion="n"]';
  if (isMobile(testInfo)) await page.tap(choose); else await page.click(choose);
  expect(await moves(page)).toEqual([{ from: 'e7', to: 'e8', promotion: 'n' }]);
  await expect(picker).toHaveCount(0);
});

test('TC-E6b promotion picker cancels on Escape and on an outside tap', async ({ page }, testInfo) => {
  await page.evaluate(() => window.setup('k7/4P3/8/8/8/8/8/4K3 w - - 0 1', { e7: ['e8'] }, 'w'));
  await tapSquare(page, testInfo, 'e7');
  await tapSquare(page, testInfo, 'e8');
  await expect(page.locator('.board .promotion')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.board .promotion')).toHaveCount(0);
  await tapSquare(page, testInfo, 'e7');
  await tapSquare(page, testInfo, 'e8');
  await expect(page.locator('.board .promotion')).toBeVisible();
  await tapSquare(page, testInfo, 'a1');
  await expect(page.locator('.board .promotion')).toHaveCount(0);
  expect(await moves(page)).toEqual([]);
});

test('TC-E3b setMovable(null) disables input', async ({ page }, testInfo) => {
  await page.evaluate(() => window.board.setMovable(null));
  await tapSquare(page, testInfo, 'e2');
  await expect(page.locator('.board .selected')).toHaveCount(0);
  await tapSquare(page, testInfo, 'e4');
  expect(await moves(page)).toEqual([]);
});

test('TC-E3c after destroy a tap does not fire onMove', async ({ page }, testInfo) => {
  const pt = { e2: await squareCenter(page, 'e2'), e4: await squareCenter(page, 'e4') };
  await page.evaluate(() => {
    // Keep the old root in the page so the taps land on it.
    const el = window.board.element;
    window.board.destroy();
    document.getElementById('host').appendChild(el);
  });
  for (const p of [pt.e2, pt.e4]) {
    if (isMobile(testInfo)) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  }
  expect(await moves(page)).toEqual([]);
});

// ---- Accessibility (T-021) ----

const SAN_TABLE = { Nf3: { from: 'g1', to: 'f3' }, 'O-O': { from: 'e1', to: 'g1' }, Ke5: { from: 'e1', to: 'e5' } };

// Mounts the move entry via a dynamic import so the harness page stays unchanged.
async function mountEntry(page) {
  await page.evaluate(async (table) => {
    const { createMoveEntry } = await import('/src/ui/board/move-entry.js');
    window.dests = new Map([['g1', ['f3', 'h3']], ['e1', ['g1', 'c1']], ['e7', ['e8']], ['e2', ['e3', 'e4']]]);
    window.entry = createMoveEntry(document.getElementById('host'), window.board, {
      resolveSan: (t) => table[t] || null,
      getDests: () => window.dests,
    });
  }, SAN_TABLE);
}

async function submitEntry(page, text) {
  await page.locator('.move-entry input').fill(text);
  await page.locator('.move-entry input').press('Enter');
}

test('TC-A1 grid role and square labels', async ({ page }) => {
  await expect(page.locator('.board')).toHaveAttribute('role', 'grid');
  await page.evaluate(() => window.setup('rnbqkbnr/pppppppp/8/8/4N3/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1', {}, 'w'));
  await expect(page.locator('[data-square="e4"]')).toHaveAttribute('aria-label', 'e4, white knight');
  await expect(page.locator('[data-square="e5"]')).toHaveAttribute('aria-label', 'e5, empty');
});

test('TC-A2 roving tabindex, arrows respect orientation and clamp', async ({ page }) => {
  const stops = () => page.locator('.board .sq[tabindex="0"]');
  await expect(stops()).toHaveCount(1);
  await expect(stops()).toHaveAttribute('data-square', 'e1');
  await page.locator('[data-square="e1"]').focus();
  await page.keyboard.press('ArrowUp');
  await expect(stops()).toHaveAttribute('data-square', 'e2');
  await page.keyboard.press('ArrowRight');
  await expect(stops()).toHaveAttribute('data-square', 'f2');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
  await expect(stops()).toHaveAttribute('data-square', 'a2');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown');
  await expect(stops()).toHaveAttribute('data-square', 'a1');
  await expect(page.locator('[data-square="a1"]')).toBeFocused();
  await page.evaluate(() => window.board.setOrientation('black'));
  await page.locator('[data-square="e8"]').focus();
  await page.keyboard.press('ArrowDown'); // e8 is the bottom edge in black orientation
  await expect(stops()).toHaveAttribute('data-square', 'e8');
  await page.keyboard.press('ArrowUp');
  await expect(stops()).toHaveAttribute('data-square', 'e7');
  await expect(stops()).toHaveCount(1);
});

test('TC-A3 keyboard moves e2 to e4', async ({ page }) => {
  await page.locator('[data-square="e2"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-square="e2"]')).toHaveClass(/selected/);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  expect(await moves(page)).toEqual([{ from: 'e2', to: 'e4' }]);
});

test('TC-A4 promotion by keyboard, Escape refocuses the target', async ({ page }) => {
  const setupPromo = () => page.evaluate(() => window.setup('k7/4P3/8/8/8/8/8/4K3 w - - 0 1', { e7: ['e8'] }, 'w'));
  await setupPromo();
  await page.locator('[data-square="e7"]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(page.locator('.promotion button').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown'); // q, r, b, n
  await page.keyboard.press('Enter');
  expect(await moves(page)).toEqual([{ from: 'e7', to: 'e8', promotion: 'n' }]);
  await setupPromo();
  await page.locator('[data-square="e7"]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('.promotion')).toHaveCount(0);
  await expect(page.locator('[data-square="e8"]')).toBeFocused();
  expect(await moves(page)).toHaveLength(1);
});

test('TC-A5 move entry accepts SAN, UCI and castling', async ({ page }) => {
  await mountEntry(page);
  await submitEntry(page, 'Nf3');
  await submitEntry(page, 'g1f3');
  await submitEntry(page, 'O-O');
  expect(await moves(page)).toEqual([
    { from: 'g1', to: 'f3' }, { from: 'g1', to: 'f3' }, { from: 'e1', to: 'g1' },
  ]);
  await expect(page.locator('.move-entry input')).toHaveValue('');
  await expect(page.locator('.move-entry-error')).toHaveText('');
});

test('TC-A6 move entry rejects invalid input', async ({ page }) => {
  await mountEntry(page);
  for (const text of ['Nf9', 'Ke5']) {
    await submitEntry(page, text);
    await expect(page.locator('.move-entry-error')).toContainText(`'${text}' is not a legal move here`);
    await expect(page.locator('.move-entry input')).toHaveValue(text);
    await expect(page.locator('.move-entry input')).toHaveAttribute('aria-invalid', 'true');
  }
  await page.evaluate(() => window.setup('k7/4P3/8/8/8/8/8/4K3 w - - 0 1', { e7: ['e8'] }, 'w'));
  await submitEntry(page, 'e7e8');
  await expect(page.locator('.move-entry-error')).toContainText('Add a promotion piece');
  expect(await moves(page)).toEqual([]);
});

test('TC-A7 announce writes to a polite live region', async ({ page }) => {
  await page.evaluate(() => window.board.announce('Opponent played e5'));
  const live = page.locator('.board-live');
  await expect(live).toHaveText('Opponent played e5');
  await expect(live).toHaveAttribute('aria-live', 'polite');
});

test('TC-A8 axe scan finds no serious violations', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await mountEntry(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
