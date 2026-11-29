/* 投稿の新規登録・編集・複製フォーム */
(function (App) {
  'use strict';

  var U = App.util;
  var dialog, form, onSaved;

  /*
   * 本文からの自動入力
   * - titleAuto / tagsAuto が true の間は、本文を変更するたびにタイトル・ハッシュタグ欄を更新する
   * - フォームを開いた時点で欄が空なら true
   * - ユーザーが欄を手で編集したら false（以後は上書きしない）
   *   ただし手で空にした場合は、上書きするものが無いので再び自動入力に戻す
   */
  var titleAuto = false;
  var tagsAuto = false;

  function assigneeOptions(sns, selected) {
    var def = App.defaultAgentForSns(sns);
    var html = '<option value="">' + (def ? 'SNSの既定（' + U.esc(def.name) + '）' : '未設定') + '</option>';
    App.ASSIGNEES.forEach(function (a) {
      html += '<option value="' + U.esc(a.id) + '"' + (a.id === selected ? ' selected' : '') + '>' +
        U.esc(a.name) + (App.isAi(a) ? '' : '（本人）') + '</option>';
    });
    return html;
  }

  function statusOptions(selected) {
    return App.STATUS_LIST.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + U.esc(s.label) + '</option>';
    }).join('');
  }

  function categoryOptions(selected) {
    var html = '<option value="">未設定</option>';
    App.CATEGORY_LIST.forEach(function (c) {
      html += '<option value="' + U.esc(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>' + U.esc(c.name) + '</option>';
    });
    // config から消えたカテゴリの投稿を編集しても、値を失わないように残す
    if (selected && !App.category(selected)) {
      html += '<option value="' + U.esc(selected) + '" selected>' + U.esc(selected) + '</option>';
    }
    return html;
  }

  function renderPlatformFields(post) {
    var wrap = form.querySelector('#f-platforms');
    wrap.innerHTML = App.SNS_LIST.map(function (s) {
      var pl = post.platforms.find(function (x) { return x.sns === s.id; });
      var on = !!pl;
      return (
        '<div class="pf-field' + (on ? '' : ' is-off') + '" data-sns="' + U.esc(s.id) + '">' +
        '<label class="pf-use"><input type="checkbox" name="use-' + U.esc(s.id) + '"' + (on ? ' checked' : '') + '> ' + U.esc(s.name) + '</label>' +
        '<label><span class="visually-hidden">' + U.esc(s.name) + 'の予約状態</span>' +
        '<select name="status-' + U.esc(s.id) + '"' + (on ? '' : ' disabled') + '>' + statusOptions(pl ? pl.status : 'unreserved') + '</select></label>' +
        '<label><span class="visually-hidden">' + U.esc(s.name) + 'の担当</span>' +
        '<select name="ai-' + U.esc(s.id) + '"' + (on ? '' : ' disabled') + '>' + assigneeOptions(s.id, pl ? pl.aiId : '') + '</select></label>' +
        '</div>'
      );
    }).join('');
  }

  function updateHints() {
    form.querySelector('#f-title-hint').hidden = !(titleAuto && form.elements.title.value);
    form.querySelector('#f-tags-hint').hidden = !(tagsAuto && form.elements.hashtags.value);
  }

  function autoFillFromBody() {
    var body = form.elements.body.value;
    if (titleAuto) form.elements.title.value = App.firstLine(body);
    if (tagsAuto) form.elements.hashtags.value = App.extractHashtags(body).join(' ');
    updateHints();
  }

  function fill(post) {
    form.elements.id.value = post.id || '';
    form.elements.title.value = post.title;
    form.elements.category.innerHTML = categoryOptions(post.category || '');
    form.elements.date.value = post.date;
    form.elements.time.value = post.time;
    form.elements.body.value = post.body;
    form.elements.mediaType.innerHTML = App.MEDIA_TYPES.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === post.media.type ? ' selected' : '') + '>' + U.esc(m.label) + '</option>';
    }).join('');
    form.elements.mediaMemo.value = post.media.memo;
    form.elements.hashtags.value = post.hashtags;
    form.elements.keepBodyAsIs.checked = post.keepBodyAsIs;
    form.elements.articleDone.checked = post.articleDone === true;
    form.elements.notes.value = post.notes;
    titleAuto = !post.title.trim();
    tagsAuto = !post.hashtags.trim();
    renderPlatformFields(post);
    updateCount();
    updateHints();
    form.querySelector('.form-error').textContent = '';
  }

  function read() {
    var f = form.elements;
    var platforms = [];
    App.SNS_LIST.forEach(function (s) {
      if (f['use-' + s.id].checked) {
        platforms.push({ sns: s.id, status: f['status-' + s.id].value, aiId: f['ai-' + s.id].value });
      }
    });
    var existing = f.id.value ? App.store.get(f.id.value) : null;
    return {
      id: f.id.value || undefined,
      createdAt: existing ? existing.createdAt : undefined,
      title: f.title.value.trim(),
      category: f.category.value,
      date: f.date.value,
      time: f.time.value,
      body: f.body.value,
      media: { type: f.mediaType.value, memo: f.mediaMemo.value.trim() },
      hashtags: f.hashtags.value.trim(),
      keepBodyAsIs: f.keepBodyAsIs.checked,
      articleDone: f.articleDone.checked,
      notes: f.notes.value.trim(),
      platforms: platforms,
    };
  }

  function validate(p) {
    if (!p.date) return '投稿日を入力してください';
    if (!p.title && !p.body.trim()) return 'タイトルか本文のどちらかを入力してください';
    if (!p.platforms.length) return '投稿先SNSを1つ以上選んでください';
    return '';
  }

  function updateCount() {
    form.querySelector('#f-body-count').textContent = form.elements.body.value.length + '文字';
  }

  /* ------------------------------------------------------------------
   * 自動保存
   * - 編集（mode 'edit'）：変更をそのまま投稿に保存する
   *     ・選択項目（記事作成済み・予約状態・担当・カテゴリ・日付など）は変更した時点で保存
   *     ・文章（タイトル・本文など）は入力が 0.8 秒止まったら保存
   *     ・内容が不完全（SNSが0件など）のときは保存せず、最後に保存できた内容を残す
   * - 新規・複製（mode 'new'）：投稿としてはまだ登録せず「下書き」として自動保存する
   *     ・画面やアプリを閉じても、次に「新規投稿」を開くと続きから書ける
   *     ・「登録する」で投稿になり、下書きは消える
   * ------------------------------------------------------------------ */
  var DRAFT_KEY = 'sns-reservation-board.v1.draft';
  var TEXT_DELAY_MS = 800;
  var mode = 'edit';
  var original = null; // 編集開始時の内容（「変更を元に戻す」用）
  var saveTimer = null;
  var dirty = false;
  var callbacks = {};

  function setStatus(text, kind) {
    var el = form.querySelector('#autosave-status');
    el.textContent = text;
    el.className = 'autosave-status' + (kind ? ' is-' + kind : '');
  }

  function timeLabel() {
    var d = new Date();
    return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds());
  }

  App.drafts = {
    get: function () {
      try {
        var raw = localStorage.getItem(DRAFT_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    set: function (d) {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
    },
    clear: function () {
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* 無視 */ }
    },
  };

  // 保存を実行する。force = 画面が閉じた後でも保存する（閉じる操作の直後用）
  function saveNow(force) {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!dirty || (!dialog.open && !force)) return true;
    var p = read();
    if (mode === 'new') {
      var ok = App.drafts.set({ heading: document.getElementById('post-dialog-title').textContent, post: p, savedAt: new Date().toISOString() });
      dirty = false;
      setStatus(ok ? '下書きを自動保存しました（' + timeLabel() + '）' : 'このブラウザでは下書きを保存できませんでした', ok ? 'ok' : 'warn');
      if (callbacks.onDraftChanged) callbacks.onDraftChanged();
      return ok;
    }
    var err = validate(p);
    if (err) {
      setStatus(err + '（この状態は保存されていません。直前に保存した内容が残っています）', 'warn');
      return false;
    }
    var saved = App.store.upsert(p);
    dirty = false;
    setStatus(saved ? '自動保存しました（' + timeLabel() + '）' : 'このブラウザでは保存できませんでした', saved ? 'ok' : 'warn');
    form.querySelector('.form-error').textContent = '';
    if (callbacks.onAutoSaved) callbacks.onAutoSaved(App.store.get(p.id) || p, saved);
    return saved;
  }

  function scheduleSave(immediate) {
    dirty = true;
    clearTimeout(saveTimer);
    if (immediate) saveNow();
    else saveTimer = setTimeout(saveNow, TEXT_DELAY_MS);
  }

  function isTextField(el) {
    return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text');
  }

  function setMode(m) {
    mode = m;
    form.querySelectorAll('[data-for]').forEach(function (b) { b.hidden = b.dataset.for !== m; });
    document.getElementById('form-submit').textContent = m === 'new' ? '登録する' : '閉じる';
  }

  function open(heading, post, focusName, m, statusText) {
    document.getElementById('post-dialog-title').textContent = heading;
    setMode(m);
    fill(post);
    original = m === 'edit' ? JSON.parse(JSON.stringify(post)) : null;
    dirty = false;
    setStatus(statusText || (m === 'edit' ? '変更は自動で保存されます' : '入力内容は下書きとして自動で保存されます'));
    dialog.showModal();
    if (focusName) form.elements[focusName].focus();
  }

  function openNewWithDraftCheck(heading, post, focusName) {
    var draft = App.drafts.get();
    if (draft && draft.post) {
      if (!confirm('作成途中の下書きがあります。\n下書きを破棄して、新しく始めますか？\n（キャンセルすると下書きの続きを開きます）')) {
        open(draft.heading || '新規投稿', draft.post, null, 'new', '前回の下書きを復元しました');
        return;
      }
      App.drafts.clear();
      if (callbacks.onDraftChanged) callbacks.onDraftChanged();
    }
    open(heading, post, focusName, 'new');
  }

  App.form = {
    /*
     * cb.onSaved(post, ok, kind) : 新規登録したとき・編集画面を閉じたとき・元に戻したとき
     * cb.onAutoSaved(post, ok)   : 編集中に自動保存したとき（画面の再描画用）
     * cb.onDraftChanged()        : 下書きが保存・破棄されたとき
     */
    init: function (cb) {
      callbacks = typeof cb === 'function' ? { onSaved: cb } : cb;
      dialog = document.getElementById('post-dialog');
      form = document.getElementById('post-form');

      // 文章の入力：自動入力の処理をしてから、少し間を置いて保存
      form.addEventListener('input', function (e) {
        var t = e.target;
        var name = t.name;
        if (name === 'body') {
          updateCount();
          autoFillFromBody();
        } else if (name === 'title') {
          titleAuto = !t.value.trim();
          updateHints();
        } else if (name === 'hashtags') {
          tagsAuto = !t.value.trim();
          updateHints();
        }
        if (isTextField(t)) scheduleSave(false);
      });
      // 選択項目（チェック・プルダウン・日付・時刻）：変更した時点で保存
      form.addEventListener('change', function (e) {
        var t = e.target;
        if (/^use-/.test(t.name || '')) {
          var row = t.closest('.pf-field');
          row.classList.toggle('is-off', !t.checked);
          row.querySelectorAll('select').forEach(function (s) { s.disabled = !t.checked; });
        }
        if (isTextField(t)) { if (dirty) saveNow(); } // 文章欄から離れたときは待たずに保存
        else scheduleSave(true);
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var p = read();
        var err = validate(p);
        if (mode === 'new') {
          if (err) {
            form.querySelector('.form-error').textContent = err;
            return;
          }
          var ok = App.store.upsert(p);
          App.drafts.clear();
          dirty = false;
          clearTimeout(saveTimer);
          dialog.close();
          if (callbacks.onDraftChanged) callbacks.onDraftChanged();
          if (callbacks.onSaved) callbacks.onSaved(p, ok, 'created');
          return;
        }
        // 編集：保存してから閉じる。不完全な内容なら閉じずに知らせる
        if (err) {
          form.querySelector('.form-error').textContent = err + '（このままでは保存されません）';
          return;
        }
        dirty = true;
        var saved = saveNow();
        dialog.close();
        if (callbacks.onSaved) callbacks.onSaved(p, saved, 'edited');
      });

      form.addEventListener('click', function (e) {
        var b = e.target.closest('[data-action]');
        if (!b) return;
        var act = b.dataset.action;
        if (act === 'later') {
          // 下書きを保存して閉じる
          dirty = true;
          saveNow();
          dialog.close();
        } else if (act === 'discard') {
          if (!confirm('この下書きを破棄しますか？')) return;
          clearTimeout(saveTimer);
          dirty = false;
          App.drafts.clear();
          dialog.close();
          if (callbacks.onDraftChanged) callbacks.onDraftChanged();
        } else if (act === 'revert') {
          if (!original) return;
          if (!confirm('この画面を開いたときの内容に戻しますか？')) return;
          clearTimeout(saveTimer);
          dirty = false;
          var ok = App.store.upsert(original);
          dialog.close();
          if (callbacks.onSaved) callbacks.onSaved(original, ok, 'reverted');
        }
      });

      // Esc キーで閉じるとき：閉じる前（cancel）に入力途中の内容を保存する
      dialog.addEventListener('cancel', function () {
        if (dirty) saveNow();
      });
      // 念のため、閉じた後にも未保存の変更が残っていれば保存する
      dialog.addEventListener('close', function () {
        if (!dirty) return;
        saveNow(true);
        if (mode === 'edit' && callbacks.onSaved && form.elements.id.value) {
          var p = App.store.get(form.elements.id.value);
          if (p) callbacks.onSaved(p, true, 'edited');
        }
      });

      // アプリを閉じる・別のアプリに切り替えるときは、待たずにすぐ保存
      var flush = function () { if (dialog.open && dirty) saveNow(); };
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') flush();
      });
      window.addEventListener('pagehide', flush);
    },
    openNew: function (date) {
      openNewWithDraftCheck('新規投稿', {
        id: '', title: '', category: '', date: date || U.todayKey(), time: '19:00', body: '', hashtags: '',
        media: { type: 'none', memo: '' }, keepBodyAsIs: true, articleDone: false, notes: '',
        platforms: App.SNS_LIST.slice(0, 3).map(function (s) { return { sns: s.id, status: 'unreserved', aiId: '' }; }),
      }, 'title');
    },
    // 保存されている下書きの続きを開く
    resumeDraft: function () {
      var draft = App.drafts.get();
      if (!draft || !draft.post) return false;
      open(draft.heading || '新規投稿', draft.post, null, 'new', '前回の下書きを復元しました');
      return true;
    },
    openEdit: function (id) {
      var post = App.store.get(id);
      if (!post) return;
      open('投稿を編集', post, null, 'edit');
    },
    /*
     * 複製：元の投稿の内容を引き継いだ「新しい投稿」としてフォームを開く（下書き扱い）。
     * 「登録する」まで投稿は作られず、元の投稿は変更されない。
     * 新しい投稿なので、SNSごとの予約状態はすべて「未予約」に戻す（担当・記事作成済みは引き継ぐ）。
     */
    openDuplicate: function (id) {
      var src = App.store.get(id);
      if (!src) return;
      var copy = JSON.parse(JSON.stringify(src));
      copy.id = '';
      delete copy.createdAt;
      delete copy.updatedAt;
      copy.platforms.forEach(function (pl) { pl.status = 'unreserved'; });
      openNewWithDraftCheck('投稿を複製', copy, 'date');
    },
  };
})(window.SNSBoard = window.SNSBoard || {});
