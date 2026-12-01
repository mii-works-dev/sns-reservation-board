/*
 * データの保存（ブラウザの localStorage。名前は config.js の STORAGE_PREFIX で本番と分離）
 *
 * 投稿（v3）:
 * {
 *   id, date: 'YYYY-MM-DD', time: 'HH:MM', title, category,
 *   hasArticle: true | false | null,   // 記事を伴う投稿か。null = 未確認（旧データで判断できないもの）
 *   articleDone: boolean,              // 記事そのものが作成済み（SNS投稿文の完成とは別）
 *   claudeRequestedAt: '' | ISO,       // Claudeへの記事公開を依頼済みにした日時
 *   articleBody: string,               // 記事本文（SNS投稿文とは別。記事なしの投稿では空でよい）
 *   keepBodyAsIs: boolean, notes,
 *   targets: [{                        // 投稿先（SNS × アカウント）ごと
 *     destId, assignee: '' | 担当id,   // '' = 投稿先の既定の担当
 *     status: 'todo'|'drafted'|'requested'|'posted',
 *     body, hashtags, mediaMemo, requestedAt: '' | ISO
 *   }],
 *   legacy: { ... }                    // 旧バージョンから引き継いだ元の値（削除しない）
 *   createdAt, updatedAt
 * }
 */
