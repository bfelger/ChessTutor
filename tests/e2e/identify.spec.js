// Spec: docs/specs/ui-views.md#identify
import { test, expect } from '@playwright/test';
import { routeGames } from '../helpers/game-routes.js';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');
const SETTINGS_KEY = 'chesstutor.v1.settings';

async function useSettings(page, settings) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('__identify_init')) {
        sessionStorage.setItem('__identify_init', '1');
        localStorage.clear();
        localStorage.setItem(key, value);
      }
    },
    [SETTINGS_KEY, JSON.stringify(settings)],
  );
}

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

const view = (page) => page.locator('[data-view="identify"]');
const sq = (page, s) => page.locator(`.board [data-square="${s}"]`);
const feedback = (page) => page.locator('[data-role="feedback"]');

async function play(page, uci) {
  await sq(page, uci.slice(0, 2)).click();
  await sq(page, uci.slice(2, 4)).click();
}

// With ?seed=N the view exposes the answer as data-answer (test hook).
async function choiceNames(page) {
  return page.locator('[data-choice]').evaluateAll((els) => els.map((e) => e.dataset.choice));
}

test('TC-IV1 answering a quiz with the correct choice shows ✓', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/?seed=1#/identify');
  await expect(view(page)).toHaveAttribute('data-state', 'asking');
  const answer = await view(page).getAttribute('data-answer');
  await page.locator(`[data-choice="${answer}"]`).click();
  await expect(feedback(page)).toContainText('✓');
  await expect(feedback(page)).toContainText(answer);
  await expect(page.locator('[data-role="score"]')).toContainText('1/1');
  await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
});

test('TC-IV2 a wrong choice shows ✗ and the right name, then Next continues', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/?seed=2#/identify');
  await expect(view(page)).toHaveAttribute('data-state', 'asking');
  const answer = await view(page).getAttribute('data-answer');
  const wrongName = (await choiceNames(page)).find((n) => n !== answer);
  await page.locator(`[data-choice="${wrongName}"]`).click();
  await expect(feedback(page)).toContainText('✗');
  await expect(feedback(page)).toContainText(answer);
  await expect(page.locator('[data-role="score"]')).toContainText('0/1');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(view(page)).toHaveAttribute('data-state', 'asking');
  await expect(feedback(page)).toHaveText('');
});

test('TC-IV3 Skip shows the final position at once', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 5000 });
  await page.goto('/?seed=3#/identify');
  await expect(view(page)).toHaveAttribute('data-state', 'animating');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(view(page)).toHaveAttribute('data-state', 'asking');
  await expect(page.locator('[data-choice]').first()).toBeVisible();
});

test('TC-IV4 no animation or errors after leaving the page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await useSettings(page, { opponentDelayMs: 300 });
  await page.goto('/?seed=4#/identify');
  await expect(view(page)).toHaveAttribute('data-state', 'animating');
  await page.evaluate(() => {
    window.location.hash = '#/';
  });
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.waitForTimeout(700);
  expect(errors).toEqual([]);
  await expect(page.locator('.board')).toHaveCount(0);
});

test('TC-IV5 Explore names Two Knights Defense after 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6', async ({ page }) => {
  await useSettings(page, {});
  await page.goto('/#/identify/explore');
  for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']) await play(page, m);
  await expect(page.locator('[data-role="name"]')).toHaveText('Two Knights Defense');
  await expect(page.locator('[data-role="badge"]')).toHaveText('');
});

test('TC-IV6 Explore: continuations, out-of-book badge, Undo and Reset', async ({ page }) => {
  await useSettings(page, {});
  await page.goto('/#/identify/explore');
  await play(page, 'e2e4');
  await expect(page.locator('[data-role="name"]')).toHaveText('Italian Game');
  await page.locator('[data-continuation="e7e5"]').click();
  await expect(view(page)).toHaveAttribute('data-ply', '2');
  await expect(sq(page, 'e5').locator('.pc')).toHaveAttribute('data-piece', 'bP');
  for (const m of ['g1f3', 'b8c6', 'f1c4', 'h7h6']) await play(page, m);
  await expect(page.locator('[data-role="badge"]')).toContainText('Out of book after move 3');
  await expect(page.locator('[data-role="name"]')).toHaveText('Italian Game');
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(view(page)).toHaveAttribute('data-ply', '5');
  await expect(page.locator('[data-role="badge"]')).toHaveText('');
  await page.getByRole('button', { name: /Reset/ }).click();
  await expect(view(page)).toHaveAttribute('data-ply', '0');
  await expect(sq(page, 'e2').locator('.pc')).toHaveAttribute('data-piece', 'wP');
});

// ---- T-021 accessibility wiring ----
const live = (page) => page.locator('.board-live');

test('TC-AV4 Explore: typed moves update the list, name the opening, reject Nf9', async ({ page }) => {
  await useSettings(page, {});
  await page.goto('/#/identify/explore');
  const input = page.locator('.move-entry input');
  await input.fill('e4');
  await input.press('Enter');
  await expect(page.locator('[data-role="moves"]')).toHaveText('1.e4');
  await expect(live(page)).toContainText('Italian Game');
  await input.fill('e5');
  await input.press('Enter');
  await expect(page.locator('[data-role="moves"]')).toHaveText('1.e4 e5');
  await input.fill('Nf9');
  await input.press('Enter');
  await expect(page.locator('.move-entry-error')).not.toHaveText('');
  await expect(view(page)).toHaveAttribute('data-ply', '2');
  await expect(page.locator('[data-role="moves"]')).toHaveText('1.e4 e5');
});

test('TC-AV5 Quiz: the verdict goes to the live region', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/?seed=1#/identify');
  await expect(view(page)).toHaveAttribute('data-state', 'asking');
  const answer = await view(page).getAttribute('data-answer');
  await page.locator(`[data-choice="${answer}"]`).click();
  await expect(live(page)).toContainText('Correct');
  await expect(live(page)).toContainText(answer);
});

test('TC-AV7 axe scan of Identify (Quiz and Explore) finds no serious violations', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await useSettings(page, { opponentDelayMs: 0 });
  const scan = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    return violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.help}`);
  };
  await page.goto('/?seed=1#/identify');
  await expect(view(page)).toHaveAttribute('data-state', 'asking');
  expect(await scan()).toEqual([]);
  await page.goto('/#/identify/explore');
  await expect(page.locator('.move-entry input')).toBeVisible();
  expect(await scan()).toEqual([]);
});
