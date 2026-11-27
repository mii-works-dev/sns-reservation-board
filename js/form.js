/* 投稿の新規登録・編集フォーム */
(function (App) {
  'use strict';

  var U = App.util;
  var dialog, form, onSaved;

  function aiOptions(sns, selected) {
    var def = App.defaultAgentForSns(sns);
    var html = '<option value="">' + (def ? 'SNSの既定（' + U.esc(def.name) + '）' : '未設定') + '</option>';
    App.AI_AGENTS.forEach(function (a) {
      html += '<option value="' + U.esc(a.id) + '"' + (a.id === selected ? ' selected' : '') + '>' + U.esc(a.name) + '</option>';
    });
    return html;
  }

  function statusOptions(selected) {
    return App.STATUS_LIST.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + U.esc(s.label) + '</option>';
    }).join('');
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
        '<label><span class="visually-hidden">' + U.esc(s.name) + 'の担当AI</span>' +
        '<select name="ai-' + U.esc(s.id) + '"' + (on ? '' : ' disabled') + '>' + aiOptions(s.id, pl ? pl.aiId : '') + '</select></label>' +
        '</div>'
      );
    }).join('');
  }

  function fill(post) {
    form.elements.id.value = post.id || '';
    form.elements.title.value = post.title;
    form.elements.date.value = post.date;
    form.elements.time.value = post.time;
    form.elements.body.value = post.body;
    form.elements.mediaType.innerHTML = App.MEDIA_TYPES.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === post.media.type ? ' selected' : '') + '>' + U.esc(m.label) + '</option>';
    }).join('');
    form.elements.mediaMemo.value = post.media.memo;
    form.elements.hashtags.value = post.hashtags;
    form.elements.keepBodyAsIs.checked = post.keepBodyAsIs;
    form.elements.notes.value = post.notes;
    renderPlatformFields(post);
    updateCount();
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
      date: f.date.value,
      time: f.time.value,
      body: f.body.value,
      media: { type: f.mediaType.value, memo: f.mediaMemo.value.trim() },
      hashtags: f.hashtags.value.trim(),
      keepBodyAsIs: f.keepBodyAsIs.checked,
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

  App.form = {
    init: function (savedCallback) {
      dialog = document.getElementById('post-dialog');
      form = document.getElementById('post-form');
      onSaved = savedCallback;

      form.addEventListener('input', function (e) {
        if (e.target.name === 'body') updateCount();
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
      document.getElementById('post-dialog-title').textContent = '新規投稿';
      fill({
        id: '', title: '', date: date || U.todayKey(), time: '19:00', body: '', hashtags: '',
        media: { type: 'none', memo: '' }, keepBodyAsIs: true, notes: '',
        platforms: App.SNS_LIST.slice(0, 3).map(function (s) { return { sns: s.id, status: 'unreserved', aiId: '' }; }),
      });
      dialog.showModal();
      form.elements.title.focus();
    },
    openEdit: function (id) {
      var post = App.store.get(id);
      if (!post) return;
      document.getElementById('post-dialog-title').textContent = '投稿を編集';
      fill(post);
      dialog.showModal();
    },
  };
})(window.SNSBoard = window.SNSBoard || {});
