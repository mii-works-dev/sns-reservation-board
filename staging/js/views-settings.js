/*
 * 設定（カレンダー右上の歯車から）
 *  ・SNS・アカウント（投稿先）の追加・編集と既定の担当
 *  ・投稿セット ・カテゴリ ・バックアップ／復元
 *  ・確認用だけ：本番のデータをコピーして試す（本番は読むだけで変更しない）
 */
(function (App) {
  'use strict';

  const U = App.util;
  const esc = U.esc;

  const usedDest = (id) => App.store.all().some((p) => p.targets.some((t) => t.destId === id));
  const usedCat = (id) => App.store.all().some((p) => p.category === id);

  App.openSettings = function () {
    App.ui.push({
      title: '設定',
      backLabel: 'カレンダー',
      render(body) {
        const s = App.settings();
        const snsOptions = (cur) => App.SNS_TYPES.map((t) => '<option value="' + t.id + '"' + (t.id === cur ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('');
        body.innerHTML =
          '<section class="set-sec"><h3>SNS・アカウント（投稿先）</h3>' +
            '<p class="muted small">投稿先は「SNS＋アカウント」で区別します。既定の担当は投稿先ごとに設定でき、投稿ごとに変更もできます。別名は一括取り込みの見出しの判定に使います（カンマ区切り）。</p>' +
            s.destinations.map((d) =>
              '<div class="set-card" data-dest="' + esc(d.id) + '">' +
                '<div class="set-card-head"><b>' + esc(App.destLabel(d)) + '</b>' + (d.active ? '' : ' <span class="muted small">（使わない）</span>') + '</div>' +
                '<div class="field-row">' +
                  '<label class="field"><span>SNS</span><select name="sns">' + snsOptions(d.sns) + '</select></label>' +
                  (d.sns === 'other' ? '<label class="field"><span>SNS名</span><input type="text" name="snsName" value="' + esc(d.snsName) + '"></label>' : '') +
                  '<label class="field"><span>アカウント</span><input type="text" name="account" value="' + esc(d.account) + '" placeholder="例：猫垢"></label>' +
                  '<label class="field"><span>既定の担当</span>' + App.h.assigneeSelect('defaultAssignee', d.defaultAssignee, '未設定') + '</label>' +
                '</div>' +
                '<div class="field-row">' +
                  '<label class="field field-grow"><span>別名</span><input type="text" name="aliases" value="' + esc(d.aliases) + '"></label>' +
                  '<label class="check"><input type="checkbox" name="active"' + (d.active ? ' checked' : '') + '> 使う</label>' +
                  (usedDest(d.id) ? '' : '<button type="button" class="btn btn-small btn-danger" data-del-dest="' + esc(d.id) + '">削除</button>') +
                '</div>' +
              '</div>').join('') +
            '<button type="button" class="btn" data-act="add-dest">＋ 投稿先を追加</button>' +
          '</section>' +

          '<section class="set-sec"><h3>投稿セット</h3>' +
            '<p class="muted small">新規登録のときに、よく使う投稿先をまとめて選べます。</p>' +
            s.sets.map((x) =>
              '<div class="set-card" data-set="' + esc(x.id) + '">' +
                '<div class="field-row"><label class="field field-grow"><span>セット名</span><input type="text" name="name" value="' + esc(x.name) + '"></label>' +
                '<button type="button" class="btn btn-small btn-danger" data-del-set="' + esc(x.id) + '">削除</button></div>' +
                '<div class="dest-grid">' + s.destinations.filter((d) => d.active || x.destinationIds.includes(d.id)).map((d) =>
                  '<label class="check dest-item"><input type="checkbox" name="setDest" value="' + esc(d.id) + '"' + (x.destinationIds.includes(d.id) ? ' checked' : '') + '> ' + esc(App.destLabel(d)) + '</label>').join('') +
                '</div>' +
              '</div>').join('') +
            '<button type="button" class="btn" data-act="add-set">＋ セットを追加</button>' +
          '</section>' +

          '<section class="set-sec"><h3>カテゴリ</h3>' +
            s.categories.map((c) =>
              '<div class="field-row" data-cat="' + esc(c.id) + '">' +
                '<label class="field field-grow"><span class="visually-hidden">カテゴリ名</span><input type="text" name="name" value="' + esc(c.name) + '"></label>' +
                (usedCat(c.id) || c.id === App.CLAUDE_REQUEST.category
                  ? '<span class="muted small">使用中</span>'
                  : '<button type="button" class="btn btn-small btn-danger" data-del-cat="' + esc(c.id) + '">削除</button>') +
              '</div>').join('') +
            '<button type="button" class="btn" data-act="add-cat">＋ カテゴリを追加</button>' +
          '</section>' +

          '<section class="set-sec"><h3>バックアップ</h3>' +
            '<p class="muted small">投稿と設定をJSONファイルに保存します。最終書き出し：' + esc(lastBackupLabel()) + '</p>' +
            '<div class="dp-actions">' +
              '<button type="button" class="btn btn-primary" data-act="export">バックアップを書き出す</button>' +
              '<label class="btn file-btn">バックアップから復元<input type="file" class="visually-hidden" name="restore"></label>' +
            '</div>' +
            '<p class="muted small">旧バージョン（今の本番）のバックアップも読み込めます。読み込む前に、変わる内容を確認できます。</p>' +
          '</section>' +

          (App.IS_STAGING
            ? '<section class="set-sec staging-sec"><h3>確認用：本番のデータで試す</h3>' +
              '<p class="muted small">このブラウザに保存されている本番のデータを、確認用にコピーします。本番のデータは読むだけで、変更しません。</p>' +
              '<button type="button" class="btn" data-act="from-prod">本番のデータをコピーして試す</button></section>'
            : '');
        bind(body);
      },
    });
  };

  function lastBackupLabel() {
    const iso = App.store.getLastBackupAt();
    if (!iso) return 'まだありません';
    const d = new Date(iso);
    return U.formatDateJa(U.dateKey(d)) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
  }

  function saveSettings(mut) {
    const s = U.clone(App.settings());
    mut(s);
    App.store.saveSettings(s);
    App.refreshMain();
  }

  function bind(body) {
    body.onchange = (e) => {
      const t = e.target;
      const destRow = t.closest('[data-dest]');
      const setRow = t.closest('[data-set]');
      const catRow = t.closest('[data-cat]');
      if (t.name === 'restore') return readRestoreFile(t);
      if (destRow) {
        saveSettings((s) => {
          const d = s.destinations.find((x) => x.id === destRow.dataset.dest);
          if (t.name === 'active') d.active = t.checked;
          else d[t.name] = t.value.trim();
        });
        App.ui.redrawTop();
      } else if (setRow) {
        saveSettings((s) => {
          const x = s.sets.find((y) => y.id === setRow.dataset.set);
          if (t.name === 'name') x.name = t.value.trim();
          else x.destinationIds = [...setRow.querySelectorAll('input[name="setDest"]:checked')].map((c) => c.value);
        });
      } else if (catRow) {
        if (!t.value.trim()) { App.ui.toast('カテゴリ名を入力してください'); App.ui.redrawTop(); return; }
        saveSettings((s) => { s.categories.find((c) => c.id === catRow.dataset.cat).name = t.value.trim(); });
      }
      App.ui.toast('設定を保存しました', 'ok');
    };
    body.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.delDest && confirm('この投稿先を削除しますか？')) {
        saveSettings((s) => {
          s.destinations = s.destinations.filter((d) => d.id !== b.dataset.delDest);
          s.sets.forEach((x) => { x.destinationIds = x.destinationIds.filter((id) => id !== b.dataset.delDest); });
        });
      } else if (b.dataset.delSet && confirm('このセットを削除しますか？（投稿には影響しません）')) {
        saveSettings((s) => { s.sets = s.sets.filter((x) => x.id !== b.dataset.delSet); });
      } else if (b.dataset.delCat && confirm('このカテゴリを削除しますか？')) {
        saveSettings((s) => { s.categories = s.categories.filter((c) => c.id !== b.dataset.delCat); });
      } else if (b.dataset.act === 'add-dest') {
        saveSettings((s) => { s.destinations.push({ id: U.uid('d_'), sns: 'instagram', account: '', defaultAssignee: '', aliases: '', active: true }); });
      } else if (b.dataset.act === 'add-set') {
        saveSettings((s) => { s.sets.push({ id: U.uid('s_'), name: '新しいセット', destinationIds: [] }); });
      } else if (b.dataset.act === 'add-cat') {
        saveSettings((s) => { s.categories.push({ id: U.uid('c_'), name: '新しいカテゴリ' }); });
      } else if (b.dataset.act === 'export') {
        await exportBackup();
      } else if (b.dataset.act === 'from-prod') {
        let res = null;
        try { res = App.migrate.readProduction(); } catch (err) { res = null; }
        if (!res) { App.ui.toast('このブラウザに本番のデータが見つかりませんでした', 'error'); return; }
        openRestorePreview(res, '本番のデータ（読み取りのみ）');
        return;
      } else {
        return;
      }
      App.ui.redrawTop();
    };
  }

  /* ---------- 書き出し ---------- */
  async function exportBackup() {
    const now = new Date();
    const name = (App.IS_STAGING ? 'sns-board-staging-backup-' : 'sns-board-backup-') +
      U.dateKey(now).replace(/-/g, '') + '-' + U.pad(now.getHours()) + U.pad(now.getMinutes()) + '.json';
    const json = App.migrate.exportJSON();
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && navigator.canShare) {
      try {
        const file = new File([json], name, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          App.store.setLastBackupAt(now.toISOString());
          App.ui.toast('バックアップを書き出しました', 'ok');
          return;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    App.store.setLastBackupAt(now.toISOString());
    App.ui.toast('バックアップを書き出しました（投稿' + App.store.all().length + '件）', 'ok');
  }

  /* ---------- 復元 ---------- */
  function readRestoreFile(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      let res;
      try { res = App.migrate.parseBackup(String(r.result)); } catch (e) {
        App.ui.toast('バックアップファイルを読み込めませんでした（形式が違います）', 'error');
        return;
      }
      openRestorePreview(res, '「' + file.name + '」');
    };
    r.readAsText(file);
  }

  // 復元前の確認画面：何が増える／上書きされる／変わるかを見せてから実行
  function openRestorePreview(res, sourceLabel) {
    App.ui.push({
      title: '復元の確認',
      backLabel: '設定に戻る',
      render(body) {
        const current = App.store.all();
        const curIds = new Set(current.map((p) => p.id));
        const over = res.posts.filter((p) => curIds.has(p.id));
        const add = res.posts.filter((p) => !curIds.has(p.id));
        const legacy = res.legacyDefaults ? App.migrate.applyLegacyDefaults(App.settings(), res.legacyDefaults) : null;
        const fmt = { v3: '新しい形式（v3）', v2: '旧形式（v2）', v1: '旧形式（v1）' }[res.format];
        const curTaskIds = new Set(App.store.tasks().map((t) => t.id));
        const taskOver = res.claudeTasks.filter((t) => curTaskIds.has(t.id)).length;
        const titles = (list) => list.slice(0, 8).map((p) => '<li>' + esc(U.formatDateShort(p.date)) + ' ' + esc(p.title || '（無題）') + '</li>').join('') + (list.length > 8 ? '<li>ほか' + (list.length - 8) + '件</li>' : '');
        body.innerHTML =
          '<p>' + esc(sourceLabel) + '：' + esc(fmt) + '、投稿 ' + res.posts.length + '件</p>' +
          (res.migratedCount
            ? '<p class="note small">旧形式の投稿 ' + res.migratedCount + '件を新しい形式に変換します。本文・ハッシュタグ・画像メモは各投稿先にコピーし、元の値も残します。' +
              'Instagram・Threadsは「猫垢」として引き継ぎます。記事を伴うかどうかは、記事作成済みなら「あり」、「シニアねこと、ゆっくり。」で記事未作成なら「未確認」、それ以外は「なし」にします（後から変更できます）。</p>'
            : '') +
          '<h3 class="sub">投稿</h3>' +
          '<p class="small">新しく追加：' + add.length + '件　／　今ある投稿と同じもの（上書き）：' + over.length + '件　／　今の投稿：' + current.length + '件</p>' +
          (over.length ? '<details class="help"><summary>上書きされる投稿</summary><ul class="small">' + titles(over) + '</ul></details>' : '') +
          (add.length ? '<details class="help"><summary>追加される投稿</summary><ul class="small">' + titles(add) + '</ul></details>' : '') +
          '<h3 class="sub">Claudeへの公開依頼（手動で登録したもの）</h3>' +
          '<p class="small">' + (res.claudeTasks.length
            ? res.claudeTasks.length + '件（うち今あるものと同じ ' + taskOver + '件は上書き）'
            : 'ファイルには含まれていません（今の ' + App.store.tasks().length + '件は' + '「すべて置き換える」でも残します）') + '</p>' +
          '<h3 class="sub">設定</h3>' +
          (res.settings
            ? '<p class="small">ファイルの設定（投稿先' + res.settings.destinations.length + '件・セット' + res.settings.sets.length + '件・カテゴリ' + res.settings.categories.length + '件）が含まれています。「追加して読み込む」では今の設定に無いものだけ追加し、「すべて置き換える」ではファイルの設定にします。</p>'
            : legacy
              ? '<p class="small">旧形式の「SNSごとの既定の担当」' + (legacy.changes.length ? 'を反映します：' + esc(legacy.changes.join('、')) : 'は今の設定と同じです') + '</p>'
              : '<p class="small">設定は含まれていないため、今の設定のまま残します。</p>') +
          '<div class="dp-actions">' +
            '<button type="button" class="btn btn-primary" data-mode="merge">追加して読み込む</button>' +
            '<button type="button" class="btn btn-danger" data-mode="replace">すべて置き換える</button>' +
          '</div>' +
          '<p class="muted small">「追加して読み込む」は今の投稿を残し、同じ投稿はファイルの内容で上書きします。</p>';

        body.onclick = (e) => {
          const b = e.target.closest('[data-mode]');
          if (!b) return;
          const replace = b.dataset.mode === 'replace';
          const warn = [];
          if (replace && current.length) warn.push('・今の投稿 ' + current.length + '件をすべて消して、' + res.posts.length + '件に置き換えます');
          if (!replace && over.length) warn.push('・今の投稿のうち ' + over.length + '件が上書きされます');
          if (res.claudeTasks.length && replace && App.store.tasks().length) warn.push('・Claudeへの公開依頼（手動）' + App.store.tasks().length + '件を、ファイルの' + res.claudeTasks.length + '件に置き換えます');
          if (res.claudeTasks.length && !replace && taskOver) warn.push('・Claudeへの公開依頼（手動）' + taskOver + '件が上書きされます');
          if (legacy && legacy.changes.length) warn.push('・既定の担当が変わります（' + legacy.changes.join('、') + '）');
          if (res.settings && replace) warn.push('・設定をファイルの内容に置き換えます');
          if (warn.length && !confirm(warn.join('\n') + '\n\nよろしいですか？\n心配な場合は、先に今のデータのバックアップを書き出してください。')) return;

          // 設定
          if (res.settings) {
            if (replace) App.store.saveSettings(res.settings);
            else {
              const s = U.clone(App.settings());
              ['destinations', 'sets', 'categories'].forEach((k) => {
                res.settings[k].forEach((x) => { if (!s[k].some((y) => y.id === x.id)) s[k].push(x); });
              });
              App.store.saveSettings(s);
            }
          } else if (legacy) {
            App.store.saveSettings(legacy.settings);
          }
          // 投稿
          if (replace) App.store.replaceAll(res.posts);
          else App.store.merge(res.posts);
          // 手動の Claude 依頼：ファイルにあるときだけ反映（古いバックアップでは今のものを残す）
          if (res.claudeTasks.length) {
            if (replace) App.store.replaceTasks(res.claudeTasks);
            else App.store.mergeTasks(res.claudeTasks);
          }
          App.refreshMain();
          App.ui.back();
          App.ui.toast((replace ? '置き換えました' : '読み込みました') + '（投稿' + res.posts.length + '件）', 'ok');
        };
      },
    });
  }
})(window.SNSBoard = window.SNSBoard || {});
