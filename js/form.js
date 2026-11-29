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

  function open(heading, post, focusName) {
    document.getElementById('post-dialog-title').textContent = heading;
    fill(post);
    dialog.showModal();
    if (focusName) form.elements[focusName].focus();
  }

  App.form = {
    init: function (savedCallback) {
      dialog = document.getElementById('post-dialog');
      form = document.getElementById('post-form');
      onSaved = savedCallback;

      // input は入力・貼り付け・削除のすべてで発生する
      form.addEventListener('input', function (e) {
        var name = e.target.name;
        if (name === 'body') {
          updateCount();
          autoFillFromBody();
        } else if (name === 'title') {
          titleAuto = !e.target.value.trim();
          updateHints();
        } else if (name === 'hashtags') {
          tagsAuto = !e.target.value.trim();
          updateHints();
        }
      });
      form.addEventListener('change', function (e) {
        var m = /^use-(.+)$/.exec(e.target.name || '');
        if (!m) return;
        var row = e.target.closest('.pf-field');
        row.classList.toggle('is-off', !e.target.checked);
        row.querySelectorAll('select').forEach(function (s) { s.disabled = !e.target.checked; });
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var p = read();
        var err = validate(p);
        if (err) {
          form.querySelector('.form-error').textContent = err;
          return;
        }
        var ok = App.store.upsert(p);
        dialog.close();
        onSaved(p, ok);
      });
      form.querySelector('[data-action="cancel"]').addEventListener('click', function () {
        dialog.close();
      });
    },
    openNew: function (date) {
      open('新規投稿', {
        id: '', title: '', category: '', date: date || U.todayKey(), time: '19:00', body: '', hashtags: '',
        media: { type: 'none', memo: '' }, keepBodyAsIs: true, articleDone: false, notes: '',
        platforms: App.SNS_LIST.slice(0, 3).map(function (s) { return { sns: s.id, status: 'unreserved', aiId: '' }; }),
      }, 'title');
    },
    openEdit: function (id) {
      var post = App.store.get(id);
      if (!post) return;
      open('投稿を編集', post);
    },
    /*
     * 複製：元の投稿の内容を引き継いだ「新しい投稿」としてフォームを開く。
     * 保存するまで何も作られず、元の投稿は変更されない。
     * 新しい投稿なので、SNSごとの予約状態はすべて「未予約」に戻す（担当の指定は引き継ぐ）。
     */
    openDuplicate: function (id) {
      var src = App.store.get(id);
      if (!src) return;
      var copy = JSON.parse(JSON.stringify(src));
      copy.id = '';
      delete copy.createdAt;
      delete copy.updatedAt;
      copy.platforms.forEach(function (pl) { pl.status = 'unreserved'; });
      open('投稿を複製', copy, 'date');
    },
  };
})(window.SNSBoard = window.SNSBoard || {});
