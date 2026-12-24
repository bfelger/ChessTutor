// Spec: docs/specs/ui-views.md#games
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');
const GAMES_DIR = path.join(FIXTURE_DIR, 'games');

function serve(route, resolve) {
  const file = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
  const source = resolve(file);
  if (!fs.existsSync(source)) return route.fulfill({ status: 404, body: 'not found' });
  return route.fulfill({
    status: 200,
    contentType: file.endsWith('.json') ? 'application/json' : 'text/plain',
    body: fs.readFileSync(source, 'utf8'),
  });
}

test.beforeEach(async ({ page }) => {
  await page.route('**/openings/*', (route) =>
    serve(route, (file) => (file === 'manifest.json' ? FIXTURE_MANIFEST : path.join(FIXTURE_DIR, file))),
  );
  await page.route('**/games/*', (route) => serve(route, (file) => path.join(GAMES_DIR, file)));
});

const view = (page, name) => page.locator(`[data-view="${name}"]`);
const next = (page) => page.getByRole('button', { name: 'Next move' });
const back = (page) => page.locator('[data-action="back-to-game"]');
const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('TC-GL1 the Games nav link lists each game with title, players, year and result', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Games', exact: true }).click();
  await expect(page).toHaveURL(/#\/games$/);
  await expect(view(page, 'games')).toBeVisible();
  const cards = page.locator('.game-card');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText('A Short Mate');
  await expect(cards.nth(0)).toContainText('Alice Example – Bob Sample');
  await expect(cards.nth(0).locator('.game-meta')).toHaveText("Testville, 1858 · 1-0 · King's Pawn Game");
  await expect(cards.nth(1).locator('.game-meta')).toHaveText('Testville · 1/2-1/2 · Italian Game');
  await expect(cards.nth(2).locator('.game-meta')).toHaveText('Testville, 2000 · 0-1');
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('TC-GL2 clicking a title opens that game', async ({ page }) => {
  await page.goto('/#/games');
  await page.getByRole('link', { name: 'A Quiet Italian' }).click();
  await expect(page).toHaveURL(/#\/game\/italian-draw$/);
  await expect(view(page, 'game').locator('[data-role="title"]')).toHaveText('A Quiet Italian');
});

test('TC-GL3 a missing games manifest leaves Home working and Games warns', async ({ page }) => {
  await page.route('**/games/manifest.json', (route) => route.fulfill({ status: 404, body: 'not found' }));
  await page.goto('/');
  await expect(page.locator('.opening-card')).toHaveCount(2);
  await expect(page.locator('#toast')).toHaveText('');
  await page.getByRole('link', { name: 'Games', exact: true }).click();
  const warning = view(page, 'games').locator('[data-role="load-errors"]');
  await warning.locator('summary').click();
  await expect(warning).toContainText('manifest.json');
  await expect(view(page, 'games')).toContainText('No games available.');
});

test('TC-GW1 the start position shows the introduction, players, result and annotator', async ({ page }) => {
  await page.goto('/#/game/short-mate');
  const game = view(page, 'game');
  await expect(game.locator('[data-role="comment"]')).toContainText('A tiny game made up for tests.');
  await expect(game.locator('[data-role="comment"]')).toContainText('It ends in an early mate.');
  const info = game.locator('[data-role="game-info"]');
  await expect(info).toContainText('Alice Example – Bob Sample');
  await expect(info).toContainText('Test match, Testville, 1858');
  await expect(info).toContainText('1-0');
  await expect(info).toContainText('Notes: Chess Tutor');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'white');
  await expect(back(page)).toBeHidden();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("TC-GW2 Next shows the move's comment; End reaches the last move", async ({ page }) => {
  await page.goto('/#/game/short-mate');
  for (let i = 0; i < 7; i++) await next(page).click();
  const comment = page.locator('[data-role="comment"]');
  await expect(comment).toHaveText('Checkmate.');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(next(page)).toBeEnabled();
  await page.getByRole('button', { name: 'End' }).click();
  await expect(comment).toHaveText('Checkmate.');
  await expect(next(page)).toBeDisabled();
});

test('TC-GW3 with Advanced off, a variation still has a branch button', async ({ page }) => {
  await page.goto('/#/game/short-mate');
  await expect(page.getByRole('switch', { name: 'Advanced' })).toHaveAttribute('aria-checked', 'false');
  for (let i = 0; i < 5; i++) await next(page).click();
  await expect(page.locator('.branch')).toHaveCount(2);
  await expect(page.locator('.branch', { hasText: 'g6' })).toBeVisible();
  // Toggling the setting changes nothing here.
  await page.getByRole('switch', { name: 'Advanced' }).click();
  await page.getByRole('switch', { name: 'Advanced' }).click();
  await expect(page.locator('.branch')).toHaveCount(2);
});

test('TC-GW4 [Back to game] leaves the variation and then hides', async ({ page }) => {
  await page.goto('/#/game/short-mate');
  for (let i = 0; i < 5; i++) await next(page).click();
  await expect(back(page)).toBeHidden();
  await page.locator('.branch', { hasText: 'g6' }).click();
  await expect(page.locator('[data-role="comment"]')).toHaveText('Stops the mate.');
  await expect(back(page)).toBeVisible();
  await next(page).click(); // deeper into the variation
  await expect(back(page)).toBeVisible();
  await back(page).click();
  await expect(page.locator('.move.current')).toHaveAttribute('data-node-id', '0.0.0.0.0');
  await expect(back(page)).toBeHidden();
});

test('TC-GW5 an Orientation "black" game starts with Black at the bottom', async ({ page }) => {
  await page.goto('/#/game/italian-draw');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'black');
});

test('TC-GW6 unknown id shows "Game not found"; axe finds no serious violations', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const scan = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    const bad = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  };

  await page.goto('/#/game/does-not-exist');
  await expect(view(page, 'game')).toContainText('Game not found');
  await view(page, 'game').getByRole('link', { name: 'Back to games' }).click();
  await expect(page.locator('.game-card')).toHaveCount(3);
  await scan();

  await page.getByRole('link', { name: 'A Short Mate' }).click();
  await expect(view(page, 'game')).toBeVisible();
  await scan();
});

test('TC-E5 the control bar sticks to the bottom of a phone screen on Learn and Game', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 700 });
  for (const hash of ['#/learn/italian-game', '#/game/short-mate']) {
    await page.goto('/' + hash);
    const bar = page.locator('.controls-bar');
    await expect(bar).toBeVisible();
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(pageHeight, `${hash} is taller than the screen`).toBeGreaterThan(700);
    const box = await bar.boundingBox();
    expect(Math.abs(box.y + box.height - 700), `${hash} bar is at the bottom edge`).toBeLessThanOrEqual(1);
  }
});

