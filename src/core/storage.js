// Spec: docs/specs/progress.md

/** @typedef {{getItem(k:string):string|null, setItem(k:string,v:string):void, removeItem(k:string):void}} KV */

/** @returns {KV} */
export function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      data.set(k, String(v));
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

/**
 * Wraps `backing`. If it is null or any call throws, switches PERMANENTLY to
 * in-memory with `degraded = true`. Reads never throw.
 * @param {KV|null} backing
 * @returns {KV & {degraded:boolean}}
 */
export function createSafeStorage(backing) {
  const memory = createMemoryStorage();
  const safe = { degraded: false };
  if (!backing) safe.degraded = true;

  const degrade = () => {
    safe.degraded = true;
  };

  safe.getItem = (k) => {
    if (!safe.degraded) {
      try {
        return backing.getItem(k);
      } catch {
        degrade();
      }
    }
    return memory.getItem(k);
  };
  safe.setItem = (k, v) => {
    if (!safe.degraded) {
      try {
        backing.setItem(k, v);
        return;
      } catch {
        degrade();
      }
    }
    memory.setItem(k, v);
  };
  safe.removeItem = (k) => {
    if (!safe.degraded) {
      try {
        backing.removeItem(k);
        return;
      } catch {
        degrade();
      }
    }
    memory.removeItem(k);
  };
  return safe;
}
