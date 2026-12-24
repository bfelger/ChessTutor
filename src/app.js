// Spec: docs/specs/app-shell.md
import { createSafeStorage } from './core/storage.js';
import { createRepository } from './core/opening-repository.js';
import { createGameRepository } from './core/game-repository.js';
import { buildPositionIndex } from './core/identifier.js';
import { createProgressStore } from './core/progress.js';
import { createRouter } from './ui/router.js';
import { createSettings } from './ui/settings.js';
import { h } from './ui/dom.js';
import * as homeView from './ui/views/home-view.js';
import * as learnView from './ui/views/learn-view.js';
import * as practiceView from './ui/views/practice-view.js';
import * as identifyView from './ui/views/identify-view.js';
import * as progressView from './ui/views/progress-view.js';
import * as gamesView from './ui/views/games-view.js';
import * as gameView from './ui/views/game-view.js';
import * as guessView from './ui/views/guess-view.js';

document.title = 'Chess Tutor';

const viewEl = document.getElementById('view');
const toastEl = document.getElementById('toast');
let toastTimer = null;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 5000);
}

function tryLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

function showFatal(message) {
  viewEl.replaceChildren(
    h('section', { 'data-view': 'error', class: 'fatal' }, h('h2', null, 'Could not start Chess Tutor'), h('p', null, message)),
  );
}

async function start() {
  const storage = createSafeStorage(tryLocalStorage());
  if (storage.degraded) toast("Progress won't be saved (storage unavailable)");

  // Games load in parallel with the openings and never stop startup.
  const games = createGameRepository({ fetchText });
  const gamesLoaded = games.loadAll().then(
    ({ errors }) => errors,
    (err) => {
      const message = err instanceof Error ? err.message : String(err);
      return [{ file: 'manifest.json', errors: [{ code: 'manifest', message }] }];
    },
  );

  const repo = createRepository({ fetchText });
  let loadErrors = [];
  try {
    ({ errors: loadErrors } = await repo.loadAll());
  } catch (err) {
    showFatal(err instanceof Error ? err.message : String(err));
    return;
  }
  if (loadErrors.length) toast(`${loadErrors.length} opening file(s) failed to load`);

  const index = buildPositionIndex(repo.bySide('white').concat(repo.bySide('black')));
  const progress = createProgressStore(storage);
  const settings = createSettings(storage);

  const toggle = document.getElementById('advanced-toggle');
  const syncToggle = () => toggle.setAttribute('aria-checked', String(settings.get().advanced));
  toggle.addEventListener('click', () => settings.set({ advanced: !settings.get().advanced }));
  settings.subscribe(syncToggle);
  syncToggle();

  const routes = {
    home: homeView,
    learn: learnView,
    practice: practiceView,
    identify: identifyView,
    progress: progressView,
    games: gamesView,
    game: gameView,
    guess: guessView,
  };

  const gameErrors = await gamesLoaded;

  let unmount = null;
  const ctx = { repo, index, progress, settings, router: null, toast, loadErrors, games, gameErrors };

  const router = createRouter({
    routes,
    onRoute(route, view) {
      if (unmount) {
        unmount();
        unmount = null;
      }
      viewEl.replaceChildren();
      for (const a of document.querySelectorAll('[data-nav]')) {
        const on = a.dataset.nav === route.name;
        if (on) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      }
      if (!view) {
        viewEl.append(
          h('section', { 'data-view': 'not-found' }, h('h2', null, 'Page not found'), h('a', { href: '#/' }, 'Back to openings')),
        );
        return;
      }
      unmount = view.mount(viewEl, ctx, route.params);
    },
  });
  ctx.router = router;
  router.start();
}

start();

// Offline support (docs/specs/pwa.md). Skipped on the Playwright server so tests never see cached files.
if ('serviceWorker' in navigator && window.location.host !== 'localhost:4173') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