test('TC-GW7 phones show the game details below the controls, desktops under the title', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.goto('/#/game/short-mate');
  const box = (selector) => view(page, 'game').locator(selector).boundingBox();
  await expect(view(page, 'game')).toBeVisible();
  let info = await box('[data-role="game-info"]');
  let bar = await box('.controls-bar');
  const comment = await box('[data-role="comment"]');
  expect(comment.y + comment.height).toBeLessThanOrEqual(bar.y);
  expect(info.y).toBeGreaterThan(comment.y + comment.height);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  info = await box('[data-role="game-info"]');
  bar = await box('.controls-bar');
  expect(info.y).toBeGreaterThanOrEqual(bar.y + bar.height);

  await page.setViewportSize({ width: 1280, height: 800 });
  const title = await box('[data-role="title"]');
  info = await box('[data-role="game-info"]');
  const moves = await box('.move-list-wrap');
  expect(info.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(moves.y).toBeGreaterThanOrEqual(info.y + info.height);
});

test('TC-LK1 Learn for italian-game lists its famous game, and the link opens it', async ({ page }) => {
  await page.goto('/#/learn/italian-game');
  const learn = view(page, 'learn');
  await expect(learn.getByRole('heading', { name: 'Famous games' })).toBeVisible();
  const link = learn.getByRole('link', { name: 'A Quiet Italian' });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/#\/game\/italian-draw$/);
  await expect(view(page, 'game').locator('[data-role="title"]')).toHaveText('A Quiet Italian');
});

test('TC-LK2 an opening with no games shows no "Famous games" heading', async ({ page }) => {
  await page.goto('/#/learn/black-sample');
  await expect(view(page, 'learn')).toBeVisible();
  await expect(view(page, 'learn').getByRole('heading', { name: 'Famous games' })).toHaveCount(0);
});

test('TC-LK3 the game links back to Learn; a game with no OpeningId has no link', async ({ page }) => {
  await page.goto('/#/game/italian-draw');
  const back = view(page, 'game').getByRole('link', { name: 'Learn the Italian Game' });
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/#\/learn\/italian-game$/);
  await expect(view(page, 'learn').locator('[data-role="title"]')).toContainText('Italian Game');

  await page.goto('/#/game/short-mate');
  await expect(view(page, 'game')).toBeVisible();
  await expect(view(page, 'game').getByRole('link', { name: /^Learn the/ })).toHaveCount(0);
});

test('TC-LK4 the Learn link shows the year when it is known', async ({ page }) => {
  const link = view(page, 'learn').locator('[data-role="game-links"] a');
  await page.goto('/#/learn/italian-game');
  await expect(link).toHaveText('A Quiet Italian');

  const dated = fs.readFileSync(path.join(GAMES_DIR, 'italian-draw.pgn'), 'utf8').replace('????.??.??', '1901.??.??');
  await page.route('**/games/italian-draw.pgn', (route) => route.fulfill({ contentType: 'text/plain', body: dated }));
  await page.reload();
  await expect(link).toHaveText('A Quiet Italian (1901)');
});

test('TC-LK5 the links between games and openings have enough contrast', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  for (const [hash, links] of [['#/learn/italian-game', 'game-links'], ['#/game/italian-draw', 'opening-link']]) {
    await page.goto('/' + hash);
    await expect(page.locator(`[data-role="${links}"] a`)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => n.html)), hash).toEqual([]);
  }
});
