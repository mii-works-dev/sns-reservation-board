/* メイン画面（カレンダー・確認用ボタン・一覧）の制御 */
(function (App) {
  'use strict';

  const U = App.util;
  const esc = U.esc;
  let today = U.todayKey();
  const state = {
    year: U.parseDateKey(today).getFullYear(),
    month: U.parseDateKey(today).getMonth(),
    selected: today,
    mode: 'upcoming', // day | today | unreserved | upcoming | article
    showPast: false,
  };
  const els = {};

  const MODES = {
    day: { label: () => U.formatDateShort(state.selected) + 'の投稿', filter: (p) => p.date === state.selected, empty: 'この日の投稿はありません' },
    today: { label: () => '今日（' + U.formatDateShort(today) + '）の投稿', filter: (p) => p.date === today, empty: '今日の投稿はありません' },
    unreserved: { label: () => '未作成・作成済み（依頼前）の投稿先がある投稿', filter: App.hasBeforeRequest, empty: '依頼前の投稿はありません' },
    upcoming: { label: () => 'これからの投稿', filter: (p) => p.date >= today, empty: 'これからの投稿はありません' },
    article: { label: () => '記事作成済みの投稿', filter: (p) => p.hasArticle === true && p.articleDone, empty: '記事作成済みの投稿はありません', calendar: true },
  };

  function visiblePosts(filterCalendar) {
    let list = App.store.all().filter((p) => App.postVisible(p, state.showPast));
    if (filterCalendar && MODES[state.mode].calendar) list = list.filter(MODES[state.mode].filter);
    return list;
  }

  function renderBanners() {
    // 作成途中の下書き（投稿・Claudeへの公開依頼）
    els.draft.hidden = !App.store.draft.get();
    els.claudeDraft.hidden = !App.store.claudeDraft.get();
    // 今日が Claude への公開依頼の日（木曜の自動表示＋手動で登録したもの）
    const claude = App.claudeRequestsOn(today).map((p) => esc(p.title || '（無題）') + '（' + esc(U.formatDateShort(p.date)) + '）')
      .concat(App.claudeTasksOn(today).map((t) => esc(t.title || '（無題）')));
    els.claude.hidden = !claude.length;
    if (claude.length) {
      els.claude.innerHTML = '<span><b>今日は「' + esc(App.CLAUDE_REQUEST.label) + '」日です</b>：' +
        claude.join('、') + '</span>' +
        '<button type="button" class="btn btn-small" data-open-day="' + today + '">開く</button>';
    }
    els.empty.hidden = App.store.all().length > 0;
  }

  function renderCalendar() {
    els.month.textContent = state.year + '年' + (state.month + 1) + '月';
    const filtering = !!MODES[state.mode].calendar;
    els.filterNote.hidden = !filtering;
    App.renderCalendar(els.calendar, {
      year: state.year,
      month: state.month,
      posts: visiblePosts(true),
      showPast: state.showPast,
      showClaude: true,
    });
  }

  function renderList() {
    const mode = MODES[state.mode];
    els.listHeading.textContent = mode.label();
    els.tabs.forEach((b) => {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const list = visiblePosts(false).filter(mode.filter);
    els.list.innerHTML = list.length
      ? list.map((p) => {
          const st = App.postStatus(p);
          const counts = {};
          p.targets.forEach((t) => { counts[t.status] = (counts[t.status] || 0) + 1; });
          return '<button type="button" class="list-row" data-open-day="' + esc(p.date) + '">' +
            '<span class="lr-date">' + esc(U.formatDateShort(p.date)) + ' ' + esc(p.time || '') + '</span>' +
            '<span class="lr-title"><span class="ev-inline" style="--ev-bg:' + st.color + '">' + esc(p.title || '（無題）') + '</span>' +
              (p.hasArticle === true && p.articleDone ? ' <span class="ev-check">✓</span>' : '') +
              (p.hasArticle === null ? ' <span class="muted small">記事：未確認</span>' : '') + '</span>' +
            '<span class="lr-sub muted small">' + esc(App.categoryName(p.category)) + '・' +
              App.STATUS_LIST.filter((s) => counts[s.id]).map((s) => esc(s.label) + counts[s.id]).join(' ') + '</span>' +
          '</button>';
        }).join('')
      : '<p class="empty">' + esc(mode.empty) + '</p>';
  }

  App.refreshMain = function () {
    renderBanners();
    renderCalendar();
    renderList();
  };

  App.selectMonth = function (key) {
    const d = U.parseDateKey(key);
    state.year = d.getFullYear();
    state.month = d.getMonth();
    App.refreshMain();
  };

  function openDay(key) {
    state.selected = key;
    App.openDay(key);
  }

  // 日付が変わったら（アプリを開いたまま翌日になったときなど）今日を更新
  function refreshToday() {
    const nk = U.todayKey();
    if (nk === today) { App.refreshMain(); return; }
    today = nk;
    App.refreshMain();
  }

  function init() {
    Object.assign(els, {
      calendar: document.getElementById('calendar'),
      month: document.getElementById('month-label'),
      legend: document.getElementById('legend'),
      list: document.getElementById('list'),
      listHeading: document.getElementById('list-heading'),
      draft: document.getElementById('draft-banner'),
      claudeDraft: document.getElementById('claude-draft-banner'),
      claude: document.getElementById('claude-banner'),
      empty: document.getElementById('empty-banner'),
      filterNote: document.getElementById('cal-filter-note'),
      tabs: [...document.querySelectorAll('.view-tab')],
    });
    App.store.load();
    App.ui.init();
    App.renderLegend(els.legend);

    document.getElementById('prev-month').onclick = () => { App.selectMonth(U.dateKey(new Date(state.year, state.month - 1, 1))); };
    document.getElementById('next-month').onclick = () => { App.selectMonth(U.dateKey(new Date(state.year, state.month + 1, 1))); };
    document.getElementById('go-today').onclick = () => App.selectMonth(today);
    document.getElementById('show-past').onchange = (e) => { state.showPast = e.target.checked; App.refreshMain(); };
    document.getElementById('btn-new').onclick = () => App.openNewChooser(state.selected >= today ? state.selected : today);
    document.getElementById('btn-request').onclick = () => App.openRequest({});
    document.getElementById('btn-settings').onclick = () => App.openSettings();
    document.getElementById('draft-resume').onclick = () => App.openPostForm({ mode: 'resume' });
    document.getElementById('claude-draft-resume').onclick = () => App.openClaudeTask({ mode: 'resume' });
    document.getElementById('empty-prod').onclick = () => App.openSettings();

    els.calendar.addEventListener('click', (e) => {
      const cell = e.target.closest('.cal-cell');
      if (cell) openDay(cell.dataset.date);
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-open-day]');
      if (b && !b.closest('.sheet')) openDay(b.dataset.openDay);
    });
    els.tabs.forEach((b) => {
      b.onclick = () => {
        state.mode = b.dataset.mode;
        if (state.mode === 'today') { state.selected = today; App.selectMonth(today); return; }
        App.refreshMain();
      };
    });

    // アプリを閉じる・切り替えるとき、入力途中の内容をすぐ保存
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') App.ui.flushAll();
      else refreshToday();
    });
    window.addEventListener('pagehide', () => App.ui.flushAll());
    // 予定日時を過ぎたものを自動で隠すため、1分ごとに描き直す
    setInterval(() => { if (!App.ui.depth()) refreshToday(); }, 60000);

    App.refreshMain();
    if (!App.store.isOk()) App.ui.toast('このブラウザでは保存できません。プライベートブラウズを確認してください', 'error');
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.SNSBoard = window.SNSBoard || {});
