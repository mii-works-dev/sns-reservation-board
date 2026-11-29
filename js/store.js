/*
 * 投稿データの保存（ブラウザの localStorage）
 *
 * 投稿データの基本構造:
 * {
 *   id: 'p_xxx',
 *   title: 'シニアねこ記事',
 *   category: 'senior-neko',     // config.js の CATEGORY_LIST の id（空 = 未設定）
 *   date: '2026-11-29',          // 投稿日（YYYY-MM-DD）
 *   time: '19:00',               // 投稿時刻（空なら時刻未定）
 *   body: '本文',
 *   hashtags: '#ねこ #シニア猫',
 *   media: { type: 'image', memo: '1枚目は寝顔' },  // type: config.js の MEDIA_TYPES
 *   keepBodyAsIs: true,          // 本文を変更せずそのまま予約
 *   articleDone: false,          // 記事作成済み（項目がないデータは false）
 *   notes: '補足',
 *   platforms: [                 // SNSごとの予約状態
 *     { sns: 'x', status: 'reserved', aiId: '' },     // aiId 空 = SNSの既定担当（aiId は担当者id。'mii' など本人も可）
 *     { sns: 'bluesky', status: 'unreserved', aiId: 'ren' }
 *   ],
 *   createdAt: ISO文字列, updatedAt: ISO文字列
 * }
 */
