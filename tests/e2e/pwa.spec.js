// Spec: docs/specs/pwa.md
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const CONTENT_CACHE = 'chess-tutor-openings';
const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const listed = (folder, key) => JSON.parse(read(`${folder}/manifest.json`))[key].map((e) => `${folder}/${e.file}`);

// The app skips registration on this server (TC-P4), so these tests register the worker themselves.
async function visitOnce(page) {
  await page.goto('/');
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('TC-P1 the app is installable', async ({ page, context }) => {
  await visitOnce(page);
  const cdp = await context.newCDPSession(page);
  expect((await cdp.send('Page.getAppManifest')).errors).toEqual([]);
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
});

test('TC-P2 after one visit, openings and games work offline', async ({ page, context }) => {
  await visitOnce(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-view="home"]')).toContainText('Italian Game');
  await page.goto('/#/learn/italian-game');
  await expect(page.locator('main')).toContainText('Italian Game');
  await page.goto('/#/games');
  await expect(page.locator('main')).toContainText('The Opera Game');
});

test('TC-P3 a stale opening is replaced after one more reload', async ({ page }) => {
  await visitOnce(page);
  await page.evaluate(async (name) => {
    const url = new URL('openings/italian-game.pgn', location.href).href;
    const cache = await caches.open(name);
    // Read the cached copy: a fetch would start a refresh that overwrites the old one planted here.
    const text = await (await cache.match(url)).text();
    await cache.put(url, new Response(text.replace('[Opening "Italian Game"]', '[Opening "Old Name"]')));
  }, CONTENT_CACHE);
  await page.reload();
  await expect(page.locator('[data-view="home"]')).toContainText('Old Name');
  await expect
    .poll(() =>
      page.evaluate(async (name) => {
        const hit = await (await caches.open(name)).match(new URL('openings/italian-game.pgn', location.href).href);
        return (await hit.text()).includes('Old Name');
      }, CONTENT_CACHE),
    )
    .toBe(false);
  await page.reload();
  await expect(page.locator('[data-view="home"]')).toContainText('Italian Game');
  await expect(page.locator('[data-view="home"]')).not.toContainText('Old Name');
});

test('TC-P4 the app registers no service worker on the test server', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-view="home"]')).toBeVisible();
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

const GUESS_DATA = 'games/guess-moves.json';
const cachedPaths = (page) =>
  page.evaluate(async () => {
    const paths = [];
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) paths.push(new URL(req.url).pathname.slice(1));
    }
    return paths;
  });

test('TC-P5 one visit caches every app file, opening and game, and the guess answers', async ({ page, context }) => {
  // The worker's own requests go through the context's routes too.
  await context.route(`**/${GUESS_DATA}`, (route) => route.fulfill({ json: { version: 1, games: {} } }));
  await visitOnce(page);
  const cached = await cachedPaths(page);
  const root = new URL('../../', import.meta.url);
  const appFiles = ['src', 'styles'].flatMap((dir) =>
    fs
      .readdirSync(new URL(dir, root), { recursive: true })
      .map((f) => `${dir}/${String(f).replaceAll('\\', '/')}`)
      .filter((f) => /\.(js|css)$/.test(f)),
  );
  const content = [...listed('openings', 'openings'), ...listed('games', 'games'), GUESS_DATA];
  const expected = [...appFiles, 'vendor/chess.js', ...content];
  expect(expected.filter((f) => !cached.includes(f))).toEqual([]);
});

test('TC-P5 without the guess answers the install still works', async ({ page, context }) => {
  await context.route(`**/${GUESS_DATA}`, (route) => route.fulfill({ status: 404, body: 'not found' }));
  await visitOnce(page);
  const cached = await cachedPaths(page);
  expect(cached).not.toContain(GUESS_DATA);
  expect(listed('games', 'games').filter((f) => !cached.includes(f))).toEqual([]);
});
