// Spec: docs/specs/app-shell.md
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

test('TC-E1 Home lists openings from the fixture manifest, grouped by side', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await expect(page.locator('.opening-card')).toHaveCount(2);
  await expect(page.locator('[data-opening="italian-game"]')).toContainText('Italian Game');
  await expect(page.locator('[data-opening="black-sample"]')).toContainText('Black Sample');
  await expect(page.getByRole('heading', { name: 'As White' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'As Black' })).toBeVisible();
});

test('TC-E2 nav links and card buttons change the hash and mount the right view', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Identify' }).click();
  await expect(page).toHaveURL(/#\/identify$/);
  await expect(page.locator('[data-view="identify"]')).toBeVisible();
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page).toHaveURL(/#\/progress$/);
  await expect(page.locator('[data-view="progress"]')).toBeVisible();
  await expect(page.locator('[data-view]')).toHaveCount(1);
  await page.getByRole('link', { name: 'Openings' }).click();
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.locator('[data-opening="italian-game"]').getByRole('link', { name: 'Learn' }).click();
  await expect(page).toHaveURL(/#\/learn\/italian-game$/);
  await expect(page.locator('[data-view="learn"]')).toBeVisible();
  await page.goto('/#/practice/italian-game');
  await expect(page.locator('[data-view="practice"]')).toBeVisible();
  await page.goto('/#/nope');
  await expect(page.locator('[data-view="not-found"]')).toBeVisible();
});

test('TC-E3 Advanced toggle persists across reloads', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('switch', { name: 'Advanced' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Advanced' })).toHaveAttribute('aria-checked', 'true');
});

test('TC-E4 no horizontal overflow at 320, 375, 768 and 1280 px', async ({ page }) => {
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const hash of ['#/', '#/identify', '#/progress']) {
      await page.goto('/' + hash);
      await expect(page.locator('[data-view]')).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${hash} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