(function (App) {
  'use strict';

  var KEY = 'sns-reservation-board.v1';
  var data = { version: 1, posts: [] };
  var storageOk = true;

  function normalizePost(p) {
    p = p || {};
    var now = new Date().toISOString();
    return {
      id: p.id || App.util.uid(),
      title: String(p.title || ''),
      category: String(p.category || ''), // config.js の CATEGORY_LIST の id（以前のデータは空 = 未設定）
      date: String(p.date || App.util.todayKey()),
      time: String(p.time || ''),
      body: String(p.body || ''),
      hashtags: String(p.hashtags || ''),
      media: {
        type: (p.media && p.media.type) || 'none',
        memo: String((p.media && p.media.memo) || ''),
      },
      keepBodyAsIs: p.keepBodyAsIs !== false,
      articleDone: p.articleDone === true, // 記事作成済み（以前のデータ・古いバックアップは「いいえ」）
      notes: String(p.notes || ''),
      platforms: Array.isArray(p.platforms)
        ? p.platforms.map(function (pl) {
            return {
              sns: String(pl.sns),
              // 状態（unreserved / drafted / reserved / posted）。不明な値・未指定は「未予約」
              status: App.util.findById(App.STATUS_LIST, pl.status) ? pl.status : 'unreserved',
              aiId: pl.aiId || '',
            };
          })
        : [],
      createdAt: p.createdAt || now,
      updatedAt: p.updatedAt || now,
    };
  }

  function samplePosts() {
    var t = new Date();
    var in2 = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 2);
    return [
      normalizePost({
        title: 'シニアねこ記事（サンプル）',
        date: App.util.dateKey(in2),
        time: '19:00',
        body: 'これはサンプルの投稿です。\n編集または削除して使ってください。',
        hashtags: '#ねこ #シニア猫',
        media: { type: 'image', memo: '1枚目は寝顔の写真' },
        keepBodyAsIs: true,
        notes: '',
        platforms: [
          { sns: 'x', status: 'reserved' },
          { sns: 'instagram', status: 'reserved' },
          { sns: 'bluesky', status: 'unreserved' },
        ],
      }),
    ];
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        data = { version: 1, posts: (parsed.posts || []).map(normalizePost) };
        return;
      }
      data = { version: 1, posts: samplePosts() };
      save();
    } catch (e) {
      storageOk = false;
      data = { version: 1, posts: samplePosts() };
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
    return storageOk;
  }

  function sortPosts(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var ta = a.time || '99:99';
      var tb = b.time || '99:99';
      if (ta !== tb) return ta < tb ? -1 : 1;
      return a.createdAt < b.createdAt ? -1 : 1;
    });
  }

  App.store = {
    load: load,
    isStorageOk: function () {
      return storageOk;
    },
    all: function () {
      return sortPosts(data.posts);
    },
    get: function (id) {
      return App.util.findById(data.posts, id);
    },
    upsert: function (post) {
      var p = normalizePost(post);
      p.updatedAt = new Date().toISOString();
      var i = data.posts.findIndex(function (x) {
        return x.id === p.id;
      });
      if (i >= 0) data.posts[i] = p;
      else data.posts.push(p);
      return save();
    },
    remove: function (id) {
      data.posts = data.posts.filter(function (x) {
        return x.id !== id;
      });
      return save();
    },
    /*
     * バックアップ用のJSON文字列
     * version 2 から settings（SNSごとの既定AI）を含む。
     * version 1（posts のみ）のファイルも引き続き読み込める。
     */
    exportJSON: function () {
      return JSON.stringify(
        {
          app: 'sns-reservation-board',
          version: 2,
          exportedAt: new Date().toISOString(),
          posts: data.posts,
          settings: { defaultAiBySns: App.settings.getAllDefaultAiIds() },
        },
        null,
        2
      );
    },
    /*
     * バックアップファイルの中身を解析（失敗時は例外）
     * 戻り値: { posts: [...], defaultAiBySns: { snsId: aiId|'' } | null }
     *   defaultAiBySns が null = 旧形式などでAI設定が含まれていない
     */
    parseBackup: function (text) {
      var parsed = JSON.parse(text);
      var posts = Array.isArray(parsed) ? parsed : parsed && parsed.posts;
      if (!Array.isArray(posts)) throw new Error('投稿データが見つかりません');
      var rawMap = !Array.isArray(parsed) && parsed.settings && parsed.settings.defaultAiBySns;
      var map = null;
      if (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) {
        map = {};
        App.SNS_LIST.forEach(function (s) {
          if (!Object.prototype.hasOwnProperty.call(rawMap, s.id)) return;
          var id = rawMap[s.id];
          // 今のアプリに存在しないAIは無視（そのSNSは現在の設定を残す）
          if (id === '' || App.agent(id)) map[s.id] = id;
        });
        if (!Object.keys(map).length) map = null;
      }
      return {
        posts: posts
          .filter(function (p) { return p && typeof p === 'object'; })
          .map(normalizePost),
        defaultAiBySns: map,
      };
    },
    /**
     * mode: 'replace' = 今のデータをすべて置き換える
     *       'merge'   = 追加する（同じIDの投稿はファイルの内容で上書き）
     */
    importPosts: function (posts, mode) {
      if (mode === 'replace') {
        data.posts = posts.slice();
      } else {
        posts.forEach(function (p) {
          var i = data.posts.findIndex(function (x) { return x.id === p.id; });
          if (i >= 0) data.posts[i] = p;
          else data.posts.push(p);
        });
      }
      return save();
    },
    getLastBackupAt: function () {
      try { return localStorage.getItem(KEY + '.lastBackupAt') || ''; } catch (e) { return ''; }
    },
    setLastBackupAt: function (iso) {
      try { localStorage.setItem(KEY + '.lastBackupAt', iso); } catch (e) { /* 無視 */ }
    },
    setPlatformStatus: function (id, sns, status) {
      var p = App.util.findById(data.posts, id);
      if (!p) return false;
      p.platforms.forEach(function (pl) {
        if (pl.sns === sns) pl.status = status;
      });
      p.updatedAt = new Date().toISOString();
      return save();
    },
  };

  /*
   * 設定（SNSごとの既定の担当AI）
   * localStorage の別キーに { version: 1, defaultAiBySns: { bluesky: 'ren', ... } } として保存。
   * 保存されていないSNSは config.js の DEFAULT_AI_BY_SNS を使う。
   * 値 '' は「未設定」を明示的に選んだ状態。
   */
  var SETTINGS_KEY = KEY + '.settings';
  var settings = { defaultAiBySns: {} };

  App.settings = {
    load: function () {
      try {
        var raw = localStorage.getItem(SETTINGS_KEY);
        var parsed = raw ? JSON.parse(raw) : null;
        settings = {
          defaultAiBySns: (parsed && typeof parsed.defaultAiBySns === 'object' && parsed.defaultAiBySns) || {},
        };
      } catch (e) {
        settings = { defaultAiBySns: {} };
      }
    },
    // そのSNSの既定AIのid（未設定なら ''）
    getDefaultAiId: function (sns) {
      var map = settings.defaultAiBySns;
      var id = Object.prototype.hasOwnProperty.call(map, sns) ? map[sns] : App.DEFAULT_AI_BY_SNS[sns];
      return App.agent(id) ? id : '';
    },
    // 全SNSの既定AIのid（config の初期値も反映済みの実際の値）
    getAllDefaultAiIds: function () {
      var out = {};
      App.SNS_LIST.forEach(function (s) {
        out[s.id] = App.settings.getDefaultAiId(s.id);
      });
      return out;
    },
    // バックアップの設定を適用する。含まれていないSNSは現在の設定のまま。
    applyBackupDefaults: function (partial) {
      var map = App.settings.getAllDefaultAiIds();
      Object.keys(partial || {}).forEach(function (k) {
        map[k] = partial[k];
      });
      return App.settings.setDefaultAiBySns(map);
    },
    // バックアップの設定のうち、現在と異なるSNSの一覧 [{sns, from, to}]
    diffDefaults: function (partial) {
      var current = App.settings.getAllDefaultAiIds();
      return Object.keys(partial || {})
        .filter(function (k) { return current[k] !== partial[k]; })
        .map(function (k) { return { sns: k, from: current[k], to: partial[k] }; });
    },
    // map: { snsId: aiId | '' }
    setDefaultAiBySns: function (map) {
      var clean = {};
      App.SNS_LIST.forEach(function (s) {
        var id = map[s.id];
        clean[s.id] = App.agent(id) ? id : '';
      });
      settings.defaultAiBySns = clean;
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, defaultAiBySns: clean }));
        return true;
      } catch (e) {
        return false;
      }
    },
  };

  App.defaultAgentForSns = function (sns) {
    return App.agent(App.settings.getDefaultAiId(sns));
  };

  // 投稿・SNSの組み合わせに対する担当AI（投稿ごとの指定 → SNSの既定）
  App.assignedAgent = function (platform) {
    return App.agent(platform.aiId) || App.defaultAgentForSns(platform.sns) || null;
  };

  // まだ予約していない状態か（未予約・作成済み）
  App.isBeforeReserve = function (status) {
    var s = App.util.findById(App.STATUS_LIST, status);
    return !!(s && s.beforeReserve);
  };

  // 予約前（未予約・作成済み）のSNSが残っている投稿か
  App.hasUnreserved = function (post) {
    return post.platforms.some(function (pl) {
      return App.isBeforeReserve(pl.status);
    });
  };
})(window.SNSBoard = window.SNSBoard || {});
