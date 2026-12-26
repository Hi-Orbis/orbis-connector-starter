# 初めての Orbis コネクター

利用許可のある作品を 1 つ選び、検索して詳細を開き、1 章読むか 1 曲再生してみましょう。ランキング、絞り込み、歌詞やログインの追加はその後です。

> **最新アップデート（SDK v1.4.0 · Orbis `v1.0.0` 以降対応）**：既存の `0.1` プラグインと 100% 後方互換です。段落・ページコメント規約を使うプラグインは **Orbis `v1.0.0+`**（アカウント拡張は `v0.1.3+`、`host.cache`/`sm3`/`proxy()` は `v0.1.2+`）対応を明記してください。詳細は [CHANGELOG.md](../CHANGELOG.md) を参照。

- **リーダー内段落・章・漫画ページコメント統一規約（Way 1）**：`manifest.features` に `paragraphComments`・`pageComments` を追加。任意の `commentSummary({ itemId, chapterId })`（`{ chapterCount?, paragraphs?, pages? }`）、`read()` の `paraId`/`pageId`（128 文字以内、省略時は挿絵を除いた 0 始まり本文段落番号 `"0"`,`"1"`,… へフォールバック）・`commentCount`・`chapterCommentCount`、および `reviews`/`postReview`/`likeReview` の `paraId`/`paraIndex`/`pageId`/`pageIndex` スコープと `resolveParagraphIds()`・`createReaderCommentsTestHarness()`・`smoke.mjs --probe-comments` を追加。
- **汎用アカウントコレクション・状態同期・項目アクション規約（v1.3.0）**：`accountCollections` / `mutateCollection`、`accountSync` / `accountSync:<scope>` + `syncAccountState`、`itemActions` / `runItemAction`（`confirmText`/`confirm`・15 種許可アイコン・最大 64 選択肢 `picker`・プライバシーモード自動遮断）に対応。
- **マルチサブソース分離と「発見」経路連動（v1.3.0）**：`subSources`（`scopeKey`/`origin`）で認証を分離し、`subSourceId`・切替メタデータ、`settings()` の `role: 'line'`、`search()` の `filter`/`field`/`authorId`/`tagId` を提供。

