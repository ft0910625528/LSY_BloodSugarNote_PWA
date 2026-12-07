const CACHE = 'bloodsugar-v12';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/db.js',
  './js/app.js',
  './js/auth.js',
  './manifest.json'
];

/* Firebase/Google API URLs — 不快取，讓瀏覽器直接存取 */
const SKIP_CACHE = [
  'firebase-config.js',
  'firestore.googleapis.com',
  'firebase.googleapis.com',
  'firebaseio.com',
  'gstatic.com',
  'googleapis.com',
  'identitytoolkit.googleapis.com',
];

self.addEventListener('install', e => {
  // no-store 確保每次升版都從網路取最新檔案，不受瀏覽器 HTTP 快取影響
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS.map(url => new Request(url, { cache: 'no-store' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then(clients => {
        // 新版 SW 接管後強制重載，確保頁面取得最新 index.html
        clients.forEach(c => c.navigate(c.url));
      })
  );
});

self.addEventListener('fetch', e => {
  const url = e.request.url;
  if (SKIP_CACHE.some(h => url.includes(h))) return;

  // index.html 用 network-first，確保設定更新能即時生效
  if (url.endsWith('/') || url.includes('index.html')) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});
