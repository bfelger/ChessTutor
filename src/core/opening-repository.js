// Spec: docs/specs/opening-repository.md
import { buildOpeningFromText } from './opening-builder.js';

/** Thrown when the manifest cannot be fetched, parsed or validated. */
export class ManifestError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ManifestError';
  }
}

/**
 * @param {{fetchText: (url: string) => Promise<string>, baseUrl?: string}} options
 *   fetchText is injected so this module never touches fetch or fs.
 */
export function createRepository({ fetchText, baseUrl = 'openings/' } = {}) {
  let openings = [];
  let fileById = new Map();
  let byId = new Map();

  // Request the URL synchronously; a synchronous throw becomes a rejection.
  const request = (url) => new Promise((resolve) => resolve(fetchText(url)));

  async function loadManifest() {
    let text;
    try {
      text = await request(baseUrl + 'manifest.json');
    } catch (err) {
      throw new ManifestError(`cannot load manifest: ${errorMessage(err)}`);
    }
    let manifest;
    try {
      manifest = JSON.parse(text);
    } catch (err) {
      throw new ManifestError(`manifest is not valid JSON: ${errorMessage(err)}`);
    }
    const valid =
      manifest !== null &&
      typeof manifest === 'object' &&
      Array.isArray(manifest.openings) &&
      manifest.openings.every((entry) => entry && typeof entry.file === 'string');
    if (!valid) throw new ManifestError('manifest must have an "openings" array of {file} entries');
    return manifest.openings.map((entry) => entry.file);
  }

  async function loadAll() {
    const files = await loadManifest();

    // Start every request before awaiting any of them.
    const settled = await Promise.all(
      files.map((file) =>
        request(baseUrl + file).then(
          (text) => ({ file, text }),
          (error) => ({ file, error }),
        ),
      ),
    );

    const nextOpenings = [];
    const nextFileById = new Map();
    const nextById = new Map();
    const errors = [];

    for (const { file, text, error } of settled) {
      if (error !== undefined) {
        errors.push({
          file,
          errors: [{ code: 'fetch', message: `cannot fetch ${file}: ${errorMessage(error)}` }],
        });
        continue;
      }
      const result = buildOpeningFromText(text);
      if (!result.ok) {
        errors.push({ file, errors: result.errors });
        continue;
      }
      const { opening } = result;
      if (nextById.has(opening.id)) {
        errors.push({
          file,
          errors: [{
            code: 'duplicate-id',
            message: `Id "${opening.id}" is already used by ${nextFileById.get(opening.id)}`,
          }],
        });
        continue;
      }
      nextOpenings.push(opening);
      nextById.set(opening.id, opening);
      nextFileById.set(opening.id, file);
    }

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

function errorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}