1. [8 種類のテンプレートと 10 分で始める手順](#start)
2. [選択できる機能：manifest.features](#features)
3. [HTML セレクター、JSON、SSR と GBK](#data)
4. [再生経路、ミラーと「発見」でのドメイン切り替え](#lines)
5. [アカウントのログインと本人確認](#login)
6. [暗号処理と同期歌詞](#lyrics)
7. [テスト、実接続の確認とトラブル対処](#test)
8. [無料の購読カタログを公開する](#publish)
9. [単一ファイルの JavaScript 拡張との互換性](#compat)
10. [標準 CMS VOD API（XML/JSON）と純データメディアマニフェスト](#cms-vod)
11. [非サンドボックス緩和モードと独自リクエスト仕様ガイド](#unrestricted)
12. [汎用マルチプラットフォーム評価・レビュープラグイン](#ratings)

<a id="start"></a>

## 1. 8 種類のテンプレートと 10 分で始める手順

AI に下書きを頼むなら、開発者ノートで「AI プロンプトをコピー」を押し、一覧、詳細、目次、本文または再生用の応答から機密情報を取り除いて添付します。足りない項目があれば先にサンプルを補い、第 7 章の手順で確認します。

リポジトリのルートで Node.js 20 以上を使って実行します。

```sh
npm run create -- --template novel --id org.example.books \
  --name "私の書庫" --origin https://books.example.com --out plugins/my-books
```

ここでは第 7 章のオフラインテストを使える `novel` を選びます。例のドメインに API はないので、接続前に HTTPS ドメイン、作者、ライセンスを差し替えます。逆ドメイン形式の ID、`apiVersion: "0.1"`、`entry: "index.js"` は維持します。API、表紙、字幕、メディア CDN のオリジンを `https://img.example.com` のように宣言します。必要な場合のみ `https://*.img.example.com` を使います。サブドメインのみが対象で、親ドメインや既定以外のポートには一致しません。既定モードでは有効な公開 HTTPS ドメインのみ許可されます（プライベート/ループバック IP、裸の IP、無効な証明書、HTTPS からのダウングレード転送は対象外）。**旧サイトの平文 HTTP 互換**：拡張機能設定でユーザーが「平文 HTTP 接続を許可（旧サイト互換）」を有効にした場合、宣言済み公開ドメインへの平文 HTTP（ポート指定や認証情報なしの公開 GET/POST、アカウント Cookie・トークンなし）を利用できます。ローカルや LAN サービスへの接続は[第 11 章](#unrestricted)を参照してください。

| 目安 | 作業 |
| --- | --- |
| 0～2 分 | 下表でテンプレートを選び、2 ファイルを生成 |
| 2～6 分 | 実際の応答を 1 件使い、パス、フィールド、セレクターを置き換える |
| 6～8 分 | 機密情報を除いたテストデータで一覧または検索、詳細、目次、閲覧・再生を検証 |
| 8～10 分 | パッケージ化し、アプリに取り込んで同じ作品を開く。通信や権限の問題はソース診断から確認 |

| テンプレート | 最初に変更する箇所 | 確認できる結果 |
| --- | --- | --- |
| [novel-html](../templates/novel-html/index.js) | `SITE_CONFIG` の一覧、詳細、章リンク、本文の CSS。まず UTF-8 の GET を使い、必要に応じて POST やバイト単位の変換に変更 | `read` が段落と挿絵を元の順で返す |
| [novel](../templates/novel/index.js) | JSON の一覧、詳細、章フィールドと API パスを安定した ID に対応付ける | `read` が `{kind:'novel',blocks:[{type:'paragraph',text:'本文'}]}` を返す |
| [novel-ebook](../templates/novel-ebook/index.js) | 書誌検索、詳細ページのダウンロードリンク、ミラー、ログイン先 | `read` が `kind: 'ebook'` を返し、ネイティブリーダーで 1 冊分の EPUB または TXT を開く |
| [manga](../templates/manga/index.js) | 各話の画像と必要な Referer をページ順に並べ、CDN を宣言 | `read` が `{kind:'manga',pages:[{url:'https://img.example.com/page-1.jpg'}]}` を返す |
| [video](../templates/video/index.js) | シーズン、話、再生経路を分ける。`resolve` は MP4・FLV・MKV・WebM・QuickTime・MPEG-TS・HLS・DASH に対応し、ライブ/リアルタイム弾幕や縦動画メタデータも指定可。字幕は別配列で、なければ `[]` | 同じ話やライブ配信で再生経路を切り替えられる |
| [audio](../templates/audio/index.js) | アルバム、プレイリスト、曲を分け、`resolve` に許可された音源を指定。`durationMs` はミリ秒 | 1 曲再生できる。試聴は `trial:true` と明記 |
| [custom-protocol](../templates/custom-protocol/index.js) | ハンドシェイク・署名・暗号化・メモリキャッシュ・ループバック配信プロキシを調整し、ローカル検証では `--unrestricted` を付与 | 7 グループの `host.*` 基盤 API と `proxy()` で独自プロトコル・ランダム Range シークを貫通 |
| [rating-provider](../templates/rating-provider/index.js) | `features: ["ratings"]` を宣言し、外部評価サイトの照合・スコア尺度・分布・レビューを対応付け | `lookupRating` が多尺度スコアとネスト返信付きレビュー、未一致時は `null` を返す |

共通の入口は `search({query,page,filter})`、`detail({itemId})`、`chapters({itemId,page})` です。一覧と目次は `{items,nextPage}` を返し、1 ページ目から始め、最終ページは `nextPage: null` にします。作品、章、話、曲の ID は提供元の安定した値を使い、タイトル、配列の添字、一時 URL は避けます。目次は 1 ページ 1,000 件、全体で異なる ID が最大 30,000 件です（Orbis `v1.0.2+`；旧宿主は 10,000 件）。`browse`、`filters`、`lyrics` などを宣言したら対応するメソッドを実装します。詳細の ID は入力と一致させます。[型定義](../sdk/fanfan.d.ts)も参照してください。

`npm run check` と `npm test` を実行し、接続先を修正してから `npm run smoke -- plugins/my-books --query=sea` を試します。`ALL PASSED (4/4)` と表示されたら `npm run pack -- plugins/my-books my-books.zip` で作成します。「マイページ → ソース管理 → プラグインをインストール」で取り込み、ドメインを確認して同じ作品を検索します。

### 1 冊単位のファイルはどう目次に並べる？

連載では 1 項目が 1 章で、`kind: 'novel'` と本文ブロックを返します。自前の Calibre-Web や許可を受けたアーカイブがファイル単位で提供する場合は、版ごとに 1 項目を作ります。`mediaType` は `novel` のままです。[novel-ebook](../templates/novel-ebook/index.js) のパスとセレクターを変更します。

```sh
npm run create -- --template novel-ebook --id org.example.archive \
  --name "アーカイブ" --origin https://books.example.com --out plugins/archive-books
```

1. `search` で JSON の `items` と `hasMore` を読み、書誌番号を保持します。番号 42 なら `/book/42` を開き、`h1`、`.author`、`.description` から書名、著者、概要を取得します。
2. `chapters` で `a.download` を選び、同一オリジンの .epub と .txt だけを残します。PDF、MOBI、AZW3 は除きます。同じ形式に複数の版があれば提供元の固定 ID で区別します。`<a class="download" data-edition="art" href="/files/42.epub">挿絵版</a>` なら `art:epub` です。一時 URL は ID にしません。
3. `read` で版の ID から現在のリンクを再取得し、次の `EbookContent` を返します。ダウンロードと表示はホストの担当です。バイナリを文字列に変換する必要はありません。

```js
return {
  kind: 'ebook', format: 'epub',
  resource: {url: 'https://books.example.com/files/42.epub',
    headers: {Referer: 'https://books.example.com/book/42'}},
  filename: '42.epub'
};
```

TXT では `format: 'txt'` と対応する URL を指定します。任意の `filename` は 255 文字以内のファイル名で、パス区切りや制御文字を含めず、`.` や `..` も使えません。URL と Referer は両方とも許可済みの HTTPS オリジンに合わせます。

**ミラーとログイン。** 生成直後に許可されるのは指定したサイトのみです。[第 4 章](#lines)に従って実際の `mirrors` とオリジンを追加します。`settings()` の `role: 'baseUrl'` は空なら選択中のミラー、入力する場合は許可された自前のドメインを使います。ログインが必要なら `account` を宣言し、`loginUi()` が現在のサイトの `webLoginUrl` と `captureWebCookies: true` を返すようにします。ユーザーが画面上の WebView でログインすると、ホストが同一オリジンのファイル取得にセッションを使います。リソースヘッダーに Cookie を書かず、ドメイン変更後は必要に応じて再ログインします。

**確認方法。** `smoke` は既定でファイルの先頭を確認します。`--skip-media` なら戻り値の検証のみです。CLI はスマートフォンのログインを引き継がないので、認証が必要な書庫ではアプリでも同じ版を開きます。

### 既定の隔離ランタイムの仕組み

Orbis は iOS（JavaScriptCore）と Android（QuickJS）で共通の隔離モデルを採用しており、通信範囲とセッション境界をマニフェストで明示できます。

- **宣言的なオリジン範囲（`network.origins`）**：API リクエスト、画像、字幕、動画ストリーム、確認ページ遷移はマニフェストに宣言したオリジンと DNS 検証に一致する必要があります。
- **既定の公開 HTTPS と任意の緩和モード**：既定モードでは公開 HTTPS を使用し、`localhost`、`*.local`、`*.lan`、プライベート IP、IP 直書きは対象外です。ローカル環境・NAS・独自 HTTP プロトコルに接続する場合は[第 11 章](#unrestricted)の単一プラグイン信頼または緩和モードを有効化します。
- **プラグインごとの独立セッション保管（Vault）**：認証情報とセッションは宣言オリジン単位で分離保管されます。確認チャレンジで生じた一時 Cookie（`cf_*` / `__cf*` / `_cfuvid`）はメモリ内セッションのみで扱い、永続化しません。
- **データ専用のランタイム境界**：標準 ECMAScript 環境で動作し、`fs` や端末ファイルパスは公開しません。コネクターは構造化データとリソース URL の返却に専念し、閲覧と再生は Orbis のネイティブ UI が担います。

<a id="features"></a>

## 2. 選択できる機能：manifest.features

宣言して実装した機能だけが画面に表示されます。たとえば `"features": ["reviews"]` と `reviews` だけなら書評は読めますが投稿はできません。ボタンを有効にするために架空の成功を返してはいけません。

| 機能 | 実装と動作 |
| --- | --- |
| `browse` | `latest({page})` が「発見」の一覧を返します。 |
| `filters` | `filters({filter})` は選択が変わるたびに選択肢グループを再計算します。`search` は条件を受け取り、検索語は空の場合もあります。 |
| `tags` | 作品に `tags` と、名前から固定 ID への対応表 `tagIds` を含めます。 |
| `authorSearch` | `search({field:'author',authorId,query,page})` は作品の `authorId` で同名の著者を区別します。 |
| `tagSearch` | `search({field:'tag',tagId,query,page})` で `tagIds` の ID を優先します。 |
| `account` | 標準の認証フォーム、または第 5 章の `loginUi`、`login`、`logout`、`profile` / `account` およびネイティブ QR ログイン（`qrLoginStart` / `qrLoginPoll`）を使います。 |
| `accountProfile` | `accountProfile()` でリッチなプロフィールカード（`signedIn`、`displayName`、`handle`、`avatarUrl`、`tierLabel`、`vipActive`、`vipExpiresAt`、`quotaSummary`）を読み取ります。 |
| `accountCollections` | `accountCollections(input)` でリモートコレクション/プレイリスト/本棚を取得（最大 128 件、`canCreate` 対応）、任意の `mutateCollection(input)` で `add`/`remove`/`create` を実行します。 |
| `accountSync` / `accountSync:<scope>` | `syncAccountState(input)` でお気に入り・進捗・履歴などの状態を同期します（広義の `accountSync` は `favorite` と `progress`、個別指定は `accountSync:favorite`/`progress`/`history`/`bookshelf`/`watchLater`）。プライバシーモード時は自動遮断されます。 |
| `itemActions` | `itemActions(input)` + `runItemAction(input)` で `contextMenu`/`detail`/`player` に項目アクションを提供（最大 16 件・15 種アイコン・確認ダイアログ・最大 64 選択肢の `picker`）。 |
| `library` | `library({page})` はリモートの個人ライブラリ/お気に入りを返します。未ログインなら `AUTH_REQUIRED`。 |
| `bookshelf` | `addToLibrary({itemId})` でリモートの本棚/個人ライブラリに追加します。 |
| `removeFromLibrary` | `removeFromLibrary({itemId})` で本棚から削除します。取得・追加・削除を個別に宣言し、クラウド本棚を双方向管理できます。 |
| `related` | `related({itemId,relation,page})` は関連作品をページ単位で取得し、書き込みません。 |
| `recommend` | `recommend({itemId})` は推薦を 1 件送ります。関連作品の取得には使いません。 |
| `reviews` | `reviews({itemId,page})` で書評を読みます。返信は `threadId` を返し、同じメソッドに渡します。 |
| `chapterReviews` | `reviews` に `chapterId` を渡して章のレビューを読み、必要に応じて `commentSummary({itemId,chapterId})` で総件数を返します。 |
| `paragraphComments` | 小説の段落コメント：`read()` の段落ブロックに任意の `paraId`（省略時は挿絵を除いた 0 始まり段落番号 `"0"`,`"1"`,… にフォールバック）と `commentCount` を付与でき、任意の `commentSummary({itemId,chapterId})` と `reviews`/`postReview`/`likeReview` の `paraId`/`paraIndex` に対応します。 |
| `pageComments` | 漫画のページコメント：`read()` のページに任意の `pageId`・`commentCount` を付与でき、任意の `commentSummary({itemId,chapterId})` と `reviews`/`postReview`/`likeReview` の `pageId`/`pageIndex` に対応します。 |
| `reviewSort` | `reviews` の `sort` は省略時が標準です。書評では `newest`/`popular`、リーダー内コメントでは `hot`/`latest` が渡されるため両方を正規化してください。 |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` で投稿や返信を行い、不要な任意項目は省きます。 |
| `spoiler` | 真偽値 `spoiler` でネタバレの有無を読み書きします。 |
| `likeReview` | `likeReview({itemId,reviewId,liked})` で目的の状態に設定します。必要に応じて `chapterId`、`threadId` を渡します。 |
| `checkIn` | `checkIn()` はユーザー操作で呼び出し、プロフィール取得時には実行しません。 |
| `lyrics` | `lyrics({itemId,chapterId})` が歌詞と形式を返します。 |
| `comments` | `comments({itemId,chapterId,page})` は曲、映像、章へのページ付きコメントを `{items,nextPage,hasMore}` で返します。 |
| `danmaku` | `searchDanmaku({query,episode})` は各項目に `animeId,animeTitle,episodes` を持つ `{animes}` を返します。`getDanmaku({episodeId})` の例は `{comments:[{timeMs:1200,text:'海風'}]}` です。VOD 弾幕は `VideoContent.danmaku` / `source.danmaku` でも渡せ、ライブ弾幕は第 4 章を参照してください。 |
| `ratings` | `lookupRating(input)` が `RatingLookupResult \| null`（5 / 10 / 100 など任意の正の尺度、`distribution` 評価分布、`rank`、`tags`、ネスト `replies` 付き `reviews`）を返します。評価専用プラグインは `lookupRating` と任意の `settings` のみ公開すれば十分です（[第 12 章](#ratings)参照）。 |

書評ページは `{items,nextPage}` です。各項目に `id,author,content` が必須で、`liked,likeCount,spoiler,sort` は任意です。書き込みはサーバーの確認を待って `{ok:true}` を返します。`features` に個別宣言せず使える任意メソッドとして、`checkUpdate({itemId,url})`（軽量な `{update}` 更新確認）、`resolveShareUrl({url,shareUrl})`（許可された映像共有リンク解決）、`pollLiveDanmaku` / `parseLiveDanmaku`（ライブ弾幕）、`logout()`（リモートログアウト）もあります。次の連動フィルターをファクトリーの戻り値に追加します。送るのは表示名ではなくキーで、種類の変更後は無効な選択肢を除きます。

```js
async filters({filter = {}}) {
  const audio = filter.kind?.[0] === 'audio';
  return {items: {
    kind: {title:'種類', max:1, options:{book:'本', audio:'録音'}},
    genre: {title:'ジャンル', options:audio ? {speech:'朗読'} : {essay:'随筆', poem:'詩'}}
  }};
},
```

<a id="data"></a>

## 3. HTML セレクター、JSON、SSR と GBK

`await host.request({url, method, headers, body, charset})` の後に `status` を確認します。既定は GET、書き込みには POST を使います。429 は `RATE_LIMITED`、401 は `AUTH_REQUIRED`、403 は `ACCESS_DENIED` にします。本人確認が必要な場合、正規の同一オリジンの確認ページがあるときだけ `{verifyUrl}` を付けます。ブラウザーの DOM、`fetch`、`URL`、Node、ファイルシステムは使えません。

`host.html.select` は静的な DOM スナップショット、`first` は最初の一致、`xpath` は式の結果を返します。`host.html.blocks(html, '#content', {baseUrl,removeSelectors:['.ads']})` はページのスクリプトを実行せず、本文と許可された挿絵を順番に抽出します。GBK、GB18030 などではリクエストの `charset` を指定し、`await host.charset.encodeComponent(query,'gbk')` や `encodeForm({q:query},'gbk')` でクエリやフォームを変換します。

音声の `search`、`latest`、`detail`、`chapters`、`resolve`、`lyrics`、`library` は `input.settings` を参照できます。未設定なら安全な既定値を使います。呼び出しごとに JS 環境が異なる場合があるため、セッションをグローバル変数に保存しません。[OpenSubsonic](../plugins/subsonic/index.js) では新しいアプリが自前の `serverUrl` を保存する際、正確な HTTPS オリジンの追加を確認します。この手順がない旧版では公開デモを使うか、ローカル ZIP のマニフェストに自前のドメインを追加して取り込みます。デモに個人サーバーの認証情報を送らないでください。

### HTML：一覧の 1 件で SITE_CONFIG を調整する

`novel-html` の次の項目だけを置き換えます。`<article class="book"><a class="title" href="/book/42/">海</a></article>` なら `.book` の中から `a.title` を探します。

```js
// SITE_CONFIG 内の同名の項目を置き換える
rankings: {key:'rank', title:'ランキング', default:'latest', options:{
  latest:{label:'新着', path:'/latest/{page}.html'},
  popular:{label:'人気', path:'/popular/{page}.html'}
}},
search: {path:'/search?q={query}&page={page}', method:'GET'},
// POST のみなら次の search を使う：
// search: {path:'/search', method:'POST', form:{keyword:'{query}', page:'{page}'}},
chaptersPerPage: 500,
```

- `listSelectors` は `item:'.book', title:'a.title', cover:'img', coverAttrs:['data-src','_src','src']` とし、遅延読み込み用 URL を優先します。ID が `/book/42/` なら `detailSelectors.path` に `'{id}'` を使います。`42` だけなら `'/book/{id}/'` とし、`catalogPath` も合わせます。
- 長い 1 ページの目次は `chaptersPerPage` で分割します。巻がなければ `volumeGroup:''`、逆順なら `reverseOrder:true` にします。すでにページ分割されていれば各ページを直接取得します。セレクターの不一致を空の一覧と扱わないでください。
- `chapterSelectors.nextSubpageLink` は同じ章の続きを指します。既定では `7.html → 7_2.html → 7_3.html` を結合し、`8.html` で止まります。ほかの規則では `isSameChapterSubpage` で章とページ番号の両方を確認します。
- `account` と `reviewSelectors` の既定値は `null` です。コメントに従ってログインページ、表示名のセレクター、書評のフィールドを設定し、対応する機能を宣言します。

### JSON とサーバー側で生成されたページ

`novel` は `{"items":[{"id":"b1","title":"海"}],"nextPage":null}` をそのまま読めます。次のように埋め込まれていれば、`json(path)` の HTTP 状態確認後に解析部分を差し替えます。スクリプトは実行せずデータだけを読みます。

```html
<script id="book-state" type="application/json">{"items":[{"id":"b1","title":"海"}],"nextPage":null}</script>
```

```js
let raw = response.body;
if (raw.trimStart().startsWith('<')) {
  const node = await host.html.first(raw, 'script#book-state[type="application/json"]');
  if (!node) throw host.error('PARSE_ERROR', '作品データがありません');
  raw = node.text;
}
try { return JSON.parse(raw); }
catch { throw host.error('PARSE_ERROR', '作品の JSON が不正です'); }
```

### 中国語検索の文字化け：送信パラメーターと応答のバイト列を分けて処理する

```js
const charset = 'gb18030'; // GBK の場合は 'gbk'
const base = 'https://books.example.com/search';
const q = await host.charset.encodeComponent('海 风', charset);
const result = await host.request({url:base + '?q=' + q, charset});
// POST はフォームを使う。encodeURIComponent で再度変換しない
const body = await host.charset.encodeForm({q:'海 风', page:'1'}, charset);
const submitted = await host.request({url:base, method:'POST', charset, body,
  headers:{'Content-Type':'application/x-www-form-urlencoded'}});
```

<a id="lines"></a>

## 4. 再生経路、ミラーと「発見」でのドメイン切り替え

ミラーは同じサービスの別ドメイン、再生経路は同じ話の別の配信先です。マニフェストに次を加えます。

```json
{
  "baseUrl": "https://catalog.example.com/api/v1",
  "mirrors": [{"label":"ミラー","url":"https://mirror.example.org"}],
  "permissions": {"network":{"origins":["https://catalog.example.com","https://mirror.example.org","https://media.example.com"]}}
}
```

「発見」でミラーを選ぶと `input.activeOrigin` は `https://mirror.example.org`、`input.baseUrl` は `https://mirror.example.org/api/v1` になります。主サイトを固定せず `input.baseUrl + '/items'` を使います。ミラーには HTTPS 文字列も指定できます。独立した CDN は変わらず、以前の認証情報も転送されません。独自ドメインは別途ユーザーの確認が必要です。

コネクター側で切り替える場合は `settings()` でラジオボタンかテキスト欄を返し、`role` を `line`、`mirror`、`domain`、`baseUrl` のいずれかにします。次の例では `input.settings?.line` の `main` または `backup` を許可済みの URL に対応付けます。

```js
async settings() {
  return {items:[{key:'line', title:'再生経路', type:'radio', role:'line',
    defaultValue:'main', options:{main:'メイン', backup:'予備'}}]};
},
```

同じ話の 2 経路はシーズン、話数、版が共通で、それぞれ固有の `id` を持ちます。音声には `artist`、`album`、`isrc` も付けられます。

```js
const episode = {title:'第3話', seasonId:'s1', seasonTitle:'シーズン1', seasonNumber:1,
  episodeNumber:3, editionId:'full', airDate:'2026-01-01', synopsis:'海辺の旅',
  stillUrl:'https://media.example.com/3.jpg', durationMs:1200000};
return {items:[
  {...episode, id:'s1e3-a', lineId:'a', lineTitle:'メイン'},
  {...episode, id:'s1e3-b', lineId:'b', lineTitle:'予備'}
], nextPage:null};
```

`resolve` は `chapterId` で配信先を選びます（映像は最大 30 系統、`id` ≤ 1,024 文字、`label` ≤ 100 文字）。8 種類の MIME に対応しています：`video/mp4`、`video/x-flv`、`video/x-matroska`、`video/webm`、`video/quicktime`、`video/mp2t`、`application/vnd.apple.mpegurl`（HLS）、`application/dash+xml`（DASH）。映像・音声分離ストリームは各 `source` に `audio`（`initRange`、`indexRange`、`codecs`）を付けられ、系統別 `danmaku` や `quality`、`line`、`height`、`bandwidth`、`trial` も指定できます。有効期限は Unix ミリ秒、不明なら `null`。字幕がなければ空配列です。`resolveShareUrl` は許可された共有リンクだけを扱い、同じ映像形式を返します。

```js
return {kind:'video', sources:[{id:'hd', label:'高画質', expiresAt:null,
  url:'https://media.example.com/3.mpd', mimeType:'application/dash+xml'}],
  subtitles:[{label:'中国語', language:'zh', mimeType:'text/vtt', url:'https://media.example.com/3.vtt'}]};
```

作品や章には `credits.cast` / `credits.crew`（または `cast` / `crew`）、`rating` / `ratingInfo`、`reviews` / `embeddedReviews`、`wordCount`、`externalIds`、`trailer` / `trailerUrl`、`subtitles` を追加できます。冒頭とエンドロールは `markers:{introStartMs:0,introEndMs:3000,creditsStartMs:1180000,creditsEndMs:1200000}` または直下の 4 項目で表します。すべてのリソースの HTTPS 権限を確認します。

試聴のみ許可されている場合は明示します。目録しかない場合は `sources:[]`、`previewOnly:true` と検索候補を返します。試聴をフル音源として扱いません。

```js
return {kind:'audio', previewOnly:true, fallbackQuery:'海風 林',
  sources:[{id:'clip', label:'試聴', trial:true, expiresAt:null,
    url:'https://media.example.com/clip.mp3', mimeType:'audio/mpeg'}]};
```

### ライブ配信、リアルタイム弾幕と縦長動画

ライブ配信では章と再生結果に `live: true`（`Chapter.live`、`VideoContent.live`、系統別 `source.live`）を明示し、複数画質・経路として HLS（`application/vnd.apple.mpegurl`）や FLV（`video/x-flv`）を提供できます。映像の発見カタログでは `filters` / `latest` からライブチャンネルを提示すると、クライアントの `VideoCatalogChannel.live` と一致します。リアルタイム弾幕は `VideoContent.liveDanmaku`（既定）または `source.liveDanmaku`（系統別上書き）で設定します。ネイティブの `mode: 'websocket'`（許可済みオリジンの `wss://`、`framing: 'json' | 'length-prefixed-v1'`、`initMessages`、`heartbeat`、`usePluginParser: true` と `parseLiveDanmaku({frames})`）を優先し、WebSocket が使えない場合は `mode: 'poll'` で `intervalMs` ごとに `pollLiveDanmaku({itemId,chapterId,cursor})` へフォールバックできます。縦長ショート動画は `Item.metadata` / `Detail.metadata` に `orientation: 'portrait'` と `aspectRatio: '9:16'` を指定すると没入型の縦動画シアター表示に最適化されます。縦動画の `source.height` には**短辺**（例：720×1280 なら `720`）を設定し、横長高画質と誤認されないようにします。

```js
// 縦動画の Item/Detail metadata：orientation:'portrait', aspectRatio:'9:16'
return {
  kind: 'video', live: true,
  liveDanmaku: {
    mode: 'websocket', url: 'wss://live.example.com/sub', framing: 'length-prefixed-v1',
    initMessages: [{data: '00000010', encoding: 'hex'}],
    heartbeat: {data: 'aGk=', encoding: 'base64', intervalMs: 30000}, usePluginParser: true,
  }, // ポーリング代替時は {mode:'poll', intervalMs:4000} とし pollLiveDanmaku を公開
  sources: [{id: 'live-hd', label: '高画質 720P', line: 'メイン', quality: '720p', height: 720,
    live: true, url: 'https://live.example.com/room.flv', mimeType: 'video/x-flv', expiresAt: null}],
  subtitles: [],
};
```

<a id="login"></a>

## 5. アカウントのログインと本人確認

### WebView の Cookie：公式サイトでログインする

マニフェストに `account` と `https://music.example.com` を宣言し、ファクトリー内で `checkProfile` を定義します。例ではセッションが有効なときだけ `{"authenticated":true,"name":"読者"}` が返ります。判定は実際の API に合わせます。

```js
async function checkProfile(headers = {}) {
  const r = await host.request({url:'https://music.example.com/api/me', headers});
  if (r.status === 401) return {loggedIn:false};
  if (r.status !== 200) throw host.error('HTTP_ERROR', 'アカウントを確認できません');
  let user;
  try { user = JSON.parse(r.body); }
  catch { throw host.error('PARSE_ERROR', 'アカウントの応答が不正です'); }
  return user?.authenticated === true ? {loggedIn:true, nickname:user.name} : {loggedIn:false};
}
```

次のメソッドを戻り値に加えます。`profile` はホストに保存された同一オリジンのセッションを使います。

```js
async loginUi() {
  const origin = 'https://music.example.com';
  return {
    webLoginUrl: origin + '/login',
    webLoginDesktopUrl: origin + '/login/desktop',
    captureWebCookies: true,
    requiredCookies: ['session'],
    cookieProbeUrls: [origin + '/'],
    fields: [{key: 'cookie', label: 'セッション Cookie', type: 'password', secret: true}],
  };
},
async login(values) {
  const cookie = values.cookie;
  if (!cookie || /[\r\n]/.test(cookie)) return {success: false};
  const profile = await checkProfile({Cookie: cookie});
  return profile.loggedIn ? {success: true, session: {cookie}} : {success: false};
},
async profile() {
  return checkProfile();
},
```

WebView は許可された HTTPS の範囲で指定の Cookie を取得します。ログイン先と確認先をすべてマニフェストに含めます。デスクトップ版ページに専用 UA が必要な場合は `webLoginDesktopUrl` と合わせて `webDesktopUserAgent` を指定します。原則として全 Cookie が必要です。どれか 1 つでよいとサービスが明示する場合のみ `requireAnyCookie: true` を使います。取得後は `profile()` で確認します。WebView を閉じたり Cookie を受け取ったりしただけではログイン成功ではありません。`login()` の真偽値ステータスは `loggedIn`、`success`、`ok` に対応し、ログアウト時は `logout()` を実装できます。アバターや会員等級などのリッチなプロフィール表示には `accountProfile` を宣言して読み取り専用の `SourceAccountProfile` を返します。セッション取得は宣言したサービスオリジンに限定され、確認チャレンジ用 Cookie は永続化しません。

### ネイティブ QR ログイン：開始・待機・承認

`account` とログイン先を宣言します。管理下のサービスが `POST /qr/start` に `{id,text,ttl}`、`GET /qr/status?id=…` に `{status}` を返し、承認時だけセッションの `token` を付ける例です。検索・詳細などを残したままファクトリーの戻り値に `...qrMethods(host)` を追加します。

```js
function qrMethods(host) {
  const origin = 'https://catalog.example.com';
  async function request(path, method = 'GET') {
    const r = await host.request({url:origin + path, method});
    if (r.status === 429) throw host.error('RATE_LIMITED', 'しばらく待って再試行してください');
    if (r.status !== 200) throw host.error('HTTP_ERROR', 'QR サービスを利用できません');
    try { return JSON.parse(r.body); }
    catch { throw host.error('PARSE_ERROR', 'QR の応答が不正です'); }
  }
  return {
    async loginUi() { return {qrLogin:true}; },
    async qrLoginStart() {
      const r = await request('/qr/start', 'POST');
      if (!r.id || !r.text) throw host.error('PARSE_ERROR', 'QR データが不足しています');
      return {qrId:String(r.id), qrText:r.text, expiresIn:r.ttl ?? 180};
    },
    async qrLoginPoll({qrId}) {
      if (!qrId) return {status:'expired'};
      const r = await request('/qr/status?id=' + encodeURIComponent(qrId));
      if (['pending','scanned','expired','error'].includes(r.status)) return {status:r.status};
      if (r.status === 'confirmed' && typeof r.token === 'string' && r.token.trim()) {
        return {status:'confirmed', origin, token:r.token};
      }
      return {status:'error', message:'有効な認可がありません'};
    }
  };
}
```

表示とポーリングはホストが行うためタイマーは不要です。`expiresIn` は秒単位で上限 900、0 以下は期限切れです。`scanned` は読み取り済みの意味です。承認を待ち、期限切れならやり直します。状態はグローバル変数でなく `context` で引き継げます。**複数サブドメインへの Cookie 配布の推奨方法**：ログイン基盤、主 API、ライブ・メディア配信が異なるサブドメイン（例：`https://api.example.com` と `https://live.example.com`）に分かれる場合は、`qrLoginPoll` の承認結果で `cookiesByOrigin` を返し、宣言済みの各オリジンごとにセッション Cookie（文字列またはキー値マップ）を明示配布します。注：`cookie`、`cookies`、`cookiesByOrigin` は確認用 Cookie（`cf_*`、`__cf*`、`_cfuvid`）を受け付けず、`headers` はトランスポート層管理の予約ヘッダー（`Host`、`Connection`、`Content-Length`、`Transfer-Encoding`、`Range`、`Accept-Encoding`、`Proxy-*`）を受け付けません。

### フォーム、画像認証と確認ページ

フォームの場合は以下の `loginUi` に差し替えます。`login(values)` は同一オリジンのログイン先に規定の形式で送信し、承認後に `{success:true,session:{token}}`、拒否時に `{success:false}` を返します。独立した認証設定は `{key:'access',title:'アクセスキー',type:'secret'}` とし、既定値は設けません。

```js
async loginUi() {
  return {fields:[
    {key:'user', label:'アカウント', type:'text'},
    {key:'password', label:'パスワード', type:'password', secret:true},
    {key:'code', label:'確認コード', type:'captcha', imageUrl:'https://catalog.example.com/captcha'}
  ]};
},
```

サーバーが手動の確認を要求したり Bot 対策・Cloudflare チャレンジが発生した場合は、承認済みの同一オリジン `verifyUrl` を付けて `ACCESS_DENIED`（または `CAPTCHA_REQUIRED`）を投げます。ホストは内蔵の**隔離 WebView 安全確認ドロワー**を開き、ユーザーが手動で確認を完了できるようにします。通過後は、そのメモリ内セッションに限り同一オリジンの公開ページ取得で隔離 WebView セッションを再利用して継続できます。確認用 Cookie はメモリ内のみに留めて永続化しません。正規の確認ページがない通常の権限不足では `verifyUrl` を省略し、繰り返しの再試行は避けます。

```js
throw host.error('CAPTCHA_REQUIRED', '公式サイトで認証してください',
  {verifyUrl:'https://catalog.example.com/verify'});
```

<a id="lyrics"></a>

## 6. 暗号処理と同期歌詞

### OAuth 2.0 PKCE：S256 チャレンジを生成する

管理する認可サービスが PKCE を要求する場合、安全な乱数から verifier を作ります。同じ認可セッションに verifier と state を保存し、コールバックで state を照合してから元の verifier と code をトークンに交換します。

```js
const randomHex = size => Array.from(new Uint8Array(host.random(size)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const verifier = randomHex(32);
const state = randomHex(16);
const challenge = await host.crypto.sha256(verifier, 'base64url');
// 認可リクエストに code_challenge=challenge、code_challenge_method=S256、state を含める。
```

ここで計算するのは PKCE のパラメーターだけです。許可されたブラウザー方式と登録済みのコールバック URI を使い、管理下の認可処理で完了します。共通 API は OAuth コールバックの処理や verifier の保存を行いません。JS にクライアントシークレットを含めず、埋め込み WebView の利用制限を守ります。

### host.crypto の使い方

すべて非同期です。テキストは既定で UTF-8、ダイジェストは小文字の 16 進数です。`'base64'` やパディングなしの `'base64url'` も選べます。

| メソッド | 用途 |
| --- | --- |
| `await host.crypto.md5(text)`, `await host.crypto.sha1(text)` | Subsonic の `md5(password + salt)` など既存プロトコルとの互換性に限ります。 |
| `await host.crypto.sha256(text, encoding?)`, `await host.crypto.hmacSha256(key, text, encoding?)` | SHA-256 ダイジェストまたは共有鍵による署名。 |
| `await host.crypto.base64Encode(text)`, `await host.crypto.base64Decode(data)` | UTF-8 テキストと Base64 の相互変換。 |
| `await host.crypto.aesEncrypt(input)`, `await host.crypto.aesDecrypt(input)` | AES-128/192/256、CBC/ECB と PKCS#7。CBC は 16 バイトの IV が必要です。鍵、IV、データのエンコードを明示します。 |
| `await host.crypto.rsaModPow({messageHex,exponentHex,modulusHex,padHexLength})` | 旧プロトコル指定時のみ。剰余べき乗で、RSA パディングは含みません。 |
| `await host.crypto.zlibInflate(data)` | Base64 に包まれた zlib または raw deflate を UTF-8 に展開します。 |
| `await host.crypto.krcDecode(data)` | 任意の `krc1` 接頭辞を含む Base64 の KRC を時間付きテキストに戻します。 |

AES-CBC の暗号文を Base64 で送り、16 バイトのランダム IV を 16 進数で渡す例です。

```js
const params = {mode: 'cbc', key, keyEncoding: 'hex', iv, ivEncoding: 'hex'};
const cipher = await host.crypto.aesEncrypt({...params, data: text, outputEncoding: 'base64'});
const clear = await host.crypto.aesDecrypt({...params, data: cipher, dataEncoding: 'base64'});
```

入力と展開サイズにはホストの上限があり、引数の誤りは `BAD_INPUT` になります。パスワード、秘密情報、Cookie、署名付き URL、トークンはログ、テストデータ、パッケージに残しません。

### 同期歌詞、翻訳、読み方を返す

`lyrics` を宣言し、曲 ID から原文を取得して実際の形式で返します。訳文とローマ字には行単位の LRC 時刻を使えます。

```js
async lyrics({chapterId}) {
  const lyric = await authorizedLyricsFor(chapterId);
  return {
    format: 'yrc', text: lyric.original,
    translation: '[00:05.00]海風',
    romaji: '[00:05.00]umikaze',
  };
}
```

| `format` | 時刻の例 |
| --- | --- |
| `lrc` | `[00:05.00]海風`。行内の時刻で単語単位にも対応 |
| `yrc` | `[5000,1000](5000,500,0)海(5500,500,0)風`。単語開始は絶対ミリ秒 |
| `krc` | `[5000,1000]<0,500,0>海<500,500,0>風`。開始は行頭からの相対値。圧縮時は先に `krcDecode` |
| `qrc` | `[5000,1000]海(5000,500)風(5500,500)`。単語開始は絶対ミリ秒 |
| `ttml` | `<p begin="00:00:05.000" end="00:00:06.000">海風</p>`。TTML 全文を渡す |
| `vtt` | 先頭は `WEBVTT`。キューの例は `00:00:05.000 --> 00:00:06.000` |
| `srt` | 連番、`00:00:05,000 --> 00:00:06,000`、歌詞の順で、キューの間は空行 |

時刻がなければ `plainText` を追加します。提供元が明示した場合だけ `instrumental:true` とします。歌詞が見つからない状態と器楽曲は区別します。

<a id="test"></a>

## 7. テスト、実接続の確認とトラブル対処

**生成した**入口を機密情報のないデータで検証します。JSON 小説の例を `test/my-books.test.mjs` に保存し、URL、応答フィールド、検証条件を実際の API に合わせます。

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import createPlugin from '../plugins/my-books/index.js';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

test('検索結果に目的の本がある', async () => {
  const manifest = validateManifest(JSON.parse(await readFile(
    new URL('../plugins/my-books/manifest.json', import.meta.url), 'utf8')));
  const origin = manifest.permissions.network.origins[0];
  const host = createTestHost({manifest, request({url}) {
    assert.equal(url, origin + '/novel/search?q=sea&page=1');
    return {status: 200, body: JSON.stringify({items: [
      {id: 'b1', title: 'Sea Notes'},
    ], nextPage: null})};
  }});
  const plugin = validateMethods(createPlugin(host), manifest);
  const input = {query: 'sea', page: 1};
  const result = validateResult('search', await plugin.search(input), manifest, input);
  assert.equal(result.items[0].id, 'b1');
});
```

```sh
npm run check
npm test
npm run smoke -- plugins/my-books --query="海"
npm run pack -- plugins/my-books my-books.zip
```

各コマンドの使い分けは次のとおりです。

| コマンド | 確認する内容 | 実行時期 |
| --- | --- | --- |
| `npm run check` | オフラインで公式 8 種のマニフェストとメソッドの契約を検証 | SDK・テンプレート変更後 |
| `npm test` | 機密情報を除いた再現可能なオフラインテスト | コミット前 |
| `npm run smoke -- <dir> [--query=語句] [--settings='{...}']` | 実接続チェック：マニフェスト・構文・VM → `latest` / `search` → `detail`・表紙 HTTP 確認・`chapters` → `read` / `resolve` と書籍・先頭画像・配信先の確認。`ratings` 宣言時は `lookupRating` 段階も自動実行（評価専用は 2 段階、複合は 5 段階） | 実装・修正後、インストール前 |
| `npm run pack -- <dir> [出力.zip]` | マニフェストと構文を確認し、直下の `manifest.json` と `index.js` を実行せずに梱包 | テスト後、端末への取り込み前 |

`smoke` は `fetch`、`URL`、`Buffer`、`process` のない Node VM で実行し、Orbis のヘッダーとドメイン制限を適用します。独自ヘッダーには `manifest.features` の `account` が必要です。`--item=<id>`、`--chapter=<id>`、`--rating-title=<タイトル>`、`--rating-year=<年>`、`--rating-media=<video|novel|manga|audio>`、`--timeout=15000`、`--skip-media`、`--json` も使えます。ローカルサービスや独自 HTTP プロトコルを検証する場合は `--unrestricted`（または `--no-sandbox`）と `--header` / `--cookie` を併用してください（詳細は[第 11 章](#unrestricted)）。どのホストでも未確認のスクリプトは実行しないでください。

| 用途 | インストール方法 |
| --- | --- |
| 自分の変更を試す | マイページ → ソース管理 → プラグインをインストールでローカル ZIP を選ぶ |
| 1 パッケージだけ渡す | 対応版のソース管理で HTTPS の ZIP 直リンクを貼り、マニフェストを確認 |
| 複数の配布と更新 | マイページ → ソース管理 → ソース一覧 → 右上の「リポジトリ」で HTTPS の `index.json` を入力し、更新・選択・確認 |

`smoke` は既定の `baseUrl`（パスを含む）と `activeOrigin` を使い、端末のミラーは読みません。検索専用なら `--query` が必須です。第 3・4 段階で失敗したら `--skip-media` でデータとリソースの問題を切り分け、再度リソースも確認します。Node VM は近似環境で、安全な隔離境界ではありません。履歴やレポートに引数や署名 URL が残るため、本物の認証情報は渡さず、未加工の出力は公開しません。

| エラー | 最初に確認すること |
| --- | --- |
| `PERMISSION_DENIED` | 接続先、転送先、CDN、ポート、ヘッダーとマニフェストを照合します。追加ドメインは再確認します。 |
| `OUTPUT_INVALID` | 詳細 ID、ページ分割、空でない本文、MIME、有効期限を確認します。 |
| `PARSE_ERROR` | 文字コード、フィールド、セレクターをサンプルと比較し、ログイン画面が返っていないか確認します。 |
| `AUTH_REQUIRED` | セッション切れなら再ログインし `profile` を呼びます。 |
| `ACCESS_DENIED` | アカウント権限を確認します。Bot 対策・Cloudflare 確認時は承認済み `verifyUrl` を付けて隔離 WebView ドロワーでユーザー手動確認とメモリ内継続読込を行います。正規ページがなければ省略します。 |
| `CAPTCHA_REQUIRED` | 隔離 WebView 確認ドロワーでユーザーが提供元の確認を済ませてから再試行します。 |
| `RATE_LIMITED` | 指定の待ち時間を守り、秒を `retryAfterMs` に変換します。同時に再試行しません。 |
| `NETWORK_ERROR` / `TIMEOUT` | 通信、公開 HTTPS 証明書（無効な証明書や HTTPS ダウングレード転送は拒否）、到達性を確認します。旧サイトの平文 HTTP には拡張機能設定でのユーザー有効化が必要です。 |
| `SOURCE_ERROR` / `UNSUPPORTED_MEDIA` | 上流 API 障害または未対応のストリーム形式です。応答と 8 種の映像 / 12 種の音声 MIME 契約を確認します。 |
| `PAYMENT_REQUIRED` / `VIP_REQUIRED` | 提供元での課金または会員権限が必要です。そのまま対応するエラーを返します。 |
| `UNSUPPORTED_METHOD` | 機能名、公開したメソッド、ホストのバージョンを確認します。 |

実機でも取り込み、ドメイン許可、検索、閲覧や再生を確認します。テストデータの URL だけでは通信、音声のデコード、ログインやインストールは検証できません。

<a id="publish"></a>

## 8. 無料の購読カタログを公開する

`plugins/<名前>/` にコネクターを置き、更新時はマニフェストのバージョンを上げ、ルートのインデックスと ZIP を再生成します。

```sh
npm run market:build
npm test
npm run market:validate
```

**GitHub Pages。** フォークし、既定ブランチを `main` にして Actions を有効にします。Settings → Pages → Build and deployment の Source で GitHub Actions を選びます。Actions から **Publish connector subscription** を手動実行し、公開後に Pages URL に `/index.json` を付けます。以降は `main` へのプッシュで再公開されます。プロジェクトのパスを含む Pages の URL を使い、リポジトリの URL と混同しないでください。

**Cloudflare Pages。** [ビルド設定](https://developers.cloudflare.com/pages/configuration/build-configuration/)でリポジトリを接続します。ルートは空欄、ビルドは `npm run market:build -- --site-dir _site`、出力先は `_site`、Node は 20 以上です。`CF_PAGES_URL` は自動設定されます。独自ドメインを固定する場合は `MARKET_BASE_URL` を指定します。リポジトリを接続せず Direct Upload を使う場合は次のとおりです。

```sh
npm run market:build -- --base-url https://connectors.example.com --site-dir _site
node market/validate-index.mjs _site/index.json --verify-dist
npm run docs:build -- --site-dir _site
```

`_site` を HTTPS サイトにアップロードします。相対 URL 対応版なら base URL を設定せず、既存の `index.json` と `dist/` を直接公開することもできます。

**公開の確認。** 公開した `index.json` を開き、記載された ZIP を 1 つ取得してから Orbis で購読・インストールします。インデックスと ZIP は同時に配置します。SHA-256 不一致なら検証を省略せず、対応するファイルを再公開して購読を更新します。新規ドメインはユーザーの承認が必要です。配布権限のあるものだけを公開してください。

<a id="compat"></a>

## 9. 単一ファイルの JavaScript 拡張との互換性

Orbis はネイティブの `.zip` に加え、次のヘッダーを持つスクリプトと静的な JSON 配列のインデックスを扱えます。`fikushon` は小説、`manga` は漫画、`bangumi` は映像です。ドメインの承認とサンドボックス規則（既定の公開 HTTPS、ユーザー任意有効化による旧サイト平文 HTTP 互換、隔離 WebView 確認ドロワー）は共通です。`@mirrors` はカンマか空白で区切ります。切り替えても `this.webSite` は主サイトのパスを維持します。

架空の `coast.js` は通信しません。`latest` / `search` が一覧を返し、`detail` の `episodes[].urls` が目次となります。`watch` は小説なら `content`、漫画なら画像の `urls`、映像なら再生リソースを返します。

```js
// ==MiruExtension==
// @name Coast Example
// @package org.example.coast
// @version 1.0.0
// @author Example
// @type fikushon
// @webSite https://catalog.example.com
// @mirrors https://mirror.example.org
// ==/MiruExtension==
class Coast extends Extension {
  async latest(page) {
    return page === 1 ? [{title:'海岸', url:'/books/1'}] : [];
  }
  async search(query, page) {
    return (await this.latest(page)).filter(row => row.title.includes(query));
  }
  async detail(url) {
    return {title:'海岸', url, desc:'架空の短編',
      episodes:[{title:'本文', urls:[{name:'第1章', url:'/books/1/1'}]}]};
  }
  async watch(url) { return {content:['夜明けに潮が引いた。']}; }
}
export default Coast;
```

互換インデックスの最上位は配列です。各項目はヘッダーに対応し、`url` は単一のスクリプトを指します。第 8 章の ZIP インデックスとは別に公開し、形式を混在させないでください。

```json
[
  {"package":"org.example.coast","name":"Coast Example","version":"1.0.0",
   "author":"Example","type":"fikushon","url":"https://catalog.example.com/coast.js"}
]
```

<a id="cms-vod"></a>

## 10. 標準 CMS VOD API（XML/JSON）と純データメディアマニフェスト

ネイティブ `.zip` プラグインや単一 `.js` 拡張に加え、Orbis ホストは**標準 CMS VOD API**（`type: 0` XML / `type: 1` JSON、一般的に `/provide/vod/` で `ac=list`・`ac=detail`・`t`・`pg`・`wd`・`ids` に対応）および**純データの単一・複数リポジトリメディアマニフェスト**（最上位に `sites` / `lives` / `urls` / `storeHouse` を持つ JSON）の直接インポートに対応しています。外部 URL を取り込む際にユーザーがオリジン権限を確認します。

以下は純データマニフェストの最小構成例です（例のドメインに実サービスはありません）。

```json
{
  "sites": [
    {"key": "demo-vod", "name": "自前映像アーカイブ", "type": 1, "api": "https://vod.example.com/api.php/provide/vod/"}
  ],
  "lives": [
    {"name": "公開チャンネル一覧", "type": 0, "url": "https://vod.example.com/live/channels.m3u"}
  ],
  "urls": [
    {"name": "単一リポジトリ例", "url": "https://manifest.example.com/single.json"}
  ],
  "storeHouse": [
    {"sourceName": "複数リポジトリ例", "sourceUrl": "https://manifest.example.com/multi.json"}
  ]
}
```

### 標準 Orbis 映像プラグインとして独自 CMS API をラップする

上流 CMS に独自認証や特殊なフィールド変換、絞り込み・更新確認ロジックが必要な場合は、JS サンドボックス上で標準 Orbis `video` プラグインとしてラップすることもできます。以下の例は `filters`、`latest`、`search`、`detail`、`chapters`、`resolve`、`checkUpdate` と、標準の `$$$`（系統区切り）・`#` / `$`（話数区切り）の複数系統解析を実装しています。

```js
const ORIGIN = 'https://vod.example.com';
const API = ORIGIN + '/api.php/provide/vod/';
const STREAM_ORIGINS = ['https://vod.example.com', 'https://cdn.example.com'];

function parseLines(row) {
  const names = String(row.vod_play_from || 'default').split('$$$');
  const groups = String(row.vod_play_url || '').split('$$$');
  return groups.map((group, gi) => {
    const lineId = `line-${gi + 1}`;
    const lineTitle = (names[gi] || `系統 ${gi + 1}`).trim() || lineId;
    const episodes = group.split('#').map((entry, ei) => {
      const idx = entry.indexOf('$');
      const title = (idx >= 0 ? entry.slice(0, idx) : `第 ${ei + 1} 話`).trim();
      const url = (idx >= 0 ? entry.slice(idx + 1) : entry).trim();
      return url ? {key: `ep-${ei + 1}`, title: title || `第 ${ei + 1} 話`, url, episodeNumber: ei + 1} : null;
    }).filter(Boolean);
    return {lineId, lineTitle, episodes};
  }).filter(line => line.episodes.length > 0);
}

function isAllowedStream(url) {
  return STREAM_ORIGINS.some(origin => url.startsWith(origin + '/'));
}

function guessMime(url) {
  return /\.m3u8(?:$|[?#])/i.test(url) ? 'application/vnd.apple.mpegurl' : 'video/mp4';
}

export default function createPlugin(host) {
  async function getJson(query) {
    const res = await host.request({url: API + '?' + query, headers: {Accept: 'application/json'}});
    if (res.status === 404) throw host.error('NOT_FOUND', '項目が見つかりません');
    if (res.status === 429) throw host.error('RATE_LIMITED', 'リクエストが多すぎます');
    if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
    try { return JSON.parse(res.body); } catch { throw host.error('PARSE_ERROR', 'CMS JSON の解析に失敗しました'); }
  }
  const toItem = row => ({
    id: String(row.vod_id),
    title: String(row.vod_name || '').trim() || String(row.vod_id),
    url: `${API}?ac=detail&ids=${encodeURIComponent(String(row.vod_id))}`,
    ...(isAllowedStream(String(row.vod_pic || '')) ? {cover: {url: row.vod_pic}} : {}),
    ...(row.vod_remarks ? {update: String(row.vod_remarks)} : {}),
  });
  const toPage = (data, page) => {
    const rows = Array.isArray(data.list) ? data.list : [];
    const total = Number(data.pagecount) || page;
    return {items: rows.map(toItem), nextPage: page < total && rows.length > 0 ? page + 1 : null};
  };

  return {
    async filters() {
      const data = await getJson('ac=list');
      const options = {'': 'すべて'};
      for (const c of data.class || []) options[String(c.type_id)] = String(c.type_name);
      return {items: {type: {title: 'カテゴリ', options, default: ''}}};
    },
    async latest({page = 1, filter = {}} = {}) {
      const t = filter.type ? `&t=${encodeURIComponent(String(filter.type))}` : '';
      return toPage(await getJson(`ac=detail&pg=${page}${t}`), page);
    },
    async search({query, page = 1}) {
      const wd = encodeURIComponent(String(query || '').trim());
      return toPage(await getJson(`ac=detail&wd=${wd}&pg=${page}`), page);
    },
    async detail({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      if (!row) throw host.error('NOT_FOUND', '項目が見つかりません');
      return {
        ...toItem(row),
        id: itemId,
        description: String(row.vod_content || row.vod_blurb || '').replace(/<[^>]+>/g, '').trim(),
        authors: [row.vod_director, row.vod_actor].filter(Boolean).map(String),
      };
    },
    async chapters({itemId, page = 1}) {
      if (page > 1) return {items: [], nextPage: null};
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      if (!row) throw host.error('NOT_FOUND', '項目が見つかりません');
      const items = [];
      for (const line of parseLines(row)) {
        for (const ep of line.episodes) {
          items.push({
            id: `${line.lineId}:${ep.key}`,
            title: ep.title,
            lineId: line.lineId,
            lineTitle: line.lineTitle,
            episodeNumber: ep.episodeNumber,
          });
        }
      }
      return {items: items.slice(0, 1000), nextPage: null};
    },
    async resolve({itemId, chapterId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      if (!row) throw host.error('NOT_FOUND', '項目が見つかりません');
      const [wantLine, wantEp] = String(chapterId).split(':');
      const lines = parseLines(row);
      const ordered = [...lines.filter(l => l.lineId === wantLine), ...lines.filter(l => l.lineId !== wantLine)];
      const sources = [];
      for (const line of ordered) {
        const ep = line.episodes.find(e => e.key === wantEp);
        if (!ep || !isAllowedStream(ep.url)) continue;
        sources.push({
          id: `${line.lineId}-${ep.key}`,
          label: `${line.lineTitle} · ${ep.title}`.slice(0, 100),
          line: line.lineTitle.slice(0, 60),
          url: ep.url,
          mimeType: guessMime(ep.url),
          expiresAt: null,
        });
        if (sources.length >= 30) break;
      }
      if (!sources.length) throw host.error('NOT_FOUND', '許可ドメイン内に再生可能なストリームがありません');
      return {kind: 'video', sources, subtitles: []};
    },
    async checkUpdate({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      return row?.vod_remarks ? {update: String(row.vod_remarks)} : {};
    },
  };
}
```

### 対応範囲：純データ標準 API とクロスプラットフォーム JS ランタイム

Android と iOS で挙動を統一するため、メディアマニフェストの対応範囲は次の通りです。

- **純データ API と JS プラグインの統一実行**：標準 CMS VOD（`type: 0` XML / `type: 1` JSON）、純データマニフェスト、Orbis JS プラグインは同一のオリジン権限とメモリ制限のもとで両 OS 共通に動作します。
- **外部 `jar` / `spider` ネイティブバイトコードは非対応**：外部の JVM/DEX バイトコードは iOS でクロスプラットフォーム実行できないためスキップされます。独自の解析が必要な場合は標準の Orbis JS プラグインとして実装してください。
- **モジュラーな拡張設計**：各種パーサーはプラグインや純データフィードとして必要に応じて導入でき、コアプレーヤーをシンプルかつ一貫した構成に保ちます。

<a id="unrestricted"></a>

## 11. 非サンドボックス緩和モードと独自リクエスト仕様ガイド

Orbis は 2 つのネットワーク動作モードを提供します。新規拡張に既定で適用される**既定隔離モード**（`manifest.permissions.network.origins` の公開 HTTPS 範囲で実行）と、単一プラグイン信頼またはソース管理の全体設定で有効化できる**緩和ネットワークモード**です。一般的な公開サイト向けコネクターは既定モードに合わせ、自前サーバー・LAN サービス・独自 HTTP プロトコルを扱う場合は緩和モードを利用できます。

### 3 つの動作モード比較：既定サンドボックス・単一プラグイン信頼・全体オフ

| 項目 | 既定サンドボックス（未信頼時の既定） | 単一プラグイン信頼（拡張詳細で個別有効化） | ネットワークサンドボックス全体オフ（ソース管理） |
| --- | --- | --- | --- |
| 適用範囲 | 新規インストールまたは未信頼のプラグイン全般 | ユーザーが明示的に信頼した 1 つのプラグインのみ | インストール済みプラグイン全体（自前環境・検証向け） |
| オリジン・プロトコル | `manifest.permissions.network.origins` の公開 HTTPS のみ（旧サイト HTTP は個別有効化かつ無認証） | 有効な `http://` / `https://`（`127.0.0.1`・LAN・動的ミラー含む）を許可、`file://`・`javascript:`・制御文字注入は引き続き遮断 | 左と同様、動的ホストや私設サーバーを許可し危険スキームと CRLF 注入を遮断 |
| HTTP メソッド・ヘッダー | `GET` / `POST` のみ、独自ヘッダーは `account` 宣言必須かつ予約ヘッダー非対応 | `GET` / `POST` / `PUT` / `DELETE` / `PATCH` / `HEAD` と独自プロトコルヘッダー対応 | 左と同様、全レスポンスヘッダーと `setCookies` を返却 |
| リダイレクト・Cookie | HTTPS 自動追従、`cookieMode: 'isolated'` の独立暗号化ジャー固定 | `followRedirects: false` で 3xx を手動処理、`cookieMode: 'isolated' \| 'manual'` 対応 | さらに同一セッション内で共有する `cookieMode: 'shared'` に対応 |
| バイナリ・サイズ上限 | UTF-8 / 指定文字コードのテキスト、標準サイズ上限 | `bodyEncoding: 'base64'`、`responseEncoding: 'base64'`、`maxBytes` 最大 32 MB | 左と同様、最大 32 MB |
| 主な用途 | 公開カタログ配布、通常の公開サイト向けコネクター | 個人 NAS、LAN サービス、独自 REST / バイナリ API コネクター | ローカル開発検証、複数プラグイン間の社内ゲートウェイ共有 |

いずれのモードでも JS 実行環境はローカルファイルシステム（`fs`）API を提供せず、確認チャレンジは `verifyUrl` 経由でアプリ内の可視 WebView に引き渡します。

### プラグイン内に独自リクエストクライアント（Custom Request Client）を実装する

非サンドボックス / 緩和モードでは `host.http.request(...)`（`host.request(...)` と同一）をラップし、任意の `method`・独自ヘッダー・`base64` バイナリ送受信・`followRedirects: false` による 302 と `headers.location` / `setCookies` の自前処理・`cookieMode: 'manual'` によるセッション管理を統一できます。サイト側が本人確認を求めた場合は `verifyUrl` を添えて `CAPTCHA_REQUIRED` / `ACCESS_DENIED` を投げ、アプリの可視 WebView でユーザーに手動確認を委ねます。

```js
function createCustomClient(host, baseUrl) {
  let manualCookie = '';

  function mergeSetCookies(list = []) {
    const bag = new Map(
      manualCookie.split(';').map(s => s.trim()).filter(Boolean)
        .map(pair => { const i = pair.indexOf('='); return i > 0 ? [pair.slice(0, i), pair.slice(i + 1)] : null; })
        .filter(Boolean)
    );
    for (const line of list) {
      const first = String(line).split(';')[0] || '';
      const i = first.indexOf('=');
      if (i > 0) bag.set(first.slice(0, i).trim(), first.slice(i + 1).trim());
    }
    manualCookie = [...bag.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  return async function send(path, {method = 'GET', headers = {}, body, binary = false, maxBytes} = {}) {
    let url = path.startsWith('http') ? path : baseUrl + path;
    for (let hop = 0; hop < 3; hop++) {
      const res = await host.http.request({
        url,
        method,
        headers: {
          'X-Client-Proto': '2.0',
          ...(manualCookie ? {Cookie: manualCookie} : {}),
          ...headers,
        },
        body,
        bodyEncoding: binary && body ? 'base64' : 'utf8',
        responseEncoding: binary ? 'base64' : 'utf8',
        followRedirects: false,
        cookieMode: 'manual',
        ...(maxBytes ? {maxBytes} : {}),
      });
      if (res.setCookies?.length) mergeSetCookies(res.setCookies);
      if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
        url = res.headers.location.startsWith('http') ? res.headers.location : baseUrl + res.headers.location;
        if (res.status === 303) { method = 'GET'; body = undefined; }
        continue;
      }
      if (res.status === 401) throw host.error('AUTH_REQUIRED', 'ログインが必要です');
      if (res.status === 403 && res.headers['x-verify-path']) {
        // アプリの可視 WebView でユーザー本人の手動確認へ引き渡す（自動回避しない）
        throw host.error('CAPTCHA_REQUIRED', '確認ページで手動認証を完了してください', {
          verifyUrl: baseUrl + res.headers['x-verify-path'],
        });
      }
      if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      return res;
    }
    throw host.error('HTTP_ERROR', 'リダイレクト回数が上限を超えました');
  };
}
```

### `--unrestricted` を使ったローカル結合検証と自動化テスト

`scripts/smoke.mjs` は非サンドボックス緩和モードでの 4 段階テストに対応し、コンソール出力と `--json` レポートの両方に実行モード（`mode: "unrestricted"` または `"sandbox"`）を明示します。ローカルの `http://127.0.0.1:8080` 等と連携し、複数指定可能な `--header` と `--cookie` でプロトコルヘッダーやセッションを注入できます。オフライン単体テストでは `createTestHost({manifest, unrestricted: true, request})` と `validateResult(method, res, manifest, input, {unrestricted: true})` を利用します。

```sh
# 非サンドボックス緩和モードで検証（--no-sandbox も同義）
npm run smoke -- ./plugins/my-plugin --query="sea" --unrestricted \
  --header "X-Client-Proto: 2.0" --header "X-Trace-Id: dev-1" \
  --cookie "session=dev_fixture"

# mode フィールド付きの JSON レポートを出力
npm run smoke -- ./plugins/my-plugin --query="sea" --no-sandbox --json
```

| よくある症状 | 原因と対処 |
| --- | --- |
| 引数なしの `smoke` で `PERMISSION_DENIED` | 既定の厳格な `sandbox` モードでは `http://`・ローカル IP・`PUT`/`PATCH`/`DELETE`/`HEAD`・`base64`・未宣言ヘッダーが拒否されます。開発時は `--unrestricted` を付け、公開前には既定モードでも確認してください |
| `followRedirects: false` で `setCookies` が見えない | `--unrestricted` を有効にし、単一ヘッダー文字列ではなく配列 `res.setCookies` を参照してください |
| `cookieMode: 'manual'` で Cookie が自動送信されない | `manual` モードはホストの Cookie ジャーを使わない設計です。`res.setCookies` を自前で保持して `headers.Cookie` に渡します |
| `bodyEncoding: 'base64'` で `BAD_INPUT` | 改行や不正文字を含まない有効な Base64 文字列か確認してください |
| 大きな応答で `maxBytes` エラー | 非サンドボックスモードの上限は `33554432`（32 MB）です。より大きいメディアはネイティブのダウンローダー／プレーヤーに委ねてください |

### 7 グループの汎用 `host.*` 基盤 API と `custom-protocol` テンプレート

Orbis 0.1 ホストとローカル検証環境（`createTestHost`・`scripts/smoke.mjs`）は、以下の **7 グループの汎用 `host.*` 基盤 API** を 1:1 で提供します。ブラウザーや Node のグローバル API に頼らず、キャッシュ・ゼロコピーメモリ操作・RFC/GB 署名暗号・圧縮・Cookie・実行環境参照・礼儀正しいバックオフを完結できます。

| API グループ | 主なメソッド / プロパティ | 仕様と制限 |
| --- | --- | --- |
| `host.http` | `host.http.request(req)`（`host.request` の別名） | 独自 HTTP メソッド（`GET`/`POST`/`PUT`/`DELETE`/`PATCH`/`HEAD`）、独自ヘッダー、`followRedirects: false`、`cookieMode`、`base64` バイナリ送受信、`maxBytes`（非サンドボックス最大 32 MB）に加え、**`responseCacheKey` / `responseCacheTtlMs`**（`1000..3600000` ms、既定 `600000`）で生バイトを `host.cache` へ直接保存（`body: ''`、`bodyCacheKey`、`byteLength`/`bodyLength`、`content-range`/`content-length`/`accept-ranges` 保持） |
| `host.cache` | `get`、`readSlice`、`set`、`copySlice`、`writeSlice`、`compose` / `concat`、`has`、`size`、`remove`、`keys`、`clear` | プラグイン単位 **16 MiB 純メモリ揮発 LRU バイトキャッシュ（ディスク非永続化）**。大容量バイナリを Base64 往復させずにスライス・書き換え・連結が可能 |
| `host.storage` | `get(key)`、`set(key, value, {ttlMs?})`、`remove(key)`、`keys()`、`clear()` | プラグイン単位の独立 KV キャッシュ（`ttlMs` 期限切れ対応、上限 **128 キー / 合計 256 KB**） |
| `host.crypto` | `sm3`、拡張 `md5`/`sha1`/`sha256`/`sha512`（バイナリ・`cacheKey` 対応）、`hmacSha1`/`hmacSha512`、`aesEncrypt`/`aesDecrypt`（`padding: 'pkcs7' \| 'none'`）、`aesGcm*`、`aesCtr*`、**`aesCtrEncryptBatch`/`aesCtrDecryptBatch`**、`gzip*`、`zlibDeflate` | 標準 GB/T 32905-2016 `sm3`、バイナリ・`cacheKey` ハッシュ、パディングなし AES、一括非整列 AES-CTR（8/16 バイト IV、任意の `skipBytes >= 0`、`cacheKey` → `outputCacheKey`）、2 MiB 上限付き gzip/zlib |
| `host.cookies` | `get(url)`、`set(url, cookieHeader)`、`clear(url?)` | ドメイン単位の Cookie 管理（`Set-Cookie` 属性と `k=v; ...` 形式対応、Cookie ジャーと同期）。既定サンドボックスではオリジン検証と防御 Cookie 遮断を維持 |
| `host.runtime` | 読み取り専用の凍結オブジェクト：`platform`、`apiVersion: '0.1'`、`unrestricted`、`userAgent` | ホストのプラットフォーム、API バージョン、非サンドボックス緩和モードの有無、既定 UA を同期参照 |
| `host.sleep` | `sleep(ms)` | `0..10000` ms にクランプされるキャンセル可能な待機（中断時は `CANCELLED`） |

すぐ試せる [custom-protocol](../templates/custom-protocol/index.js) テンプレートでは、これら 7 グループすべてとループバック `proxy()` フック（暗号化ハンドシェイク・302 手動処理・`host.storage` トークン/経路キャッシュ・`hmacSha512` 署名・`gzipDecompress` 展開・`responseCacheKey` / `host.cache` / `sm3({cacheKey})` / `aesCtrDecryptBatch(skipBytes)`・`proxy()` ランダム Range シーク・403 時の `verifyUrl` 付き `ACCESS_DENIED`）を中立な例として実装しています。

```sh
# 1. カスタムプロトコル用テンプレートを作成
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "独自プロトコル源" \
  --origin https://api.example.com --out plugins/my-proto

# 2. ローカル検証サーバー向けに非サンドボックスで 4 段階スモークテストを実行
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```

```js
// 6 グループの host.* API の組み合わせ例（中立ドメインのみ、Node/ブラウザー依存なし）
const mode = host.runtime.unrestricted ? 'unrestricted' : 'sandbox';
let token = await host.storage.get('proto:token');
if (!token) {
  const iv = Array.from(new Uint8Array(host.random(12)), b => b.toString(16).padStart(2, '0')).join('');
  const sealed = await host.crypto.aesGcmEncrypt({
    key: '0123456789abcdef0123456789abcdef', iv, ivEncoding: 'hex', aad: 'proto-v2',
    data: JSON.stringify({platform: host.runtime.platform, mode}),
  });
  const sig = await host.crypto.hmacSha512('example-secret', sealed, 'hex');
  const res = await host.http.request({
    url: 'https://api.example.com/v2/handshake', method: 'POST',
    headers: {'X-Signature': sig, 'User-Agent': host.runtime.userAgent},
    body: sealed, followRedirects: false, cookieMode: 'manual',
  });
  if (res.setCookies?.[0]) await host.cookies.set('https://api.example.com', res.setCookies[0]);
  token = JSON.parse(res.body).token;
  await host.storage.set('proto:token', token, {ttlMs: 300_000});
}
await host.sleep(20);
const compressed = await host.crypto.gzipCompress('{"ok":true}');
const restored = await host.crypto.gzipDecompress(compressed);
```

### 新規プロトコル早見表：ライブ対話・ネスト返信・漫画タイル復元・大規模フィルター

| 領域 | 追加された型・メソッド・フィールド | 概要 |
| --- | --- | --- |
| ライブ対話 | `sendDanmaku`、`liveEmotes`、`PluginLiveEmote`、`PluginLiveEmoteGroup`、拡張 `DanmakuComment`（`sender` / `badge` / `emoteUrl` / `emoteText` / `emoteWidth` / `emoteHeight`）、`liveDanmaku.emotes` | ライブ配信への弾幕・スタンプ送信、グループ別スタンプ一覧の取得、送信者・バッジ・画像スタンプ付きリアルタイム弾幕の表示 |
| レビューのネスト返信 | `postReview({itemId, parentId, replyToId, replyToAuthor, content})`、`Review`（`parentId` / `replyToAuthor` / `replies`） | 特定のレビューや返信への直接リプライ投稿、およびインラインのネスト返信ツリーの返却 |
| 漫画タイル復元 | `Resource.imageTransform`（`horizontalReverse` / `verticalReverse` / `grid` / `slices` + `remainder: 'even' \| 'last' \| 'first'`）および `imageTransform` / `decodeImage` フック | 分割された漫画画像の帯・グリッドを宣言的に並び替え。画像サイズ依存の規則は `imageTransform({url, width, height})` や `decodeImage` で動的計算 |
| 発見ページの大規模フィルター | `FilterGroup.optionGroups` と `{keep: true}` | 数百〜数千件のフィルター選択肢をグループ分けして表示し、変更のない次元には `{keep: true}` を返してホストキャッシュを再利用 |

```js
// 1) ライブスタンプとリッチ弾幕  2) ネスト返信  3) 漫画タイル復元  4) グループ化フィルターとキャッシュ維持
export const snippets = {
  liveEmotes: async () => ({
    groups: [{
      id: 'basic', title: '基本',
      emotes: [{id: 'wave', text: '[手を振る]', url: 'https://live.example.com/e/wave.png', width: 48, height: 48}],
    }],
  }),
  sendDanmaku: async ({itemId, text, color = '#FFFFFF', emoteId}) => ({ok: true, message: `${itemId}:${emoteId || text}:${color}`}),
  nestedReview: {
    id: 'r1', author: '読者A', content: 'テンポが良い',
    replies: [{id: 'r1-1', parentId: 'r1', author: '読者B', replyToAuthor: '読者A', content: '同感です'}],
  },
  mangaPage: {
    url: 'https://img.example.com/ch1/01.jpg',
    imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
  },
  filters: async ({filter = {}}) => ({
    items: {
      catalog: filter.catalog?.length ? {keep: true} : {
        title: 'カタログ',
        optionGroups: [{title: '文学', options: {classic: '古典', essay: '随筆'}}],
      },
    },
  }),
};
```

### 16 MiB 揮発メモリキャッシュ、暗号プリミティブ拡張と汎用ループバック配信プロキシ（`host.cache` / `proxy()`）

動的 M3U8 プレイリスト書き換え、短命署名 URL の Range 再発行、自前の独自暗号化ストリームに対するランダムシークなどの汎用配信プロトコル向けに、Orbis 0.1 はゼロコピーのメモリバイトハンドルとループバック配信プロキシ契約を提供します。

| モジュール | 主な API / フィールド | 挙動と制約 |
| --- | --- | --- |
| HTTP メモリキャッシュ直書き | `host.http.request({ responseCacheKey, responseCacheTtlMs? })` | TTL は `1000..3600000` ms（既定 `600000`）。生バイトを直接 `host.cache` に保存し、`body: ''`、`bodyCacheKey`、`byteLength`/`bodyLength` および `content-range`・`content-length`・`accept-ranges`・`content-type` などのメタデータを保持 |
| 16 MiB 揮発バイトキャッシュ | `host.cache.{get, readSlice, set, copySlice, writeSlice, compose, concat, has, size, remove, keys, clear}` | プラグイン単位 **16 MiB の純メモリ LRU キャッシュ（ディスク非保存）**。`readSlice` の既定は `'base64'`、`writeSlice` / `compose` / `concat` は `{ cacheKey, offset?, length? }` と `{ data, encoding? }` の混在に対応 |
| 暗号プリミティブ拡張 | `host.crypto.sm3`、拡張 `md5`/`sha1`/`sha256`/`sha512`、`aesEncrypt`/`aesDecrypt(padding)`、`aesCtrEncryptBatch`/`aesCtrDecryptBatch` | `sm3` は既定 64 文字小文字 hex。5 種ハッシュすべてがバイナリ `inputEncoding` と `{ cacheKey, offset?, length? }` に対応（`sha256`/`sha512` の第 2 引数文字列互換を維持）。AES は `padding: 'pkcs7' \| 'none'`（`'none'` は 16 バイトの正の倍数）に対応し、一括 AES-CTR は 8/16 バイト IV・任意の非 16 バイト整列 `skipBytes >= 0`・`outputCacheKey` ゼロコピー出力に対応 |
| 汎用ループバック配信プロキシ | `VideoSource.proxy: { path?, params? }` + エクスポート `proxy(input, host)` | `proxy` 指定時は `url` を省略でき、1 回の `resolve()` 内の各系統が個別の `params` を持てます。`VideoGateway` が `HEAD` と生 `Range` をそのまま転送し、`body` / `bodyBase64` / `bodyCacheKey`（`releaseAfterSend: true` で送信中の LRU 退避をロックし完了・切断時に自動解放）または `upstream` を返却。1 回 30 秒タイムアウトかつシーク切断時に進行中リクエストを連動キャンセル |

```js
// 自前の独自暗号化ストリームに対するランダム Range シーク例（中立 example.com、JS ヒープの Base64 往復ゼロ）
export const streamProxyExample = {
  resolve: async ({chapterId}) => ({
    kind: 'video',
    sources: [{
      id: 'private-mp4', label: '1080P ループバック代理', mimeType: 'video/mp4', expiresAt: null,
      proxy: {path: `/${encodeURIComponent(chapterId)}/stream.mp4`, params: {streamPath: '/streams/demo.bin', headerBytes: 16}},
    }],
    subtitles: [],
  }),
  proxy: async (req, host) => {
    const upstream = 'https://stream.example.com' + req.params.streamPath;
    if (req.method === 'HEAD') {
      const head = await host.http.request({url: upstream, method: 'HEAD'});
      return {status: 200, contentType: 'video/mp4', headers: {'accept-ranges': 'bytes', 'content-length': head.headers['content-length']}};
    }
    const rawKey = 'raw:' + (await host.crypto.sm3(`${req.path}|${req.range || 'full'}`)).slice(0, 16);
    const outKey = 'plain:' + rawKey.slice(4);
    const res = await host.http.request({url: upstream, headers: req.range ? {Range: req.range} : {}, responseCacheKey: rawKey, responseCacheTtlMs: 60_000});
    try {
      const start = Number(/^bytes\s+(\d+)-/i.exec(res.headers['content-range'] || '')?.[1] ?? 0);
      const headerBytes = req.params.headerBytes ?? 16;
      const encStart = Math.max(start, headerBytes);
      const segOffset = encStart - start;
      const batch = await host.crypto.aesCtrDecryptBatch({
        key: '00112233445566778899aabbccddeeff', keyEncoding: 'hex', cacheKey: rawKey, outputCacheKey: outKey,
        segments: [{offset: segOffset, length: res.byteLength - segOffset, iv: '0102030405060708', ivEncoding: 'hex', skipBytes: encStart - headerBytes}],
      });
      return {
        status: res.status === 206 ? 206 : 200, contentType: 'video/mp4',
        headers: {'accept-ranges': 'bytes', 'content-range': res.headers['content-range'], 'content-length': String(batch.byteLength)},
        bodyCacheKey: outKey, offset: 0, length: batch.byteLength, releaseAfterSend: true,
      };
    } finally {
      await host.cache.remove(rawKey);
    }
  },
};
```

### 汎用アカウントコレクション・同期・項目アクション、マルチサブソース分離と切替メタデータ（Orbis `v0.1.3+`）

リモートコレクション管理、アカウント状態同期、項目ごとのコンテキストアクション、複数サブソースの集約を行うコネクター向けに、SDK `v1.3.0`（Orbis `v0.1.3+` 対応）では後方互換の標準規約を提供します。

| モジュール | 主な API / フィールド | 制限とホスト挙動 |
| --- | --- | --- |
| リモートコレクション | `features: ["accountCollections"]` + `accountCollections` / `mutateCollection` | 最大 128 件の一意コレクション（不透明 `id` 1–128 文字・制御文字不可、`title` ≤ 80、`subtitle` ≤ 160、`kind`: `favorite\|playlist\|watchlist\|shelf\|custom`、ルート `canCreate`）。`mutateCollection` は `action: 'add' \| 'remove' \| 'create'` に対応（`create` は `title` 必須） |
| スコープ付き状態同期 | `features: ["accountSync"]` または `["accountSync:<scope>"]` + `syncAccountState` | 広義の `accountSync` は `favorite` と `progress` を同期。個別指定は `/^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/`（`favorite`/`progress`/`history`/`bookshelf`/`watchLater` 等）。プライバシーモードや空間切替時は外部通信ゼロで自動スキップ |
| 項目コンテキストアクション | `features: ["itemActions"]` + `itemActions` / `runItemAction` | `contextMenu`/`detail`/`player` 向けに最大 16 件（`id` 1–128、`label` 1–64、`subtitle` ≤ 140、`confirmText`/`confirm` ≤ 240、15 種許可アイコン、最大 64 選択肢の `picker`）。`runItemAction` は `{ ok, active?, message? }`（`message` ≤ 240）を返却 |
| マルチサブソース・ソース切替 | `subSources`、`loginUi`（`scopeKey`/`origin`）、`subSourceId`、切替メタデータ、`settings()` `role: 'line'`、多次元 `search()` | `manifest.json` / `loginUi()` に `subSources` を宣言してサブソース単位で認証情報を隔離（`subSourceId` 欠落時はフェイルクローズ）。作品に `subSourceId` と `sourceName`/`subSource`/`siteName`/`latestChapter`/`chapterCount`/`isComplete` を付与し、`settings()` の `role: 'line'` で「発見」経路切替、`search()` で `filter`/`field`/`authorId`/`tagId` を処理 |

```js
// マルチサブソース分離・アカウントコレクション/同期/項目アクション・発見ライン連動例（中立 example.com）
export const accountAndSubSourceExample = {
  settings: async () => ({
    items: [{key: 'line', title: '発見ライン', type: 'radio', role: 'line', defaultValue: 'alpha', options: {alpha: 'カタログ甲', beta: 'カタログ乙'}}],
  }),
  loginUi: async () => ({
    scopeKey: 'site', defaultSubSource: 'alpha',
    subSources: [
      {id: 'alpha', label: 'カタログ甲', origin: 'https://alpha.example.com', fields: [{key: 'token', label: 'トークン', type: 'password', secret: true}]},
      {id: 'beta', label: 'カタログ乙', origin: 'https://beta.example.com', fields: [{key: 'token', label: 'トークン', type: 'password', secret: true}]},
    ],
  }),
  search: async ({query, filter, field, authorId, tagId}) => ({
    items: [{
      id: 'alpha:b1', title: `星海の手紙 (${query || field || 'all'})`, url: 'https://alpha.example.com/b/1',
      subSourceId: 'alpha', sourceName: 'カタログ甲', latestChapter: '第 88 話', chapterCount: 88, isComplete: false,
      metadata: {subSourceId: 'alpha', latestChapter: '第 88 話', chapterCount: 88, filter, authorId, tagId},
    }],
    nextPage: null,
  }),
  accountCollections: async ({subSourceId}) => ({
    canCreate: true,
    collections: [{id: `${subSourceId}:fav`, title: 'お気に入り', kind: 'favorite', count: 6, writable: true, containsItem: false}],
  }),
  mutateCollection: async ({action, collectionId, title, subSourceId}) => ({
    ok: true, collectionId: collectionId || `${subSourceId}:col-1`, message: `${action}:${title || collectionId}`,
  }),
  syncAccountState: async ({event, itemId, active, progress, subSourceId}) => ({
    ok: true, synced: true, message: `${subSourceId}:${event}:${itemId}:${active ?? progress ?? ''}`,
  }),
  itemActions: async ({placement}) => ({
    actions: [{
      id: 'move-folder', label: 'フォルダーへ移動', subtitle: placement, icon: 'folder', confirmText: '移動しますか？',
      picker: {title: '移動先を選択', multiSelect: true, options: [{id: 'g1', label: 'お気に入り', selected: true}, {id: 'g2', label: 'あとで読む'}]},
    }],
  }),
  runItemAction: async ({actionId, selectedOptionIds = []}) => ({ok: true, active: true, message: `${actionId}:${selectedOptionIds.join(',')}`}),
};
```

### 既存スクリプト・独自ストリーム規約 → Orbis `host.*` 対応早見表

既存の Python/JS カタログスクリプト、独自 HTTP クライアント、ローカル配信アダプターを Android/iOS 共通の Orbis 0.1 プラグインへ移植する際は、Node やブラウザーのグローバル API を使わず、以下のネイティブ機能へ直接置き換えます：

| 既存スクリプト／プロトコルの構成 | Orbis 0.1 ネイティブ対応先 | 移植時のポイントと制約 |
| --- | --- | --- |
| HTTP クライアント（`requests` / `fetch` / `axios`） | `host.http.request(...)` | バイナリ `Range` 配信は `responseCacheKey` を利用。独自メソッド／ヘッダー、`followRedirects: false`、`cookieMode: 'manual'`、LAN／平文 HTTP が必要な場合は、`manifest.description` に拡張詳細で **単一プラグイン信頼 / 緩和ネットワークモード** を有効にするよう記載（Orbis `v0.1.2+`） |
| ローカル HTTP ストリームプロキシ / `Range` 書き換え / バイトオフセット変換 | `VideoSource.proxy: { path, params }` + `async proxy(input, host)` の公開 | JS 内でローカル TCP ソケットやサーバーを起動**しない**こと。`host.cache.{readSlice,writeSlice,copySlice,compose}`（16 MiB 揮発 RAM LRU キャッシュ）を用いてゼロコピー `bodyCacheKey` + `releaseAfterSend: true` を返却 |
| 暗号・圧縮・分割ストリーム変換 | `host.crypto.*`（`md5`、`sha1`、`sha256`、`sha512`、`sm3`、`hmac*`、`padding: 'none'` 対応 `aesEncrypt`/`aesDecrypt`、`aesGcm*`、`aesCtr*`、`aesCtrDecryptBatch`、`gzip*`、`zlib*`） | `aesCtrDecryptBatch` は 8/16 バイト IV と非 16 バイト整列の任意 `skipBytes` を `host.cache` 上で直接処理可能。ネイティブ未提供のプリミティブ（楕円曲線 / P-256 等）のみ純 JS で実装 |
| 永続状態とセッション | `host.storage.{get,set,remove}` と `host.cookies.{get,set,clear}` | `host.storage` は `ttlMs` 期限付き（128 キー / 256 KiB）、`host.cookies` はドメイン単位でプラグインセッション Cookie を管理 |
| HTML / XPath / 従来文字コード | `host.html.{select,first,xpath,blocks}` と `host.charset.{encodeComponent,encodeForm}` | 静的ノードスナップショット（`node.attrs.*` で属性取得）および UTF-8 / GBK / GB18030 / Latin-1 変換 |
| モバイルでの並列度とレート制御 | `host.sleep(ms)` + 上限付き `Promise.all` | デスクトップ向けスレッドプールをそのまま移植せず、モバイル向けの軽量な並列度（4–6 程度）を維持 |

<a id="ratings"></a>

## 12. 汎用マルチプラットフォーム評価・レビュープラグイン（`features: ["ratings"]`）

Orbis は共通の評価・レビュープラグイン契約（`features: ["ratings"]` + `lookupRating(input)`）を提供します。開発者は同じインターフェースで映画・ドラマ・アニメ・書籍・漫画・音楽の任意の評価プラットフォームを接続でき、ユーザーは複数の独立した評価プラグインを同時にインストールできます。作品詳細を開くと、ホストは各プラグインの `lookupRating` を並列に呼び出し、スコアカード・星分布・ランキング・レビューを自動で集約表示します。

### `lookupRating(input)` 契約と多尺度スコア対応

評価専用プラグインは `manifest.json` に `"features": ["ratings"]` を宣言し、`lookupRating(input)` と任意の `settings()` のみを公開すれば検証を通過します（ダミーの `search`/`detail`/`chapters`/`resolve` は不要）。既存のカタログプラグインへ `"ratings"` を追加したハイブリッド構成も可能です。スコアは任意の正の尺度 `scale`（既定 `10`、5 点・10 点・100 点満点など）に対応し、該当作品が見つからない場合は `null` を返します。

| 方向・フィールド | 型と説明 |
| --- | --- |
| 入力 `title` / `originalTitle` | 必須タイトルと任意の原題（完全一致・別名照合用） |
| 入力 `year` / `season` / `author` | 任意の公開年・シーズン番号・著者/監督/出演者（同名作品の識別用） |
| 入力 `mediaType` / `mediaKind` / `externalIds` | メディア種別（`video` / `novel` / `manga` / `audio`）、細分類、標準外部 ID マップ（`catalogId`、`isbn`、`isrc` など） |
| 入力 `maxReviews` / `settings` | 取得希望レビュー件数上限と、任意の API キーや優先言語などの設定値 |
| 出力 `score` / `scale` / `votes` / `rank` | スコア（`0 <= score <= scale`）、正の尺度（既定 `10`、例：`5` / `10` / `100`）、投票数、正の順位 |
| 出力 `distribution` / `summary` / `tags` | 任意の 5 段階または 10 段階評価分布（非負の件数または比率）、要約文、タグ配列 |
| 出力 `provider` / `providerWorkId` / `url` / `reviews` | 提供元名、外部作品 ID、許可オリジン内の詳細 URL、ネスト `replies` 対応の `Review[]` |

### `rating-provider` テンプレートの作成と `smoke --rating-title` 検証

すぐに使える [rating-provider](../templates/rating-provider/index.js) テンプレートでは、任意の `settings()`（API キー・言語・尺度切替）、`externalIds` 優先照合、タイトル＋年＋著者＋メディア種別の重み付き照合、`host.storage` TTL キャッシュ、多尺度変換、`verifyUrl` による手動確認フローを実装しています（詳細は [テンプレート README](../templates/rating-provider/README.md)）：

```sh
# 1. 汎用評価プラグインのひな形を作成
npm run create -- --template rating-provider \
  --id org.example.myratings --name "サンプル評価ライブラリ" \
  --origin https://ratings.example.com --out plugins/my-ratings

# 2. --rating-title / --rating-year / --rating-media で評価取得を検証
npm run smoke -- plugins/my-ratings \
  --rating-title="星海からの手紙" --rating-year=2026 --rating-media=video

# 3. JSON レポート出力やローカル検証サーバー接続（--unrestricted）
npm run smoke -- plugins/my-ratings \
  --rating-title="星海からの手紙" --rating-year=2026 --rating-media=video \
  --unrestricted --settings='{"baseUrl":"http://127.0.0.1:8080"}' --json
```

```js
// 最小の評価プラグイン例（中立ドメイン、5/10/100 尺度対応・host.storage キャッシュ）
export default function createPlugin(host) {
  const origin = 'https://ratings.example.com';
  return {
    async settings() {
      return {items: [{key: 'apiKey', title: 'API キー（任意）', type: 'secret', secret: true}]};
    },
    async lookupRating({title, year, mediaType, externalIds, maxReviews = 5, settings = {}}) {
      if (!title?.trim()) throw host.error('BAD_INPUT', '作品タイトルが必要です');
      const key = 'rating:' + (await host.crypto.sha256(`${title}|${year || ''}|${mediaType || ''}`, 'hex')).slice(0, 24);
      const cached = await host.storage.get(key);
      if (cached) return JSON.parse(cached);
      const query = `q=${encodeURIComponent(title.trim())}${year ? '&year=' + encodeURIComponent(year) : ''}` +
        `${settings.apiKey ? '&api_key=' + encodeURIComponent(settings.apiKey) : ''}`;
      const res = await host.request({url: `${origin}/v1/search?${query}`, headers: {Accept: 'application/json'}});
      if (res.status === 403) throw host.error('ACCESS_DENIED', '手動確認を完了してください', {verifyUrl: origin + '/verify'});
      if (res.status === 404) return null;
      if (res.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      const hit = JSON.parse(res.body).items?.[0];
      if (!hit) return null;
      const result = {
        provider: 'サンプル評価ライブラリ', providerWorkId: String(hit.id), url: `${origin}/works/${encodeURIComponent(hit.id)}`,
        score: hit.score, scale: hit.scale ?? 10, votes: hit.votes, rank: hit.rank,
        distribution: hit.distribution, tags: hit.tags,
        reviews: (hit.reviews ?? []).slice(0, maxReviews), // ネスト replies に対応
      };
      await host.storage.set(key, JSON.stringify(result), {ttlMs: 1800_000});
      return result;
    },
  };
}
```

このリポジトリは Orbis 0.1 コネクター仕様、8 種類のテンプレート、オフラインテストツール、Agent Skill、およびパブリックドメインの参照サンプルを提供します。

**利用上の注意と免責事項**

- 本ガイドおよびサンプル内の URL とデータはすべて `example.com` のプレースホルダーまたは合成テストデータであり、第三者の著作権保護コンテンツや商用サイト向けコネクターの提供・ホスティング・同梱は行いません。
- 開発者および利用者は、適法に公開されたデータソース、パブリックドメインまたは利用許諾を得たデータソースのみに接続し、適用法令・接続先の利用規約・知的財産権およびアクセス制限を遵守してください。
- 第三者が独自に作成・インストール・配布する拡張機能は各作成者および利用者の責任とし、本オープンソースプロジェクトとの提携や推奨を示すものではありません。
