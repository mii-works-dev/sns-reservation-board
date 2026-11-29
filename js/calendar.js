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
      '<span class="cal-post' + (unres ? ' has-unreserved' : '') + (p.articleDone ? ' is-article-done' : '') + '"' +
      ' data-post-id="' + U.esc(p.id) + '">' +
      // 記事作成済みの投稿は、タイトルの上に「作成済み」を出す（予定日に紐づく状態）
      (p.articleDone
        ? '<span class="cal-done"><span class="cd-l">作成</span><span class="cd-l">済み</span></span>'
        : '') +
      '<span class="cal-title">' +
      (unres ? '<span class="cal-warn" aria-label="予約前のSNSあり">!</span>' : '') +
      U.esc(p.title || '（無題）') +
      '</span>' +
      snsLines +
      '</span>'
    );
  }

  function renderPublishReminder(items) {
    if (!items.length) return '';
    var R = App.PUBLISH_REMINDER;
    var titles = items.map(function (p) { return p.title || '（無題）'; }).join('、');
    return (
      '<span class="cal-reminder" title="' + U.esc(R.message + '：' + titles) + '">' +
      '<span class="rm-full">' + U.esc(R.label) + '</span>' +
      '<span class="rm-short"><span class="rm-l">' + U.esc(R.shortLabel[0]) + '</span>' +
      '<span class="rm-l">' + U.esc(R.shortLabel[1]) + '</span></span>' +
      '</span>'
    );
  }

  /**
   * @param {HTMLElement} el
   * @param {{year:number, month:number, selected:string, posts:Array, allPosts:Array}} opt
   *   month は 0始まり。posts = マスに表示する投稿（絞り込み後）、
   *   allPosts = 公開前日のリマインダー計算に使う全投稿
   */
  App.renderCalendar = function (el, opt) {
    var today = U.todayKey();
    var map = postsByDate(opt.posts);
    var allPosts = opt.allPosts || opt.posts;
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

      // 記事作成済みの投稿の予定日の前日 → 「Claudeに公開依頼」
      var publishItems = App.publishRemindersOn(key, allPosts);
      if (publishItems.length) cls.push('has-reminder');

      var label = (d.getMonth() + 1) + '月' + d.getDate() + '日' +
        (publishItems.length ? ' ' + App.PUBLISH_REMINDER.message : '') +
        (list.length ? ' 投稿' + list.length + '件' : '') +
        (list.some(function (p) { return p.articleDone; }) ? ' 記事作成済みあり' : '') +
        (list.some(App.hasUnreserved) ? ' 予約前のSNSあり' : '');

      html +=
        '<button type="button" class="' + cls.join(' ') + '" data-date="' + key + '" aria-label="' + label + '"' +
        (key === opt.selected ? ' aria-pressed="true"' : '') + '>' +
        '<span class="cal-dayrow"><span class="cal-day">' + d.getDate() + '</span>' + renderPublishReminder(publishItems) + '</span>' +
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
