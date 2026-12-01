/* 日付の詳細画面 と SNS（投稿先）個別画面 */
(function (App) {
  'use strict';

  const U = App.util;
  const esc = U.esc;

  /* ---------- 共通の部品 ---------- */
  App.h = {
    assigneeSelect(name, selected, defaultLabel) {
      return '<select name="' + name + '">' +
        '<option value="">' + esc(defaultLabel || '既定の担当') + '</option>' +
        App.ASSIGNEES.map((a) => '<option value="' + a.id + '"' + (a.id === selected ? ' selected' : '') + '>' + esc(a.name) + (App.isAi(a) ? '' : '（本人）') + '</option>').join('') +
        '</select>';
    },
    statusSelect(name, selected) {
      return '<select name="' + name + '" class="status-select st-' + selected + '">' +
        App.STATUS_LIST.map((s) => '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + esc(s.label) + '</option>').join('') +
        '</select>';
    },
    statusPill(id) {
      const s = App.status(id);
      return '<span class="pill" style="background:' + s.color + '">' + esc(s.label) + '</span>';
    },
    articleSelect(name, value) {
      const v = value === true ? 'yes' : value === false ? 'no' : 'unknown';
      return '<select name="' + name + '">' +
        '<option value="yes"' + (v === 'yes' ? ' selected' : '') + '>記事あり（記事を伴う投稿）</option>' +
        '<option value="no"' + (v === 'no' ? ' selected' : '') + '>記事なし（SNSのみ）</option>' +
        '<option value="unknown"' + (v === 'unknown' ? ' selected' : '') + '>未確認</option>' +
        '</select>';
    },
    articleValue: (v) => (v === 'yes' ? true : v === 'no' ? false : null),
    defaultAssigneeLabel(destId) {
      const d = App.destination(destId);
      const a = d && App.agent(d.defaultAssignee);
      return a ? '既定（' + a.name + '）' : '既定（未設定）';
    },
  };

  function saved(p) {
    if (!App.store.isOk()) App.ui.toast('このブラウザでは保存できませんでした', 'error');
    App.refreshMain();
    return p;
  }

  /* ---------- 日付の詳細 ---------- */
  function claudeBlock(date) {
    const list = App.claudeRequestsOn(date, { includeDone: true });
    const tasks = App.claudeTasksOn(date, { includeDone: true });
    if (!list.length && !tasks.length) return '';
    return '<section class="claude-box" style="--ev-bg:' + App.CLAUDE_COLOR + '">' +
      '<h3>' + esc(App.CLAUDE_REQUEST.label) + '</h3>' +
      list.map((p) =>
        '<div class="claude-row">' +
          '<div><div class="claude-title">' + esc(p.title || '（無題）') + ' ✓</div>' +
          '<div class="muted small">' + esc(U.formatDateTimeJa(p.date, p.time)) + ' 公開予定</div></div>' +
          '<div class="row-actions">' +
            '<button type="button" class="btn btn-small" data-act="claude-copy" data-id="' + esc(p.id) + '">公開依頼文をコピー</button>' +
            (p.articleBody ? '<button type="button" class="btn btn-small" data-act="article-copy" data-id="' + esc(p.id) + '">記事本文をコピー</button>' : '') +
            (U.canShare() ? '<button type="button" class="btn btn-small" data-act="claude-share" data-id="' + esc(p.id) + '">共有</button>' : '') +
            '<label class="check"><input type="checkbox" data-act="claude-done" data-id="' + esc(p.id) + '"' + (p.claudeRequestedAt ? ' checked' : '') + '> 依頼済み</label>' +
          '</div>' +
        '</div>'
      ).join('') +
      tasks.map((t) => {
        const ap = t.postId ? App.store.get(t.postId) : null;
        return '<div class="claude-row">' +
          '<div><div class="claude-title">' + esc(t.title || '（無題）') + ' <span class="muted small">（手動で登録）</span></div>' +
            (ap ? '<div class="muted small">対象の記事：' + esc(U.formatDateShort(ap.date) + ' ' + (ap.title || '')) + '</div>' : '') +
            (t.note ? '<div class="small">' + esc(t.note.length > 60 ? t.note.slice(0, 60) + '…' : t.note) + '</div>' : '') +
          '</div>' +
          '<div class="row-actions">' +
            '<button type="button" class="btn btn-small" data-act="task-open" data-task="' + esc(t.id) + '">詳細・編集</button>' +
            '<button type="button" class="btn btn-small" data-act="task-copy" data-task="' + esc(t.id) + '">依頼文をコピー</button>' +
            '<label class="check"><input type="checkbox" data-act="task-done" data-task="' + esc(t.id) + '"' + (t.requestedAt ? ' checked' : '') + '> 依頼済み</label>' +
          '</div>' +
        '</div>';
      }).join('') +
      '<p class="muted small">依頼済みにすると、カレンダーの紫の予定が消えます。記事の公開そのものはClaudeが行います（このアプリは自動で公開しません）。</p>' +
      '</section>';
  }

  /*
   * 記事の投稿から、Claudeへの公開依頼をそのまま登録・編集するボタン
   * まだ手動の依頼がなければ「＋ 登録」、あれば「編集」（同じ記事を二重に登録しない）
   */
  function claudeTaskButton(p) {
    if (p.hasArticle !== true) return '';
    const task = App.manualTaskFor(p);
    return '<div class="dp-claude">' +
      (task
        ? '<button type="button" class="btn btn-small btn-claude" style="--ev-bg:' + App.CLAUDE_COLOR + '" data-act="task-open" data-task="' + esc(task.id) + '">' +
            'Claudeへの公開依頼（' + esc(U.formatDateShort(task.date)) + (task.requestedAt ? '・依頼済み' : '') + '）を編集 ›</button>'
        : '<button type="button" class="btn btn-small btn-claude" style="--ev-bg:' + App.CLAUDE_COLOR + '" data-act="task-new" data-id="' + esc(p.id) + '">＋ Claudeへの公開依頼</button>') +
      '</div>';
  }

  function postCard(p) {
    const st = App.postStatus(p);
    const targets = p.targets.map((t) => {
      const a = App.targetAssignee(t);
      return '<li class="tg-row">' +
        '<label class="tg-pick"><input type="checkbox" name="pick" value="' + esc(t.destId) + '"' + (t.status === 'todo' ? ' checked' : '') + ' aria-label="' + esc(App.targetLabel(t)) + 'を選ぶ"></label>' +
        '<button type="button" class="tg-name" data-act="open-target" data-id="' + esc(p.id) + '" data-dest="' + esc(t.destId) + '">' +
          esc(App.targetLabel(t)) + (t.body ? '' : ' <span class="muted small">（投稿文なし）</span>') + ' ›</button>' +
        '<span class="tg-ctrl">' +
          '<label class="visually-hidden" for="as-' + esc(p.id + t.destId) + '">担当</label>' +
          App.h.assigneeSelect('assignee', t.assignee, App.h.defaultAssigneeLabel(t.destId)).replace('<select', '<select id="as-' + esc(p.id + t.destId) + '" data-act="assignee" data-id="' + esc(p.id) + '" data-dest="' + esc(t.destId) + '" title="担当：' + esc(a ? a.name : '未設定') + '"') +
          App.h.statusSelect('status', t.status).replace('<select', '<select data-act="status" data-id="' + esc(p.id) + '" data-dest="' + esc(t.destId) + '" aria-label="' + esc(App.targetLabel(t)) + 'の進捗"') +
        '</span>' +
      '</li>';
    }).join('');

    return '<article class="day-post' + (App.isPast(p.date, p.time) ? ' is-past' : '') + '" data-post-id="' + esc(p.id) + '">' +
      '<div class="dp-head">' +
        '<span class="dp-meta">' + esc(p.time || '時刻未定') + '・' + esc(App.categoryName(p.category)) + (App.isPast(p.date, p.time) ? '・<span class="muted">予定日時を過ぎています</span>' : '') + '</span>' +
        '<span class="row-actions">' +
          '<button type="button" class="btn btn-small" data-act="edit" data-id="' + esc(p.id) + '">編集</button>' +
          '<button type="button" class="btn btn-small" data-act="duplicate" data-id="' + esc(p.id) + '">複製</button>' +
          '<button type="button" class="btn btn-small btn-danger" data-act="delete" data-id="' + esc(p.id) + '">削除</button>' +
        '</span>' +
      '</div>' +
      '<h3 class="dp-title"><span class="ev-inline" style="--ev-bg:' + st.color + '">' + esc(p.title || '（無題）') + '</span>' +
        (p.hasArticle === true && p.articleDone ? ' <span class="ev-check">✓</span>' : '') + '</h3>' +
      '<div class="dp-article">' +
        '<label>記事：' + App.h.articleSelect('hasArticle', p.hasArticle).replace('<select', '<select data-act="has-article" data-id="' + esc(p.id) + '"') + '</label>' +
        (p.hasArticle === true
          ? '<label class="check"><input type="checkbox" data-act="article-done" data-id="' + esc(p.id) + '"' + (p.articleDone ? ' checked' : '') + '> 記事作成済み</label>'
          : p.hasArticle === null ? '<span class="muted small">記事を伴う投稿かどうか、選んでください</span>' : '') +
        (p.hasArticle !== false || p.articleBody
          ? '<button type="button" class="btn btn-small" data-act="article" data-id="' + esc(p.id) + '">' +
              (p.articleBody ? '記事本文（' + p.articleBody.length + '文字） ›' : '記事本文を追加 ›') + '</button>'
          : '') +
      '</div>' +
      claudeTaskButton(p) +
      (p.targets.length
        ? '<ul class="tg-list">' + targets + '</ul>' +
          '<div class="dp-actions">' +
            '<button type="button" class="btn btn-small" data-act="bulk-drafted" data-id="' + esc(p.id) + '">選んだ投稿先を作成済みに</button>' +
            '<button type="button" class="btn btn-small" data-act="import" data-id="' + esc(p.id) + '">投稿文を一括取り込み</button>' +
            '<button type="button" class="btn btn-small btn-primary" data-act="request" data-id="' + esc(p.id) + '">AIへ依頼</button>' +
          '</div>'
        : '<p class="muted">投稿先がありません。「編集」から追加してください。</p>') +
      '</article>';
  }

  App.openDay = function (date) {
    const entry = App.ui.push({
      title: () => U.formatDateJa(date),
      backLabel: 'カレンダー',
      render(body, entry) {
        entry.right.innerHTML = '<button type="button" class="btn btn-small btn-primary" data-act="new">＋ 新規</button>';
        entry.right.onclick = (e) => { if (e.target.closest('[data-act="new"]')) App.openNewChooser(date); };
        const posts = App.store.all().filter((p) => p.date === date);
        body.innerHTML = claudeBlock(date) +
          (posts.length ? posts.map(postCard).join('') : '<p class="empty">この日の投稿はありません</p>');
      },
    });
    entry.body.addEventListener('change', onDayChange);
    entry.body.addEventListener('click', onDayClick);
  };

  function onDayChange(e) {
    const t = e.target;
    const act = t.dataset.act;
    const id = t.dataset.id;
    if (act === 'status') saved(App.store.patchTarget(id, t.dataset.dest, { status: t.value }));
    else if (act === 'assignee') saved(App.store.patchTarget(id, t.dataset.dest, { assignee: t.value }));
    else if (act === 'has-article') saved(App.store.patch(id, { hasArticle: App.h.articleValue(t.value) }));
    else if (act === 'article-done') saved(App.store.patch(id, { articleDone: t.checked }));
    else if (act === 'claude-done') saved(App.store.patch(id, { claudeRequestedAt: t.checked ? new Date().toISOString() : '' }));
    else if (act === 'task-done') {
      const task = App.store.getTask(t.dataset.task);
      if (task) saved(App.store.upsertTask(Object.assign({}, task, { requestedAt: t.checked ? new Date().toISOString() : '' })));
    }
    else return;
    App.ui.redrawTop();
  }

  async function onDayClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT' || b.type === 'checkbox') return;
    const id = b.dataset.id;
    const p = App.store.get(id);
    switch (b.dataset.act) {
      case 'open-target':
        App.openTarget(id, b.dataset.dest);
        break;
      case 'edit':
        App.openPostForm({ mode: 'edit', id });
        break;
      case 'duplicate':
        App.openPostForm({ mode: 'duplicate', id });
        break;
      case 'delete':
        if (p && confirm('「' + (p.title || '（無題）') + '」を削除しますか？\n投稿文などもすべて消え、元に戻せません。')) {
          App.store.remove(id);
          App.refreshMain();
          App.ui.redrawTop();
          App.ui.toast('削除しました');
        }
        break;
      case 'bulk-drafted': {
        // 選んだ投稿先のうち「未作成」だけを「作成済み」に（依頼・予約済み／投稿済みは戻さない）
        const card = b.closest('.day-post');
        const picked = [...card.querySelectorAll('input[name="pick"]:checked')].map((x) => x.value);
        if (!picked.length) { App.ui.toast('投稿先を選んでください'); break; }
        let n = 0;
        const targets = p.targets.map((t) => {
          if (picked.includes(t.destId) && t.status === 'todo') { n++; return Object.assign({}, t, { status: 'drafted' }); }
          return t;
        });
        saved(App.store.upsert(Object.assign({}, p, { targets })));
        App.ui.redrawTop();
        App.ui.toast(n ? n + '件を作成済みにしました' : '未作成の投稿先はありませんでした');
        break;
      }
      case 'import':
        App.openImport(id);
        break;
      case 'article':
        App.openArticle(id);
        break;
      case 'task-open':
        App.openClaudeTask({ mode: 'edit', id: b.dataset.task, backLabel: '日付に戻る' });
        break;
      case 'task-new': {
        // 記事とタイトルを引き継ぎ、依頼日は記事の公開予定日の前日（変更できる）
        const existing = App.manualTaskFor(p);
        if (existing) App.openClaudeTask({ mode: 'edit', id: existing.id, backLabel: '日付に戻る' });
        else App.openClaudeTask({ mode: 'new', fromPost: p.id, date: U.addDays(p.date, -App.CLAUDE_REQUEST.daysBefore), backLabel: '日付に戻る' });
        break;
      }
      case 'task-copy': {
        const task = App.store.getTask(b.dataset.task);
        if (task) App.ui.toast((await U.copyText(App.text.claudeTaskText(task))) ? '依頼文をコピーしました（依頼したら「依頼済み」にチェック）' : 'コピーできませんでした', 'ok');
        break;
      }
      case 'article-copy':
        App.ui.toast((await U.copyText(p.articleBody)) ? '記事本文をコピーしました' : 'コピーできませんでした', 'ok');
        break;
      case 'request':
        App.openRequest({ postId: id });
        break;
      case 'claude-copy':
      case 'claude-share': {
        const text = App.text.claudeText([p]);
        if (b.dataset.act === 'claude-share') {
          const r = await U.shareText('記事公開のお願い', text);
          if (r === 'failed') App.ui.toast('共有できませんでした。コピーを使ってください', 'error');
        } else {
          App.ui.toast((await U.copyText(text)) ? '公開依頼文をコピーしました（依頼したら「依頼済み」にチェック）' : 'コピーできませんでした', 'ok');
        }
        break;
      }
    }
  }

  /* ---------- 記事本文（閲覧・編集・コピー）。各SNSの投稿文とは別 ---------- */
  App.openArticle = function (postId) {
    let dirty = false;
    let bodyEl;
    const save = () => {
      if (!dirty || !bodyEl) return;
      const f = bodyEl.querySelector('form');
      const p = App.store.get(postId);
      const patch = { articleBody: f.articleBody.value };
      // タイトルが空なら記事本文の先頭の行を入れる（入っているタイトルは変えない）
      if (p && !p.title.trim() && f.articleBody.value.trim()) patch.title = U.titleFromArticle(f.articleBody.value);
      App.store.patch(postId, patch);
      dirty = false;
      const st = bodyEl.querySelector('.autosave-status');
      if (st) { st.textContent = '自動保存しました（' + U.nowLabel() + '）'; st.className = 'autosave-status is-ok'; }
      App.refreshMain();
    };
    const debounced = U.debounce(save, 800);
    App.ui.push({
      title: '記事本文',
      backLabel: '日付に戻る',
      flush: () => debounced.flush(),
      beforeLeave() { debounced.cancel(); save(); return true; },
      render(body) {
        bodyEl = body;
        const p = App.store.get(postId);
        if (!p) { body.innerHTML = '<p class="empty">投稿が見つかりません</p>'; return; }
        body.innerHTML =
          '<p class="muted small">' + esc(U.formatDateTimeJa(p.date, p.time)) + '・' + esc(p.title || '（無題）') + '・' + esc(App.categoryName(p.category)) + '</p>' +
          '<form class="form" onsubmit="return false">' +
            '<label class="field"><span>記事本文 <small class="count"></small></span>' +
              '<textarea name="articleBody" rows="16" placeholder="記事を丸ごと貼り付けできます">' + esc(p.articleBody) + '</textarea></label>' +
            '<p class="muted small">各SNSの投稿文とは別に保存されます。</p>' +
            '<p class="autosave-status">変更は自動で保存されます</p>' +
            '<div class="dp-actions">' +
              '<button type="button" class="btn" data-act="copy">記事本文をコピー</button>' +
              '<button type="button" class="btn btn-primary" data-act="done">保存して戻る</button>' +
            '</div>' +
          '</form>';
        const f = body.querySelector('form');
        const count = () => { body.querySelector('.count').textContent = f.articleBody.value.length + '文字'; };
        count();
        f.addEventListener('input', () => { count(); dirty = true; debounced(); });
        f.addEventListener('change', () => { if (dirty) debounced.flush(); });
        f.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-act]');
          if (!b) return;
          debounced.flush();
          if (b.dataset.act === 'copy') {
            App.ui.toast(f.articleBody.value && (await U.copyText(f.articleBody.value)) ? '記事本文をコピーしました' : '記事本文がありません', 'ok');
          } else {
            App.ui.back();
          }
        });
      },
    });
  };

  /* ---------- SNS（投稿先）個別 ---------- */
  App.openTarget = function (postId, destId) {
    let tagsAuto = false;
    let dirty = false;
    let bodyEl;

    const getT = () => {
      const p = App.store.get(postId);
      return p ? p.targets.find((t) => t.destId === destId) : null;
    };
    const saveText = () => {
      if (!dirty || !bodyEl) return;
      const f = bodyEl.querySelector('form');
      App.store.patchTarget(postId, destId, { body: f.body.value, hashtags: f.hashtags.value.trim(), mediaMemo: f.mediaMemo.value.trim() });
      dirty = false;
      const s = bodyEl.querySelector('.autosave-status');
      if (s) { s.textContent = '自動保存しました（' + U.nowLabel() + '）'; s.className = 'autosave-status is-ok'; }
      App.refreshMain();
    };
    const debounced = U.debounce(saveText, 800);

    App.ui.push({
      title: () => App.targetLabel({ destId }),
      backLabel: '日付に戻る',
      flush: () => debounced.flush(),
      beforeLeave() { debounced.cancel(); saveText(); return true; },
      render(body) {
        bodyEl = body;
        const p = App.store.get(postId);
        const t = getT();
        if (!p || !t) { body.innerHTML = '<p class="empty">この投稿先は見つかりません</p>'; return; }
        const dest = App.destination(destId);
        const a = App.targetAssignee(t);
        tagsAuto = !t.hashtags.trim();
        body.innerHTML =
          '<p class="muted small">' + esc(U.formatDateTimeJa(p.date, p.time)) + '・' + esc(p.title || '（無題）') + '</p>' +
          '<form class="form" onsubmit="return false">' +
            '<div class="field-row">' +
              '<label class="field"><span>SNS・アカウント</span><input type="text" value="' + esc(App.destLabel(dest)) + '" disabled></label>' +
              '<label class="field"><span>担当</span>' + App.h.assigneeSelect('assignee', t.assignee, App.h.defaultAssigneeLabel(destId)) + '</label>' +
              '<label class="field"><span>進捗</span>' + App.h.statusSelect('status', t.status) + '</label>' +
            '</div>' +
            '<label class="field"><span>投稿文 <small class="count"></small></span><textarea name="body" rows="9">' + esc(t.body) + '</textarea></label>' +
            '<label class="field"><span>ハッシュタグ <small class="auto-hint" hidden>投稿文から自動入力</small></span><input type="text" name="hashtags" value="' + esc(t.hashtags) + '" autocomplete="off"></label>' +
            '<label class="field"><span>画像についてのメモ</span><input type="text" name="mediaMemo" value="' + esc(t.mediaMemo) + '" autocomplete="off"></label>' +
            '<p class="autosave-status">変更は自動で保存されます</p>' +
            '<div class="dp-actions">' +
              '<button type="button" class="btn" data-act="copy">投稿文をコピー</button>' +
              (App.isAi(a) ? '<button type="button" class="btn" data-act="ai">' + esc(a.name) + 'へ依頼</button>' : '') +
              '<button type="button" class="btn btn-primary" data-act="done">保存して戻る</button>' +
            '</div>' +
            (a && !App.isAi(a) ? '<p class="muted small">' + esc(a.name) + 'が自分で投稿する投稿先です。「投稿文をコピー」で貼り付けて投稿してください。</p>' : '') +
          '</form>';
        const f = body.querySelector('form');
        const count = () => { body.querySelector('.count').textContent = f.body.value.length + '文字'; };
        const hint = () => { body.querySelector('.auto-hint').hidden = !(tagsAuto && f.hashtags.value); };
        count();
        hint();
        f.addEventListener('input', (e) => {
          if (e.target.name === 'body') {
            count();
            if (tagsAuto) f.hashtags.value = U.extractHashtags(f.body.value).join(' ');
            hint();
          } else if (e.target.name === 'hashtags') {
            tagsAuto = !e.target.value.trim();
            hint();
          }
          if (['body', 'hashtags', 'mediaMemo'].includes(e.target.name)) { dirty = true; debounced(); }
        });
        f.addEventListener('change', (e) => {
          if (e.target.name === 'status' || e.target.name === 'assignee') {
            debounced.flush();
            App.store.patchTarget(postId, destId, { [e.target.name]: e.target.value });
            App.refreshMain();
            App.ui.redrawTop();
          } else if (dirty) {
            debounced.flush();
          }
        });
        f.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-act]');
          if (!b) return;
          debounced.flush();
          if (b.dataset.act === 'copy') {
            App.ui.toast((await U.copyText(App.text.postText(getT()))) ? '投稿文をコピーしました' : 'コピーできませんでした', 'ok');
          } else if (b.dataset.act === 'ai') {
            App.openRequest({ postId, destIds: [destId] });
          } else if (b.dataset.act === 'done') {
            App.ui.back();
          }
        });
      },
    });
  };
})(window.SNSBoard = window.SNSBoard || {});
