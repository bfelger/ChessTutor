// Spec: docs/specs/ui-views.md#guess
import { test, expect } from '@playwright/test';
import { routeGames } from '../helpers/game-routes.js';
import fs from 'node:fs';
import path from 'node:path';

const FIXTURE_MANIFEST = path.resolve('tests/e2e/fixture-site/manifest.json');
const FIXTURE_DIR = path.resolve('tests/fixtures');
const SETTINGS_KEY = 'chesstutor.v1.settings';

const useDelay = (page, opponentDelayMs) =>
  page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    SETTINGS_KEY,
    JSON.stringify({ opponentDelayMs }),
  ]);

test.beforeEach(async ({ page }) => {
  await routeGames(page);
  await page.route('**/openings/*', (route) => {
    const file = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
    const source = file === 'manifest.json' ? FIXTURE_MANIFEST : path.join(FIXTURE_DIR, file);
    if (!fs.existsSync(source)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, body: fs.readFileSync(source, 'utf8') });
  });
});

const view = (page) => page.locator('[data-view="guess"]');
const role = (page, name) => view(page).locator(`[data-role="${name}"]`);
const sq = (page, s) => page.locator(`.board [data-square="${s}"]`);
const piece = (page, s) => sq(page, s).locator('.pc');
const live = (page) => page.locator('.board-live');
const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function play(page, uci) {
  await sq(page, uci.slice(0, 2)).click();
  await sq(page, uci.slice(2, 4)).click();
}

/** Wait until the player is to move (or the game is over) after `ply` half-moves. */
async function waitFor(page, ply, status = 'guess') {
  await expect(view(page)).toHaveAttribute('data-ply', String(ply));
  await expect(view(page)).toHaveAttribute('data-status', status);
}

// guess-white: guesses at 2. Nc3, 4. e4 (a challenge), 5. d3 and 6. Be3. 3. g3 is forced.
async function openWhite(page, delay = 0) {
  await useDelay(page, delay);
  await page.goto('/#/guess/guess-white');
  await waitFor(page, 2);
}

async function openChallenge(page) {
  await openWhite(page);
  await play(page, 'b1c3');
  await waitFor(page, 6, 'challenge');
}

/** Serve guess-white with notes, which the shared fixture doesn't have. */
const withNotes = (page) =>
  page.route('**/games/guess-white.pgn', (route) => {
    const text = fs.readFileSync(path.join(FIXTURE_DIR, 'games/guess-white.pgn'), 'utf8');
    const body = text
      .replace('1. f3', '{ An introduction. } 1. f3')
      .replace('2. Nc3', '{ Nothing special. } 2. Nc3 { The knight comes out. }')
      .replace('3. g3', '{ A check. } 3. g3');
    return route.fulfill({ contentType: 'text/plain', body });
  });