(function (App) {
  'use strict';

  const U = App.util;
  const P = App.STORAGE_PREFIX;
  const KEYS = {
    posts: P + '.posts',
    settings: P + '.settings',
    draft: P + '.draft',
    claudeDraft: P + '.claudeDraft',
    lastBackupAt: P + '.lastBackupAt',
  };
  App.KEYS = KEYS;

  let posts = [];
  let tasks = []; // 手動で登録した Claude への公開依頼
  let settings = null;
  let storageOk = true;

  const read = (k) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
    return storageOk;
  };

  /* ---------- 正規化 ---------- */
  const statusOk = (s) => App.STATUS_LIST.some((x) => x.id === s);

  App.normalizeTarget = (t) => ({
    destId: String(t.destId || ''),
    assignee: App.agent(t.assignee) ? t.assignee : '',
    status: statusOk(t.status) ? t.status : 'todo',
    body: String(t.body || ''),
    hashtags: String(t.hashtags || ''),
    mediaMemo: String(t.mediaMemo || ''),
    requestedAt: String(t.requestedAt || ''),
  });

  App.normalizePost = (p) => {
    p = p || {};
    const now = new Date().toISOString();
    const out = {
      id: p.id || U.uid(),
      date: String(p.date || U.todayKey()),
      time: String(p.time || ''),
      title: String(p.title || ''),
      category: String(p.category || ''),
      hasArticle: p.hasArticle === true ? true : p.hasArticle === false ? false : null,
      articleDone: p.articleDone === true,
      claudeRequestedAt: String(p.claudeRequestedAt || ''),
      // 記事本文（記事そのもの）。各SNSの投稿文（targets[].body）とは別に管理する。古いデータは空
      articleBody: String(p.articleBody || ''),
      keepBodyAsIs: p.keepBodyAsIs !== false,
      notes: String(p.notes || ''),
      targets: Array.isArray(p.targets) ? p.targets.map(App.normalizeTarget).filter((t) => t.destId) : [],
      createdAt: p.createdAt || now,
      updatedAt: p.updatedAt || now,
    };
    if (p.legacy) out.legacy = p.legacy;
    return out;
  };

  App.normalizeSettings = (s) => {
    const d = App.DEFAULT_SETTINGS;
    s = s || {};
    return {
      version: 3,
      destinations: (Array.isArray(s.destinations) ? s.destinations : U.clone(d.destinations)).map((x) => ({
        id: String(x.id || U.uid('d_')),
        sns: App.SNS_TYPES.some((t) => t.id === x.sns) ? x.sns : 'other',
        snsName: String(x.snsName || ''), // sns が 'other' のときの名前
        account: String(x.account || ''),
        defaultAssignee: App.agent(x.defaultAssignee) ? x.defaultAssignee : '',
        aliases: String(x.aliases || ''),
        active: x.active !== false,
      })),
      sets: (Array.isArray(s.sets) ? s.sets : U.clone(d.sets)).map((x) => ({
        id: String(x.id || U.uid('s_')),
        name: String(x.name || ''),
        destinationIds: Array.isArray(x.destinationIds) ? x.destinationIds.map(String) : [],
      })),
      categories: (Array.isArray(s.categories) ? s.categories : U.clone(d.categories)).map((x) => ({
        id: String(x.id || U.uid('c_')),
        name: String(x.name || ''),
      })),
    };
  };

  /*
   * 手動の Claude への公開依頼（カレンダーの好きな日に登録できる。SNS投稿先・投稿文はなし）
   * { id, date, title, note, postId: '' | 対象の記事の投稿id, requestedAt: '' | ISO, createdAt, updatedAt }
   * postId で記事とつながっている場合、その記事の木曜の自動表示は出さない（重複防止）
   */
  App.normalizeTask = (t) => {
    t = t || {};
    const now = new Date().toISOString();
    return {
      id: t.id || U.uid('c_'),
      date: String(t.date || U.todayKey()),
      title: String(t.title || ''),
      note: String(t.note || ''),
      postId: String(t.postId || ''),
      requestedAt: String(t.requestedAt || ''),
      createdAt: t.createdAt || now,
      updatedAt: t.updatedAt || now,
    };
  };

  /* ---------- 参照 ---------- */
  App.agent = (id) => U.byId(App.ASSIGNEES, id);
  App.isAi = (a) => !!a && a.type === 'ai';
  App.status = (id) => U.byId(App.STATUS_LIST, id) || App.STATUS_LIST[0];
  App.snsType = (id) => U.byId(App.SNS_TYPES, id) || App.SNS_TYPES[App.SNS_TYPES.length - 1];

  App.settings = () => settings;
  App.destination = (id) => U.byId(settings.destinations, id);
  App.destLabel = (dest) => {
    if (!dest) return '（削除された投稿先）';
    const sns = dest.sns === 'other' ? dest.snsName || 'その他' : App.snsType(dest.sns).name;
    return dest.account ? sns + ' ' + dest.account : sns;
  };
  App.targetLabel = (t) => App.destLabel(App.destination(t.destId));
  App.category = (id) => U.byId(settings.categories, id);
  App.categoryName = (id) => (App.category(id) || { name: id ? id : '未設定' }).name;

  // 実際の担当（投稿ごとの指定 → 投稿先の既定）
  App.targetAssignee = (t) => {
    if (App.agent(t.assignee)) return App.agent(t.assignee);
    const d = App.destination(t.destId);
    return d ? App.agent(d.defaultAssignee) : null;
  };

  // 投稿全体の進捗（カレンダーの色）
  App.postStatus = (post) => {
    if (!post.targets.length) return App.status('todo');
    const ranks = post.targets.map((t) => App.status(t.status).rank);
    const r = App.MIXED_STATUS_RULE === 'most' ? Math.max(...ranks) : Math.min(...ranks);
    return App.STATUS_LIST.find((s) => s.rank === r);
  };
  App.hasBeforeRequest = (post) => post.targets.some((t) => App.status(t.status).beforeRequest);

  // 予定日時を過ぎたか（実際に投稿できたかどうかとは関係ない）
  App.isPast = (date, time) => U.scheduledAt(date, time) < new Date();

  // Claudeへの記事公開依頼の対象か
  App.needsClaudeRequest = (p) => {
    const C = App.CLAUDE_REQUEST;
    return p.category === C.category && p.hasArticle === true && p.articleDone === true && U.weekday(p.date) === C.weekday;
  };
  // その記事の公開依頼を手動で登録済みか（記事とつながっている／同じタイトル）
  App.manualTaskFor = (p) => {
    const t = U.norm(p.title);
    return tasks.find((x) => x.postId === p.id || (!x.postId && t && U.norm(x.title) === t)) || null;
  };
  // その日に表示する木曜の自動の Claude 依頼（依頼済み・手動で登録済みの記事は含めない）
  App.claudeRequestsOn = (key, opt) => {
    const target = U.addDays(key, App.CLAUDE_REQUEST.daysBefore);
    return posts.filter((p) => p.date === target && App.needsClaudeRequest(p) && !App.manualTaskFor(p) && (opt && opt.includeDone ? true : !p.claudeRequestedAt));
  };
  // その日の手動の Claude 依頼（依頼済みは含めない。includeDone で含める）
  App.claudeTasksOn = (key, opt) =>
    tasks.filter((t) => t.date === key && (opt && opt.includeDone ? true : !t.requestedAt))
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));

  /* ---------- 読み書き ---------- */
  App.store = {
    KEYS,
    load() {
      const s = read(KEYS.settings);
      settings = App.normalizeSettings(s);
      if (!s) write(KEYS.settings, settings);
      const d = read(KEYS.posts);
      posts = d && Array.isArray(d.posts) ? d.posts.map(App.normalizePost) : [];
      tasks = d && Array.isArray(d.claudeTasks) ? d.claudeTasks.map(App.normalizeTask) : [];
    },
    isOk: () => storageOk,
    save() {
      return write(KEYS.posts, { version: 3, posts, claudeTasks: tasks });
    },
    saveSettings(next) {
      settings = App.normalizeSettings(next || settings);
      return write(KEYS.settings, settings);
    },
    all() {
      return posts.slice().sort((a, b) =>
        a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : a.createdAt < b.createdAt ? -1 : 1
      );
    },
    get: (id) => posts.find((p) => p.id === id) || null,
    upsert(post) {
      const p = App.normalizePost(post);
      p.updatedAt = new Date().toISOString();
      const i = posts.findIndex((x) => x.id === p.id);
      if (i >= 0) posts[i] = p;
      else posts.push(p);
      this.save();
      return p;
    },
    // 投稿の一部だけ変更して即時保存
    patch(id, patch) {
      const p = this.get(id);
      if (!p) return null;
      return this.upsert(Object.assign({}, p, patch));
    },
    patchTarget(id, destId, patch) {
      const p = this.get(id);
      if (!p) return null;
      const targets = p.targets.map((t) => (t.destId === destId ? Object.assign({}, t, patch) : t));
      return this.upsert(Object.assign({}, p, { targets }));
    },
    /* 手動の Claude 依頼 */
    tasks: () => tasks.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1)),
    getTask: (id) => tasks.find((t) => t.id === id) || null,
    upsertTask(task) {
      const t = App.normalizeTask(task);
      t.updatedAt = new Date().toISOString();
      const i = tasks.findIndex((x) => x.id === t.id);
      if (i >= 0) tasks[i] = t;
      else tasks.push(t);
      this.save();
      return t;
    },
    removeTask(id) {
      tasks = tasks.filter((t) => t.id !== id);
      return this.save();
    },
    replaceTasks(list) {
      tasks = (list || []).map(App.normalizeTask);
      return this.save();
    },
    mergeTasks(list) {
      (list || []).map(App.normalizeTask).forEach((t) => {
        const i = tasks.findIndex((x) => x.id === t.id);
        if (i >= 0) tasks[i] = t;
        else tasks.push(t);
      });
      return this.save();
    },
    claudeDraft: {
      get: () => read(KEYS.claudeDraft),
      set: (d) => write(KEYS.claudeDraft, d),
      clear: () => { try { localStorage.removeItem(KEYS.claudeDraft); } catch (e) { /* 無視 */ } },
    },
    remove(id) {
      posts = posts.filter((p) => p.id !== id);
      return this.save();
    },
    replaceAll(list) {
      posts = list.map(App.normalizePost);
      return this.save();
    },
    merge(list) {
      list.map(App.normalizePost).forEach((p) => {
        const i = posts.findIndex((x) => x.id === p.id);
        if (i >= 0) posts[i] = p;
        else posts.push(p);
      });
      return this.save();
    },
    draft: {
      get: () => read(KEYS.draft),
      set: (d) => write(KEYS.draft, d),
      clear: () => { try { localStorage.removeItem(KEYS.draft); } catch (e) { /* 無視 */ } },
    },
    getLastBackupAt: () => { try { return localStorage.getItem(KEYS.lastBackupAt) || ''; } catch (e) { return ''; } },
    setLastBackupAt: (iso) => { try { localStorage.setItem(KEYS.lastBackupAt, iso); } catch (e) { /* 無視 */ } },
  };
})(window.SNSBoard = window.SNSBoard || {});
