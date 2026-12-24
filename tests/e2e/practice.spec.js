// Spec: docs/specs/ui-views.md#practice
import { test, expect } from '@playwright/test';
import { routeGames } from '../helpers/game-routes.js';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');
const SETTINGS_KEY = 'chesstutor.v1.settings';
const PROGRESS_KEY = 'chesstutor.v1.progress';

async function useSettings(page, settings) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('__practice_init')) {
        sessionStorage.setItem('__practice_init', '1');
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

const view = (page) => page.locator('[data-view="practice"]');
const sq = (page, s) => page.locator(`.board [data-square="${s}"]`);

async function play(page, uci) {
  await sq(page, uci.slice(0, 2)).click();
  await sq(page, uci.slice(2, 4)).click();
}

async function waitLearner(page, ply) {
  await expect(view(page)).toHaveAttribute('data-ply', String(ply));
  await expect(view(page)).toHaveAttribute('data-status', /learner-to-move|complete/);
}

// Core mainline of tests/fixtures/italian-sample.pgn (White's moves).
const ITALIAN_CORE = ['e2e4', 'g1f3', 'f1c4', 'c2c3', 'd2d4', 'c3d4', 'c1d2', 'b1d2', 'e4d5', 'd1b3', 'e1g1', 'f1e1'];

test('TC-PV1 playing the full core line reaches the summary', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  for (let i = 0; i < ITALIAN_CORE.length; i++) {
    await play(page, ITALIAN_CORE[i]);
    await waitLearner(page, 2 * i + 2);
  }
  await expect(view(page)).toHaveAttribute('data-status', 'complete');
  const summary = page.locator('[data-role="summary"]');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('100%');
  await expect(summary.getByRole('button', { name: 'Again' })).toBeVisible();
  await expect(summary.getByRole('button', { name: 'Next line' })).toBeVisible();
  await summary.getByRole('button', { name: 'Again' }).click();
  await waitLearner(page, 0);
  await expect(page.locator('[data-role="summary"]')).toHaveCount(0);
});

test('TC-PV2 a wrong move shows "Try again" and does not advance', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  await play(page, 'e2e3');
  await expect(page.locator('[data-role="feedback"]')).toContainText('Try again');
  await expect(view(page)).toHaveAttribute('data-ply', '0');
  await expect(sq(page, 'e2').locator('.pc')).toHaveAttribute('data-piece', 'wP');
  await expect(sq(page, 'e3').locator('.pc')).toHaveCount(0);
});

test('TC-PV3 as Black, the opponent moves first', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/black-sample');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'black');
  await waitLearner(page, 1);
  await expect(sq(page, 'e4').locator('.pc')).toHaveAttribute('data-piece', 'wP');
});

test('TC-PV4 each attempt is recorded once per learner node', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  await play(page, 'e2e3'); // wrong
  await expect(page.locator('[data-role="feedback"]')).toContainText('Try again');
  await play(page, 'e2e4'); // then correct
  await waitLearner(page, 2);
  const records = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), PROGRESS_KEY);
  const moves = records.moves ?? records;
  const keys = Object.keys(moves).filter((k) => k.startsWith('italian-game|'));
  expect(keys).toHaveLength(1);
  expect(moves[keys[0]].attempts).toBe(1);
  expect(moves[keys[0]].correct).toBe(0);
});

test('TC-PV5 hint level 1 marks the from-square, level 2 shows the SAN', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  const hint = page.getByRole('button', { name: 'Hint' });
  await hint.click();
  await expect(sq(page, 'e2')).toHaveClass(/mark-hint/);
  await hint.click();
  await expect(page.locator('[data-role="hint"]')).toContainText('e4');
  await expect(hint).toBeDisabled();
});

test('TC-PV6 no opponent move after leaving the page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await useSettings(page, { opponentDelayMs: 400 });
  await page.goto('/#/practice/black-sample');
  await expect(view(page)).toHaveAttribute('data-status', 'opponent-to-move');
  await page.goto('/#/');
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.waitForTimeout(700);
  expect(errors).toEqual([]);
  await expect(page.locator('.board')).toHaveCount(0);
});

// ---- T-021 accessibility wiring ----
const live = (page) => page.locator('.board-live');
const entry = (page) => page.locator('.move-entry input');
async function typeMove(page, text) {
  await entry(page).fill(text);
  await entry(page).press('Enter');
}

test('TC-AV1 typing the expected SAN plays it; live region says Correct', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 1500 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  await typeMove(page, 'e4');
  await expect(sq(page, 'e4').locator('.pc')).toHaveAttribute('data-piece', 'wP');
  await expect(page.locator('[data-role="feedback"]')).toContainText('✓');
  await expect(live(page)).toHaveText('Correct');
});

test('TC-AV2 typing a legal wrong move snaps back; live region says Wrong, try again', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  await typeMove(page, 'e3');
  await expect(page.locator('[data-role="feedback"]')).toContainText('Try again');
  await expect(view(page)).toHaveAttribute('data-ply', '0');
  await expect(sq(page, 'e2').locator('.pc')).toHaveAttribute('data-piece', 'wP');
  await expect(live(page)).toHaveText('Wrong, try again');
});

test('TC-AV3 opponent move is announced; entry is disabled on the opponent turn', async ({ page }) => {
  await useSettings(page, { opponentDelayMs: 600 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  await expect(entry(page)).toBeEnabled();
  await typeMove(page, 'e4');
  await expect(view(page)).toHaveAttribute('data-status', 'opponent-to-move');
  await expect(entry(page)).toBeDisabled();
  await expect(live(page)).toHaveText(/^Opponent played /);
  await waitLearner(page, 2);
  await expect(entry(page)).toBeEnabled();
});

test('TC-AV7 axe scan of Practice finds no serious violations', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await useSettings(page, { opponentDelayMs: 0 });
  await page.goto('/#/practice/italian-game');
  await waitLearner(page, 0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
