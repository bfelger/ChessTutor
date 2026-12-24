// Spec: docs/specs/game-repository.md
import { buildGameFromText } from './game-builder.js';
import { loadContent } from './content-loader.js';
import { parseGuessData } from './guess-data.js';

/**
 * @typedef {Omit<import('./game-builder.js').Game, 'root'|'headers'|'description'> & {file: string}} GameSummary
 */

/**
 * @param {{fetchText: (url: string) => Promise<string>, baseUrl?: string}} options
 *   fetchText is injected so this module never touches fetch or fs.
 */
export function createGameRepository({ fetchText, baseUrl = 'games/' } = {}) {
  let games = [];
  let summaries = [];
  let byId = new Map();
  let guessData = {};

  /** The prepared answers are optional: without a usable file, there are none. */
  async function loadGuessData() {
    try {
      return parseGuessData(await fetchText(`${baseUrl}guess-moves.json`));
    } catch {
      return {};
    }
  }

  async function loadAll() {
    const guessing = loadGuessData();
    const { items, errors } = await loadContent({
      fetchText,
      baseUrl,
      listKey: 'games',
      build: (text) => {
        const result = buildGameFromText(text);
        return result.ok ? { ok: true, item: result.game } : result;
      },
    });

    const nextGames = items.map(({ item }) => item);
    const nextSummaries = items.map(({ file, item }) => summarize(item, file));
    const nextById = new Map(nextGames.map((g) => [g.id, g]));

    const nextGuessData = await guessing;

    // Replace the earlier state only after the whole load has finished.
    games = nextGames;
    summaries = nextSummaries;
    byId = nextById;
    guessData = nextGuessData;
    return { games, errors };
  }

  return {
    loadAll,
    list() {
      return summaries.slice();
    },
    get(id) {
      return byId.get(id) ?? null;
    },
    guessEntries(id) {
      return Object.hasOwn(guessData, id) ? guessData[id] : null;
    },
    byOpening(openingId) {
      if (!openingId) return [];
      return summaries.filter((s) => s.openingId === openingId);
    },
  };
}

function summarize(game, file) {
  const { root, headers, description, ...rest } = game;
  return { ...rest, file };
}
