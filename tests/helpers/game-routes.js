// Spec: docs/adr/0004-testing-strategy.md
// Serves tests/fixtures/games/ in place of the real games/, so content edits can't break E2E tests.
import fs from 'node:fs';
import path from 'node:path';

const GAMES_DIR = path.resolve('tests/fixtures/games');

export async function routeGames(page) {
  await page.route('**/games/*', (route) => {
    const file = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
    const source = path.join(GAMES_DIR, file);
    if (!fs.existsSync(source)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({
      status: 200,
      contentType: file.endsWith('.json') ? 'application/json' : 'text/plain',
      body: fs.readFileSync(source, 'utf8'),
    });
  });
}
