/* Bibimbite app offline cache. Change VERSION whenever you upload new app files. */
const VERSION = 'bibimbite-2026-12-18h';
const CORE = ['./', 'index.html', 'content.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const FB = '10.12.2'; // keep in step with FB_VERSION in index.html
const LIBS = ['firebase-app-compat.js', 'firebase-auth-compat.js'].map(f => `https://cdn.jsdelivr.net/npm/firebase@${FB}/${f}`);
const CACHEABLE_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => {
    // The sign-in library is cached too, so a signed-in person can open the app offline. Best effort: never blocks install.
    LIBS.forEach(u => c.add(new Request(u, { mode: 'cors' })).catch(() => {}));
    return c.addAll(CORE);
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  // Sign-in and sync traffic (Google / Firebase APIs) is never cached.
  if (!same && !CACHEABLE_HOSTS.includes(url.hostname)) return;
  const fresh = same && (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html') || url.pathname.endsWith('content.json'));
  if (fresh) {
    // Pages and lessons: newest from the network, cached copy when offline.
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
    return;
  }
  // Icons, fonts and the Firebase library: cached copy first, refreshed in the background.
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
