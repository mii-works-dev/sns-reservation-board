/*
 * 「AIに渡す」コピー形式
 *
 * App.formatters にキーを追加すると、config.js の ASSIGNEES（type: 'ai'）の formatter で選べます。
 * 各 formatter は ctx（下記 buildHandoffContext の戻り値）を受け取り、文字列を返します。
 */
(function (App) {
  'use strict';

  function orNone(s) {
    s = String(s || '').trim();
    return s ? s : 'なし';
  }

  /*
   * ハッシュタグ欄の表示
   * 本文はそのままコピーし、ハッシュタグは情報として示すだけ。
   * 本文内にすでにあるタグには「本文への追加は不要」と添えて、二重に付けられないようにする。
   */
  function hashtagsText(post) {
    var field = String(post.hashtags || '').trim();
    if (!field) return 'なし';
    var tags = App.extractHashtags(field);
    var inBody = App.extractHashtags(post.body);
    var dup = tags.filter(function (t) { return inBody.indexOf(t) >= 0; });
    if (!dup.length) return field;
    if (dup.length === tags.length) return field + '\n（すべて本文内に記載済みのため、本文への追加は不要）';
    return field + '\n（' + dup.join(' ') + ' は本文内に記載済みのため、本文への追加は不要）';
  }

  App.buildHandoffContext = function (post, snsId, agent) {
    return {
      post: post,
      agent: agent,
      agentName: agent.name,
      snsName: App.sns(snsId).name,
      dateTime: App.util.formatDateTimeJa(post.date, post.time),
      title: post.title,
      body: post.body,
      mediaLabel: App.media(post.media.type).label,
      mediaMemo: post.media.memo,
      hashtags: post.hashtags,
      hashtagsText: hashtagsText(post),
      keepBodyAsIs: post.keepBodyAsIs,
      articleDone: post.articleDone === true,
      notes: post.notes,
    };
  };

  App.formatters = {
    // 基本形式
    standard: function (ctx) {
      return [
        '【SNS予約投稿】',
        '担当AI：',
        ctx.agentName,
        '投稿先：',
        ctx.snsName,
        '投稿日時：',
        ctx.dateTime,
        'タイトル：',
        orNone(ctx.title),
        '本文：',
        orNone(ctx.body),
        'メディア：',
        ctx.mediaLabel,
        'メディアメモ：',
        orNone(ctx.mediaMemo),
        'ハッシュタグ：',
        ctx.hashtagsText,
        '記事作成済み：' + (ctx.articleDone ? 'はい' : 'いいえ'),
        '本文を変更せずそのまま予約：',
        ctx.keepBodyAsIs ? 'はい' : 'いいえ',
        '補足：',
        orNone(ctx.notes),
      ].join('\n');
    },
  };

  App.buildHandoffText = function (post, snsId, agent) {
    var fmt =
      typeof agent.formatter === 'function'
        ? agent.formatter
        : App.formatters[agent.formatter] || App.formatters.standard;
    return fmt(App.buildHandoffContext(post, snsId, agent));
  };
})(window.SNSBoard = window.SNSBoard || {});
