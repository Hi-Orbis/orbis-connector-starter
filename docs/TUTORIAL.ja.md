# 初めての Orbis コネクター

利用許可のある作品を 1 つ選び、検索して詳細を開き、1 章読むか 1 曲再生してみましょう。ランキング、絞り込み、歌詞やログインの追加はその後です。

1. [6 種類のテンプレートと 10 分で始める手順](#start)
2. [選択できる機能：manifest.features](#features)
3. [HTML セレクター、JSON、SSR と GBK](#data)
4. [再生経路、ミラーと「発見」でのドメイン切り替え](#lines)
5. [アカウントのログインと本人確認](#login)
6. [暗号処理と同期歌詞](#lyrics)
7. [テスト、実接続の確認とトラブル対処](#test)
8. [無料の購読カタログを公開する](#publish)
9. [単一ファイルの JavaScript 拡張との互換性](#compat)

<a id="start"></a>

## 1. 6 種類のテンプレートと 10 分で始める手順

AI に下書きを頼むなら、開発者ノートで「AI プロンプトをコピー」を押し、一覧、詳細、目次、本文または再生用の応答から機密情報を取り除いて添付します。足りない項目があれば先にサンプルを補い、第 7 章の手順で確認します。

リポジトリのルートで Node.js 20 以上を使って実行します。

```sh
npm run create -- --template novel --id org.example.books \
  --name "私の書庫" --origin https://books.example.com --out plugins/my-books
```

ここでは第 7 章のオフラインテストを使える `novel` を選びます。例のドメインに API はないので、接続前に HTTPS ドメイン、作者、ライセンスを差し替えます。逆ドメイン形式の ID、`apiVersion: "0.1"`、`entry: "index.js"` は維持します。API、表紙、字幕、メディア CDN のオリジンを `https://img.example.com` のように宣言します。必要な場合のみ `https://*.img.example.com` を使います。サブドメインのみが対象で、親ドメインや既定以外のポートには一致しません。アプリでは公開されている到達可能な HTTPS ドメインが必要です。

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
| [video](../templates/video/index.js) | シーズン、話、再生経路を分ける。`resolve` に MP4、HLS または DASH、字幕は別配列で、なければ `[]` | 同じ話で再生経路を切り替えられる |
| [audio](../templates/audio/index.js) | アルバム、プレイリスト、曲を分け、`resolve` に許可された音源を指定。`durationMs` はミリ秒 | 1 曲再生できる。試聴は `trial:true` と明記 |

共通の入口は `search({query,page,filter})`、`detail({itemId})`、`chapters({itemId,page})` です。一覧と目次は `{items,nextPage}` を返し、1 ページ目から始め、最終ページは `nextPage: null` にします。作品、章、話、曲の ID は提供元の安定した値を使い、タイトル、配列の添字、一時 URL は避けます。目次は 1 ページ 1,000 件、全体で異なる ID が 10,000 件までです。`browse`、`filters`、`lyrics` などを宣言したら対応するメソッドを実装します。詳細の ID は入力と一致させます。[型定義](../sdk/fanfan.d.ts)も参照してください。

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
| `account` | 標準の認証フォーム、または第 5 章の `loginUi`、`login`、`profile` / `account` を使います。 |
| `accountProfile` | `accountProfile()` で `signedIn`、`displayName`、`handle`、`avatarUrl`、`tierLabel`、`vipActive`、`vipExpiresAt`、`quotaSummary` を読み取ります。 |
| `library` | `library({page})` はリモートのお気に入りを返します。未ログインなら `AUTH_REQUIRED`。 |
| `bookshelf` | `addToLibrary({itemId})` でリモートの本棚に追加します。 |
| `removeFromLibrary` | `removeFromLibrary({itemId})` で本棚から削除します。取得・追加・削除は個別に宣言します。 |
| `related` | `related({itemId,relation,page})` は関連作品をページ単位で取得し、書き込みません。 |
| `recommend` | `recommend({itemId})` は推薦を 1 件送ります。関連作品の取得には使いません。 |
| `reviews` | `reviews({itemId,page})` で書評を読みます。返信は `threadId` を返し、同じメソッドに渡します。 |
| `chapterReviews` | `reviews` に `chapterId` を渡して章のレビューを読みます。 |
| `reviewSort` | `reviews` の `sort` は省略時が標準、`newest` が新着順、`popular` が人気順です。 |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` で投稿や返信を行い、不要な任意項目は省きます。 |
| `spoiler` | 真偽値 `spoiler` でネタバレの有無を読み書きします。 |
| `likeReview` | `likeReview({itemId,reviewId,liked})` で目的の状態に設定します。必要に応じて `chapterId`、`threadId` を渡します。 |
| `checkIn` | `checkIn()` はユーザー操作で呼び出し、プロフィール取得時には実行しません。 |
| `lyrics` | `lyrics({itemId,chapterId})` が歌詞と形式を返します。 |
| `comments` | `comments({itemId,chapterId,page})` は曲、映像、章への短いコメントを `{items,nextPage}` で返します。 |
| `danmaku` | `searchDanmaku({query,episode})` は各項目に `animeId,animeTitle,episodes` を持つ `{animes}` を返します。`getDanmaku({episodeId})` の例は `{comments:[{timeMs:1200,text:'海風'}]}` です。 |

書評ページは `{items,nextPage}` です。各項目に `id,author,content` が必須で、`liked,likeCount,spoiler,sort` は任意です。書き込みはサーバーの確認を待って `{ok:true}` を返します。次の連動フィルターをファクトリーの戻り値に追加します。送るのは表示名ではなくキーで、種類の変更後は無効な選択肢を除きます。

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

`resolve` は `chapterId` で配信先を選びます。MP4 は `video/mp4`、HLS は `application/vnd.apple.mpegurl`、DASH は `application/dash+xml` です。有効期限は Unix ミリ秒、不明なら `null`。字幕がなければ空配列です。`resolveShareUrl` は許可された共有リンクだけを扱い、同じ映像形式を返します。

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

WebView は許可された HTTPS の範囲で指定の Cookie を取得します。ログイン先と確認先をすべてマニフェストに含めます。原則として全 Cookie が必要です。どれか 1 つでよいとサービスが明示する場合のみ `requireAnyCookie: true` を使います。取得後は `profile()` で確認します。WebView を閉じたり Cookie を受け取ったりしただけではログイン成功ではありません。他のドメインやゲートウェイの認証用 Cookie、ユーザーのメインアカウントのパスワードは収集しません。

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

表示とポーリングはホストが行うためタイマーは不要です。`expiresIn` は秒単位で上限 900、0 以下は期限切れです。`scanned` は読み取り済みの意味です。承認を待ち、期限切れならやり直します。状態はグローバル変数でなく `context` で引き継げます。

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

手動の確認を明示的に要求されたら次のエラーを返し、画面上の WebView でユーザーに操作してもらいます。任意の転送パラメーターは使わず、許可済みの同一オリジンだけを指定します。権限不足なら `ACCESS_DENIED`、正規のページがなければ `verifyUrl` を省略します。自動解決や繰り返しの再試行はしません。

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
| `npm run check` | オフラインで公式 6 種のマニフェストとメソッドの契約を検証 | SDK・テンプレート変更後 |
| `npm test` | 機密情報を除いた再現可能なオフラインテスト | コミット前 |
| `npm run smoke -- <dir> [--query=語句] [--settings='{...}']` | 実接続の 4 段階：マニフェスト、構文、VM → `latest` / `search` → `detail`、表紙の HTTP 確認、`chapters` → `read` / `resolve` と書籍、先頭画像、配信先の確認 | 実装・修正後、インストール前 |
| `npm run pack -- <dir> [出力.zip]` | マニフェストと構文を確認し、直下の `manifest.json` と `index.js` を実行せずに梱包 | テスト後、端末への取り込み前 |

`smoke` は `fetch`、`URL`、`Buffer`、`process` のない Node VM で実行し、Orbis のヘッダーとドメイン制限を適用します。独自ヘッダーには `manifest.features` の `account` が必要です。`--item=<id>`、`--chapter=<id>`、`--timeout=15000`、`--skip-media`、`--json` も使えます。どのホストでも未確認のスクリプトは実行しないでください。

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
| `ACCESS_DENIED` | アカウント権限を確認し、許可時だけ確認ページを開きます。 |
| `CAPTCHA_REQUIRED` | ユーザーが提供元の確認を済ませてから再試行します。 |
| `RATE_LIMITED` | 指定の待ち時間を守り、秒を `retryAfterMs` に変換します。同時に再試行しません。 |
| `NETWORK_ERROR` / `TIMEOUT` | 通信、HTTPS 証明書、サービスへの到達性を確認します。 |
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

Orbis はネイティブの `.zip` に加え、次のヘッダーを持つスクリプトと静的な JSON 配列のインデックスを扱えます。`fikushon` は小説、`manga` は漫画、`bangumi` は映像です。HTTPS ドメインの承認とサンドボックスの制限は共通です。`@mirrors` はカンマか空白で区切ります。切り替えても `this.webSite` は主サイトのパスを維持します。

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

このリポジトリは相互運用仕様とパブリックドメインの例を提供します。無許可の第三者コンテンツリポジトリをホスト、複製、推奨するものではありません。
