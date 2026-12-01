/*
 * 確認用（staging）の Service Worker
 * ・範囲は staging/ の中だけ（本番の Service Worker とは別に動く）
 * ・キャッシュ名は本番（sns-reservation-board-…）と重ならない名前にして、
 *   互いのキャッシュを消したり上書きしたりしないようにする
 * ・ネット優先（ブラウザのHTTPキャッシュも通さない）、失敗・遅いときはキャッシュ
 */
'use strict';

var CACHE_VERSION = 's4';
var CACHE_PREFIX = 'snsb-staging-';
var CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
var NETWORK_TIMEOUT_MS = 4000;

var APP_SHELL = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/config.js',
  'js/util.js',
  'js/store.js',
  'js/migrate.js',
  'js/text.js',
  'js/ui.js',
  'js/calendar.js',
  'js/views-day.js',
  'js/views-edit.js',
  'js/views-request.js',
  'js/views-settings.js',
  'js/views-claude.js',
  'js/app.js',
  'js/pwa.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];

function scoped(path) {
  return new URL(path, self.registration.scope).toString();
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL.map(function (p) { return new Request(scoped(p), { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys
        .filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function freshRequest(request) {
  if (request.mode === 'navigate') return new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' });
  return new Request(request, { cache: 'no-cache' });
}

function networkFirst(request, fallbackUrl) {
  return caches.open(CACHE_NAME).then(function (cache) {
    var fromNetwork = fetch(freshRequest(request)).then(function (res) {
      if (res && res.ok && res.type === 'basic') cache.put(request, res.clone());
      return res;
    });
    fromNetwork.catch(function () {});
    var timeout = new Promise(function (_, reject) { setTimeout(function () { reject(new Error('timeout')); }, NETWORK_TIMEOUT_MS); });
    return Promise.race([fromNetwork, timeout]).catch(function () {
      return cache.match(request, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (fallbackUrl) return cache.match(fallbackUrl).then(function (shell) { return shell || fromNetwork; });
        return fromNetwork;
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  if (!req.url.startsWith(self.registration.scope)) return;
  event.respondWith(req.mode === 'navigate' ? networkFirst(req, scoped('index.html')) : networkFirst(req));
});
