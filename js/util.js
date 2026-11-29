(function (App) {
  'use strict';

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseDateKey(key) {
    var p = String(key).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function todayKey() {
    return dateKey(new Date());
  }

  var WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

  function formatDateJa(key) {
    var d = parseDateKey(key);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function formatDateShort(key) {
    var d = parseDateKey(key);
    return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WEEKDAYS[d.getDay()] + '）';
  }

  function formatDateTimeJa(key, time) {
    return formatDateJa(key) + (time ? ' ' + time : '（時刻未定）');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid() {
    return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function findById(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      /* フォールバックへ */
    }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  App.util = {
    pad: pad,
    dateKey: dateKey,
    parseDateKey: parseDateKey,
    todayKey: todayKey,
    WEEKDAYS: WEEKDAYS,
    formatDateJa: formatDateJa,
    formatDateShort: formatDateShort,
    formatDateTimeJa: formatDateTimeJa,
    esc: esc,
    uid: uid,
    findById: findById,
    copyText: copyText,
  };

  App.sns = function (id) {
    return findById(App.SNS_LIST, id) || { id: id, name: id };
  };
  App.status = function (id) {
    return findById(App.STATUS_LIST, id) || App.STATUS_LIST[0];
  };
  App.media = function (id) {
    return findById(App.MEDIA_TYPES, id) || App.MEDIA_TYPES[0];
  };
  // 担当者（AI・本人の両方）を id で取得
  App.agent = function (id) {
    return findById(App.ASSIGNEES, id);
  };
  // 日付キーに n 日足した日付キー
  App.util.addDays = function (key, n) {
    var d = parseDateKey(key);
    return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  };

  // Claudeへの公開依頼の対象か（シニアねこ・金曜・記事作成済みの3つをすべて満たす投稿だけ）
  App.needsPublishRequest = function (p) {
    var R = App.PUBLISH_REMINDER;
    return !!p &&
      p.articleDone === true &&
      p.category === R.category &&
      parseDateKey(p.date).getDay() === R.weekday;
  };

  /*
   * その日が「Claudeに記事公開をお願いする」日にあたる記事の一覧
   * 例：12/4（金）・シニアねこと、ゆっくり。・記事作成済み → 12/3（木）に表示
   */
  App.publishRemindersOn = function (key, posts) {
    var target = App.util.addDays(key, App.PUBLISH_REMINDER.daysBefore);
    return (posts || []).filter(function (p) { return p.date === target && App.needsPublishRequest(p); });
  };

  App.category = function (id) {
    return findById(App.CATEGORY_LIST, id);
  };

  // 本文の最初の空でない1行（タイトルの自動入力用）
  App.firstLine = function (text) {
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].trim();
      if (s) return s;
    }
    return '';
  };

  /*
   * 本文中のハッシュタグを出現順・重複なしで取り出す（日本語対応）
   * - 半角 # と全角 ＃ の両方を認識し、結果は半角 # にそろえる
   * - URL の #（例 https://example.com/a#b）や数字だけのもの（#1）は除外
   */
  var HASHTAG_RE = /(^|[^\p{L}\p{N}\p{M}_&\/#＃])[#＃]([\p{L}\p{N}\p{M}_]+)/gu;
  App.extractHashtags = function (text) {
    var out = [];
    var m;
    HASHTAG_RE.lastIndex = 0;
    while ((m = HASHTAG_RE.exec(String(text || ''))) !== null) {
      var tag = '#' + m[2];
      if (/^\p{N}+$/u.test(m[2])) continue;
      if (out.indexOf(tag) < 0) out.push(tag);
    }
    return out;
  };
})(window.SNSBoard = window.SNSBoard || {});
