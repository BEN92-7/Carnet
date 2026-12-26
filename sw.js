// Garde tout le carnet dans l'appareil pour qu'il s'ouvre sans réseau. Le nom du cache change à chaque version.
const CACHE = 'carnet-4e4c500fcf';
const FILES = ["./", "app.css", "app.js", "auto.js", "banc-grand.jpg", "banc.jpg", "barlow-condensed-latin-600-normal.woff2", "barlow-condensed-latin-700-normal.woff2", "barlow-latin-400-normal.woff2", "barlow-latin-500-normal.woff2", "barlow-latin-600-normal.woff2", "charts.js", "chest-grand.jpg", "chest.jpg", "data.js", "ellip-grand.jpg", "ellip.jpg", "excel.js", "halteres-grand.jpg", "halteres.jpg", "icone-180.png", "icone-192.png", "icone-512.png", "index.html", "jszip.min.js", "lat-grand.jpg", "lat.jpg", "legext-grand.jpg", "legext.jpg", "logic.js", "manifest.webmanifest", "modele.js", "pwa.js", "shoulder-grand.jpg", "shoulder.jpg", "store.js", "tapis-grand.jpg", "tapis.jpg"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('carnet-') === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }).then(hit => hit || (r.mode === 'navigate' ? c.match('./') : undefined)))
    .then(hit => hit || fetch(r)));
});
