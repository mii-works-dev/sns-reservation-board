/*
 * Service Worker（オフライン対応）
 *
 * - 方針：ネット優先・失敗したらキャッシュ（network-first）
 *   オンラインなら常に最新のファイルを使い（ブラウザのHTTPキャッシュも通さない）、
 *   取得したものをキャッシュに保存する。
 *   オフライン、または応答が遅いときはキャッシュから表示する。
 * - パスはすべてこのファイルの場所を基準にした相対指定。
 *   GitHub Pages の https://<user>.github.io/<repo>/ のようなサブディレクトリでも動く。
 * - アプリのファイルを追加・名前変更したら APP_SHELL を更新し、CACHE_VERSION を上げる。
 *
 * 投稿データ・設定は localStorage にあり、このキャッシュとは無関係（消えない）。
 */
'use strict';

var CACHE_VERSION = 'v7';
var CACHE_PREFIX = 'sns-reservation-board-';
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
  'js/formatters.js',
  'js/calendar.js',
  'js/cards.js',
  'js/form.js',
  'js/backup.js',
  'js/settings.js',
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
      return cache.addAll(
        APP_SHELL.map(function (p) {
          return new Request(scoped(p), { cache: 'reload' });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          // 同じドメインの別プロジェクトのキャッシュには触れない
          .filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/*
 * ブラウザのHTTPキャッシュを使わず、必ずサーバーに最新版を確認する（変更がなければ 304 で軽い）。
 * これをしないと、更新直後に「新しいファイルと古いファイルが混ざった状態」になることがある。
 */
function freshRequest(request) {
  if (request.mode === 'navigate') {
    // ページ本体の Request は init 付きで作り直せないので、URL から作る
    return new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' });
  }
  return new Request(request, { cache: 'no-cache' });
}

function networkFirst(request, fallbackUrl) {
  return caches.open(CACHE_NAME).then(function (cache) {
    var fromNetwork = fetch(freshRequest(request)).then(function (res) {
      if (res && res.ok && res.type === 'basic') cache.put(request, res.clone());
      return res;
    });
    fromNetwork.catch(function () { /* 下で処理 */ });

    var timeout = new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error('timeout')); }, NETWORK_TIMEOUT_MS);
    });

    return Promise.race([fromNetwork, timeout]).catch(function () {
      return cache.match(request, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (fallbackUrl) {
          return cache.match(fallbackUrl).then(function (shell) {
            return shell || fromNetwork;
          });
        }
        return fromNetwork; // キャッシュに無ければネットの結果を待つ
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!req.url.startsWith(self.registration.scope)) return;

  if (req.mode === 'navigate') {
    // ページ本体：オフラインでも index.html を表示
    event.respondWith(networkFirst(req, scoped('index.html')));
  } else {
    event.respondWith(networkFirst(req));
  }
});
