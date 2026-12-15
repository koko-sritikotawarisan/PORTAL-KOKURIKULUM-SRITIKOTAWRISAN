/* Service worker SKW Co-Curriculum Dashboard (PWA).
 * - Halaman & aset aplikasi disimpan supaya aplikasi dibuka pantas dan boleh
 *   dipasang di telefon.
 * - Data Supabase (murid, markah, kehadiran) TIDAK disimpan dalam cache:
 *   ia sentiasa diambil terus dari pelayan, mengikut kebenaran pengguna.
 */
const VERSION = 'skw-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/logo.png', '/favicon.png', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, fon dll: terus ke rangkaian

  // Navigasi halaman: rangkaian dahulu (versi terkini), cache jika luar talian
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/'))),
    );
    return;
  }

  // Aset berversi (/assets/*-hash.js|css): cache dahulu
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  // Fail statik lain (ikon, logo): guna cache, kemas kini di latar
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});
