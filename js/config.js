/*
 * 設定ファイル
 * SNS・予約状態・メディア種別・担当AIの定義はすべてここにまとめています。
 * AIやSNSを追加したいときは、このファイルに1行足すだけで画面に反映されます。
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
   * 担当AI
   * - id        : 保存データに使う識別子（変更しない）
   * - name      : 表示名
   * - formatter : コピー形式。js/formatters.js の App.formatters のキー、
   *               または (ctx) => string の関数を直接指定できます。
   * - copiedMessage : コピー完了時のメッセージ（省略時は共通メッセージ）
   *
   * 「蓮に持っていく準備ができました」は蓮を選んだときだけ表示する仕様です。
   */
  App.AI_AGENTS = [
    { id: 'ren', name: '蓮', formatter: 'standard', copiedMessage: '蓮に持っていく準備ができました' },
    { id: 'myu', name: 'みゅー', formatter: 'standard' },
    { id: 'ruka', name: 'ルカ', formatter: 'standard' },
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
