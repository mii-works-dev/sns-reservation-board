/* 画面全体の制御 */
(function (App) {
  'use strict';

  var U = App.util;
  var today = U.todayKey();
  var t = U.parseDateKey(today);

  var state = {
    year: t.getFullYear(),
    month: t.getMonth(), // 0始まり
    selected: today,
    mode: 'day', // day | today | unreserved | upcoming | article
  };

  var els = {};

  var MODES = {
    day: {
      heading: function () { return U.formatDateShort(state.selected) + 'の投稿'; },
      filter: function (p) { return p.date === state.selected; },
      showDate: false,
      empty: 'この日の投稿はありません',
    },
    today: {
      heading: function () { return '今日（' + U.formatDateShort(today) + '）の投稿'; },
      filter: function (p) { return p.date === today; },
      showDate: false,
      empty: '今日の投稿はありません',
    },
    unreserved: {
      heading: function () { return '未予約・作成済み（予約前）のSNSがある投稿'; },
      filter: App.hasUnreserved,
      showDate: true,
      empty: '予約前のSNSがある投稿はありません',
    },
    upcoming: {
      heading: function () { return 'これからの投稿'; },
      filter: function (p) { return p.date >= today; },
      showDate: true,
      empty: 'これからの投稿はありません',
    },
    // 記事作成済みの投稿だけ。この表示中はカレンダーも同じ条件で絞り込む
    article: {
      heading: function () { return '記事作成済みの投稿'; },
      filter: function (p) { return p.articleDone === true; },
      filterCalendar: true,
      calendarNote: '記事作成済みの投稿だけを表示中',
      showDate: true,
      empty: '記事作成済みの投稿はありません',
    },
  };

  var toastTimer;
  function toast(msg, kind) {
    els.toast.textContent = msg;
    els.toast.className = 'toast is-shown' + (kind ? ' toast-' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.className = 'toast';
    }, 2800);
  }

  function warnIfNotSaved(ok) {
    if (!ok) toast('このブラウザでは保存できませんでした。ページを閉じると内容が消えます', 'error');
  }

  function renderCalendar() {
    var mode = MODES[state.mode];
    var posts = App.store.all();
    // 「作成済み」など filterCalendar のある表示では、カレンダーにも同じ絞り込みをかける
    // （公開前日のリマインダーは全投稿から計算するので、絞り込み中もそのまま表示される）
    var allPosts = posts;
    if (mode.filterCalendar) posts = posts.filter(mode.filter);
    els.calFilterNote.textContent = mode.filterCalendar ? mode.calendarNote : '';
    els.calFilterNote.hidden = !mode.filterCalendar;

    els.monthLabel.textContent = state.year + '年' + (state.month + 1) + '月';
    App.renderCalendar(els.calendar, {
      year: state.year,
      month: state.month,
      selected: state.mode === 'day' ? state.selected : '',
      posts: posts,
      allPosts: allPosts,
    });
  }

  function renderList() {
    var mode = MODES[state.mode];
    els.listHeading.textContent = mode.heading();
    els.tabs.forEach(function (b) {
      var on = b.dataset.mode === state.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    // 選択した日が「公開前日」なら、一覧の上にもお知らせを出す
    // （今日のぶんは画面上部に出しているので、ここでは重ねて出さない）
    var dayKey = state.mode === 'day' && state.selected !== U.todayKey() ? state.selected : '';
    renderReminderBox(els.dayReminder, dayKey ? App.publishRemindersOn(dayKey, App.store.all()) : [], dayKey);
    App.renderCards(els.cards, App.store.all().filter(mode.filter), {
      showDate: mode.showDate,
      emptyText: mode.empty,
    });
  }

  /*
   * 公開前日のお知らせ（「Claudeに記事公開をお願いする」）
   * items = 翌日が予定日の記事作成済み投稿。「記事を開く」でその記事の日とカードへ移動する。
   */
  function renderReminderBox(el, items, dayKey) {
    if (!items.length) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    var R = App.PUBLISH_REMINDER;
    var head = dayKey === U.todayKey() ? '今日は「' + R.message + '」日です' : 'この日は「' + R.message + '」日です';
    el.innerHTML =
      '<p class="rb-head">' + U.esc(head) + '</p>' +
      '<ul class="rb-list">' +
      items.map(function (p) {
        return '<li><span class="rb-title">' + U.esc(p.title || '（無題）') + '</span>' +
          '<span class="rb-date">' + U.esc(U.formatDateShort(p.date)) + ' 公開予定</span>' +
          '<button type="button" class="btn btn-small" data-open-post="' + U.esc(p.id) + '">記事を開く</button></li>';
      }).join('') +
      '</ul>';
    el.hidden = false;
  }

  function renderTodayReminder() {
    renderReminderBox(els.todayReminder, App.publishRemindersOn(U.todayKey(), App.store.all()), U.todayKey());
  }

  // 投稿の日を選んで、そのカードまでスクロールして一瞬強調する
  function openPost(id) {
    var p = App.store.get(id);
    if (!p) return;
    selectDate(p.date);
    var card = els.cards.querySelector('.card[data-post-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    card.classList.remove('is-focused');
    void card.offsetWidth;
    card.classList.add('is-focused');
    setTimeout(function () { card.classList.remove('is-focused'); }, 1800);
  }

  // 作成途中の新規投稿（下書き）があれば、上部に「続きを書く」を出す
  function renderDraftBanner() {
    els.draftBanner.hidden = !App.drafts.get();
  }

  function render() {
    renderDraftBanner();
    renderTodayReminder();
    renderCalendar();
    renderList();
  }

  /*
   * 日付が変わったときの更新
   * iPhoneのホーム画面アプリは閉じずに翌日もそのまま開かれることがあるので、
   * 画面に戻ってきたときに「今日」を確認し直す（公開前日のお知らせもここで切り替わる）。
   */
  function refreshToday() {
    var nk = U.todayKey();
    if (nk === today) return;
    var wasOnToday = state.selected === today;
    today = nk;
    t = U.parseDateKey(today);
    if (wasOnToday) {
      state.selected = today;
      state.year = t.getFullYear();
      state.month = t.getMonth();
    }
    render();
  }

  function goMonth(delta) {
    var d = new Date(state.year, state.month + delta, 1);
    state.year = d.getFullYear();
    state.month = d.getMonth();
    renderCalendar();
  }

  function selectDate(key) {
    var d = U.parseDateKey(key);
    state.selected = key;
    state.mode = 'day';
    state.year = d.getFullYear();
    state.month = d.getMonth();
    render();
  }

  function closeAiMenus(except) {
    document.querySelectorAll('.ai-menu').forEach(function (m) {
      if (m === except) return;
      m.hidden = true;
      var btn = m.parentElement.querySelector('[data-action="toggle-ai"]');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  async function handoff(postId, snsId, agentId) {
    var post = App.store.get(postId);
    var agent = App.agent(agentId);
    if (!post || !App.isAi(agent)) return; // 本人（みい）など AI 以外には渡さない
    var text = App.buildHandoffText(post, snsId, agent);
    var ok = await U.copyText(text);
    closeAiMenus();
    if (ok) toast(agent.copiedMessage || App.defaultCopiedMessage(agent), 'ok');
    else toast('コピーできませんでした。ブラウザのクリップボード許可を確認してください', 'error');
  }

  function onCardsClick(e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var action = btn.dataset.action;
    if (action === 'edit') {
      App.form.openEdit(btn.dataset.id);
    } else if (action === 'duplicate') {
      App.form.openDuplicate(btn.dataset.id);
    } else if (action === 'delete') {
      var p = App.store.get(btn.dataset.id);
      if (p && confirm('「' + (p.title || '（無題）') + '」を削除しますか？\nこの操作は取り消せません。')) {
        warnIfNotSaved(App.store.remove(p.id));
        render();
        toast('削除しました');
      }
    } else if (action === 'toggle-ai') {
      var menu = btn.parentElement.querySelector('.ai-menu');
      var willOpen = menu.hidden;
      closeAiMenus(menu);
      menu.hidden = !willOpen;
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      // 既定（または投稿ごとの担当）のAIにフォーカスを合わせる。矢印キーで別のAIへ移動できる。
      if (willOpen) (menu.querySelector('[data-preselected]') || menu.querySelector('button')).focus();
    } else if (action === 'handoff') {
      handoff(btn.dataset.id, btn.dataset.sns, btn.dataset.agent);
    }
  }

  function onCardsChange(e) {
    var sel = e.target;
    if (sel.dataset.action !== 'status') return;
    warnIfNotSaved(App.store.setPlatformStatus(sel.dataset.id, sel.dataset.sns, sel.value));
    render();
  }

  function init() {
    els.calendar = document.getElementById('calendar');
    els.monthLabel = document.getElementById('month-label');
    els.cards = document.getElementById('cards');
    els.listHeading = document.getElementById('list-heading');
    els.toast = document.getElementById('toast');
    els.todayReminder = document.getElementById('today-reminder');
    els.calFilterNote = document.getElementById('cal-filter-note');
    els.dayReminder = document.getElementById('day-reminder');
    els.draftBanner = document.getElementById('draft-banner');
    els.tabs = Array.prototype.slice.call(document.querySelectorAll('.view-tab'));

    App.store.load();
    App.settings.load();
    if (!App.store.isStorageOk()) {
      setTimeout(function () { warnIfNotSaved(false); }, 300);
    }

    App.form.init({
      // 新規登録・編集画面を閉じた・元に戻したとき
      onSaved: function (post, ok, kind) {
        warnIfNotSaved(ok);
        selectDate(post.date);
        if (ok) toast(kind === 'created' ? '登録しました' : kind === 'reverted' ? '元に戻しました' : '保存しました');
      },
      // 編集中の自動保存：裏のカレンダーと一覧をすぐ更新する
      onAutoSaved: function (post, ok) {
        warnIfNotSaved(ok);
        render();
      },
      onDraftChanged: renderDraftBanner,
    });
    document.getElementById('draft-resume').addEventListener('click', function () {
      App.form.resumeDraft();
    });

    App.backup.init({ onChanged: render, notify: toast });
    document.getElementById('open-backup').addEventListener('click', App.backup.open);
    App.settingsView.init({
      onSaved: function (ok) {
        render();
        if (ok) toast('設定を保存しました', 'ok');
        else warnIfNotSaved(false);
      },
    });
    document.getElementById('open-settings').addEventListener('click', App.settingsView.open);

    document.getElementById('prev-month').addEventListener('click', function () { goMonth(-1); });
    document.getElementById('next-month').addEventListener('click', function () { goMonth(1); });
    document.getElementById('go-today').addEventListener('click', function () { selectDate(today); });
    document.getElementById('new-post').addEventListener('click', function () {
      App.form.openNew(state.mode === 'day' ? state.selected : today);
    });

    els.calendar.addEventListener('click', function (e) {
      // カレンダー上の記事をタップ → その日を選び、対応するカードへ移動
      var calPost = e.target.closest('.cal-post');
      if (calPost) { openPost(calPost.dataset.postId); return; }
      var cell = e.target.closest('.cal-cell');
      if (cell) selectDate(cell.dataset.date);
    });
    // お知らせの「記事を開く」
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-open-post]');
      if (b) openPost(b.dataset.openPost);
    });

    els.tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        state.mode = b.dataset.mode;
        if (state.mode === 'today') {
          state.selected = today;
          state.year = t.getFullYear();
          state.month = t.getMonth();
        }
        render();
      });
    });

    els.cards.addEventListener('click', onCardsClick);
    els.cards.addEventListener('change', onCardsChange);
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.pf-handoff')) closeAiMenus();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAiMenus();
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.classList.contains('ai-choice')) {
        e.preventDefault();
        var items = Array.prototype.slice.call(e.target.parentElement.querySelectorAll('.ai-choice'));
        var i = items.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1);
        items[(i + items.length) % items.length].focus();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') refreshToday();
    });
    window.addEventListener('pageshow', refreshToday);

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.SNSBoard = window.SNSBoard || {});
