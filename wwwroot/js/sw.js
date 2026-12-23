// Keeps a copy of each player page (/p/<code>), so it still opens at the pitch with no network.
// The page itself remembers the player's numbers; see "saved" in site.js.
const CACHE = 'tally-pages-v1';

const isPlayerPage = path => /^\/p\/[a-z0-9]{7}$/.test(path);

// the first visit loads the page before this worker exists: save the open player pages now
self.addEventListener('install', e => e.waitUntil((async () => {
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const pages = open.map(w => new URL(w.url).pathname).filter(isPlayerPage);
  if (pages.length) await (await caches.open(CACHE)).addAll(pages).catch(() => {});
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || !isPlayerPage(url.pathname)) return;
  // network first, so a working connection always gets the newest page
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url.pathname, copy))); }
    return res;
  }).catch(async () => (await caches.match(url.pathname)) || Response.error()));
});