test('TC-GU1 the card and the Game view link here; opening moves play by themselves', async ({ page }) => {
  await useDelay(page, 5000); // the opening has its own, shorter pause
  await page.clock.install({ time: new Date('2026-01-01T00:00:00') });
  await page.goto('/#/games');
  const card = page.locator('[data-game="guess-white"]');
  await expect(card).toBeVisible();
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00'));
  await card.getByRole('link', { name: 'Guess the move' }).click();
  await expect(page).toHaveURL(/#\/guess\/guess-white$/);
  await expect(role(page, 'title')).toHaveText('Guess as White');
  await expect(view(page)).toHaveAttribute('data-ply', '0');
  await expect(role(page, 'prompt')).toHaveText('');
  await page.clock.runFor(300);
  await expect(view(page)).toHaveAttribute('data-ply', '1');
  await page.clock.runFor(400);
  await waitFor(page, 2);
  await expect(piece(page, 'f3')).toHaveAttribute('data-piece', 'wP');
  await expect(piece(page, 'e6')).toHaveAttribute('data-piece', 'bP');
  await expect(role(page, 'prompt')).toHaveText('Your move as Gina Example');
  await expect(live(page)).toHaveText('Opponent played e6');

  await page.clock.resume();
  await page.goto('/#/game/guess-white');
  await page.locator('[data-view="game"]').getByRole('link', { name: 'Guess the move' }).click();
  await expect(page).toHaveURL(/#\/guess\/guess-white$/);

  await page.goto('/#/guess/nope');
  await expect(view(page)).toContainText('Game not found');
  await expect(view(page).getByRole('link', { name: 'Back to games' })).toHaveAttribute('href', '#/games');
});

test('TC-GU2 matched and good guesses continue with the played move', async ({ page }) => {
  await openWhite(page, 700);
  await play(page, 'b1c3');
  await expect(role(page, 'feedback')).toHaveText("✓ That's what Example played.");
  await expect(live(page)).toHaveText("That's what Example played.");
  await expect(page.locator('.move-entry input')).toBeDisabled();
  await waitFor(page, 6, 'challenge');

  await page.getByRole('button', { name: 'Restart' }).click();
  await waitFor(page, 2);
  await play(page, 'e2e4');
  await expect(role(page, 'feedback')).toHaveText('✓ Just as good! Example played 2. Nc3.');
  await expect(role(page, 'feedback').locator('strong')).toHaveText('2. Nc3');
  await expect(piece(page, 'c3')).toHaveAttribute('data-piece', 'wN');
  await expect(piece(page, 'e2')).toHaveAttribute('data-piece', 'wP');
  await waitFor(page, 6, 'challenge');
});

test('TC-GU3 a wrong guess snaps back; the third reveals the move', async ({ page }) => {
  await openWhite(page);
  await play(page, 'a2a3');
  await expect(role(page, 'feedback')).toHaveText('✗ Try again');
  await expect(live(page)).toHaveText('Wrong, try again');
  await expect(piece(page, 'a2')).toHaveAttribute('data-piece', 'wP');
  await expect(piece(page, 'a3')).toHaveCount(0);
  await expect(sq(page, 'a3')).toHaveClass(/mark-wrong/);
  await play(page, 'a2a3');
  await expect(role(page, 'feedback')).toHaveText('✗ Try again');
  await play(page, 'a2a3');
  await expect(role(page, 'feedback')).toHaveText('✗ Try again. The move was Nc3');
  await expect(live(page)).toHaveText('Wrong, try again. The move was Nc3');
  await expect(sq(page, 'b1')).toHaveClass(/mark-hint/);
  await expect(page.getByRole('button', { name: 'Hint' })).toBeDisabled();
  await waitFor(page, 2); // you still play it yourself
  await play(page, 'b1c3');
  await waitFor(page, 6, 'challenge');
});

test('TC-GU4 a challenge names the move to beat and accepts a better one', async ({ page }) => {
  await openChallenge(page);
  const prompt = role(page, 'prompt');
  await expect(prompt).toHaveAttribute('data-kind', 'challenge');
  await expect(prompt.getByRole('heading')).toHaveText("Can you beat the Grandmaster's move?");
  await expect(prompt).toContainText('Example played 4. e4. Find better.');
  await expect(live(page)).toHaveText("Opponent played Qe7. Can you beat the Grandmaster's move? Example played 4. e4. Find better.");

  await play(page, 'e2e4');
  await expect(role(page, 'feedback')).toHaveText("That's the move to beat. Look for something stronger.");
  await expect(piece(page, 'e2')).toHaveAttribute('data-piece', 'wP');
  await play(page, 'f1g2');
  await expect(role(page, 'feedback')).toHaveText("That's no better than 4. e4. Look for something stronger.");
  await waitFor(page, 6, 'challenge');

  await play(page, 'd2d4');
  await expect(role(page, 'feedback')).toHaveText('★ You beat the Grandmaster! 4. d4 is stronger than 4. e4.');
  await waitFor(page, 8);
  await expect(piece(page, 'e4')).toHaveAttribute('data-piece', 'wP');
  await expect(piece(page, 'd2')).toHaveAttribute('data-piece', 'wP');
  await expect(prompt).not.toHaveAttribute('data-kind', 'challenge');
});

test('TC-GU4 the hint and the reveal in a challenge give the stronger move', async ({ page }) => {
  await openChallenge(page);
  const hint = page.getByRole('button', { name: 'Hint' });
  await hint.click();
  await expect(sq(page, 'd2')).toHaveClass(/mark-hint/);
  await expect(role(page, 'hint')).toHaveText('');
  await hint.click();
  await expect(role(page, 'hint')).toHaveText('A strong move is d4');
  await expect(hint).toBeDisabled();
  for (let i = 0; i < 3; i++) await play(page, 'a2a3');
  await expect(role(page, 'feedback')).toHaveText('✗ Try again. A strong move is d4');
});

test('TC-GU5 the note appears only after the move is made', async ({ page }) => {
  await withNotes(page);
  await openWhite(page);
  await expect(role(page, 'comment')).toHaveText('An introduction.'); // it stays while you think
  await play(page, 'a2a3');
  await expect(role(page, 'feedback')).toContainText('Try again');
  await expect(view(page)).not.toContainText('The knight comes out.');
  await play(page, 'b1c3');
  await waitFor(page, 6, 'challenge');
  // Every note since the guess is still there, with its move.
  await expect(role(page, 'comment').locator('p')).toHaveText(['2. Nc3 The knight comes out.', '2... Qh4+ A check.']);
  await play(page, 'd2d4');
  await waitFor(page, 8);
  await expect(role(page, 'comment')).toHaveText('');
});

test('TC-GU6 finishing shows the summary; Play again restarts', async ({ page }) => {
  await openWhite(page);
  await play(page, 'b1c3'); // matched
  await waitFor(page, 6, 'challenge');
  await play(page, 'd2d4'); // beaten
  await waitFor(page, 8);
  await play(page, 'd2d4'); // just as good
  await waitFor(page, 10);
  await page.getByRole('button', { name: 'Hint' }).click();
  await play(page, 'c1e3'); // helped
  await waitFor(page, 12, 'complete');
  const summary = role(page, 'summary');
  await expect(summary).toContainText('Matched: 1 · Just as good: 1 · Needed help: 1');
  await expect(summary).toContainText('You beat the Grandmaster 1 of 1 times');
  await expect(summary.getByRole('link')).toHaveAttribute('href', '#/game/guess-white');
  await expect(live(page)).toHaveText('Opponent played Nf6. Game complete');
  await expect(page.getByRole('button', { name: 'Hint' })).toBeDisabled();

  await summary.getByRole('button', { name: 'Play again' }).click();
  await expect(summary).toHaveCount(0);
  await expect(role(page, 'feedback')).toHaveText('');
  await waitFor(page, 2);
});

test('TC-GU7 a Black hero sits at the bottom, and White moves by itself', async ({ page }) => {
  await useDelay(page, 0);
  await page.goto('/#/guess/guess-black');
  await expect(page.locator('.board')).toHaveAttribute('data-orientation', 'black');
  await waitFor(page, 5);
  await expect(role(page, 'prompt')).toHaveText('Your move as Hal Sample');
  await play(page, 'd7d6');
  await expect(role(page, 'feedback')).toHaveText('✓ Just as good! Sample played 3... e5.');
  await waitFor(page, 7);
  await expect(piece(page, 'd4')).toHaveAttribute('data-piece', 'wP');
  await play(page, 'b8c6');
  await waitFor(page, 8, 'complete');
  await expect(live(page)).toHaveText("That's what Sample played. Game complete");
  await expect(role(page, 'summary')).toContainText('Matched: 1 · Just as good: 1 · Needed help: 0');
  await expect(role(page, 'summary')).not.toContainText('Grandmaster');
});

test('TC-GU8 without guess-moves.json the game works with exact moves', async ({ page }) => {
  await page.route('**/games/guess-moves.json', (route) => route.fulfill({ status: 404, body: 'not found' }));
  await openWhite(page);
  await play(page, 'e2e4');
  await expect(role(page, 'feedback')).toHaveText('✗ Try again');
  await play(page, 'b1c3');
  await waitFor(page, 6); // no challenge
  await play(page, 'e2e4');
  await expect(role(page, 'feedback')).toHaveText("✓ That's what Example played.");
  await waitFor(page, 8);
});

test('TC-GU9 on a phone the prompt and feedback stay above the controls; axe is clean', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const scan = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    const bad = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => `${v.id}: ${v.help}: ${v.nodes.map((n) => n.html)}`)).toEqual([]);
  };
  const expectAboveBar = async () => {
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const bar = await page.locator('.controls-bar').boundingBox();
    expect(bar.y + bar.height).toBeLessThanOrEqual(840); // at the bottom edge of the screen
    for (const name of ['prompt', 'feedback']) {
      const box = await role(page, name).boundingBox();
      expect(box.y + box.height, name).toBeLessThanOrEqual(bar.y);
    }
  };
  await page.setViewportSize({ width: 412, height: 839 });
  await openWhite(page);
  await play(page, 'a2a3');
  await expect(role(page, 'feedback')).toContainText('Try again');
  await expectAboveBar();
  await scan();
  await play(page, 'b1c3');
  await waitFor(page, 6, 'challenge');
  await play(page, 'f1g2');
  await expect(role(page, 'feedback')).toContainText('no better');
  await expectAboveBar();
  await scan();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('TC-GU10 leaving while a move is about to play causes no error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openWhite(page, 400);
  await play(page, 'b1c3');
  await waitFor(page, 3, 'auto');
  await page.goto('/#/');
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.waitForTimeout(700);
  expect(errors).toEqual([]);
  await expect(page.locator('.board')).toHaveCount(0);
});
