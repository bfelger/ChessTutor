// Spec: docs/specs/ui-views.md
import { test, expect } from '@playwright/test';
import { routeGames } from '../helpers/game-routes.js';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__journey_init')) {
      sessionStorage.setItem('__journey_init', '1');
      localStorage.clear();
      localStorage.setItem('chesstutor.v1.settings', JSON.stringify({ opponentDelayMs: 0 }));
    }
  });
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

const sq = (page, s) => page.locator(`.board [data-square="${s}"]`);
const practice = (page) => page.locator('[data-view="practice"]');

async function play(page, uci) {
  await sq(page, uci.slice(0, 2)).click();
  await sq(page, uci.slice(2, 4)).click();
}

async function waitLearner(page, ply) {
  await expect(practice(page)).toHaveAttribute('data-ply', String(ply));
  await expect(practice(page)).toHaveAttribute('data-status', /learner-to-move|complete/);
}

const ITALIAN_CORE = ['e2e4', 'g1f3', 'f1c4', 'c2c3', 'd2d4', 'c3d4', 'c1d2', 'b1d2', 'e4d5', 'd1b3', 'e1g1', 'f1e1'];

async function practiceOneMove(page) {
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  await play(page, 'e2e4');
  await waitLearner(page, 2);
}

test('J-1 Home, Learn Italian to the end, Practice the core line, Progress shows seen > 0', async ({ page }) => {
  await page.goto('/#/');
  const card = page.locator('[data-opening="italian-game"]');
  await card.getByRole('link', { name: 'Learn' }).click();
  await expect(page.locator('[data-view="learn"]')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Next move' })).toBeDisabled();

  await page.goto('/#/');
  await page.locator('[data-opening="italian-game"]').getByRole('link', { name: 'Practice' }).click();
  await waitLearner(page, 0);
  for (let i = 0; i < ITALIAN_CORE.length; i++) {
    await play(page, ITALIAN_CORE[i]);
    await waitLearner(page, 2 * i + 2);
  }
  await expect(practice(page)).toHaveAttribute('data-status', 'complete');
  await expect(page.locator('[data-role="summary"]')).toBeVisible();

  await page.getByRole('link', { name: 'Progress' }).click();
  const seen = page.locator('tr[data-opening="italian-game"] [data-stat="seen"] [data-mode="core"]');
  await expect(seen).toBeVisible();
  expect(Number(await seen.innerText())).toBeGreaterThan(0);
});

test('J-2 Advanced: the opponent plays a seeded sideline in a Black opening', async ({ page }) => {
  // Practice has no seed parameter, so the test pins Math.random: 0.999 picks the last
  // candidate (the 2.Nc3 sideline of black-sample).
  await page.addInitScript(() => {
    Math.random = () => 0.999;
  });
  await page.goto('/#/');
  await page.getByRole('switch', { name: 'Advanced' }).click();
  await expect(page.getByRole('switch', { name: 'Advanced' })).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-opening="black-sample"]').getByRole('link', { name: 'Practice' }).click();
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'black');
  await waitLearner(page, 1); // opponent played 1.e4
  await play(page, 'c7c5'); // correct answer
  // The opponent then plays the sideline 2.Nc3 (the line ends there).
  await expect(practice(page)).toHaveAttribute('data-status', 'complete');
  await expect(sq(page, 'c3').locator('.pc')).toHaveAttribute('data-piece', 'wN');
  await expect(sq(page, 'f3').locator('.pc')).toHaveCount(0);
  await expect(page.locator('[data-role="summary"]')).toBeVisible();
});

test('J-3 Identify quiz with seed 1 gives streak 1, and Explorer names Two Knights Defense', async ({ page }) => {
  await page.goto('/?seed=1#/identify');
  const view = page.locator('[data-view="identify"]');
  await expect(view).toHaveAttribute('data-state', 'asking');
  const answer = await view.getAttribute('data-answer');
  await page.locator(`[data-choice="${answer}"]`).click();
  await expect(page.locator('[data-role="feedback"]')).toContainText('✓');
  await expect(page.locator('[data-role="score"]')).toContainText('Streak: 1');

  await page.goto('/#/identify/explore');
  for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']) await play(page, m);
  await expect(page.locator('[data-role="name"]')).toHaveText('Two Knights Defense');
});

test('J-4 Export, reset, import restores the stats', async ({ page }) => {
  await practiceOneMove(page);
  await page.goto('/#/progress');
  const progress = page.locator('[data-view="progress"]');
  const seen = page.locator('tr[data-opening="italian-game"] [data-stat="seen"] [data-mode="core"]');
  const before = await seen.innerText();
  expect(Number(before)).toBeGreaterThanOrEqual(1);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    progress.getByRole('button', { name: 'Export' }).click(),
  ]);
  const file = path.join(test.info().outputPath(), 'progress.json');
  await download.saveAs(file);

  page.once('dialog', (d) => d.accept());
  await progress.getByRole('button', { name: 'Reset' }).click();
  await expect(seen).toHaveText('0');

  await progress.locator('[data-role="import-input"]').setInputFiles(file);
  await expect(page.locator('#toast')).toContainText('imported');
  await expect(seen).toHaveText(before);
});
