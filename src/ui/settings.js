// Spec: docs/specs/app-shell.md
export const SETTINGS_KEY = 'chesstutor.v1.settings';
export const DEFAULTS = {
  advanced: false,
  opponentDelayMs: 450,
  showCoordinates: true,
  autoFlip: true,
  quizPlies: 'auto',
};

const VALID = {
  advanced: (v) => typeof v === 'boolean',
  opponentDelayMs: (v) => Number.isFinite(v) && v >= 0,
  showCoordinates: (v) => typeof v === 'boolean',
  autoFlip: (v) => typeof v === 'boolean',
  quizPlies: (v) => v === 'auto' || (Number.isInteger(v) && v > 0),
};

function sanitize(obj) {
  const out = { ...DEFAULTS };
  if (obj && typeof obj === 'object') {
    for (const k of Object.keys(DEFAULTS)) {
      if (k in obj && VALID[k](obj[k])) out[k] = obj[k];
    }
  }
  return out;
}

export function createSettings(storage) {
  let state;
  try {
    state = sanitize(JSON.parse(storage.getItem(SETTINGS_KEY)));
  } catch {
    state = { ...DEFAULTS };
  }
  const subs = new Set();
  return {
    get: () => ({ ...state }),
    set(patch) {
      state = sanitize({ ...state, ...patch });
      try {
        storage.setItem(SETTINGS_KEY, JSON.stringify(state));
      } catch {
        /* storage is best-effort */
      }
      for (const cb of [...subs]) cb({ ...state });
    },
    subscribe(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
}
