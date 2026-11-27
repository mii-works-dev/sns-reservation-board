/* PWA：Service Worker の登録 */
(function () {
  'use strict';

  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  window.addEventListener('load', function () {
    // 相対パス：このページと同じ階層の sw.js（サブディレクトリでもそのまま動く）
    navigator.serviceWorker.register('sw.js').catch(function (e) {
      console.warn('Service Worker を登録できませんでした', e);
    });

    // ブラウザにデータを消されにくくする（対応ブラウザのみ・失敗しても動作に影響なし）
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(function () {});
    }
  });
})();
