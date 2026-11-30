/*
 * SNS予約ボード v3（確認用 staging）設定
 *
 * ■ 本番との分離
 *   保存場所の名前（STORAGE_PREFIX）を本番（sns-reservation-board.v1）と分けているので、
 *   同じドメインでも本番のデータを書き換えない。本番のデータは「コピーして試す」で読むだけ。
 */
(function (App) {
  'use strict';

  App.VERSION = 3;
  App.IS_STAGING = true;
  App.STORAGE_PREFIX = 'sns-reservation-board-staging.v3';
  // 本番（v1/v2 形式）の保存名。読み取り専用で使う
  App.PRODUCTION_KEYS = {
    posts: 'sns-reservation-board.v1',
    settings: 'sns-reservation-board.v1.settings',
  };

  /* SNSの種類。aliases は一括取り込みの見出しの判定に使う（小文字・全角半角は自動でそろえる） */
  App.SNS_TYPES = [
    { id: 'x', name: 'X', aliases: ['x', 'twitter', 'ツイッター', 'エックス'] },
    { id: 'bluesky', name: 'Bluesky', aliases: ['bluesky', 'bsky', 'ブルスカ', 'ブルースカイ'] },
    { id: 'story', name: 'ストーリー', aliases: ['ストーリーズ', 'ストーリー', 'stories', 'story'] },
    { id: 'instagram', name: 'Instagram', aliases: ['instagram', 'insta', 'インスタグラム', 'インスタ', 'ig'] },
    { id: 'threads', name: 'Threads', aliases: ['threads', 'スレッズ'] },
    { id: 'other', name: 'その他', aliases: [] },
  ];

  /*
   * 投稿先ごとの進捗（カレンダーのタイトル背景色）
   * rank：小さいほど進んでいない。複数の投稿先の進捗が違うときは「最も進んでいない」状態の色にする
   */
  App.STATUS_LIST = [
    { id: 'todo', label: '未作成', color: '#F5D6D6', rank: 0, beforeRequest: true },
    { id: 'drafted', label: '作成済み', color: '#F8E8B5', rank: 1, beforeRequest: true },
    { id: 'requested', label: '依頼・予約済み', color: '#D4E5F8', rank: 2 },
    { id: 'posted', label: '投稿済み', color: '#D5E8D5', rank: 3 },
  ];
  App.CLAUDE_COLOR = '#E7DCF3';

  // 複数の投稿先の進捗が違うときの色の決め方（確認しながら調整できるように切り替え可能にしておく）
  // 'least' = 最も進んでいない状態 / 'most' = 最も進んだ状態
  App.MIXED_STATUS_RULE = 'least';

  /* 担当者。type 'ai' は「AIへ依頼」の対象、'human' は自分で投稿（コピー中心） */
  App.ASSIGNEES = [
    { id: 'ren', name: '蓮', type: 'ai', copiedMessage: '蓮に持っていく準備ができました' },
    { id: 'myu', name: 'みゅー', type: 'ai' },
    { id: 'ruka', name: 'ルカ', type: 'ai' },
    { id: 'mii', name: 'みい', type: 'human' },
  ];

  /* 設定の初期値（設定画面から追加・変更できる。コードの改修は不要） */
  App.DEFAULT_SETTINGS = {
    destinations: [
      { id: 'x', sns: 'x', account: '', defaultAssignee: 'mii', aliases: '', active: true },
      { id: 'bluesky', sns: 'bluesky', account: '', defaultAssignee: 'ren', aliases: '', active: true },
      { id: 'instagram-neko', sns: 'instagram', account: '猫垢', defaultAssignee: 'myu', aliases: 'ねこ垢,猫アカ', active: true },
      { id: 'threads-neko', sns: 'threads', account: '猫垢', defaultAssignee: 'myu', aliases: 'ねこ垢,猫アカ', active: true },
      { id: 'story-neko', sns: 'story', account: '猫垢', defaultAssignee: 'myu', aliases: 'ねこ垢,猫アカ', active: true },
      { id: 'instagram-atelier', sns: 'instagram', account: 'atelier mii', defaultAssignee: 'myu', aliases: 'アトリエ,atelier', active: true },
      { id: 'threads-atelier', sns: 'threads', account: 'atelier mii', defaultAssignee: 'myu', aliases: 'アトリエ,atelier', active: true },
    ],
    sets: [
      { id: 'set-neko', name: '猫垢まとめ', destinationIds: ['x', 'bluesky', 'instagram-neko', 'threads-neko', 'story-neko'] },
      { id: 'set-atelier', name: 'atelier mii', destinationIds: ['instagram-atelier', 'threads-atelier'] },
    ],
    categories: [
      { id: 'atelier-mii', name: 'atelier mii' },
      { id: 'senior-neko', name: 'シニアねこと、ゆっくり。' },
      { id: 'uchinoko', name: 'うちの子ジャーナル' },
      { id: 'neko-aruaru', name: '猫あるある' },
      { id: 'daily', name: '日常' },
      { id: 'other', name: 'その他' },
    ],
  };

  /* 旧データ（v1/v2）の SNS → 新しい投稿先。Instagram・Threads はアカウントの区別がないので猫垢とする */
  App.LEGACY_SNS_TO_DESTINATION = {
    x: 'x',
    bluesky: 'bluesky',
    instagram: 'instagram-neko',
    threads: 'threads-neko',
  };
  App.LEGACY_STATUS = { unreserved: 'todo', drafted: 'drafted', reserved: 'requested', posted: 'posted' };

  /*
   * Claudeへの記事公開依頼（アプリ内の表示のみ。記事公開を自動で行うものではない）
   * 次をすべて満たす投稿だけ、予定日の daysBefore 日前（木曜）に淡い紫で表示する
   *   ・カテゴリが category ・「記事を伴う」投稿 ・投稿日が weekday（金曜） ・記事作成済み
   */
  App.CLAUDE_REQUEST = {
    category: 'senior-neko',
    weekday: 5,
    daysBefore: 1,
    label: 'Claudeに記事公開をお願いする',
  };
})(window.SNSBoard = window.SNSBoard || {});
