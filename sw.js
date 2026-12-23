// Ocean Abyss without a connection: the page is fetched fresh whenever there is a network, and the last one is kept for when
// there is none (or when it takes longer than 6 seconds). Only the game's own few files are touched.
const BOX = 'oceanabyss', ROOT = new URL('./', location).href, FILES = ['', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(BOX).then((c) => c.addAll(FILES.map((f) => new Request(ROOT + f, { cache: 'no-cache' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); u.search = u.hash = ''; let k = u.href; if (k === ROOT + 'index.html') k = ROOT; if (e.request.method !== 'GET' || !FILES.some((f) => ROOT + f === k)) return;
  const net = fetch(k, { cache: 'no-cache' }).then(async (r) => { if (r.ok) { const c = await caches.open(BOX); await c.put(k, r.clone()); } return r; }), box = () => caches.open(BOX).then((c) => c.match(k));
  e.waitUntil(net.catch(() => 0));
  e.respondWith(Promise.race([net.then((r) => (r.ok ? r : box().then((b) => b || r))), new Promise((ok) => setTimeout(ok, 6000)).then(box).then((b) => b || net)]).catch(() => box().then((b) => b || Response.error())));
});
