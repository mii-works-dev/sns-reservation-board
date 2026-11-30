/* 文章まわり：AIへの依頼文・Claudeへの公開依頼文・投稿文のコピー・一括取り込みの解析 */
(function (App) {
  'use strict';

  const U = App.util;
  const orNone = (s) => (String(s || '').trim() ? String(s).trim() : 'なし');

  // ハッシュタグ欄の表示（本文にすでにあるタグは「本文への追加は不要」と添える）
  function hashtagsText(t) {
    const field = String(t.hashtags || '').trim();
    if (!field) return 'なし';
    const tags = U.extractHashtags(field);
    const inBody = U.extractHashtags(t.body);
    const dup = tags.filter((x) => inBody.includes(x));
    if (!dup.length) return field;
    if (dup.length === tags.length) return field + '\n（すべて本文内に記載済みのため、本文への追加は不要）';
    return field + '\n（' + dup.join(' ') + ' は本文内に記載済みのため、本文への追加は不要）';
  }

  /*
   * 担当AIへの一括依頼文。items = [{ post, target }]
   * 投稿先ごとに区切り線と番号を付けて、文章を混同しないようにする
   */
  function requestText(agent, items) {
    const line = '━━━━━━━━━━━━━━━━';
    const head = [
      '【SNS予約投稿の依頼】' + (items.length > 1 ? '（全' + items.length + '件）' : ''),
      '担当AI：' + agent.name,
      items.length > 1 ? '※ 投稿先ごとに区切っています。それぞれの本文を混ぜないようにお願いします。' : '',
    ].filter(Boolean);
    const blocks = items.map(({ post, target }, i) => {
      const dest = App.destination(target.destId);
      return [
        line,
        '■ ' + (i + 1) + '件目：' + App.targetLabel(target),
        'SNS：' + (dest ? (dest.sns === 'other' ? dest.snsName || 'その他' : App.snsType(dest.sns).name) : '不明'),
        'アカウント：' + (dest && dest.account ? dest.account : '（指定なし）'),
        '投稿日時：' + U.formatDateTimeJa(post.date, post.time),
        'タイトル：' + orNone(post.title),
        '本文：',
        orNone(target.body),
        'ハッシュタグ：',
        hashtagsText(target),
        '画像メモ：' + orNone(target.mediaMemo),
        '記事作成済み：' + (post.articleDone ? 'はい' : 'いいえ'),
        '本文を変更せずそのまま予約：' + (post.keepBodyAsIs ? 'はい' : 'いいえ'),
        '補足：' + orNone(post.notes),
      ].join('\n');
    });
    return head.concat(blocks, [line]).join('\n');
  }

  // Claude への記事公開依頼文
  function claudeText(posts) {
    const lines = ['【記事公開のお願い】', '次の記事の公開をお願いします。', ''];
    posts.forEach((p, i) => {
      if (posts.length > 1) lines.push('■ ' + (i + 1) + '件目');
      lines.push('記事タイトル：' + orNone(p.title));
      lines.push('カテゴリ：' + App.categoryName(p.category));
      lines.push('公開予定日：' + U.formatDateTimeJa(p.date, p.time));
      if (p.notes) lines.push('補足：' + p.notes);
      lines.push('');
    });
    lines.push('よろしくお願いします。');
    return lines.join('\n');
  }

  // 自分で投稿する用（X など）：本文＋本文にないハッシュタグだけを最後に足す
  function postText(t) {
    const body = String(t.body || '').replace(/\s+$/, '');
    const inBody = U.extractHashtags(body);
    const missing = U.extractHashtags(t.hashtags).filter((x) => !inBody.includes(x));
    return missing.length ? body + (body ? '\n\n' : '') + missing.join(' ') : body;
  }

  /* ---------- 一括取り込み ---------- */

  // 見出しの文字から投稿先を探す。candidates = 探す対象の投稿先（その投稿のもの）
  function matchDestination(heading, candidates) {
    const h = U.norm(heading);
    if (!h) return null;
    // 1) 表示名・別名とそのまま一致
    const exact = candidates.find((d) => {
      const names = [App.destLabel(d)].concat(String(d.aliases || '').split(/[,、]/).map((a) => (App.snsType(d.sns).name + a)));
      return names.some((n) => U.norm(n) === h);
    });
    if (exact) return exact;
    // 2) SNS の種類を判定（ストーリーを先に見る：「インスタストーリー」対策）
    const sns = App.SNS_TYPES.find((s) => s.aliases.some((a) => h.includes(U.norm(a))));
    const sameSns = candidates.filter((d) => (sns ? d.sns === sns.id : d.sns === 'other' && h.includes(U.norm(d.snsName))));
    if (!sameSns.length) return null;
    // 3) アカウント名・別名が入っているか
    const withAccount = sameSns.filter((d) => {
      const names = [d.account].concat(String(d.aliases || '').split(/[,、]/)).map(U.norm).filter(Boolean);
      return names.some((n) => h.includes(n));
    });
    if (withAccount.length === 1) return withAccount[0];
    if (withAccount.length > 1) return null;
    // 4) アカウントの指定がなく、その SNS の投稿先が1つだけならそれ
    return sameSns.length === 1 ? sameSns[0] : null;
  }

  const HEADING_RES = [
    /^\s*【(.+?)】\s*$/,
    /^\s*\[(.+?)\]\s*$/,
    /^\s*#{1,4}\s+(.+?)\s*$/, // Markdown の見出し（「#タグ」のような空白なしは見出しにしない）
    /^\s*[■◆●▼]\s*(.+?)\s*$/,
  ];

  /*
   * 見出し付きテキストを投稿先ごとに分ける
   * 戻り値 [{ heading, dest|null, body, hashtags }]（見出しの前の文章は無視）
   */
  function parseHeadingText(text, candidates) {
    const sections = [];
    let cur = null;
    String(text || '').split(/\r?\n/).forEach((line) => {
      let heading = null;
      for (const re of HEADING_RES) {
        const m = re.exec(line);
        if (m) { heading = m[1]; break; }
      }
      // 「Bluesky：」のように見出しだけの行（投稿先に一致する場合のみ）
      if (!heading) {
        const m = /^\s*(.{1,30}?)\s*[:：]\s*$/.exec(line);
        if (m && matchDestination(m[1], candidates)) heading = m[1];
      }
      if (heading) {
        cur = { heading, dest: matchDestination(heading, candidates), lines: [] };
        sections.push(cur);
      } else if (cur) {
        cur.lines.push(line);
      }
    });
    return sections.map((s) => {
      const body = s.lines.join('\n').replace(/^\s*\n+|\s+$/g, '');
      return { heading: s.heading, dest: s.dest, body, hashtags: U.extractHashtags(body).join(' ') };
    });
  }

  /*
   * JSON の一括取り込み。次のどちらの形も読める
   *  ① { "targets": [ { "to": "Instagram 猫垢", "body": "…", "hashtags": "…", "mediaMemo": "…" } ] }
   *  ② { "Instagram 猫垢": "本文…", "Bluesky": { "body": "…", "hashtags": "…" } }
   */
  function parseImportJson(text, candidates) {
    const data = JSON.parse(text);
    let rows = [];
    const list = Array.isArray(data) ? data : Array.isArray(data.targets) ? data.targets : null;
    if (list) {
      rows = list.map((r) => ({ heading: String(r.to || r.destination || r.sns || ''), body: String(r.body || ''), hashtags: r.hashtags, mediaMemo: r.mediaMemo }));
    } else if (data && typeof data === 'object') {
      rows = Object.keys(data).map((k) => {
        const v = data[k];
        return typeof v === 'string' ? { heading: k, body: v } : { heading: k, body: String((v && v.body) || ''), hashtags: v && v.hashtags, mediaMemo: v && v.mediaMemo };
      });
    }
    return rows.map((r) => ({
      heading: r.heading,
      dest: matchDestination(r.heading, candidates),
      body: r.body.replace(/\s+$/, ''),
      hashtags: r.hashtags != null ? String(r.hashtags) : U.extractHashtags(r.body).join(' '),
      mediaMemo: r.mediaMemo != null ? String(r.mediaMemo) : undefined,
    }));
  }

  App.text = { hashtagsText, requestText, claudeText, postText, matchDestination, parseHeadingText, parseImportJson };
})(window.SNSBoard = window.SNSBoard || {});
