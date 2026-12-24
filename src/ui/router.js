// Spec: docs/specs/app-shell.md

function decode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

export function parseHash(hash) {
  const raw = hash ?? '';
  const path = raw.replace(/^#/, '').replace(/\/+$/, '');
  const parts = path.split('/').filter((p, i) => !(i === 0 && p === ''));
  const notFound = { name: 'not-found', params: { hash: raw } };
  if (parts.length === 0) return { name: 'home', params: {} };
  const [head, ...rest] = parts;
  if ((head === 'learn' || head === 'practice' || head === 'game') && rest.length === 1) {
    const id = decode(rest[0]);
    if (id === null || id === '') return notFound;
    return { name: head, params: { id } };
  }
  if (head === 'identify' && rest.length === 0) return { name: 'identify', params: { tab: 'quiz' } };
  if (head === 'identify' && rest.length === 1 && rest[0] === 'explore') {
    return { name: 'identify', params: { tab: 'explore' } };
  }
  if (head === 'games' && rest.length === 0) return { name: 'games', params: {} };
  if (head === 'progress' && rest.length === 0) return { name: 'progress', params: {} };
  return notFound;
}

export function createRouter({ routes, onRoute, win = window }) {
  let current = parseHash('');
  const handle = () => {
    current = parseHash(win.location.hash);
    onRoute(current, routes[current.name]);
  };
  return {
    start() {
      win.addEventListener('hashchange', handle);
      handle();
    },
    navigate(path) {
      const target = path.startsWith('#') ? path : '#' + path;
      if (win.location.hash === target) handle();
      else win.location.hash = target;
    },
    current: () => current,
  };
}
