// Service worker: асетите идват от кеша и се опресняват на заден план; кодът винаги първо от мрежата.
const CACHE = 'z681-v1';
const SHELL = ['./', './manifest.webmanifest', './assets/app/icon-192.png'];
const BASE = new URL(self.registration.scope).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('z681-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Пълният диск или забраненият кеш не бива да пречат на играта.
async function store(req, res) {
  if (res.status !== 200 || res.type !== 'basic') return;
  try { await (await caches.open(CACHE)).put(req, res); } catch { /* без кеш */ }
}
async function networkFirst(e, req) {
  try {
    const res = await fetch(req);
    e.waitUntil(store(req, res.clone()));
    return res;
  } catch (err) {
    const hit = await caches.match(req) || (req.mode === 'navigate' && await caches.match('./'));
    if (hit) return hit;
    throw err;
  }
}
async function assetFirst(e, req) {
  const hit = await caches.match(req);
  if (!hit) return networkFirst(e, req);
  e.waitUntil(fetch(req, { cache: 'no-cache' }).then((res) => store(req, res)).catch(() => {}));
  return hit;
}

self.addEventListener('fetch', (e) => {
  const { request: req } = e, url = new URL(req.url);
  // Range заявките (аудио) връщат 206, който не може да се кешира.
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(BASE) || req.headers.has('range')) return;
  const path = url.pathname.slice(BASE.length);
  const asset = path.startsWith('assets/') && !/\.(json|js|mjs)$/.test(path);
  e.respondWith(asset ? assetFirst(e, req) : networkFirst(e, req));
});
