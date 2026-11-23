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
