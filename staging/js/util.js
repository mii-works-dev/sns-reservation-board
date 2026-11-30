/* 共通の小さな道具 */
(function (App) {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');
  const dateKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseDateKey = (key) => {
    const p = String(key).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  };
  const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

  const U = {
    pad,
    dateKey,
    parseDateKey,
    WEEKDAYS,
    todayKey: () => dateKey(new Date()),
    addDays: (key, n) => {
      const d = parseDateKey(key);
      return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
    },
    weekday: (key) => parseDateKey(key).getDay(),
    formatDateJa: (key) => {
      const d = parseDateKey(key);
      return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WEEKDAYS[d.getDay()] + '）';
    },
    formatDateShort: (key) => {
      const d = parseDateKey(key);
      return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WEEKDAYS[d.getDay()] + '）';
    },
    formatDateTimeJa: (key, time) => U.formatDateJa(key) + (time ? ' ' + time : '（時刻未定）'),
    nowLabel: () => {
      const d = new Date();
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    },
    // 投稿予定日時（時刻未定ならその日の終わり）
    scheduledAt: (date, time) => {
      const d = parseDateKey(date);
      const t = String(time || '23:59').split(':').map(Number);
      d.setHours(t[0] || 0, t[1] || 0, 59, 0);
      return d;
    },
    esc: (s) =>
      String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;'),
    uid: (prefix) => (prefix || 'p_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    clone: (o) => JSON.parse(JSON.stringify(o)),
    byId: (list, id) => (list || []).find((x) => x.id === id) || null,
    // 見出しの照合用：全角半角・大文字小文字・空白や記号の違いをそろえる
    norm: (s) =>
      String(s || '')
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[\s・･()（）［］\[\]「」『』:：、,.。\-_/]/g, ''),
    debounce: (fn, ms) => {
      let t = null;
      const d = (...a) => {
        clearTimeout(t);
        t = setTimeout(() => { t = null; fn(...a); }, ms);
      };
      d.flush = (...a) => { if (t) { clearTimeout(t); t = null; fn(...a); } };
      d.cancel = () => { clearTimeout(t); t = null; };
      return d;
    },
  };

  // クリップボードへコピー（https / localhost。だめなら古い方法）
  U.copyText = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* 下の方法へ */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  };

  // iPhone などの共有シート（Claude などのアプリへ渡す）。使えない環境では false
  U.canShare = () => typeof navigator.share === 'function';
  U.shareText = async (title, text) => {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (e) {
      return e && e.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  };

  // 本文の最初の空でない1行
  U.firstLine = (text) => {
    const line = String(text || '').split(/\r?\n/).find((l) => l.trim());
    return line ? line.trim() : '';
  };
  // 記事本文からタイトル候補（先頭の空でない行。Markdownの「# 」などの見出し記号は外す）
  U.titleFromArticle = (text) => U.firstLine(text).replace(/^#{1,6}\s+/, '').replace(/^【(.+)】$/, '$1').trim();

  // ハッシュタグの抽出（日本語・全角＃対応。URLの # や数字だけのものは除外）
  const HASHTAG_RE = /(^|[^\p{L}\p{N}\p{M}_&\/#＃])[#＃]([\p{L}\p{N}\p{M}_]+)/gu;
  U.extractHashtags = (text) => {
    const out = [];
    let m;
    HASHTAG_RE.lastIndex = 0;
    while ((m = HASHTAG_RE.exec(String(text || ''))) !== null) {
      if (/^\p{N}+$/u.test(m[2])) continue;
      const tag = '#' + m[2];
      if (!out.includes(tag)) out.push(tag);
    }
    return out;
  };

  App.util = U;
})(window.SNSBoard = window.SNSBoard || {});
