// Spec: docs/specs/opening-repository.md
import { buildOpeningFromText } from './opening-builder.js';
import { loadContent, ManifestError } from './content-loader.js';

export { ManifestError };

/**
 * @param {{fetchText: (url: string) => Promise<string>, baseUrl?: string}} options
 *   fetchText is injected so this module never touches fetch or fs.
 */
export function createRepository({ fetchText, baseUrl = 'openings/' } = {}) {
  let openings = [];
  let fileById = new Map();
  let byId = new Map();

  async function loadAll() {
    const { items, errors } = await loadContent({
      fetchText,
      baseUrl,
      listKey: 'openings',
      build: (text) => {
        const result = buildOpeningFromText(text);
        return result.ok ? { ok: true, item: result.opening } : result;
      },
    });

    const nextOpenings = items.map(({ item }) => item);
    const nextById = new Map(nextOpenings.map((o) => [o.id, o]));
    const nextFileById = new Map(items.map(({ file, item }) => [item.id, file]));

    // Replace the earlier state only once the whole load has succeeded
    // (a rejected reload keeps the previous state; see the spec's Behavior section).
    openings = nextOpenings;
    byId = nextById;
    fileById = nextFileById;
    return { openings, errors };
  }

  return {
    loadAll,
    list() {
      return openings.map((o) => ({
        id: o.id,
        name: o.name,
        eco: o.eco,
        side: o.side,
        file: fileById.get(o.id),
      }));
    },
    get(id) {
      return byId.get(id) ?? null;
    },
    bySide(side) {
      return openings.filter((o) => o.side === side);
    },
  };
}
