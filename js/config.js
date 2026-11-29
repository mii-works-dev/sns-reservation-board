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

  /*
   * SNSごとの予約状態（未予約 → 作成済み → 予約済み → 投稿済み）
   * - beforeReserve: true = まだ予約していない状態。「未予約」フィルター・未予約の印・「AIに渡す」の対象
   * 「作成済み（drafted）」は、SNSに投稿する内容は完成しているが、まだ予約していない状態。
   *   投稿全体の「記事作成済み（articleDone）」とは別のデータ。
   */
  App.STATUS_LIST = [
    { id: 'unreserved', label: '未予約', calLabel: '未予約', beforeReserve: true },
    { id: 'drafted', label: '作成済み', calLabel: '作成済み', beforeReserve: true },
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
   * Claudeへの記事公開依頼リマインダー（アプリ内表示のみ。通知・サーバーは使わない）
   * 次の条件をすべて満たす投稿だけについて、予定日の daysBefore 日前（＝木曜）に表示する：
   *   ・カテゴリが category（「シニアねこと、ゆっくり。」）
   *   ・投稿日の曜日が weekday（金曜）
   *   ・「記事作成済み」がオン
   * 「記事作成済み」だけでは出ない（ほかのSNS投稿でも記事作成済みは使うため）。
   * 投稿データから毎回計算するので保存もされない。
   * - label      : カレンダーのマスに出す文字（PC）
   * - shortLabel : スマホのマスに出す文字（狭いiPhoneでは2行に分ける）
   * - message    : その日にアプリを開いたとき・その日を選んだときのお知らせ
   */
  App.PUBLISH_REMINDER = {
    category: 'senior-neko',
    weekday: 5, // 0=日 1=月 2=火 3=水 4=木 5=金 6=土
    daysBefore: 1,
    label: 'Claudeに公開依頼',
    shortLabel: ['公開', '依頼'],
    message: 'Claudeに記事公開をお願いする',
  };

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
