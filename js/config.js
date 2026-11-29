/*
 * 設定ファイル
 * SNS・予約状態・メディア種別・カテゴリ・担当者（AI／本人）の定義はすべてここにまとめています。
 * 担当者・SNS・カテゴリを追加したいときは、このファイルに1行足すだけで画面に反映されます。
 */
(function (App) {
  'use strict';

  // 投稿先SNS。id は保存データに使うので、一度決めたら変えないでください。
  App.SNS_LIST = [
    { id: 'x', name: 'X' },
    { id: 'instagram', name: 'Instagram' },
    { id: 'bluesky', name: 'Bluesky' },
    { id: 'threads', name: 'Threads' },
  ];

  // SNSごとの予約状態
  App.STATUS_LIST = [
    { id: 'unreserved', label: '未予約', calLabel: '未予約' },
    { id: 'reserved', label: '予約済み', calLabel: '✓' },
    { id: 'posted', label: '投稿済み', calLabel: '済' },
  ];

  App.MEDIA_TYPES = [
    { id: 'none', label: 'なし' },
    { id: 'image', label: '画像あり' },
    { id: 'video', label: '動画あり' },
    { id: 'other', label: 'その他あり' },
  ];

  /*
   * カテゴリ
   * id は保存データに使うので、一度決めたら変えないでください（表示名は変えてもOK）。
   * カテゴリ未設定の投稿（以前のデータ）は「未設定」として扱います。
   */
  App.CATEGORY_LIST = [
    { id: 'atelier-mii', name: 'atelier mii' },
    { id: 'senior-neko', name: 'シニアねこと、ゆっくり。' },
    { id: 'uchinoko', name: 'うちの子ジャーナル' },
    { id: 'neko-aruaru', name: '猫あるある' },
    { id: 'daily', name: '日常' },
    { id: 'other', name: 'その他' },
  ];

  /*
   * 担当者
   * - id        : 保存データに使う識別子（変更しない）
   * - name      : 表示名
   * - type      : 'ai'    = AI。「AIに渡す」のコピー先になる
   *               'human' = 本人が手動で投稿・予約する担当者。「AIに渡す」の対象にしない
   * - formatter : （AIのみ）コピー形式。js/formatters.js の App.formatters のキー、
   *               または (ctx) => string の関数を直接指定できます。
   * - copiedMessage : （AIのみ）コピー完了時のメッセージ（省略時は共通メッセージ）
   *
   * 「蓮に持っていく準備ができました」は蓮を選んだときだけ表示する仕様です。
   */
  App.ASSIGNEES = [
    { id: 'ren', name: '蓮', type: 'ai', formatter: 'standard', copiedMessage: '蓮に持っていく準備ができました' },
    { id: 'myu', name: 'みゅー', type: 'ai', formatter: 'standard' },
    { id: 'ruka', name: 'ルカ', type: 'ai', formatter: 'standard' },
    { id: 'mii', name: 'みい', type: 'human' },
  ];

  // 「AIに渡す」のコピー先になる担当者（type: 'ai' のみ）
  App.AI_AGENTS = App.ASSIGNEES.filter(function (a) { return a.type === 'ai'; });

  App.isAi = function (assignee) {
    return !!assignee && assignee.type === 'ai';
  };

  /*
   * 毎週のリマインダー（アプリ内表示のみ。通知・サーバーは使わない）
   * - weekday      : 曜日（0=日 1=月 2=火 3=水 4=木 5=金 6=土）
   * - label        : カレンダーのマスに出す文字
   * - shortLabel   : 幅の狭い画面（小さいiPhone）で使う短い文字
   * - todayMessage : その曜日にアプリを開いたとき、カレンダーの上に出すメッセージ
   * 投稿データとは別物で、保存もバックアップもされない（毎週自動で表示）。
   */
  App.WEEKLY_REMINDERS = [
    {
      id: 'senior-neko-article',
      weekday: 4,
      label: '記事公開',
      shortLabel: '公開',
      todayMessage: '今日はシニアねこの記事公開日',
      description: '「シニアねこと、ゆっくり。」の記事公開日（毎週木曜）',
    },
  ];

  // SNSごとの既定の担当AIの初期値。
  // 画面の「設定」で変更した内容はブラウザに保存され、そちらが優先されます。
  // 投稿ごとの指定（編集フォーム）はさらにそれより優先されます。
  App.DEFAULT_AI_BY_SNS = {
    bluesky: 'ren',
    instagram: 'myu',
  };

  // 共通のコピー完了メッセージ
  App.defaultCopiedMessage = function (agent) {
    return agent.name + 'に渡す内容をコピーしました';
  };
})(window.SNSBoard = window.SNSBoard || {});
