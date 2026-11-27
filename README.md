# SNS予約ボード

SNS投稿の予約状況を月間カレンダーで管理するアプリ。ビルド不要のHTML/CSS/JSのみ。

## 起動

```powershell
python -m http.server 5179 --bind 127.0.0.1
```

ブラウザで http://localhost:5179 を開く。
（クリップボードへのコピーは localhost か https で動作します）

データはブラウザの localStorage（キー `sns-reservation-board.v1`）に保存されます。

## 設定（SNSごとの既定の担当AI）

画面右上の「設定」で、SNSごとに既定の担当AIを選べます。設定はブラウザに保存され、再読み込み後も残ります（キー `sns-reservation-board.v1.settings`）。

担当AIの決まり方（上が優先）:

1. 投稿の編集画面で、そのSNSに個別に指定した担当AI（「この投稿の担当」）
2. 設定画面で選んだSNSごとの既定AI（「既定」）
3. 一度も設定していないSNSは `js/config.js` の `DEFAULT_AI_BY_SNS`

「AIに渡す」を開くと、この担当AIが選ばれた状態（強調表示とフォーカス）で表示されます。そのまま別のAIを押せば、そのAIに渡せます。

## バックアップ

画面右上の「バックアップ」から操作します。

- **書き出す**：全投稿とSNSごとの既定AI設定を `sns-board-backup-YYYYMMDD-HHMM.json` として保存。iPhone/iPad では共有シートが開くので「"ファイル"に保存」を選びます。
- **読み込む**：「ファイルを選ぶ」でバックアップを選ぶと件数と期間を表示し、次のどちらかを選べます。
  - 追加して読み込む：今の投稿を残す。同じ投稿があれば上書きになるため確認を出します。
  - すべて置き換える：今の投稿をすべて消して置き換えるため、必ず確認を出します。
  - どちらの場合も、ファイルにAI設定が含まれていれば一緒に復元します。今と違う設定があるときは、どのSNSがどう変わるかを確認に表示します。
- AI設定が入っていない旧形式のバックアップ（version 1）も読み込めます。その場合、AI設定は今のまま変わりません。
- 今のアプリにないAIがファイルに書かれていた場合、そのSNSは今の設定のまま残します。

ファイル形式（version 2）:

```json
{
  "app": "sns-reservation-board",
  "version": 2,
  "exportedAt": "2026-11-27T12:00:00.000Z",
  "posts": [ ... ],
  "settings": { "defaultAiBySns": { "x": "ren", "instagram": "myu", "bluesky": "ren", "threads": "" } }
}
```

## PWA（iPhoneのホーム画面に追加）

- `manifest.json`、`sw.js`（Service Worker）、`icons/` でPWAに対応しています。
- iPhone：Safari でページを開き、共有ボタン →「ホーム画面に追加」。ホーム画面のアイコンから、アドレスバーのない単独の画面で開きます。
- 一度開けば、オフラインでも画面を開けます（投稿の閲覧・登録・編集もできます）。
- パスはすべて相対指定なので、GitHub Pages の `https://<ユーザー名>.github.io/<リポジトリ名>/` のようなサブディレクトリでも動きます。
- Service Worker は https か localhost でのみ動きます。

**注意（iPhone）**：Safari で開いたときと、ホーム画面のアプリで開いたときは、保存場所が別になります。Safari で入力したデータをアプリ側へ移すには、Safari 側で「バックアップを書き出す」→ アプリ側で「読み込む」を使ってください。

**更新するとき**：アプリのファイルを追加・名前変更したら、`sw.js` の `APP_SHELL` に追記し、`CACHE_VERSION` を上げてください（例：`v1` → `v2`）。中身の変更だけなら、オンライン時に自動で最新版が使われます。

## GitHub Pages で公開

ビルドは不要で、このフォルダの中身をそのまま公開します（`.nojekyll` で Jekyll の処理を止めています）。

1. GitHub に空のリポジトリを作る（例：`sns-reservation-board`。README などは追加しない）
2. このフォルダから push する
   ```powershell
   git remote add origin https://github.com/<ユーザー名>/sns-reservation-board.git
   git push -u origin main
   ```
3. リポジトリの Settings → Pages → Build and deployment で
   Source：`Deploy from a branch`、Branch：`main` / `/ (root)` を選んで Save
4. 数分後、`https://<ユーザー名>.github.io/sns-reservation-board/` で開けます

**注意**：GitHub Pages のサイトは、リポジトリを Private にしても（有料プラン以外では）URLを知っていれば誰でも開けます。投稿データはサイトではなく各端末のブラウザ内に保存されるので、データ自体が公開されることはありません。

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| `js/config.js` | SNS・予約状態・メディア種別・担当AIの定義 |
| `js/store.js` | 投稿データの構造と保存 |
| `js/formatters.js` | 「AIに渡す」のコピー形式 |
| `js/calendar.js` | 月間カレンダー |
| `js/cards.js` | 投稿カード |
| `js/form.js` | 新規登録・編集フォーム |
| `js/backup.js` | バックアップの書き出し・読み込み |
| `js/settings.js` | 設定画面（SNSごとの既定の担当AI） |
| `js/pwa.js` | Service Worker の登録 |
| `sw.js` | Service Worker（オフライン用キャッシュ） |
| `manifest.json` | PWAの設定（名前・アイコン・単独表示） |
| `icons/` | ホーム画面・ファビコン用アイコン |
| `js/app.js` | 画面全体の制御 |

## 担当AIを追加する

`js/config.js` の `AI_AGENTS` に1行追加します。

```js
{ id: 'newai', name: '新しいAI', formatter: 'standard' },
```

- `copiedMessage` を指定するとコピー完了メッセージを個別に変えられます（蓮の「蓮に持っていく準備ができました」はこの仕組み。仕様です）。
- コピー形式を変えたい場合は `js/formatters.js` の `App.formatters` に形式を追加し、`formatter` にそのキーを指定します。
- 追加したAIは、設定画面・編集フォーム・「AIに渡す」の選択肢に自動で表示されます。
- SNSごとの既定の担当AIは画面の「設定」から変更できます（`DEFAULT_AI_BY_SNS` は初期値）。
