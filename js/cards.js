/* 投稿カード表示 */
(function (App) {
  'use strict';

  var U = App.util;

  // 投稿ごとの指定があればそれを、なければSNSの既定AIを「最初に選ばれた状態」にする
  function assignedLabel(pl) {
    return App.agent(pl.aiId) ? 'この投稿の担当' : '既定';
  }

  function renderAiMenu(post, pl) {
    var assigned = App.assignedAgent(pl);
    // 並び順は config.js の順のまま固定。見た目もすべて同じボタンで、選ばれた状態だけ強調する。
    return (
      '<div class="ai-menu" role="menu" aria-label="渡す相手を選択" hidden>' +
      App.AI_AGENTS
        .map(function (a) {
          var isAssigned = assigned && a.id === assigned.id;
          return (
            '<button type="button" role="menuitem" class="ai-choice' + (isAssigned ? ' is-preselected' : '') + '" data-action="handoff"' +
            ' data-id="' + U.esc(post.id) + '" data-sns="' + U.esc(pl.sns) + '" data-agent="' + U.esc(a.id) + '"' +
            (isAssigned ? ' data-preselected="true"' : '') + '>' +
            U.esc(a.name) + 'に渡す' +
            (isAssigned ? '<span class="ai-assigned">' + assignedLabel(pl) + '</span>' : '') +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function renderPlatformRow(post, pl) {
    var assigned = App.assignedAgent(pl);
    var statusOptions = App.STATUS_LIST.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === pl.status ? ' selected' : '') + '>' + U.esc(s.label) + '</option>';
    }).join('');
    // 「AIに渡す」は予約前（未予約・作成済み）のときだけ。担当が本人（みい）のSNSは対象外。
    var canHandoff = App.isBeforeReserve(pl.status) && !(assigned && !App.isAi(assigned));
    return (
      '<li class="pf-row st-' + U.esc(pl.status) + '">' +
      '<span class="pf-name">' + U.esc(App.sns(pl.sns).name) + '</span>' +
      '<label class="pf-status"><span class="visually-hidden">' + U.esc(App.sns(pl.sns).name) + 'の予約状態</span>' +
      '<select data-action="status" data-id="' + U.esc(post.id) + '" data-sns="' + U.esc(pl.sns) + '">' +
      statusOptions + '</select></label>' +
      '<span class="pf-ai">' + (assigned ? '担当：' + U.esc(assigned.name) + '（' + assignedLabel(pl) + '）' : '担当：未設定') + '</span>' +
      (canHandoff
        ? '<span class="pf-handoff"><button type="button" class="btn btn-small" data-action="toggle-ai" aria-haspopup="menu" aria-expanded="false">AIに渡す</button>' +
          renderAiMenu(post, pl) + '</span>'
        : '') +
      '</li>'
    );
  }

  function renderCard(post, opt) {
    var today = U.todayKey();
    var overdue = post.date < today && App.hasUnreserved(post);
    var media = App.media(post.media.type);
    var cat = App.category(post.category);
    return (
      '<article class="card' + (App.hasUnreserved(post) ? ' has-unreserved' : '') + '" data-post-id="' + U.esc(post.id) + '">' +
      '<header class="card-head">' +
      '<div class="card-when">' +
      (opt.showDate ? '<span class="card-date">' + U.esc(U.formatDateShort(post.date)) + '</span>' : '') +
      '<span class="card-time">' + U.esc(post.time || '時刻未定') + '</span>' +
      (overdue ? '<span class="tag tag-warn">予約漏れ</span>' : '') +
      (cat ? '<span class="tag tag-cat">' + U.esc(cat.name) + '</span>' : '') +
      '</div>' +
      '<h3 class="card-title">' + U.esc(post.title || '（無題）') + '</h3>' +
      '<div class="card-actions">' +
      '<button type="button" class="btn btn-small" data-action="edit" data-id="' + U.esc(post.id) + '">編集</button>' +
      '<button type="button" class="btn btn-small" data-action="duplicate" data-id="' + U.esc(post.id) + '">複製</button>' +
      '<button type="button" class="btn btn-small btn-danger" data-action="delete" data-id="' + U.esc(post.id) + '">削除</button>' +
      '</div>' +
      '</header>' +
      (post.body ? '<p class="card-body">' + U.esc(post.body) + '</p>' : '<p class="card-body is-empty">本文なし</p>') +
      '<dl class="card-meta">' +
      // 記事の作成状況（一覧だけで分かるよう、情報エリアの先頭に表示）
      '<div class="meta-article"><dt>記事</dt><dd class="' + (post.articleDone ? 'is-done' : 'is-todo') + '">' +
      (post.articleDone ? '作成済み' : '未作成') + '</dd></div>' +
      '<div><dt>メディア</dt><dd>' + U.esc(media.label) + (post.media.memo ? '：' + U.esc(post.media.memo) : '') + '</dd></div>' +
      (post.hashtags ? '<div><dt>ハッシュタグ</dt><dd>' + U.esc(post.hashtags) + '</dd></div>' : '') +
      '<div><dt>本文そのまま</dt><dd>' + (post.keepBodyAsIs ? 'はい' : 'いいえ') + '</dd></div>' +
      (post.notes ? '<div><dt>補足</dt><dd>' + U.esc(post.notes) + '</dd></div>' : '') +
      '</dl>' +
      '<ul class="pf-list" aria-label="SNSごとの予約状態">' +
      (post.platforms.length
        ? post.platforms.map(function (pl) { return renderPlatformRow(post, pl); }).join('')
        : '<li class="pf-row is-empty">投稿先が未設定です</li>') +
      '</ul>' +
      '</article>'
    );
  }

  App.renderCards = function (el, posts, opt) {
    if (!posts.length) {
      el.innerHTML = '<p class="empty">' + U.esc(opt.emptyText || '投稿はありません') + '</p>';
      return;
    }
    el.innerHTML = posts.map(function (p) { return renderCard(p, opt); }).join('');
  };
})(window.SNSBoard = window.SNSBoard || {});
