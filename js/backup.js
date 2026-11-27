/* バックアップ（JSONファイルへの書き出し・読み込み） */
(function (App) {
  'use strict';

  var U = App.util;
  var dialog, fileInput, preview, lastLabel, pending = null, onChanged, notify;

  function stamp(d) {
    return d.getFullYear() + U.pad(d.getMonth() + 1) + U.pad(d.getDate()) + '-' + U.pad(d.getHours()) + U.pad(d.getMinutes());
  }

  function formatIso(iso) {
    if (!iso) return 'まだありません';
    var d = new Date(iso);
    if (isNaN(d)) return 'まだありません';
    return U.formatDateJa(U.dateKey(d)) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
  }

  function refreshLast() {
    lastLabel.textContent = '最終書き出し：' + formatIso(App.store.getLastBackupAt());
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  function markExported(now) {
    App.store.setLastBackupAt(now.toISOString());
    refreshLast();
    notify('バックアップを書き出しました（' + App.store.all().length + '件）', 'ok');
  }

  async function exportFile() {
    var now = new Date();
    var name = 'sns-board-backup-' + stamp(now) + '.json';
    var json = App.store.exportJSON();

    // iPhone / iPad では共有シート（「"ファイル"に保存」など）を使う
    if (isIOS() && typeof File === 'function' && navigator.canShare) {
      try {
        var file = new File([json], name, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          markExported(now);
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 共有シートを閉じただけ
        // それ以外はダウンロードで再試行
      }
    }
    download(new Blob([json], { type: 'application/json' }), name);
    markExported(now);
  }

  function aiName(id) {
    var a = App.agent(id);
    return a ? a.name : '未設定';
  }

  // [{sns, from, to}] → 「X：未設定→蓮、Bluesky：蓮→ルカ」
  function describeDiff(diff) {
    return diff.map(function (d) {
      return App.sns(d.sns).name + '：' + aiName(d.from) + '→' + aiName(d.to);
    }).join('、');
  }

  function countOverlap(posts) {
    return posts.filter(function (p) { return !!App.store.get(p.id); }).length;
  }

  function resetImport() {
    pending = null;
    fileInput.value = '';
    preview.hidden = true;
    preview.querySelector('.bk-preview-text').textContent = '';
  }

  function onFileSelected() {
    var file = fileInput.files && fileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        pending = App.store.parseBackup(String(reader.result));
      } catch (e) {
        resetImport();
        notify('バックアップファイルを読み込めませんでした（形式が違います）', 'error');
        return;
      }
      if (!pending.posts.length && !pending.defaultAiBySns) {
        resetImport();
        notify('このファイルには投稿も設定も入っていません', 'error');
        return;
      }
      var posts = pending.posts;
      var lines = [];
      if (posts.length) {
        var dates = posts.map(function (p) { return p.date; }).sort();
        var overlap = countOverlap(posts);
        lines.push(
          '「' + file.name + '」に ' + posts.length + '件の投稿があります' +
          '（' + U.formatDateJa(dates[0]) + '〜' + U.formatDateJa(dates[dates.length - 1]) + '）。' +
          '現在の投稿は ' + App.store.all().length + '件です。' +
          (overlap ? 'うち ' + overlap + '件は今ある投稿と同じもので、追加するとファイルの内容で上書きされます。' : '')
        );
      } else {
        lines.push('「' + file.name + '」に投稿は入っていません。現在の投稿は ' + App.store.all().length + '件です。');
      }
      if (pending.defaultAiBySns) {
        var diff = App.settings.diffDefaults(pending.defaultAiBySns);
        lines.push(
          'SNSごとの既定AI設定も含まれています。' +
          (diff.length
            ? '現在と違う設定が ' + diff.length + '件あり、復元すると上書きされます（' + describeDiff(diff) + '）。'
            : '現在の設定と同じです。')
        );
      } else {
        lines.push('SNSごとの既定AI設定は含まれていないため、現在の設定をそのまま残します。');
      }
      preview.querySelector('.bk-preview-text').textContent = lines.join('\n');
      preview.hidden = false;
      preview.scrollIntoView({ block: 'nearest' });
    };
    reader.onerror = function () {
      resetImport();
      notify('ファイルを開けませんでした', 'error');
    };
    reader.readAsText(file);
  }

  function applyImport(mode) {
    if (!pending) return;
    var posts = pending.posts;
    var aiMap = pending.defaultAiBySns;
    var current = App.store.all().length;

    // 上書き・削除になる内容をまとめて確認する
    var warnings = [];
    if (mode === 'replace' && current > 0) {
      warnings.push('・現在の投稿 ' + current + '件をすべて消して、バックアップの ' + posts.length + '件に置き換えます。');
    }
    var overlap = countOverlap(posts);
    if (mode === 'merge' && overlap > 0) {
      warnings.push('・今ある投稿のうち ' + overlap + '件が、バックアップの内容で上書きされます。');
    }
    var diff = aiMap ? App.settings.diffDefaults(aiMap) : [];
    if (diff.length) {
      warnings.push('・SNSごとの既定AI設定 ' + diff.length + '件が上書きされます（' + describeDiff(diff) + '）。');
    }
    if (warnings.length &&
        !confirm(warnings.join('\n') + '\n\nよろしいですか？\n\n心配な場合は、先に「バックアップを書き出す」で今のデータを保存してください。')) {
      return;
    }

    var ok = App.store.importPosts(posts, mode);
    if (aiMap) ok = App.settings.applyBackupDefaults(aiMap) && ok;
    resetImport();
    dialog.close();
    onChanged();
    if (ok) {
      notify(
        (mode === 'replace' ? '置き換えました' : '読み込みました') +
        '（投稿 ' + posts.length + '件' + (aiMap ? '・AI設定' : '') + '）',
        'ok'
      );
    } else {
      notify('このブラウザでは保存できませんでした。ページを閉じると内容が消えます', 'error');
    }
  }

  App.backup = {
    init: function (opts) {
      onChanged = opts.onChanged;
      notify = opts.notify;
      dialog = document.getElementById('backup-dialog');
      fileInput = document.getElementById('bk-file');
      preview = document.getElementById('bk-preview');
      lastLabel = document.getElementById('bk-last');

      document.getElementById('bk-export').addEventListener('click', exportFile);
      fileInput.addEventListener('change', onFileSelected);
      dialog.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-bk]');
        if (!btn) return;
        var act = btn.dataset.bk;
        if (act === 'merge' || act === 'replace') applyImport(act);
        else if (act === 'cancel-import') resetImport();
        else if (act === 'close') dialog.close();
      });
      dialog.addEventListener('close', resetImport);
    },
    open: function () {
      resetImport();
      refreshLast();
      dialog.showModal();
    },
  };
})(window.SNSBoard = window.SNSBoard || {});
