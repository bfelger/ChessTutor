// Spec: docs/specs/ui-views.md#progress
import { test, expect } from '@playwright/test';
import { routeGames } from '../helpers/game-routes.js';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');
const PROGRESS_KEY = 'chesstutor.v1.progress';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__progress_init')) {
      sessionStorage.setItem('__progress_init', '1');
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

const view = (page) => page.locator('[data-view="progress"]');
const seenCell = (page) => page.locator('tr[data-opening="italian-game"] [data-stat="seen"] [data-mode="core"]');

async function practiceOneMove(page) {
  await page.goto('/#/practice/italian-game');
  await expect(page.locator('[data-view="practice"]')).toHaveAttribute('data-status', 'learner-to-move');
  await page.locator('.board [data-square="e2"]').click();
  await page.locator('.board [data-square="e4"]').click();
  await expect(page.locator('[data-view="practice"]')).toHaveAttribute('data-ply', '2');
}

test('TC-GV1 after one practice attempt the table shows Seen >= 1', async ({ page }) => {
  await practiceOneMove(page);
  await page.goto('/#/progress');
  await expect(view(page)).toBeVisible();
  await expect(seenCell(page)).not.toHaveText('0');
  expect(Number(await seenCell(page).innerText())).toBeGreaterThanOrEqual(1);
});

test('TC-GV2 export then import round-trips', async ({ page }) => {
  await practiceOneMove(page);
  await page.goto('/#/progress');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    view(page).getByRole('button', { name: 'Export' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('chess-tutor-progress.json');
  const file = path.join(test.info().outputPath(), 'progress.json');
  await download.saveAs(file);

  page.once('dialog', (d) => d.accept());
  await view(page).getByRole('button', { name: 'Reset' }).click();
  await expect(seenCell(page)).toHaveText('0');

  await view(page).locator('[data-role="import-input"]').setInputFiles(file);
  await expect(page.locator('#toast')).toContainText('imported');
  expect(Number(await seenCell(page).innerText())).toBeGreaterThanOrEqual(1);
});

test('TC-GV3 reset asks for confirmation; dismissing keeps data', async ({ page }) => {
  await practiceOneMove(page);
  await page.goto('/#/progress');
  let message = '';
  page.once('dialog', (d) => {
    message = d.message();
    d.dismiss();
  });
  await view(page).getByRole('button', { name: 'Reset' }).click();
  expect(message).toMatch(/reset/i);
  expect(Number(await seenCell(page).innerText())).toBeGreaterThanOrEqual(1);
});

test('TC-GV4 a bad import shows a toast and leaves data unchanged', async ({ page }) => {
  await practiceOneMove(page);
  await page.goto('/#/progress');
  const before = await page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY);
  await view(page).locator('[data-role="import-input"]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('not json'),
  });
  await expect(page.locator('#toast')).toContainText(/import failed/i);
  expect(await page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY)).toBe(before);
});

test('TC-GV5 the table scrolls in its own container (no page overflow at 320px)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/#/progress');
  await expect(view(page).locator('table')).toBeVisible();
  const m = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    box: (() => {
      const b = document.querySelector('[data-role="table-scroll"]');
      return b.scrollWidth - b.clientWidth;
    })(),
  }));
  expect(m.page).toBeLessThanOrEqual(0);
  expect(m.box).toBeGreaterThan(0);
});
