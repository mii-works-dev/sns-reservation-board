/*
 * 旧データ（v1/v2：本番の今の形式）→ 新データ（v3）の変換と、バックアップの読み書き
 *
 * 方針：情報を勝手に削除しない。
 *   ・投稿全体の本文・ハッシュタグ・画像メモは、各投稿先にコピーする（元の値は legacy に残す）
 *   ・状態：未予約→未作成 / 作成済み→作成済み / 予約済み→依頼・予約済み / 投稿済み→投稿済み
 *   ・Instagram / Threads はアカウントの区別がないので「猫垢」として引き継ぐ（後から変更可）
 *   ・記事を伴うか：記事作成済み→あり / 「シニアねこと、ゆっくり。」で記事未作成→未確認 / それ以外→なし
 */
(function (App) {
  'use strict';

  const U = App.util;
  const MEDIA_LABEL = { image: '画像あり', video: '動画あり', other: 'その他あり' };

  function legacyPost(old) {
    const media = old.media || {};
    const mediaText = [MEDIA_LABEL[media.type], media.memo].filter(Boolean).join('：');
    const articleDone = old.articleDone === true;
    const hasArticle = articleDone ? true : old.category === App.CLAUDE_REQUEST.category ? null : false;
    const targets = (Array.isArray(old.platforms) ? old.platforms : []).map((pl) => ({
      destId: App.LEGACY_SNS_TO_DESTINATION[pl.sns] || String(pl.sns || ''),
      assignee: pl.aiId || '',
      status: App.LEGACY_STATUS[pl.status] || 'todo',
      body: String(old.body || ''),
      hashtags: String(old.hashtags || ''),
      mediaMemo: mediaText,
      requestedAt: '',
    }));
    return App.normalizePost({
      id: old.id,
      date: old.date,
      time: old.time,
      title: old.title,
      category: old.category,
      hasArticle,
      articleDone,
      keepBodyAsIs: old.keepBodyAsIs,
      notes: old.notes,
      targets,
      createdAt: old.createdAt,
      updatedAt: old.updatedAt,
      // 元の値はそのまま残す（削除しない）
      legacy: {
        fromVersion: 2,
        body: old.body || '',
        hashtags: old.hashtags || '',
        media: old.media || null,
        platforms: old.platforms || [],
      },
    });
  }

  // 旧設定（SNSごとの既定の担当）を新しい投稿先の既定担当に反映した設定と、変わる点の一覧
  function applyLegacyDefaults(baseSettings, defaultAiBySns) {
    const s = U.clone(baseSettings);
    const changes = [];
    Object.keys(defaultAiBySns || {}).forEach((sns) => {
      const aid = defaultAiBySns[sns];
      const destId = App.LEGACY_SNS_TO_DESTINATION[sns];
      const d = s.destinations.find((x) => x.id === destId);
      if (!d || !App.agent(aid) || d.defaultAssignee === aid) return;
      changes.push(App.destLabel(d) + '：' + (App.agent(d.defaultAssignee) || { name: '未設定' }).name + '→' + App.agent(aid).name);
      d.defaultAssignee = aid;
    });
    return { settings: s, changes };
  }

  const isLegacyPost = (p) => p && typeof p === 'object' && Array.isArray(p.platforms) && !Array.isArray(p.targets);

  /*
   * バックアップファイル（v1/v2/v3）を読む。戻り値：
   * { format: 'v3'|'v2'|'v1', posts: [v3投稿], settings: v3設定|null, legacyDefaults: {..}|null, migratedCount }
   */
  function parseBackup(text) {
    const parsed = JSON.parse(text);
    const rawPosts = Array.isArray(parsed) ? parsed : parsed && parsed.posts;
    if (!Array.isArray(rawPosts)) throw new Error('投稿データが見つかりません');
    const list = rawPosts.filter((p) => p && typeof p === 'object');
    const legacyCount = list.filter(isLegacyPost).length;
    const version = Array.isArray(parsed) ? 1 : Number(parsed.version) || 1;
    const result = {
      format: version >= 3 ? 'v3' : version === 2 ? 'v2' : 'v1',
      posts: list.map((p) => (isLegacyPost(p) ? legacyPost(p) : App.normalizePost(p))),
      settings: null,
      legacyDefaults: null,
      migratedCount: legacyCount,
      // 手動の Claude への公開依頼（v3 のみ。古いバックアップには無いので空）
      claudeTasks: !Array.isArray(parsed) && Array.isArray(parsed.claudeTasks) ? parsed.claudeTasks.filter((t) => t && typeof t === 'object').map(App.normalizeTask) : [],
    };
    const st = !Array.isArray(parsed) && parsed.settings;
    if (st && Array.isArray(st.destinations)) result.settings = App.normalizeSettings(st);
    else if (st && st.defaultAiBySns && typeof st.defaultAiBySns === 'object') result.legacyDefaults = st.defaultAiBySns;
    return result;
  }

  function exportJSON() {
    return JSON.stringify(
      {
        app: 'sns-reservation-board',
        version: 3,
        staging: App.IS_STAGING || undefined,
        exportedAt: new Date().toISOString(),
        posts: App.store.all(),
        claudeTasks: App.store.tasks(),
        settings: App.settings(),
      },
      null,
      2
    );
  }

  // 本番（同じドメイン）の保存データを「読むだけ」で取り出す
  function readProduction() {
    let rawPosts = null;
    let rawSettings = null;
    try {
      rawPosts = localStorage.getItem(App.PRODUCTION_KEYS.posts);
      rawSettings = localStorage.getItem(App.PRODUCTION_KEYS.settings);
    } catch (e) {
      return null;
    }
    if (!rawPosts) return null;
    const posts = (JSON.parse(rawPosts).posts || []);
    const st = rawSettings ? JSON.parse(rawSettings) : null;
    return parseBackup(JSON.stringify({ version: 2, posts, settings: st ? { defaultAiBySns: st.defaultAiBySns } : undefined }));
  }

  App.migrate = { legacyPost, applyLegacyDefaults, parseBackup, exportJSON, readProduction };
})(window.SNSBoard = window.SNSBoard || {});
