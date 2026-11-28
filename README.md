# SNS予約ボード

SNS投稿の予約状況を月間カレンダーで管理するアプリ。ビルド不要のHTML/CSS/JSのみ。

## 起動

```powershell
python -m http.server 5179 --bind 127.0.0.1
```

ブラウザで http://localhost:5179 を開く。
（クリップボードへのコピーは localhost か https で動作します）

データはブラウザの localStorage（キー `sns-reservation-board.v1`）に保存されます。

## 投稿の入力

- **カテゴリ**：atelier mii／シニアねこと、ゆっくり。／うちの子ジャーナル／猫あるある／日常／その他。以前の投稿は「未設定」のまま使えます。
- **タイトルの自動入力**：タイトル欄が空のとき、本文の最初の空でない1行が自動で入ります。タイトルを手で編集すると、以後は本文を変えても上書きしません（手で空に戻すと自動入力に戻ります）。
- **ハッシュタグの自動入力**：ハッシュタグ欄が空のとき、本文中のハッシュタグ（日本語・全角＃も可）が自動で入ります。手で編集した後の扱いはタイトルと同じです。本文にハッシュタグが追加されることはありません。
- **複製**：カードの「複製」で、内容を引き継いだ新しい投稿としてフォームが開きます。保存するまで何も作られず、元の投稿は変わりません。予約状態はすべて「未予約」に戻り、担当の指定は引き継ぎます。

## 担当（AI・本人）と設定

担当者は蓮・みゅー・ルカ（AI）と、みい（本人）です。
画面右上の「設定」で、SNSごとに既定の担当を選べます。設定はブラウザに保存され、再読み込み後も残ります（キー `sns-reservation-board.v1.settings`）。

担当の決まり方（上が優先）:

1. 投稿の編集画面で、そのSNSに個別に指定した担当（「この投稿の担当」）
2. 設定画面で選んだSNSごとの既定の担当（「既定」）
3. 一度も設定していないSNSは `js/config.js` の `DEFAULT_AI_BY_SNS`

- 担当がAIのSNSは、未予約のとき「AIに渡す」が使えます。開くと担当のAIが選ばれた状態（強調表示とフォーカス）で表示され、そのまま別のAIを押せばそのAIに渡せます。
- 担当が「みい」のSNSは、担当表示と予約状態の変更はできますが、「AIに渡す」は表示されません。
- 「AIに渡す」のコピーでは本文をそのまま渡します。ハッシュタグ欄は情報として載せ、本文にすでにあるタグには「本文への追加は不要」と添えます。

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
| `js/config.js` | SNS・予約状態・メディア種別・カテゴリ・担当者の定義 |
| `js/store.js` | 投稿データの構造と保存 |
| `js/formatters.js` | 「AIに渡す」のコピー形式 |
| `js/calendar.js` | 月間カレンダー |
| `js/cards.js` | 投稿カード |
| `js/form.js` | 新規登録・編集・複製フォーム（タイトル・ハッシュタグの自動入力） |
| `js/backup.js` | バックアップの書き出し・読み込み |
| `js/settings.js` | 設定画面（SNSごとの既定の担当AI） |
| `js/pwa.js` | Service Worker の登録 |
| `sw.js` | Service Worker（オフライン用キャッシュ） |
| `manifest.json` | PWAの設定（名前・アイコン・単独表示） |
| `icons/` | ホーム画面・ファビコン用アイコン |
| `js/app.js` | 画面全体の制御 |

## 担当者・カテゴリを追加する

`js/config.js` の `ASSIGNEES` に1行追加します。AIは `type: 'ai'`、自分で投稿する人は `type: 'human'` です。

```js
{ id: 'newai', name: '新しいAI', type: 'ai', formatter: 'standard' },
{ id: 'someone', name: '手動担当', type: 'human' },
```

カテゴリは `CATEGORY_LIST` に `{ id: '...', name: '...' }` を追加します（id は保存データに使うので後から変えない）。

- `copiedMessage` を指定するとコピー完了メッセージを個別に変えられます（蓮の「蓮に持っていく準備ができました」はこの仕組み。仕様です）。
- コピー形式を変えたい場合は `js/formatters.js` の `App.formatters` に形式を追加し、`formatter` にそのキーを指定します。
- 追加した担当者は、設定画面・編集フォームの選択肢に自動で表示されます。「AIに渡す」には `type: 'ai'` だけが出ます。
- SNSごとの既定の担当は画面の「設定」から変更できます（`DEFAULT_AI_BY_SNS` は初期値）。
