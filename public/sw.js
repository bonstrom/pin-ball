// Pony Pinball's service worker: lets the installed app start and play with no network.
// Install: caches the page and everything it links (the hashed JS bundle, manifest, icons), so the
// game plays offline straight after the first visit.
// Hashed files under assets/: cache first (a name never changes its content).
// Everything else (the page, manifest, icons): network first, so a new deploy shows up as soon as
// you're online; the cached copy offline.
// Registered from src/main.ts in production builds only.
const CACHE = 'pony-pinball-v1';
const PAGE = './';
// The cache holds one copy per URL, so a Vary header on the server must not hide it.
const MATCH = { ignoreVary: true };

// The same-origin files a page's HTML links through src="…" or href="…".
function linkedFiles(html) {
  const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1], self.location.href));
  return [...new Set(urls.filter((u) => u.origin === self.location.origin).map((u) => u.href))];
}

async function precache() {
  const cache = await caches.open(CACHE);
  const response = await fetch(PAGE, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`page: ${response.status}`);
  const html = await response.clone().text();
  await cache.put(PAGE, response);
  await cache.addAll(linkedFiles(html));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Fetches from the network and keeps a copy under `key`.
async function fetchAndCache(event, key) {
  const response = await fetch(event.request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(key, copy)));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const assets = new URL('assets/', self.location.href).pathname;
  if (url.pathname.startsWith(assets)) {
    event.respondWith(caches.match(request, MATCH).then((hit) => hit || fetchAndCache(event, request)));
    return;
  }

  // Any navigation inside the app is the one page, whatever its query string.
  const key = request.mode === 'navigate' ? PAGE : request;
  event.respondWith(
    fetchAndCache(event, key).catch(async () => (await caches.match(key, MATCH)) || Response.error()),
  );
});
