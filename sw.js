'use strict';
// Офлайн-работа: все файлы игры хранятся в телефоне (сетевая игра, конечно, требует интернета).
// Открывается сохранённая копия сразу, а свежая подкачивается в фоне, если есть интернет.
// publish-github.bat при каждой выкладке меняет VERSION - телефон заберёт новые файлы.
const VERSION = 'mynard-20261202220026';
const FILES = ['./', 'index.html', 'app.js', 'app.css', 'rules.js', 'strings.js', 'sound.js', 'online.js', 'ai-worker.js',
  'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']
  .concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `sounds/dice_roll_${i}.wav`));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // запросы к Firebase (сетевая игра) идут мимо кэша
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const key = url.pathname.endsWith('/') ? './' : e.request;
    const cached = await cache.match(key, { ignoreSearch: true });
    const fresh = fetch(e.request).then((res) => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
