// Spec: docs/specs/ui-views.md#learn
import { test, expect } from '@playwright/test';
import { routeGames } from '../helpers/game-routes.js';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');

test.beforeEach(async ({ page }) => {
  await routeGames(page);
  await page.route('**/openings/*', (route) => {
    const file = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
    const source = file === 'manifest.json' ? FIXTURE_MANIFEST : path.join(FIXTURE_DIR, file);
    if (!fs.existsSync(source)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({
      status: 200,
      contentType: file.endsWith('.json') ? 'application/json' : 'text/plain',
      body: fs.readFileSync(source, 'utf8'),
    });
  });
});

test('TC-LV1 stepping forward shows the comment for 1.e4; prev disabled at start', async ({ page }) => {
  await page.goto('/#/learn/italian-game');
  await expect(page.locator('[data-view="learn"]')).toBeVisible();
  const prev = page.getByRole('button', { name: 'Previous move' });
  await expect(prev).toBeDisabled();
  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(page.locator('[data-role="comment"]')).toContainText('Grab the center');
  await expect(prev).toBeEnabled();
  await expect(page.locator('.board [data-square="e4"] .pc')).toHaveAttribute('data-piece', 'wP');
});

test('TC-LV2 branch buttons appear only in advanced mode', async ({ page }) => {
  await page.goto('/#/learn/italian-game');
  const next = page.getByRole('button', { name: 'Next move' });
  for (let i = 0; i < 5; i++) await next.click(); // after 3.Bc4, Black chooses
  await expect(page.locator('[data-role="branches"] .branch')).toHaveCount(0);
  await page.getByRole('switch', { name: 'Advanced' }).click();
  await expect(page.locator('[data-role="branches"] .branch')).toHaveCount(2);
  await page.locator('.branch', { hasText: 'Nf6' }).click();
  await expect(page.locator('[data-role="comment"]')).toContainText('counterattacks e4');
  await page.getByRole('switch', { name: 'Advanced' }).click();
  await expect(page.locator('[data-role="branches"] .branch')).toHaveCount(0);
});

test('TC-LV3 keyboard arrows, Home and End', async ({ page }) => {
  await page.goto('/#/learn/italian-game');
  await expect(page.locator('[data-view="learn"]')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.move.current')).toHaveAttribute('data-node-id', '0.0');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.move.current')).toHaveAttribute('data-node-id', '0');
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Next move' })).toBeDisabled();
  await page.keyboard.press('Home');
  await expect(page.getByRole('button', { name: 'Previous move' })).toBeDisabled();
});

test('TC-LV4 unknown opening shows not found with a link home', async ({ page }) => {
  await page.goto('/#/learn/does-not-exist');
  await expect(page.locator('[data-view="learn"]')).toContainText('not found');
  await page.getByRole('link', { name: 'Back to openings' }).click();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
});

test('TC-LV5 board orientation follows opening side', async ({ page }) => {
  await page.goto('/#/learn/black-sample');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'black');
});

test('TC-LV6 clicking a move in the list jumps to it', async ({ page }) => {
  await page.goto('/#/learn/italian-game');
  const details = page.locator('.move-list-wrap');
  if (!(await details.evaluate((d) => d.open))) await details.locator('summary').click();
  await page.locator('.move[data-node-id="0.0.0"]').click();
  await expect(page.locator('.move.current')).toHaveAttribute('data-node-id', '0.0.0');
  await expect(page.locator('[data-role="comment"]')).toContainText('Develop with tempo');
});

// ---- T-021 accessibility wiring ----
test('TC-AV6 Next announces the move just shown', async ({ page }) => {
  await page.goto('/#/learn/italian-game');
  await expect(page.locator('[data-view="learn"]')).toBeVisible();
  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(page.locator('.board-live')).toHaveText('1. e4');
  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(page.locator('.board-live')).toHaveText('1... e5');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-live')).toHaveText('Start position');
});

test('TC-AV7 axe scan of Learn finds no serious violations', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await page.goto('/#/learn/italian-game');
  await expect(page.locator('[data-view="learn"]')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
