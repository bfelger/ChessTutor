// Spec: docs/specs/game-repository.md
// Shared by opening-repository and game-repository: fetch a manifest, fetch every
// listed file in parallel, build each one, and report what failed.

/** Thrown when the manifest cannot be fetched, parsed or validated. */
export class ManifestError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ManifestError';
  }
}

/**
 * @template T
 * @param {{
 *   fetchText: (url: string) => Promise<string>,
 *   baseUrl: string,
 *   listKey: string,
 *   build: (text: string) => {ok: true, item: T} | {ok: false, errors: object[]},
 * }} options
 *   fetchText is injected so this module never touches fetch or fs.
 *   listKey names the manifest's array: 'openings' | 'games'.
 * @returns {Promise<{items: {file: string, item: T}[], errors: {file: string, errors: object[]}[]}>}
 */
export async function loadContent({ fetchText, baseUrl, listKey, build }) {
  const files = await loadManifest({ fetchText, baseUrl, listKey });

  // Start every request before awaiting any of them.
  const settled = await Promise.all(
    files.map((file) =>
      request(fetchText, baseUrl + file).then(
        (text) => ({ file, text }),
        (error) => ({ file, error }),
      ),
    ),
  );

  const items = [];
  const errors = [];
  const seenIds = new Map(); // id -> file that first used it

  for (const { file, text, error } of settled) {
    if (error !== undefined) {
      errors.push({
        file,
        errors: [{ code: 'fetch', message: `cannot fetch ${file}: ${errorMessage(error)}` }],
      });
      continue;
    }
    const result = build(text);
    if (!result.ok) {
      errors.push({ file, errors: result.errors });
      continue;
    }
    const { item } = result;
    if (seenIds.has(item.id)) {
      errors.push({
        file,
        errors: [{
          code: 'duplicate-id',
          message: `Id "${item.id}" is already used by ${seenIds.get(item.id)}`,
        }],
      });
      continue;
    }
    items.push({ file, item });
    seenIds.set(item.id, file);
  }

  return { items, errors };
}

// Request the URL synchronously; a synchronous throw becomes a rejection.
function request(fetchText, url) {
  return new Promise((resolve) => resolve(fetchText(url)));
}

async function loadManifest({ fetchText, baseUrl, listKey }) {
  let text;
  try {
    text = await request(fetchText, baseUrl + 'manifest.json');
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
    Array.isArray(manifest[listKey]) &&
    manifest[listKey].every((entry) => entry && typeof entry.file === 'string');
  if (!valid) throw new ManifestError(`manifest must have a "${listKey}" array of {file} entries`);
  return manifest[listKey].map((entry) => entry.file);
}

function errorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}
