/*
 * 月間カレンダー：予定はタイトルだけを、進捗の色を背景にして表示する
 *  ・記事そのものが作成済みならタイトルの横に ✓
 *  ・Claudeへの記事公開依頼は、前日（木曜）に淡い紫の予定として表示
 *  ・予定日時を過ぎたものは、showPast がオフなら表示しない（データは消さない）
 */
(function (App) {
  'use strict';

  const U = App.util;
  const MAX_PER_CELL = 4;

  App.postVisible = (p, showPast) => showPast || !App.isPast(p.date, p.time);

  App.renderCalendar = function (el, opt) {
    const today = U.todayKey();
    const byDate = {};
    opt.posts.forEach((p) => { (byDate[p.date] = byDate[p.date] || []).push(p); });
    const first = new Date(opt.year, opt.month, 1);
    const start = new Date(opt.year, opt.month, 1 - first.getDay());
    const last = new Date(opt.year, opt.month + 1, 0).getDate();
    const weeks = Math.ceil((first.getDay() + last) / 7);

    let html = '<div class="cal-grid">';
    U.WEEKDAYS.forEach((w, i) => { html += '<div class="cal-head wd-' + i + '">' + w + '</div>'; });
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = U.dateKey(d);
      const items = [];
      // Claude への公開依頼（依頼済みにしたもの・過ぎたものは出さない）
      if (opt.showClaude && (opt.showPast || !App.isPast(key, ''))) {
        App.claudeRequestsOn(key).forEach((p) => items.push({ kind: 'claude', post: p }));
        App.claudeTasksOn(key).forEach((t) => items.push({ kind: 'task', task: t }));
      }
      (byDate[key] || []).forEach((p) => items.push({ kind: 'post', post: p }));

      const cls = ['cal-cell', 'wd-' + d.getDay()];
      if (d.getMonth() !== opt.month) cls.push('other-month');
      if (key === today) cls.push('is-today');
      const label = (d.getMonth() + 1) + '月' + d.getDate() + '日' +
        items.map((it) => (it.kind === 'claude' ? ' ' + App.CLAUDE_REQUEST.label
          : it.kind === 'task' ? ' Claudeへの公開依頼：' + (it.task.title || '（無題）')
          : ' ' + (it.post.title || '（無題）') + ' ' + App.postStatus(it.post).label)).join('、');

      html += '<button type="button" class="' + cls.join(' ') + '" data-date="' + key + '" aria-label="' + U.esc(label) + '">' +
        '<span class="cal-day">' + d.getDate() + '</span>';
      items.slice(0, MAX_PER_CELL).forEach((it) => {
        if (it.kind === 'task') {
          html += '<span class="ev ev-claude" style="--ev-bg:' + App.CLAUDE_COLOR + '">' +
            '<span class="ev-full ev-title">公開依頼：' + U.esc(it.task.title || '（無題）') + '</span><span class="ev-short">公開依頼</span></span>';
        } else if (it.kind === 'claude') {
          html += '<span class="ev ev-claude" style="--ev-bg:' + App.CLAUDE_COLOR + '">' +
            '<span class="ev-full">Claudeに公開依頼</span><span class="ev-short">公開依頼</span></span>';
        } else {
          const p = it.post;
          const st = App.postStatus(p);
          const check = p.hasArticle === true && p.articleDone ? '<span class="ev-check" aria-label="記事作成済み">✓</span>' : '';
          html += '<span class="ev ev-' + st.id + (App.isPast(p.date, p.time) ? ' is-past' : '') + '" style="--ev-bg:' + st.color + '">' +
            '<span class="ev-title">' + U.esc(p.title || '（無題）') + '</span>' + check + '</span>';
        }
      });
      if (items.length > MAX_PER_CELL) html += '<span class="ev-more">ほか' + (items.length - MAX_PER_CELL) + '件</span>';
      html += '</button>';
    }
    el.innerHTML = html + '</div>';
  };

  // 凡例
  App.renderLegend = function (el) {
    el.innerHTML =
      App.STATUS_LIST.map((s) => '<span class="lg"><span class="lg-chip" style="background:' + s.color + '"></span>' + U.esc(s.label) + '</span>').join('') +
      '<span class="lg"><span class="lg-chip" style="background:' + App.CLAUDE_COLOR + '"></span>Claudeへの公開依頼</span>' +
      '<span class="lg"><span class="lg-check">✓</span>記事作成済み</span>';
  };
})(window.SNSBoard = window.SNSBoard || {});
