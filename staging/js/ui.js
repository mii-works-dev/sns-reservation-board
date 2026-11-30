/*
 * 画面の土台：下から開く画面（シート）を重ねて表示し、左上の「‹ 戻る」で1つ前に戻る
 *   カレンダー → 日付の詳細 → SNS個別 のように積み重なる
 * view = {
 *   title: string | () => string, backLabel: string,
 *   render(body, sheet),      // 中身を描く（戻ってきたときにも呼ばれる）
 *   beforeLeave?(): boolean,  // 戻る前（保存など）。false を返すと戻らない
 * }
 */
(function (App) {
  'use strict';

  const U = App.util;
  const stack = [];
  let root;
  let toastTimer;

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function draw(entry) {
    const v = entry.view;
    entry.sheet.querySelector('.sheet-title').textContent = typeof v.title === 'function' ? v.title() : v.title;
    v.render(entry.body, entry);
  }

  function showTop() {
    stack.forEach((e, i) => { e.layer.hidden = i !== stack.length - 1; });
    document.body.classList.toggle('has-sheet', stack.length > 0);
  }

  const ui = {
    init() {
      root = document.getElementById('sheet-root');
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && stack.length && !document.querySelector('dialog[open]')) ui.back();
      });
    },
    push(view) {
      const layer = el(
        '<div class="sheet-layer"><div class="sheet-backdrop"></div>' +
          '<section class="sheet" role="dialog" aria-modal="true">' +
          '<header class="sheet-head"><button type="button" class="back-btn">‹ ' + U.esc(view.backLabel || '戻る') + '</button>' +
          '<h2 class="sheet-title"></h2><span class="sheet-head-right"></span></header>' +
          '<div class="sheet-body"></div></section></div>'
      );
      const entry = { view, layer, sheet: layer.querySelector('.sheet'), body: layer.querySelector('.sheet-body') };
      entry.right = layer.querySelector('.sheet-head-right');
      layer.querySelector('.back-btn').addEventListener('click', () => ui.back());
      root.appendChild(layer);
      stack.push(entry);
      draw(entry);
      showTop();
      entry.sheet.scrollTop = 0;
      return entry;
    },
    // 左上の戻る：保存してから1つ前の画面へ
    back() {
      const top = stack[stack.length - 1];
      if (!top) return;
      if (top.view.beforeLeave && top.view.beforeLeave() === false) return;
      stack.pop();
      top.layer.remove();
      showTop();
      const next = stack[stack.length - 1];
      if (next) draw(next);
      App.refreshMain();
    },
    // いちばん上の画面を描き直す（データが変わったとき）
    redrawTop() {
      const top = stack[stack.length - 1];
      if (top) draw(top);
    },
    // 開いている画面を、上にあるものから順にすべて保存して閉じる
    closeAll() {
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.view.beforeLeave) top.view.beforeLeave();
        stack.pop();
        top.layer.remove();
      }
      showTop();
      App.refreshMain();
    },
    depth: () => stack.length,
    // アプリを閉じる・切り替えるとき：開いている画面の未保存の入力を保存
    flushAll() {
      stack.forEach((e) => e.view.flush && e.view.flush());
    },
    toast(msg, kind) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.className = 'toast is-shown' + (kind ? ' toast-' + kind : '');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { t.className = 'toast'; }, 2800);
    },
    el,
  };

  App.ui = ui;
})(window.SNSBoard = window.SNSBoard || {});
