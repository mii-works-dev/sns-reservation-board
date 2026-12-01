/*
 * Claude への記事公開依頼（手動）
 *  ・「＋ 新規」→「Claudeへの公開依頼」から、カレンダーの好きな日に登録する
 *  ・依頼日・タイトル・依頼内容（任意）。対象の記事を選ぶと、その記事の木曜の自動表示は出なくなる（重複防止）
 *  ・SNSの投稿先や投稿文は持たない
 */
(function (App) {
  'use strict';

  const U = App.util;
  const esc = U.esc;

  // 依頼文
  App.text.claudeTaskText = function (task) {
    const p = task.postId ? App.store.get(task.postId) : null;
    const lines = ['【記事公開のお願い】', '次の記事の公開をお願いします。', '', '記事タイトル：' + (task.title.trim() || (p && p.title) || 'なし')];
    if (p) {
      lines.push('カテゴリ：' + App.categoryName(p.category));
      lines.push('公開予定日：' + U.formatDateTimeJa(p.date, p.time));
    }
    if (task.note.trim()) lines.push('依頼内容：', task.note.trim());
    lines.push('', 'よろしくお願いします。');
    return lines.join('\n');
  };

  // 対象にできる記事（記事ありの投稿。近い日付から）
  const articlePosts = () => App.store.all().filter((p) => p.hasArticle === true);

  /* ---------- 「＋ 新規」の選択 ---------- */
  App.openNewChooser = function (date) {
    App.ui.push({
      title: '新規登録',
      backLabel: '戻る',
      render(body) {
        body.innerHTML =
          '<div class="chooser">' +
            '<button type="button" class="chooser-btn" data-kind="post"><b>SNS投稿・記事</b><span class="muted small">投稿日・カテゴリ・タイトル・投稿先（記事本文も入れられます）</span></button>' +
            '<button type="button" class="chooser-btn chooser-claude" data-kind="claude" style="--ev-bg:' + App.CLAUDE_COLOR + '"><b>Claudeへの公開依頼</b><span class="small">依頼日・タイトル・依頼内容だけ（SNSの投稿先は不要）</span></button>' +
          '</div>';
        body.onclick = (e) => {
          const b = e.target.closest('[data-kind]');
          if (!b) return;
          App.ui.back(); // 選択画面を閉じてから開く
          if (b.dataset.kind === 'post') App.openPostForm({ mode: 'new', date });
          else App.openClaudeTask({ mode: 'new', date });
        };
      },
    });
  };

  /* ---------- 登録・編集 ---------- */
  // opt = { mode: 'new'|'edit'|'resume', date?, id? }
  App.openClaudeTask = function (opt) {
    const store = App.store;
    let mode = opt.mode === 'edit' ? 'edit' : 'new';
    let work;
    if (opt.mode === 'edit') {
      const t = store.getTask(opt.id);
      if (!t) return;
      work = U.clone(t);
    } else if (opt.mode === 'resume') {
      const d = store.claudeDraft.get();
      if (!d || !d.task) return;
      work = d.task;
    } else {
      const d = store.claudeDraft.get();
      if (d && d.task && !confirm('作成途中のClaudeへの公開依頼（下書き）があります。\n下書きを破棄して、新しく始めますか？\n（キャンセルすると下書きの続きを開きます）')) {
        return App.openClaudeTask({ mode: 'resume' });
      }
      store.claudeDraft.clear();
      work = { id: '', date: opt.date || U.todayKey(), title: '', note: '', postId: '', requestedAt: '' };
      // 記事の詳細から開いたとき：対象の記事とタイトルを引き継ぐ（選び直し不要）
      const src = opt.fromPost ? store.get(opt.fromPost) : null;
      if (src) {
        work.postId = src.id;
        work.title = src.title;
      }
    }
    // タイトルが空、または対象の記事のタイトルのままなら、記事を変えたときにタイトルも追従させる
    const linked = work.postId ? store.get(work.postId) : null;
    let titleAuto = !work.title.trim() || (!!linked && linked.title === work.title);
    let formEl;
    let statusEl;
    const setStatus = (text, kind) => { if (statusEl) { statusEl.textContent = text; statusEl.className = 'autosave-status' + (kind ? ' is-' + kind : ''); } };
    const validate = () => (!work.date ? '依頼日を入力してください' : !work.title.trim() ? 'タイトルを入力してください' : '');

    const readForm = () => {
      const f = formEl;
      work.date = f.date.value;
      work.postId = f.postId.value;
      work.title = f.title.value;
      work.note = f.note.value;
      if (f.requested) work.requestedAt = f.requested.checked ? work.requestedAt || new Date().toISOString() : '';
    };
    const persist = () => {
      if (mode === 'new') {
        store.claudeDraft.set({ task: work, savedAt: new Date().toISOString() });
        setStatus('下書きを自動保存しました（' + U.nowLabel() + '）', 'ok');
        return true;
      }
      const err = validate();
      if (err) { setStatus(err + '（この状態は保存されていません）', 'warn'); return false; }
      work = store.upsertTask(work);
      setStatus('自動保存しました（' + U.nowLabel() + '）', 'ok');
      App.refreshMain();
      return true;
    };
    const debounced = U.debounce(persist, 800);

    // 同じ記事・同じタイトルの公開依頼がすでにあるか（自分以外）
    const duplicateOf = () => {
      const t = U.norm(work.title);
      return store.tasks().find((x) => x.id !== work.id && ((work.postId && x.postId === work.postId) || (!work.postId && !x.postId && t && U.norm(x.title) === t))) || null;
    };

    App.ui.push({
      title: mode === 'new' ? 'Claudeへの公開依頼（新規）' : 'Claudeへの公開依頼',
      backLabel: opt.backLabel || 'カレンダー',
      flush: () => debounced.flush(),
      beforeLeave() {
        debounced.cancel();
        if (mode === 'done') return true;
        if (formEl) readForm();
        if (mode === 'new') {
          if (!work.title.trim() && !work.note.trim() && !work.postId) { store.claudeDraft.clear(); App.refreshMain(); return true; }
          persist();
          App.refreshMain();
          App.ui.toast('下書きを保存しました。上の「続きを書く」から再開できます');
          return true;
        }
        if (!persist()) return confirm(validate() + '\nこのまま戻ると、この変更は保存されません。戻りますか？');
        return true;
      },
      render(body) {
        const arts = articlePosts();
        if (work.postId && !arts.some((p) => p.id === work.postId)) {
          const p = store.get(work.postId);
          if (p) arts.push(p);
        }
        body.innerHTML =
          '<form class="form" onsubmit="return false">' +
            '<label class="field"><span>依頼日（カレンダーに表示する日）</span><input type="date" name="date" value="' + esc(work.date) + '"></label>' +
            '<label class="field"><span>対象の記事（任意）</span><select name="postId"><option value="">指定しない</option>' +
              arts.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === work.postId ? ' selected' : '') + '>' +
                esc(U.formatDateShort(p.date) + ' ' + (p.title || '（無題）')) + (p.articleDone ? ' ✓' : '') + '</option>').join('') +
            '</select><small class="muted link-note"' + (work.postId ? '' : ' hidden') + '>この記事の木曜の自動表示は出なくなります（重複しないように、この依頼に置き換わります）</small></label>' +
            '<label class="field"><span>タイトル <small class="auto-hint title-hint" hidden>対象の記事から自動入力（直せます）</small></span><input type="text" name="title" value="' + esc(work.title) + '" autocomplete="off"></label>' +
            '<label class="field"><span>依頼内容（任意）</span><textarea name="note" rows="5" placeholder="例：公開時間、差し替えてほしい点など">' + esc(work.note) + '</textarea></label>' +
            (mode === 'edit'
              ? '<label class="check"><input type="checkbox" name="requested"' + (work.requestedAt ? ' checked' : '') + '> 依頼済み（カレンダーから消えます）</label>'
              : '') +
            '<p class="form-error" role="alert"></p>' +
            '<p class="autosave-status">' + (mode === 'new' ? '入力内容は下書きとして自動で保存されます' : '変更は自動で保存されます') + '</p>' +
            '<div class="dp-actions">' +
              '<button type="button" class="btn" data-act="copy">依頼文をコピー</button>' +
              (U.canShare() ? '<button type="button" class="btn" data-act="share">共有</button>' : '') +
              (work.postId && (store.get(work.postId) || {}).articleBody ? '<button type="button" class="btn" data-act="article-copy">記事本文をコピー</button>' : '') +
            '</div>' +
            '<div class="dp-actions">' +
              (mode === 'new'
                ? '<button type="button" class="btn btn-quiet" data-act="discard">下書きを破棄</button><button type="button" class="btn btn-primary" data-act="create">登録する</button>'
                : '<button type="button" class="btn btn-quiet btn-danger" data-act="delete">削除</button><button type="button" class="btn btn-primary" data-act="done">保存して戻る</button>') +
            '</div>' +
          '</form>';
        formEl = body.querySelector('form');
        statusEl = body.querySelector('.autosave-status');
        const f = formEl;
        const hint = () => { f.querySelector('.title-hint').hidden = !(titleAuto && f.title.value); };
        hint();

        f.addEventListener('input', (e) => {
          if (e.target.name === 'title') titleAuto = !e.target.value.trim();
          hint();
          if (e.target.name === 'title' || e.target.name === 'note') { readForm(); debounced(); }
        });
        f.addEventListener('change', (e) => {
          if (e.target.name === 'postId') {
            const p = store.get(e.target.value);
            if (p && titleAuto) f.title.value = p.title;
            f.querySelector('.link-note').hidden = !e.target.value;
            hint();
          }
          readForm();
          debounced.cancel();
          persist();
          if (e.target.name === 'postId' || e.target.name === 'requested') App.ui.redrawTop();
        });
        f.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-act]');
          if (!b) return;
          readForm();
          const act = b.dataset.act;
          if (act === 'copy' || act === 'share') {
            debounced.flush();
            const text = App.text.claudeTaskText(work);
            if (act === 'share') {
              const r = await U.shareText('記事公開のお願い', text);
              if (r === 'failed') App.ui.toast('共有できませんでした。コピーを使ってください', 'error');
            } else {
              App.ui.toast((await U.copyText(text)) ? '依頼文をコピーしました（依頼したら「依頼済み」にチェック）' : 'コピーできませんでした', 'ok');
            }
          } else if (act === 'article-copy') {
            App.ui.toast((await U.copyText(store.get(work.postId).articleBody)) ? '記事本文をコピーしました' : 'コピーできませんでした', 'ok');
          } else if (act === 'create') {
            const err = validate();
            if (err) { f.querySelector('.form-error').textContent = err; return; }
            const dup = duplicateOf();
            if (dup && !confirm('同じ記事の公開依頼が、すでに ' + U.formatDateShort(dup.date) + ' に登録されています。\nもう1件登録しますか？')) return;
            debounced.cancel();
            const created = store.upsertTask(work);
            store.claudeDraft.clear();
            mode = 'done';
            App.ui.back();
            App.selectMonth(created.date);
            App.ui.toast('Claudeへの公開依頼を登録しました', 'ok');
          } else if (act === 'discard') {
            if (!confirm('この下書きを破棄しますか？')) return;
            debounced.cancel();
            store.claudeDraft.clear();
            mode = 'done';
            App.ui.back();
          } else if (act === 'delete') {
            if (!confirm('この公開依頼「' + (work.title || '（無題）') + '」を削除しますか？\n元に戻せません。')) return;
            debounced.cancel();
            store.removeTask(work.id);
            mode = 'done';
            App.ui.back();
            App.ui.toast('削除しました');
          } else if (act === 'done') {
            debounced.cancel();
            if (persist()) App.ui.back();
            else f.querySelector('.form-error').textContent = validate();
          }
        });
        if (opt.mode === 'new') f.title.focus();
      },
    });
  };
})(window.SNSBoard = window.SNSBoard || {});
