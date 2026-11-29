/* 月間カレンダー表示 */
(function (App) {
  'use strict';

  var U = App.util;
  var MAX_POSTS_PER_CELL = 3;

  function postsByDate(posts) {
    var map = {};
    posts.forEach(function (p) {
      (map[p.date] = map[p.date] || []).push(p);
    });
    return map;
  }

  function renderCalPost(p) {
    var unres = App.hasUnreserved(p);
    var snsLines = p.platforms
      .map(function (pl) {
        var st = App.status(pl.status);
        return (
          '<span class="cal-sns st-' + U.esc(pl.status) + '">' +
          U.esc(App.sns(pl.sns).name) + ' ' + U.esc(st.calLabel) +
          '</span>'
        );
      })
      .join('');
    return (
      '<span class="cal-post' + (unres ? ' has-unreserved' : '') + '">' +
      '<span class="cal-title">' +
      (unres ? '<span class="cal-warn" aria-label="未予約あり">!</span>' : '') +
      U.esc(p.title || '（無題）') +
      '</span>' +
      snsLines +
      '</span>'
    );
  }

  /**
   * @param {HTMLElement} el
   * @param {{year:number, month:number, selected:string, posts:Array}} opt month は 0始まり
   */
  App.renderCalendar = function (el, opt) {
    var today = U.todayKey();
    var map = postsByDate(opt.posts);
    var first = new Date(opt.year, opt.month, 1);
    var start = new Date(opt.year, opt.month, 1 - first.getDay());
    var lastDate = new Date(opt.year, opt.month + 1, 0).getDate();
    var weeks = Math.ceil((first.getDay() + lastDate) / 7);

    var html = '<div class="cal-grid" role="grid">';
    U.WEEKDAYS.forEach(function (w, i) {
      html += '<div class="cal-head wd-' + i + '" role="columnheader">' + w + '</div>';
    });

    for (var i = 0; i < weeks * 7; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var key = U.dateKey(d);
      var list = map[key] || [];
      var cls = ['cal-cell', 'wd-' + d.getDay()];
      if (d.getMonth() !== opt.month) cls.push('other-month');
      if (key === today) cls.push('is-today');
      if (key === opt.selected) cls.push('is-selected');
      if (list.length) cls.push('has-posts');
      if (list.some(App.hasUnreserved)) cls.push('has-unreserved');

      var reminders = App.remindersOn(key);
      if (reminders.length) cls.push('has-reminder');
      // その日の投稿に1件でも「記事作成済み」があればバッジを出す
      var articleDone = list.some(function (p) { return p.articleDone === true; });
      if (articleDone) cls.push('has-article-done');

      var label = (d.getMonth() + 1) + '月' + d.getDate() + '日' +
        reminders.map(function (r) { return ' ' + r.label; }).join('') +
        (articleDone ? ' 記事作成済み' : '') +
        (list.length ? ' 投稿' + list.length + '件' : '') +
        (list.some(App.hasUnreserved) ? ' 未予約あり' : '');

      // 日付と同じ行に、毎週のリマインダー（記事公開など）を控えめに表示
      var reminderHtml = reminders.map(function (r) {
        return '<span class="cal-reminder" title="' + U.esc(r.description || r.label) + '">' +
          '<span class="rm-full">' + U.esc(r.label) + '</span>' +
          '<span class="rm-short">' + U.esc(r.shortLabel || r.label) + '</span>' +
          '</span>';
      }).join('');

      html +=
        '<button type="button" class="' + cls.join(' ') + '" data-date="' + key + '" aria-label="' + label + '"' +
        (key === opt.selected ? ' aria-pressed="true"' : '') + '>' +
        '<span class="cal-dayrow"><span class="cal-day">' + d.getDate() + '</span>' + reminderHtml +
        (articleDone
          ? '<span class="cal-article" title="記事作成済みの投稿があります"><span class="ad-full">記事作成済み</span><span class="ad-short"><span class="ad-l">作成</span><span class="ad-l">済み</span></span></span>'
          : '') +
        '</span>' +
        (list.length ? '<span class="cal-count">' + list.length + '</span>' : '') +
        list.slice(0, MAX_POSTS_PER_CELL).map(renderCalPost).join('') +
        (list.length > MAX_POSTS_PER_CELL
          ? '<span class="cal-more">ほか' + (list.length - MAX_POSTS_PER_CELL) + '件</span>'
          : '') +
        '</button>';
    }
    html += '</div>';
    el.innerHTML = html;
  };
})(window.SNSBoard = window.SNSBoard || {});
