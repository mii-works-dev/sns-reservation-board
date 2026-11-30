/* 新規登録・編集・複製の画面 と 投稿文の一括取り込み画面 */
(function (App) {
  'use strict';

  const U = App.util;
  const esc = U.esc;

  /* ================= 新規登録・編集・複製 ================= */
  /*
   * opt = { mode: 'new'|'edit'|'duplicate'|'resume', date?, id? }
   * 新規・複製：「登録する」まで投稿にはせず、下書きとして自動保存（アプリを閉じても残る）
   * 編集：変更をその場で自動保存
   */
  App.openPostForm = function (opt) {
    const store = App.store;
    let mode = opt.mode === 'edit' ? 'edit' : 'new';
    let work; // 画面上の内容（投稿の形）
    let heading;

    if (opt.mode === 'edit') {
      const p = store.get(opt.id);
      if (!p) return;
      work = U.clone(p);
      heading = '投稿を編集';
    } else if (opt.mode === 'resume') {
      const d = store.draft.get();
      if (!d || !d.post) return;
      work = d.post;
      heading = d.heading || '新規投稿';
    } else {
      // 作成途中の下書きがあれば、続きを書くか確認
      const d = store.draft.get();
      if (d && d.post && !confirm('作成途中の下書きがあります。\n下書きを破棄して、新しく始めますか？\n（キャンセルすると下書きの続きを開きます）')) {
        return App.openPostForm({ mode: 'resume' });
      }
      store.draft.clear();
      if (opt.mode === 'duplicate') {
        const src = store.get(opt.id);
        if (!src) return;
        work = U.clone(src);
        work.id = '';
        delete work.createdAt;
        delete work.updatedAt;
        delete work.legacy;
        work.claudeRequestedAt = '';
        // 新しい投稿なので進捗は「未作成」から（投稿文・担当は引き継ぐ）
        work.targets.forEach((t) => { t.status = 'todo'; t.requestedAt = ''; });
        heading = '投稿を複製';
      } else {
        work = { id: '', date: opt.date || U.todayKey(), time: '19:00', title: '', category: '', hasArticle: false, articleDone: false, articleBody: '', keepBodyAsIs: true, notes: '', targets: [] };
        heading = '新規投稿';
      }
    }

    let formEl;
    // タイトルの自動入力：タイトルが空の間は、記事本文の先頭の行を入れる。手で直したら以後は上書きしない
    let titleAuto = !String(work.title || '').trim();
    work.articleBody = String(work.articleBody || '');
    let statusEl;
    const setStatus = (text, kind) => { if (statusEl) { statusEl.textContent = text; statusEl.className = 'autosave-status' + (kind ? ' is-' + kind : ''); } };

    const validate = () => {
      if (!work.date) return '投稿日を入力してください';
      if (!work.title.trim()) return 'タイトルを入力してください';
      if (!work.targets.length) return '投稿先を1つ以上選んでください';
      return '';
    };

    // 画面の内容を work に読み込む（投稿先の追加・削除も）
    const readForm = () => {
      const f = formEl;
      work.date = f.date.value;
      work.time = f.time.value;
      work.category = f.category.value;
      work.title = f.title.value;
      work.hasArticle = App.h.articleValue(f.hasArticle.value);
      work.articleBody = f.articleBody.value;
      const picked = [...f.querySelectorAll('input[name="dest"]:checked')].map((x) => x.value);
      const keep = work.targets.filter((t) => picked.includes(t.destId));
      picked.forEach((id) => {
        if (!keep.some((t) => t.destId === id)) keep.push({ destId: id, assignee: '', status: 'todo', body: '', hashtags: '', mediaMemo: '', requestedAt: '' });
      });
      // 設定の並び順にそろえる
      const order = App.settings().destinations.map((d) => d.id);
      keep.sort((a, b) => order.indexOf(a.destId) - order.indexOf(b.destId));
      work.targets = keep;
    };

    const persist = () => {
      if (mode === 'new') {
        store.draft.set({ heading, post: work, savedAt: new Date().toISOString() });
        setStatus('下書きを自動保存しました（' + U.nowLabel() + '）', 'ok');
        App.refreshMain();
        return true;
      }
      const err = validate();
      if (err) { setStatus(err + '（この状態は保存されていません）', 'warn'); return false; }
      store.upsert(work);
      setStatus('自動保存しました（' + U.nowLabel() + '）', 'ok');
      App.refreshMain();
      return true;
    };
    const debounced = U.debounce(persist, 800);

    App.ui.push({
      title: heading,
      backLabel: 'カレンダー',
      flush: () => debounced.flush(),
      beforeLeave() {
        debounced.cancel();
        if (mode === 'done') return true; // 登録・破棄の直後
        if (formEl) readForm();
        if (mode === 'new') {
          const empty = !work.title.trim() && !work.targets.length;
          if (empty && heading === '新規投稿') { store.draft.clear(); App.refreshMain(); return true; }
          persist();
          App.ui.toast('下書きを保存しました。上の「続きを書く」から再開できます');
          return true;
        }
        if (!persist()) return confirm(validate() + '\nこのまま戻ると、この変更は保存されません。戻りますか？');
        return true;
      },
      render(body) {
        const s = App.settings();
        const picked = work.targets.map((t) => t.destId);
        const dests = s.destinations.filter((d) => d.active || picked.includes(d.id));
        body.innerHTML =
          '<form class="form" onsubmit="return false">' +
            '<div class="field-row">' +
              '<label class="field"><span>投稿日</span><input type="date" name="date" value="' + esc(work.date) + '" required></label>' +
              '<label class="field"><span>時刻</span><input type="time" name="time" value="' + esc(work.time) + '"></label>' +
            '</div>' +
            '<label class="field"><span>カテゴリ</span><select name="category"><option value="">未設定</option>' +
              s.categories.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === work.category ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') +
              (work.category && !App.category(work.category) ? '<option value="' + esc(work.category) + '" selected>' + esc(work.category) + '</option>' : '') +
            '</select></label>' +
            '<label class="field"><span>タイトル <small class="auto-hint title-hint" hidden>記事本文の1行目から自動入力（直せます）</small></span><input type="text" name="title" value="' + esc(work.title) + '" autocomplete="off"></label>' +
            '<label class="field"><span>記事</span>' + App.h.articleSelect('hasArticle', work.hasArticle) + '</label>' +
            // 記事本文：SNSの投稿文とは別。記事なしの単発投稿では入力不要
            '<label class="field article-field"' + (work.hasArticle === false && !work.articleBody && opt.mode !== 'new' ? ' hidden' : '') + '>' +
              '<span>記事本文 <small class="muted">（任意・記事ありの投稿だけ）</small> <small class="article-count"></small></span>' +
              '<textarea name="articleBody" rows="8" placeholder="記事を丸ごと貼り付けできます。先頭の行がタイトルに入ります">' + esc(work.articleBody) + '</textarea>' +
              '<small class="muted article-note" hidden>記事本文が入力されたので「記事あり」にしました</small>' +
            '</label>' +
            '<fieldset class="field"><legend>投稿先（複数選択）</legend>' +
              (s.sets.length ? '<div class="chips">' + s.sets.map((x) => '<button type="button" class="chip" data-set="' + esc(x.id) + '">' + esc(x.name) + '</button>').join('') + '</div>' : '') +
              '<div class="dest-grid">' + dests.map((d) =>
                '<label class="check dest-item"><input type="checkbox" name="dest" value="' + esc(d.id) + '"' + (picked.includes(d.id) ? ' checked' : '') + '> ' + esc(App.destLabel(d)) +
                ' <span class="muted small">' + esc((App.agent(d.defaultAssignee) || { name: '担当未設定' }).name) + '</span></label>').join('') +
              '</div>' +
            '</fieldset>' +
            '<p class="form-error" role="alert"></p>' +
            '<p class="autosave-status">' + (mode === 'new' ? '入力内容は下書きとして自動で保存されます' : '変更は自動で保存されます') + '</p>' +
            '<div class="dp-actions">' +
              (mode === 'new'
                ? '<button type="button" class="btn btn-quiet" data-act="discard">下書きを破棄</button><button type="button" class="btn btn-primary" data-act="create">登録する</button>'
                : '<button type="button" class="btn btn-primary" data-act="done">保存して戻る</button>') +
            '</div>' +
          '</form>';
        formEl = body.querySelector('form');
        statusEl = body.querySelector('.autosave-status');
        const f = formEl;

        f.addEventListener('input', (e) => {
          if (e.target.name === 'title') {
            titleAuto = !e.target.value.trim();
            showTitleHint();
            readForm();
            debounced();
          } else if (e.target.name === 'articleBody') {
            const v = e.target.value;
            if (titleAuto) f.title.value = U.titleFromArticle(v);
            // 記事本文を入れたら「記事あり」に（記事なしのままだと公開依頼などの対象にならないため）
            if (v.trim() && f.hasArticle.value === 'no') {
              f.hasArticle.value = 'yes';
              f.querySelector('.article-note').hidden = false;
            }
            showTitleHint();
            showCount();
            readForm();
            debounced();
          }
        });
        f.addEventListener('change', (e) => {
          const t = e.target;
          if (t.name === 'dest' && !t.checked && mode === 'edit') {
            const cur = work.targets.find((x) => x.destId === t.value);
            if (cur && (cur.body || cur.status !== 'todo') && !confirm(App.targetLabel(cur) + 'を投稿先から外しますか？\nこの投稿先の投稿文と進捗も消えます。')) {
              t.checked = true;
              return;
            }
          }
          readForm();
          debounced.cancel();
          persist();
        });
        f.addEventListener('click', (e) => {
          const setBtn = e.target.closest('[data-set]');
          if (setBtn) {
            // 投稿セット：セットの投稿先にチェックを付ける（ほかのチェックはそのまま）
            const set = U.byId(App.settings().sets, setBtn.dataset.set);
            (set ? set.destinationIds : []).forEach((id) => {
              const cb = f.querySelector('input[name="dest"][value="' + CSS.escape(id) + '"]');
              if (cb) cb.checked = true;
            });
            readForm();
            persist();
            return;
          }
          const b = e.target.closest('[data-act]');
          if (!b) return;
          readForm();
          debounced.cancel();
          if (b.dataset.act === 'create') {
            const err = validate();
            if (err) { f.querySelector('.form-error').textContent = err; return; }
            const created = store.upsert(work);
            store.draft.clear();
            mode = 'done';
            App.ui.back();
            App.ui.toast('登録しました（未作成）', 'ok');
            App.refreshMain();
            App.selectMonth(created.date);
          } else if (b.dataset.act === 'discard') {
            if (!confirm('この下書きを破棄しますか？')) return;
            store.draft.clear();
            mode = 'done';
            App.ui.back();
          } else if (b.dataset.act === 'done') {
            if (persist()) App.ui.back();
            else f.querySelector('.form-error').textContent = validate();
          }
        });
        function showTitleHint() { f.querySelector('.title-hint').hidden = !(titleAuto && f.title.value); }
        function showCount() { f.querySelector('.article-count').textContent = f.articleBody.value ? f.articleBody.value.length + '文字' : ''; }
        showTitleHint();
        showCount();
        // 「記事なし」を選んでも記事本文は消さない（欄だけ隠す。本文が入っているときは表示したまま）
        f.hasArticle.addEventListener('change', () => {
          f.querySelector('.article-field').hidden = f.hasArticle.value === 'no' && !f.articleBody.value && mode !== 'new';
        });
        if (opt.mode === 'new') f.title.focus();
      },
    });
  };

  /* ================= 投稿文の一括取り込み ================= */
  App.openImport = function (postId) {
    let rows = null; // 読み取り結果

    App.ui.push({
      title: '投稿文を一括取り込み',
      backLabel: '日付に戻る',
      render(body) {
        const p = App.store.get(postId);
        if (!p) { body.innerHTML = '<p class="empty">投稿が見つかりません</p>'; return; }
        const cands = p.targets.map((t) => App.destination(t.destId)).filter(Boolean);
        const example = p.targets.slice(0, 2).map((t) => '【' + App.targetLabel(t) + '】\n（ここに投稿文）\n#ハッシュタグ').join('\n\n');
        body.innerHTML =
          '<p class="muted small">' + esc(p.title || '（無題）') + '：' + p.targets.map((t) => esc(App.targetLabel(t))).join('／') + '</p>' +
          '<details class="help"><summary>貼り付ける文章の形</summary>' +
            '<p class="small">投稿先ごとに【 】の見出しを付けてください（「## Bluesky」「■ Instagram 猫垢」なども可）。見出しの名前で振り分けます。</p>' +
            '<pre class="small">' + esc(example || '【Bluesky】\n本文') + '</pre>' +
            '<p class="small">JSONファイルの場合：<code>{"targets":[{"to":"Instagram 猫垢","body":"本文","hashtags":"#猫"}]}</code> または <code>{"Bluesky":"本文"}</code></p>' +
          '</details>' +
          '<label class="field"><span>蓮などがまとめて作った文章を貼り付け</span><textarea name="src" rows="8" placeholder="【Bluesky】&#10;本文…"></textarea></label>' +
          '<div class="dp-actions">' +
            '<label class="btn file-btn">JSONファイルを選ぶ<input type="file" class="visually-hidden" name="file"></label>' +
            '<button type="button" class="btn btn-primary" data-act="parse">読み取る</button>' +
          '</div>' +
          '<div class="import-result"></div>';
        const resultEl = body.querySelector('.import-result');

        const showRows = () => {
          if (!rows) { resultEl.innerHTML = ''; return; }
          if (!rows.length) { resultEl.innerHTML = '<p class="form-error">見出しが見つかりませんでした。【Bluesky】のような見出しを付けてください。</p>'; return; }
          const used = {};
          rows.forEach((r) => { if (r.destId) used[r.destId] = (used[r.destId] || 0) + 1; });
          resultEl.innerHTML =
            '<h3 class="sub">取り込む内容の確認</h3>' +
            '<ul class="import-list">' + rows.map((r, i) => {
              const cur = r.destId ? p.targets.find((t) => t.destId === r.destId) : null;
              const overwrite = cur && cur.body.trim() && cur.body.trim() !== r.body.trim();
              return '<li class="import-row">' +
                '<div class="ir-head"><span class="muted small">見出し「' + esc(r.heading) + '」→</span>' +
                  '<select data-row="' + i + '"><option value="">取り込まない</option>' +
                    cands.map((d) => '<option value="' + esc(d.id) + '"' + (d.id === r.destId ? ' selected' : '') + '>' + esc(App.destLabel(d)) + '</option>').join('') +
                  '</select></div>' +
                (!r.matched ? '<p class="warn small">見出しから投稿先を判断できませんでした。必要なら選んでください。</p>' : '') +
                (r.destId && used[r.destId] > 1 ? '<p class="warn small">同じ投稿先が複数あります。下にあるものが使われます。</p>' : '') +
                (overwrite ? '<p class="warn small">今の投稿文を上書きします</p>' : '') +
                '<pre class="ir-body">' + esc(r.body.length > 140 ? r.body.slice(0, 140) + '…' : r.body) + '</pre>' +
                '<p class="muted small">' + r.body.length + '文字' + (r.hashtags ? '・' + esc(r.hashtags) : '') + '</p>' +
              '</li>';
            }).join('') + '</ul>' +
            '<label class="check"><input type="checkbox" name="markDrafted" checked> 取り込んだ投稿先を「作成済み」にする（未作成のものだけ）</label>' +
            '<div class="dp-actions"><button type="button" class="btn btn-primary" data-act="apply">反映する</button></div>';
        };

        const parse = (text, isJson) => {
          try {
            const res = isJson ? App.text.parseImportJson(text, cands) : App.text.parseHeadingText(text, cands);
            rows = res.map((r) => ({ heading: r.heading, destId: r.dest ? r.dest.id : '', matched: !!r.dest, body: r.body, hashtags: r.hashtags, mediaMemo: r.mediaMemo }));
          } catch (e) {
            rows = null;
            resultEl.innerHTML = '<p class="form-error">読み取れませんでした（' + esc(isJson ? 'JSONの形式が違います' : e.message) + '）</p>';
            return;
          }
          showRows();
        };

        body.querySelector('[data-act="parse"]').addEventListener('click', () => {
          const text = body.querySelector('textarea[name="src"]').value;
          parse(text, /^\s*[{[]/.test(text));
        });
        body.querySelector('input[name="file"]').addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const r = new FileReader();
          r.onload = () => parse(String(r.result), true);
          r.readAsText(file);
          e.target.value = '';
        });
        resultEl.addEventListener('change', (e) => {
          if (e.target.dataset.row != null) {
            rows[Number(e.target.dataset.row)].destId = e.target.value;
            showRows();
          }
        });
        resultEl.addEventListener('click', (e) => {
          if (!e.target.closest('[data-act="apply"]')) return;
          const post = App.store.get(postId);
          const use = {};
          rows.forEach((r) => { if (r.destId) use[r.destId] = r; });
          const ids = Object.keys(use);
          if (!ids.length) { App.ui.toast('取り込む投稿先がありません'); return; }
          const over = ids.filter((id) => {
            const t = post.targets.find((x) => x.destId === id);
            return t && t.body.trim() && t.body.trim() !== use[id].body.trim();
          });
          if (over.length && !confirm('次の投稿先の今の投稿文を上書きします。\n' + over.map((id) => '・' + App.targetLabel({ destId: id })).join('\n') + '\nよろしいですか？')) return;
          const markDrafted = resultEl.querySelector('input[name="markDrafted"]').checked;
          const targets = post.targets.map((t) => {
            const r = use[t.destId];
            if (!r) return t;
            const next = Object.assign({}, t, { body: r.body, hashtags: r.hashtags || U.extractHashtags(r.body).join(' ') });
            if (r.mediaMemo !== undefined) next.mediaMemo = r.mediaMemo;
            if (markDrafted && t.status === 'todo' && r.body.trim()) next.status = 'drafted';
            return next;
          });
          App.store.upsert(Object.assign({}, post, { targets }));
          App.refreshMain();
          App.ui.back();
          App.ui.toast(ids.length + '件の投稿先に取り込みました', 'ok');
        });
      },
    });
  };
})(window.SNSBoard = window.SNSBoard || {});
