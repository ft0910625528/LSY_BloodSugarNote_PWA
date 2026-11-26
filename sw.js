const CACHE = 'bloodsugar-v4';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/firebase-config.js',
  './js/db.js',
  './js/app.js',
  './js/auth.js',
  './manifest.json'
];

/* Firebase/Google API URLs — 不快取，讓瀏覽器直接存取 */
const SKIP_CACHE = [
  'firestore.googleapis.com',
  'firebase.googleapis.com',
  'firebaseio.com',
  'gstatic.com',
  'googleapis.com',
  'identitytoolkit.googleapis.com',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = e.request.url;
  if (SKIP_CACHE.some(h => url.includes(h))) return; // 讓 Firebase 請求直通
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});
