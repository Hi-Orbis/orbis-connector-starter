# Connect your first source to Orbis

Pick one item you have permission to use. Find it, open its details, then read a chapter or play a track. Add rankings, filters, lyrics and sign-in once that path works.

> **What’s New (SDK v1.4.0 · Orbis `v1.0.0` and later)**: 100% backward compatible with existing `0.1` plugins. Connectors using the v1.4.0 reader-comments protocol should note **Orbis `v1.0.0+`** (v1.3.0 account APIs require `v0.1.3+`; `host.cache`/`sm3`/`proxy()` require `v0.1.2+`); see [CHANGELOG.md](../CHANGELOG.md).

- **Unified in-reader paragraph, chapter & manga page comments (Way 1)**: Adds `paragraphComments` and `pageComments` to `manifest.features`, optional `commentSummary({ itemId, chapterId })` returning `{ chapterCount?, paragraphs?, pages? }`, optional `paraId` / `pageId` (≤ 128 chars; deterministic 0-based plain-text paragraph fallback `"0"`, `"1"`, … skipping image blocks), inline `commentCount`, and `chapterCommentCount` on `read()`, plus `paraId`/`paraIndex`/`pageId`/`pageIndex` on `reviews`/`postReview`/`likeReview`, `resolveParagraphIds()`, `createReaderCommentsTestHarness()`, and `smoke.mjs --probe-comments`.
- **Universal account collections, scoped state sync & contextual item actions (v1.3.0)**: Adds `accountCollections` / `mutateCollection`, `accountSync` / `accountSync:<scope>` + `syncAccountState`, and `itemActions` / `runItemAction` (`confirmText`/`confirm`, 15 allowlisted icons, up to 64-option `picker`, and automatic privacy-mode suppression).
- **Multi-sub-source isolation & Discover `role: 'line'` linkage (v1.3.0)**: Declare `subSources` (`scopeKey`/`origin`) in `manifest.json` or `loginUi()`, emit `subSourceId` and source-switching metadata, bind `settings()` `role: 'line'` to Discover, and support `search()` `filter`/`field`/`authorId`/`tagId`.

1. [Eight templates and a ten-minute quick start](#start)
2. [Optional features: manifest.features](#features)
3. [HTML selectors, embedded JSON, SSR and GBK](#data)
4. [Streams, mirrors and domain switching in Discover](#lines)
5. [Account sign-in and user verification](#login)
6. [Cryptography and synchronized lyrics](#lyrics)
7. [Tests, live smoke checks and diagnostics](#test)
8. [Publish a free subscription catalog](#publish)
9. [Compatibility with single-file JavaScript extensions](#compat)
10. [Standard CMS VOD APIs (XML/JSON) and pure-data media manifests](#cms-vod)
11. [Unrestricted mode and custom request client guide](#unrestricted)
12. [Universal multi-platform ratings and reviews plugins](#ratings)

<a id="start"></a>

## 1. Eight templates and a ten-minute quick start

To start with AI, choose “Copy AI prompt” in the notebook and attach sanitized responses for the listing, details, contents and reading or playback. Supply missing samples before testing the result in chapter 7.

Run this at the repository root with Node.js 20 or later:

```sh
npm run create -- --template novel --id org.example.books \
  --name "My library" --origin https://books.example.com --out plugins/my-books
```

The `novel` template works with the offline test in chapter 7. Before going online, replace the example domain (there is no live API), author and license. Keep a reverse-domain ID, `apiVersion: "0.1"` and `entry: "index.js"`. Declare origins for the API, covers, subtitles and media CDNs, such as `https://img.example.com`. Use `https://*.img.example.com` only if needed. It matches subdomains, not the apex or nonstandard ports. In default mode, Orbis allows valid public HTTPS origins (rejecting private/loopback/internal IPs, bare IP literals, invalid certificates and HTTPS downgrade redirects). **Legacy HTTP compatibility:** when the user enables “Allow plaintext HTTP connections (legacy site compatibility)” in extension settings, the host permits plaintext HTTP to declared public domains (supporting custom ports and credential-free public GET/POST requests without account cookies or tokens). For local or LAN services, see [chapter 11](#unrestricted).

| Time | Task |
| --- | --- |
| 0–2 min | Pick a template below and generate the two files. |
| 2–6 min | Use one real response to replace sample paths, fields or selectors. |
| 6–8 min | Add sanitized fixtures. Test browse or search, details, contents and reading or playback. |
| 8–10 min | Package, import in Orbis and open the same item. For network or permission failures, start with source diagnostics. |

| Template | Change first | First working result |
| --- | --- | --- |
| [novel-html](../templates/novel-html/index.js) | Edit `SITE_CONFIG` CSS for lists, details, chapter links and content. Start with UTF-8 GET. Use POST or byte encoding only if required. | `read` returns paragraphs and images in order. |
| [novel](../templates/novel/index.js) | Map API paths and JSON list, detail and chapter fields to stable IDs. | `read` returns `{kind:'novel',blocks:[{type:'paragraph',text:'A paragraph'}]}`. |
| [novel-ebook](../templates/novel-ebook/index.js) | Map catalog search, download links on detail pages, mirrors and login URLs. | `read` returns `kind: 'ebook'`. The native reader opens a complete EPUB or TXT. |
| [manga](../templates/manga/index.js) | Map images and any required Referer in page order. Declare the CDN. | `read` returns `{kind:'manga',pages:[{url:'https://img.example.com/page-1.jpg'}]}`. |
| [video](../templates/video/index.js) | Separate seasons, episodes and streams. Return MP4, FLV, MKV, WebM, QuickTime, MPEG-TS, HLS or DASH from `resolve` (with optional live/danmaku and portrait metadata), and list subtitles separately or `[]`. | Switch streams for an episode or live room. |
| [audio](../templates/audio/index.js) | Distinguish albums, playlists and tracks. Return authorized audio from `resolve` and use milliseconds for `durationMs`. | Play a full track or mark a preview `trial:true`. |
| [custom-protocol](../templates/custom-protocol/index.js) | Adapt protocol handshake, signing, encryption, memory cache and loopback proxy routes; pass `--unrestricted` during local debugging. | Exercise all seven `host.*` capability groups and `proxy()` random Range Seek end-to-end. |
| [rating-provider](../templates/rating-provider/index.js) | Declare `features: ["ratings"]`, map search/ID matching, multi-scale scores, distributions and nested reviews. | `lookupRating` returns a multi-scale rating payload or `null` when unmatched. |

All connectors use `search({query,page,filter})`, `detail({itemId})` and `chapters({itemId,page})`. Lists and contents return `{items,nextPage}`. Start at page 1; end with `nextPage: null`. Use stable source IDs for works, chapters, episodes and tracks, never titles, indexes or temporary URLs. Limit contents to 1,000 entries per page and 30,000 distinct IDs overall on Orbis `v1.0.2+` (10,000 on earlier hosts). Implement the methods behind declared features such as `browse`, `filters` and `lyrics`. The detail ID must match the input. See the [type definitions](../sdk/fanfan.d.ts).

Run `npm run check` and `npm test`. After adapting the endpoints, run `npm run smoke -- plugins/my-books --query=sea`. Once you see `ALL PASSED (4/4)`, package with `npm run pack -- plugins/my-books my-books.zip`. Import via Me → Source Management → Install Plugin, approve the domains and find the same work.

### What goes in the contents list for whole books?

A serial returns one chapter of `kind: 'novel'` blocks per entry. A self-hosted Calibre-Web library or authorized archive may supply entire files. Each entry then represents an edition; `mediaType` remains `novel`. Start with [novel-ebook](../templates/novel-ebook/index.js) and adapt its paths and selectors:

```sh
npm run create -- --template novel-ebook --id org.example.archive \
  --name "Archive" --origin https://books.example.com --out plugins/archive-books
```

1. In `search`, read JSON `items` and `hasMore` and keep the catalog ID. For book 42, open `/book/42` and extract the title, author and description from `h1`, `.author` and `.description`.
2. In `chapters`, select `a.download`. Keep only same-origin .epub and .txt files; skip PDF, MOBI and AZW3. Distinguish editions of the same format by stable source IDs. For example, `<a class="download" data-edition="art" href="/files/42.epub">Illustrated</a>` becomes `art:epub`. Never use an expiring URL as the ID.
3. In `read`, find the current link again by edition ID and return this `EbookContent`. The host downloads and opens the file; do not convert binary data to a string.

```js
return {
  kind: 'ebook', format: 'epub',
  resource: {url: 'https://books.example.com/files/42.epub',
    headers: {Referer: 'https://books.example.com/book/42'}},
  filename: '42.epub'
};
```

For TXT use `format: 'txt'` and the text file URL. Optional `filename` is a bare name of up to 255 characters, with no separators or control characters. It cannot be `.` or `..`. Both URL and Referer must match authorized HTTPS origins.

**Mirrors and sign-in.** The generator allows only the site you specify. Add real `mirrors` and their origins to the manifest as described in [chapter 4](#lines). The template's `settings()` exposes `role: 'baseUrl'`. Leave it empty to follow the active mirror, or enter an authorized self-hosted domain. For accounts, declare `account` and return the active site's `webLoginUrl` and `captureWebCookies: true` from `loginUi()`. After the user signs in through a visible WebView, the host attaches the session to native same-origin downloads. Never put Cookie in resource headers. Sign in again after a domain change if required.

**Verify.** By default `smoke` probes the start of the file. `--skip-media` checks only the contract. The CLI does not inherit mobile sessions. For private libraries, open the same edition in the app to verify access.

### How the default isolated runtime works

Orbis runs the same default isolation model on iOS (JavaScriptCore) and Android (QuickJS), making standard public web connectors work predictably while declaring network and session scope in the manifest:

- **Declarative origin scope (`network.origins`)**: API requests, images, subtitles, media streams and verification redirects match the origins declared in `manifest.json` and pass DNS resolution checks.
- **Public HTTPS by default, relaxed mode on demand**: default mode requires public HTTPS and does not route to `localhost`, `*.local`, `*.lan`, private IPs or bare IP literals. To connect to local services, a personal NAS or a custom HTTP stack, enable per-plugin trust or relaxed mode as described in [chapter 11](#unrestricted).
- **Per-plugin encrypted session storage (Vault)**: each plugin's credentials and cookies are isolated by declared origin; transient challenge cookies (`cf_*` / `__cf*` / `_cfuvid`) stay in-memory for the active session and are not persisted.
- **Data-only runtime boundary**: connectors run in standard ECMAScript without `fs` or local file paths, focusing purely on structured catalogs and resource URLs while Orbis renders reading and playback natively.

<a id="features"></a>

## 2. Optional features: manifest.features

Orbis exposes controls only for features you declare and implement. For example, `"features": ["reviews"]` with `reviews` lets readers view reviews, not post them. Never fake success to enable a control.

| Feature | Implementation and behavior |
| --- | --- |
| `browse` | `latest({page})` returns the discovery feed. |
| `filters` | `filters({filter})` returns groups recalculated after each change. `search` receives the selections, possibly with an empty query. |
| `tags` | Return `tags` and a `tagIds` map from names to stable IDs. |
| `authorSearch` | `search({field:'author',authorId,query,page})` uses the work's stable `authorId` to distinguish namesakes. |
| `tagSearch` | `search({field:'tag',tagId,query,page})` prefers IDs from `tagIds`. |
| `account` | Use the host credential form or implement `loginUi`, `login`, `logout`, `profile` / `account` and native QR sign-in (`qrLoginStart` / `qrLoginPoll`) as in chapter 5. |
| `accountProfile` | `accountProfile()` reads a rich profile card: `signedIn`, `displayName`, `handle`, `avatarUrl`, `tierLabel`, `vipActive`, `vipExpiresAt` and `quotaSummary`. |
| `accountCollections` | `accountCollections(input)` lists remote collections/playlists/shelves (up to 128 entries, with `canCreate`); optional `mutateCollection(input)` performs `add`, `remove` or `create`. |
| `accountSync` / `accountSync:<scope>` | `syncAccountState(input)` syncs favorite, progress, history or custom scoped states (broad `accountSync` enables `favorite` and `progress`; explicit `accountSync:favorite` / `progress` / `history` / `bookshelf` / `watchLater` opt in per scope). Silently skipped in private mode. |
| `itemActions` | `itemActions(input)` + `runItemAction(input)` expose contextual actions in `contextMenu`, `detail` and `player` (up to 16 actions, 15 allowlisted icons, confirmation prompts and up to 64-option `picker`). |
| `library` | `library({page})` lists remote library/favorites. Throw `AUTH_REQUIRED` when signed out. |
| `bookshelf` | `addToLibrary({itemId})` adds to the remote library/shelf. |
| `removeFromLibrary` | `removeFromLibrary({itemId})` removes from that shelf. Declare read, add and remove separately for two-way cloud library management. |
| `related` | `related({itemId,relation,page})` lists related works by page without writing. |
| `recommend` | `recommend({itemId})` submits a recommendation, not a lookup. |
| `reviews` | `reviews({itemId,page})` lists reviews. Return `threadId` for replies and pass it back to this method. |
| `chapterReviews` | Pass `chapterId` to `reviews` for chapter reviews, optionally paired with `commentSummary({itemId,chapterId})`. |
| `paragraphComments` | Novel paragraph comments: optionally attach `paraId` (falls back deterministically to 0-based text paragraph index `"0"`,`"1"`,… skipping image blocks) and `commentCount` on `read()` paragraph blocks, export optional `commentSummary({itemId,chapterId})` returning `{chapterCount?,paragraphs?}`, and handle `paraId`/`paraIndex` in `reviews` / `postReview` / `likeReview`. |
| `pageComments` | Manga page comments: optionally attach `pageId` and `commentCount` on `read()` manga pages, export optional `commentSummary({itemId,chapterId})` returning `{chapterCount?,pages?}`, and handle `pageId`/`pageIndex` in `reviews` / `postReview` / `likeReview`. |
| `reviewSort` | `reviews` accepts `sort`: omit for default; book reviews pass `newest`/`popular`, while the in-reader comments drawer passes `hot`/`latest` (normalize both). |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` posts or replies. Omit unused optional fields. |
| `spoiler` | Read and write the `spoiler` boolean to flag spoilers. |
| `likeReview` | `likeReview({itemId,reviewId,liked})` sets the intended state. Include `chapterId` or `threadId` when relevant. |
| `checkIn` | Run `checkIn()` on user request, never while reading a profile. |
| `lyrics` | `lyrics({itemId,chapterId})` returns lyrics and their format. |
| `comments` | `comments({itemId,chapterId,page})` returns paginated track, video or chapter comments as `{items,nextPage,hasMore}`. |
| `danmaku` | `searchDanmaku({query,episode})` returns `{animes}` with `animeId,animeTitle,episodes` per item. `getDanmaku({episodeId})` returns e.g. `{comments:[{timeMs:1200,text:'Sea breeze'}]}`. VOD tracks also work via `VideoContent.danmaku` / `source.danmaku`; see chapter 4 for live danmaku. |
| `ratings` | `lookupRating(input)` returns `RatingLookupResult \| null` (any positive scale such as 5 / 10 / 100, `distribution`, `rank`, `tags`, and `reviews` with nested `replies`). Pure rating providers only need to export `lookupRating` and optional `settings`; see [chapter 12](#ratings). |

Return review pages as `{items,nextPage}`. Include at least `id,author,content` and optionally `liked,likeCount,spoiler,sort`. Return `{ok:true}` only after the service confirms a write. Optional methods that do not require a separate `features` flag include `checkUpdate({itemId,url})` (lightweight `{update}` freshness check), `resolveShareUrl({url,shareUrl})` (authorized video share links), `pollLiveDanmaku` / `parseLiveDanmaku` (live danmaku), and `logout()` (remote sign-out). Add this linked filter to the object returned by your factory. Send option keys, not labels, upstream. Discard stale selections when the category changes.

```js
async filters({filter = {}}) {
  const audio = filter.kind?.[0] === 'audio';
  return {items: {
    kind: {title:'Type', max:1, options:{book:'Books', audio:'Recordings'}},
    genre: {title:'Genre', options:audio ? {speech:'Readings'} : {essay:'Essays', poem:'Poetry'}}
  }};
},
```

<a id="data"></a>

## 3. HTML selectors, embedded JSON, SSR and GBK

Call `await host.request({url, method, headers, body, charset})` and check `status`. GET is the default; use POST for writes. Map 429 to `RATE_LIMITED`, 401 to `AUTH_REQUIRED` and 403 to `ACCESS_DENIED`. If verification is required, attach `{verifyUrl}` only for a legitimate same-origin page. There is no browser DOM, `fetch`, `URL`, Node or filesystem.

`host.html.select` returns static DOM snapshots, `first` the first match and `xpath` the expression result. Use `host.html.blocks(html, '#content', {baseUrl,removeSelectors:['.ads']})` to extract ordered paragraphs and permitted images without running page scripts. For GBK or GB18030, set request `charset` and encode query or form bytes with `await host.charset.encodeComponent(query,'gbk')` or `encodeForm({q:query},'gbk')`.

Audio methods `search`, `latest`, `detail`, `chapters`, `resolve`, `lyrics` and `library` can read saved `input.settings`. Use safe defaults if absent. Calls may run in separate JS contexts, so never cache sessions in globals. For [OpenSubsonic](../plugins/subsonic/index.js), newer clients ask for confirmation of the exact HTTPS origin when saving a custom `serverUrl`. On older clients without confirmation, use the public demo or explicitly add your host to a local ZIP manifest and import it. Never send private credentials to the demo.

### HTML: calibrate SITE_CONFIG against one result

Edit these `novel-html` fields and keep the rest. For `<article class="book"><a class="title" href="/book/42/">Sea</a></article>`, select the `.book` container, then `a.title` inside it.

```js
// Replace the matching entries in SITE_CONFIG.
rankings: {key:'rank', title:'Rankings', default:'latest', options:{
  latest:{label:'Latest', path:'/latest/{page}.html'},
  popular:{label:'Popular', path:'/popular/{page}.html'}
}},
search: {path:'/search?q={query}&page={page}', method:'GET'},
// For POST-only sites, use this search entry instead:
// search: {path:'/search', method:'POST', form:{keyword:'{query}', page:'{page}'}},
chaptersPerPage: 500,
```

- Set `listSelectors` to `item:'.book', title:'a.title', cover:'img', coverAttrs:['data-src','_src','src']` to prefer lazy-loaded URLs. With `/book/42/` as ID, use `detailSelectors.path` of `'{id}'`. For just `42`, use `'/book/{id}/'` and adjust `catalogPath` too.
- Slice long, single-page contents with `chaptersPerPage`. Use `volumeGroup:''` for no volumes and `reverseOrder:true` for reversed order. For server pagination, fetch each page directly. A broken selector is not an empty result.
- `chapterSelectors.nextSubpageLink` follows a chapter through `7.html → 7_2.html → 7_3.html` and stops at `8.html`. For other patterns, adapt `isSameChapterSubpage` to check both chapter identity and page number.
- `account` and `reviewSelectors` default to `null`. Configure the actual login page, nickname selector or review fields as described in the template before declaring their features.

### JSON and server-rendered pages

`novel` reads `{"items":[{"id":"b1","title":"Sea"}],"nextPage":null}` directly. If the same data is embedded as below, replace the parsing step in `json(path)` after checking HTTP status. Parse data only, never run scripts.

```html
<script id="book-state" type="application/json">{"items":[{"id":"b1","title":"Sea"}],"nextPage":null}</script>
```

```js
let raw = response.body;
if (raw.trimStart().startsWith('<')) {
  const node = await host.html.first(raw, 'script#book-state[type="application/json"]');
  if (!node) throw host.error('PARSE_ERROR', 'Item data missing');
  raw = node.text;
}
try { return JSON.parse(raw); }
catch { throw host.error('PARSE_ERROR', 'Invalid item JSON'); }
```

### Garbled Chinese queries: encode parameters and decode response bytes separately

```js
const charset = 'gb18030'; // Use 'gbk' for GBK sites.
const base = 'https://books.example.com/search';
const q = await host.charset.encodeComponent('海 风', charset);
const result = await host.request({url:base + '?q=' + q, charset});
// For POST use a form. Do not call encodeURIComponent again.
const body = await host.charset.encodeForm({q:'海 风', page:'1'}, charset);
const submitted = await host.request({url:base, method:'POST', charset, body,
  headers:{'Content-Type':'application/x-www-form-urlencoded'}});
```

<a id="lines"></a>

## 4. Streams, mirrors and domain switching in Discover

A mirror changes the domain of one service. Streams offer alternative versions of the same episode. Merge these fields into the manifest:

```json
{
  "baseUrl": "https://catalog.example.com/api/v1",
  "mirrors": [{"label":"Mirror","url":"https://mirror.example.org"}],
  "permissions": {"network":{"origins":["https://catalog.example.com","https://mirror.example.org","https://media.example.com"]}}
}
```

Selecting the mirror in Discover sets `input.activeOrigin` to `https://mirror.example.org` and `input.baseUrl` to `https://mirror.example.org/api/v1`. Request `input.baseUrl + '/items'` instead of hardcoding the primary site. Mirrors may also be HTTPS strings. Independent CDNs stay unchanged and old credentials do not transfer. A custom domain requires separate user approval.

For connector-managed switching, return a radio or text field from `settings()` with `role` set to `line`, `mirror`, `domain` or `baseUrl`. Map `main` or `backup` from `input.settings?.line` to an allowed address:

```js
async settings() {
  return {items:[{key:'line', title:'Stream', type:'radio', role:'line',
    defaultValue:'main', options:{main:'Primary', backup:'Backup'}}]};
},
```

Two streams of the same episode share season, episode number and edition, but each has a stable `id`. Audio tracks may include `artist`, `album` and `isrc`.

```js
const episode = {title:'Episode 3', seasonId:'s1', seasonTitle:'Season 1', seasonNumber:1,
  episodeNumber:3, editionId:'full', airDate:'2026-01-01', synopsis:'A coastal journey',
  stillUrl:'https://media.example.com/3.jpg', durationMs:1200000};
return {items:[
  {...episode, id:'s1e3-a', lineId:'a', lineTitle:'Primary'},
  {...episode, id:'s1e3-b', lineId:'b', lineTitle:'Backup'}
], nextPage:null};
```

In `resolve`, select by `chapterId` (up to 30 video sources, `id` ≤ 1,024 chars, `label` ≤ 100 chars). Eight video MIME types are supported: `video/mp4`, `video/x-flv`, `video/x-matroska`, `video/webm`, `video/quicktime`, `video/mp2t`, `application/vnd.apple.mpegurl` (HLS) and `application/dash+xml` (DASH). Separate audio/video streams can attach `source.audio` (with `initRange`, `indexRange`, `codecs`), per-source `danmaku`, plus `quality`, `line`, `height`, `bandwidth` and `trial`. Expiration is Unix milliseconds or `null` if unknown. Return an empty subtitle array if none. An optional `resolveShareUrl` must handle only authorized links and return the same video structure.

```js
return {kind:'video', sources:[{id:'hd', label:'HD', expiresAt:null,
  url:'https://media.example.com/3.mpd', mimeType:'application/dash+xml'}],
  subtitles:[{label:'Chinese', language:'zh', mimeType:'text/vtt', url:'https://media.example.com/3.vtt'}]};
```

Works and chapters may include `credits.cast` / `credits.crew` (or `cast` / `crew`), `rating` / `ratingInfo`, `reviews` / `embeddedReviews`, `wordCount`, `externalIds`, `trailer` / `trailerUrl` and `subtitles`. Mark intros and credits with `markers:{introStartMs:0,introEndMs:3000,creditsStartMs:1180000,creditsEndMs:1200000}` or the same four top-level fields. Check every resource's HTTPS permissions.

Label licensed audio previews explicitly. For metadata alone, return `sources:[]`, `previewOnly:true` and a search hint. Never present a clip as the full track.

```js
return {kind:'audio', previewOnly:true, fallbackQuery:'Sea breeze Lin',
  sources:[{id:'clip', label:'Preview', trial:true, expiresAt:null,
    url:'https://media.example.com/clip.mp3', mimeType:'audio/mpeg'}]};
```

### Live streams, real-time danmaku and vertical video

Mark live streams explicitly with `live: true` on `Chapter.live`, `VideoContent.live` or individual `source.live` entries, offering multi-quality HLS (`application/vnd.apple.mpegurl`) and FLV (`video/x-flv`) lines. In video discovery catalogs, expose live channels via `filters` / `latest` so the client can match live sections (`VideoCatalogChannel.live`). Configure real-time danmaku at `VideoContent.liveDanmaku` (top-level default) or `source.liveDanmaku` (per-source override): prefer native `mode: 'websocket'` (`wss://` must match an approved origin; supports `framing: 'json' | 'length-prefixed-v1'`, `initMessages`, `heartbeat`, and `usePluginParser: true` with `parseLiveDanmaku({frames})`), or fall back to `mode: 'poll'` where the host calls `pollLiveDanmaku({itemId,chapterId,cursor})` every `intervalMs`. For vertical/portrait videos, set `orientation: 'portrait'` and `aspectRatio: '9:16'` inside `Item.metadata` / `Detail.metadata` to activate the immersive vertical theater feed, and set `source.height` to the **short edge** (e.g. `720` for 720×1280) so quality selection does not misclassify it as high-bitrate landscape.

```js
// Portrait Item/Detail metadata: orientation:'portrait', aspectRatio:'9:16'
return {
  kind: 'video', live: true,
  liveDanmaku: {
    mode: 'websocket', url: 'wss://live.example.com/sub', framing: 'length-prefixed-v1',
    initMessages: [{data: '00000010', encoding: 'hex'}],
    heartbeat: {data: 'aGk=', encoding: 'base64', intervalMs: 30000}, usePluginParser: true,
  }, // For polling fallback, use {mode:'poll', intervalMs:4000} and export pollLiveDanmaku
  sources: [{id: 'live-hd', label: 'HD 720P', line: 'Primary', quality: '720p', height: 720,
    live: true, url: 'https://live.example.com/room.flv', mimeType: 'video/x-flv', expiresAt: null}],
  subtitles: [],
};
```

<a id="login"></a>

## 5. Account sign-in and user verification

### WebView cookies: sign in on the official site

Declare `account` and `https://music.example.com` in the manifest. Define `checkProfile` inside the factory. Here only valid sessions get `{"authenticated":true,"name":"Reader"}`. Adapt that check to your API.

```js
async function checkProfile(headers = {}) {
  const r = await host.request({url:'https://music.example.com/api/me', headers});
  if (r.status === 401) return {loggedIn:false};
  if (r.status !== 200) throw host.error('HTTP_ERROR', 'Cannot verify account');
  let user;
  try { user = JSON.parse(r.body); }
  catch { throw host.error('PARSE_ERROR', 'Invalid account response'); }
  return user?.authenticated === true ? {loggedIn:true, nickname:user.name} : {loggedIn:false};
}
```

Add these methods to the returned object. `profile` uses the host's stored same-origin session.

```js
async loginUi() {
  const origin = 'https://music.example.com';
  return {
    webLoginUrl: origin + '/login',
    webLoginDesktopUrl: origin + '/login/desktop',
    captureWebCookies: true,
    requiredCookies: ['session'],
    cookieProbeUrls: [origin + '/'],
    fields: [{key: 'cookie', label: 'Session cookie', type: 'password', secret: true}],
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

The WebView captures specified cookies within approved HTTPS origins. Declare every login and probe page. Specify `webDesktopUserAgent` alongside `webLoginDesktopUrl` if the desktop flow requires a custom user agent. All listed cookies are required unless the service explicitly accepts any one of them; only then set `requireAnyCookie: true`. Check `profile()` after capture. Closing the WebView or receiving a cookie alone does not prove sign-in; `login()` accepts boolean `loggedIn`, `success` or `ok`, and `logout()` handles remote sign-out. To show a rich profile card (avatar, tier, expiry), declare `accountProfile` and return a read-only `SourceAccountProfile`. Session capture is scoped to the declared service origins and does not persist challenge cookies.

### Native QR sign-in: start, wait and confirm

Declare `account` and the login origin. This helper assumes a service you control returns `{id,text,ttl}` from `POST /qr/start` and `{status}` from `GET /qr/status?id=…`, adding a session `token` only on confirmation. Spread `...qrMethods(host)` into the factory result alongside search, details and other methods.

```js
function qrMethods(host) {
  const origin = 'https://catalog.example.com';
  async function request(path, method = 'GET') {
    const r = await host.request({url:origin + path, method});
    if (r.status === 429) throw host.error('RATE_LIMITED', 'Try again later');
    if (r.status !== 200) throw host.error('HTTP_ERROR', 'QR service unavailable');
    try { return JSON.parse(r.body); }
    catch { throw host.error('PARSE_ERROR', 'Invalid QR response'); }
  }
  return {
    async loginUi() { return {qrLogin:true}; },
    async qrLoginStart() {
      const r = await request('/qr/start', 'POST');
      if (!r.id || !r.text) throw host.error('PARSE_ERROR', 'Incomplete QR data');
      return {qrId:String(r.id), qrText:r.text, expiresIn:r.ttl ?? 180};
    },
    async qrLoginPoll({qrId}) {
      if (!qrId) return {status:'expired'};
      const r = await request('/qr/status?id=' + encodeURIComponent(qrId));
      if (['pending','scanned','expired','error'].includes(r.status)) return {status:r.status};
      if (r.status === 'confirmed' && typeof r.token === 'string' && r.token.trim()) {
        return {status:'confirmed', origin, token:r.token};
      }
      return {status:'error', message:'No valid authorization'};
    }
  };
}
```

The host displays the QR code and polls. Do not start timers in JS. `expiresIn` is in seconds, capped at 900; nonpositive values mean expired. `scanned` means scanned, not approved. Wait for confirmation or start over on expiry. Pass state in `context` rather than globals. **Multi-subdomain cookie distribution best practice:** when sign-in, main API and live/media endpoints live on separate subdomains (such as `https://api.example.com` and `https://live.example.com`), return `cookiesByOrigin` on confirmation in `qrLoginPoll` to assign each declared origin its own session cookie string or key/value map. Note: `cookie`, `cookies` and `cookiesByOrigin` do not accept challenge cookies (`cf_*`, `__cf*`, `_cfuvid`), and `headers` does not accept transport-managed reserved headers (`Host`, `Connection`, `Content-Length`, `Transfer-Encoding`, `Range`, `Accept-Encoding`, `Proxy-*`).

### Forms, image challenges and restricted verification pages

For form login, substitute this `loginUi`. Send values from `login(values)` to the service's same-origin login endpoint using its protocol. Return `{success:true,session:{token}}` after confirmation or `{success:false}` on refusal. A separate secret setting uses `{key:'access',title:'Access key',type:'secret'}` without a default.

```js
async loginUi() {
  return {fields:[
    {key:'user', label:'Account', type:'text'},
    {key:'password', label:'Password', type:'password', secret:true},
    {key:'code', label:'Verification code', type:'captcha', imageUrl:'https://catalog.example.com/captcha'}
  ]};
},
```

When the server requires human verification or triggers an anti-bot / Cloudflare challenge, throw `ACCESS_DENIED` (or `CAPTCHA_REQUIRED`) with an approved same-origin `verifyUrl`: the host opens an **isolated WebView verification drawer** so the user can complete the challenge manually. Once verified, subsequent same-origin public page requests in that in-memory session reuse that isolated WebView session to continue reading; challenge cookies stay in-memory for that session and are not persisted. Omit `verifyUrl` when access is simply denied without a verification page, and avoid retry loops.

```js
throw host.error('CAPTCHA_REQUIRED', 'Complete verification on the official site',
  {verifyUrl:'https://catalog.example.com/verify'});
```

<a id="lyrics"></a>

## 6. Cryptography and synchronized lyrics

### OAuth 2.0 PKCE: generate an S256 challenge

If your authorization service requires PKCE, generate a verifier from secure random bytes. Store it and state in the same authorization session. Check state on callback before exchanging the original verifier and code for a token.

```js
const randomHex = size => Array.from(new Uint8Array(host.random(size)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const verifier = randomHex(32);
const state = randomHex(16);
const challenge = await host.crypto.sha256(verifier, 'base64url');
// Send code_challenge=challenge, code_challenge_method=S256 and state.
```

This computes PKCE parameters only. Complete the flow with an allowed browser, registered callback URI and authorization implementation you control. The generic connector API neither handles OAuth callbacks nor stores verifiers. Never bundle client secrets in JS or bypass restrictions on embedded WebView sign-in.

### Using host.crypto

Methods are asynchronous. Text defaults to UTF-8 and digests to lowercase hexadecimal. Select `'base64'` or unpadded `'base64url'` if required.

| Method | Use |
| --- | --- |
| `await host.crypto.md5(text)`, `await host.crypto.sha1(text)` | Legacy compatibility only, e.g. Subsonic `md5(password + salt)`. |
| `await host.crypto.sha256(text, encoding?)`, `await host.crypto.hmacSha256(key, text, encoding?)` | SHA-256 digest or shared-key signature. |
| `await host.crypto.base64Encode(text)`, `await host.crypto.base64Decode(data)` | Convert between UTF-8 text and Base64. |
| `await host.crypto.aesEncrypt(input)`, `await host.crypto.aesDecrypt(input)` | AES-128/192/256, CBC/ECB and PKCS#7. CBC requires a 16-byte IV. Specify key, IV and data encodings. |
| `await host.crypto.rsaModPow({messageHex,exponentHex,modulusHex,padHexLength})` | Modular exponentiation without RSA padding, only for legacy protocols that require it. |
| `await host.crypto.zlibInflate(data)` | Inflate Base64-wrapped zlib or raw deflate to UTF-8. |
| `await host.crypto.krcDecode(data)` | Decode Base64-wrapped KRC with an optional `krc1` prefix into timed text. |

Here the service expects Base64 AES-CBC ciphertext and a random 16-byte IV supplied as hex:

```js
const params = {mode: 'cbc', key, keyEncoding: 'hex', iv, ivEncoding: 'hex'};
const cipher = await host.crypto.aesEncrypt({...params, data: text, outputEncoding: 'base64'});
const clear = await host.crypto.aesDecrypt({...params, data: cipher, dataEncoding: 'base64'});
```

The host limits input and decompressed sizes. Invalid parameters return `BAD_INPUT`. Keep passwords, private material, cookies, signed URLs and tokens out of logs, fixtures and packages.

### Synced lyrics, translations and pronunciation

Declare `lyrics`, look up the original by track ID and report its actual format. Translations and romanization can use line-level LRC timestamps:

```js
async lyrics({chapterId}) {
  const lyric = await authorizedLyricsFor(chapterId);
  return {
    format: 'yrc', text: lyric.original,
    translation: '[00:05.00]Sea breeze',
    romaji: '[00:05.00]umikaze',
  };
}
```

| `format` | Timing example |
| --- | --- |
| `lrc` | `[00:05.00]Sea breeze`; inline timestamps can mark words. |
| `yrc` | `[5000,1000](5000,500,0)Sea(5500,500,0)breeze`; absolute word start in milliseconds. |
| `krc` | `[5000,1000]<0,500,0>Sea<500,500,0>breeze`; word start relative to the line. Use `krcDecode` first for compressed input. |
| `qrc` | `[5000,1000]Sea(5000,500)breeze(5500,500)`; absolute word start in milliseconds. |
| `ttml` | `<p begin="00:00:05.000" end="00:00:06.000">Sea breeze</p>`; supply the complete TTML document. |
| `vtt` | Start with `WEBVTT`. Cue: `00:00:05.000 --> 00:00:06.000`. |
| `srt` | Sequence number, `00:00:05,000 --> 00:00:06,000`, lyric line. Leave a blank line between cues. |

Add `plainText` for untimed lyrics. Set `instrumental:true` only when the service explicitly identifies an instrumental. Missing lyrics mean something different.

<a id="test"></a>

## 7. Tests, live smoke checks and diagnostics

Test the **generated** entry point with sanitized data. Save this JSON novel example as `test/my-books.test.mjs`. Adapt the URL, response fields and assertions to your API.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import createPlugin from '../plugins/my-books/index.js';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

test('Search returns the expected book', async () => {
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
npm run smoke -- plugins/my-books --query="sea"
npm run pack -- plugins/my-books my-books.zip
```

Choose the right check:

| Command | Coverage | When |
| --- | --- | --- |
| `npm run check` | Validates the eight official templates' manifests and methods against offline fixtures. | After SDK or template changes |
| `npm test` | Runs repeatable offline tests with sanitized data. | Before every commit |
| `npm run smoke -- <dir> [--query=term] [--settings='{...}']` | Live smoke check: manifest, syntax and VM checks; `latest` / `search`; `detail`, cover HTTP probe and `chapters`; `read` / `resolve` plus an ebook, first image or stream probe; automatically runs `lookupRating` when `ratings` is declared (2 stages for pure rating plugins, 5 stages for hybrid plugins). | After implementation or repairs, before installation |
| `npm run pack -- <dir> [output.zip]` | Checks manifest and JS syntax, then packages root `manifest.json` and `index.js` without execution. | After tests, before importing |

`smoke` runs in an isolated Node VM without `fetch`, `URL`, `Buffer` or `process`. It enforces Orbis domain and header rules; custom headers require `account` in `manifest.features`. Options include `--item=<id>`, `--chapter=<id>`, `--rating-title=<title>`, `--rating-year=<year>`, `--rating-media=<video|novel|manga|audio>`, `--timeout=15000`, `--skip-media` and `--json`. To test local services or custom HTTP stacks, pass `--unrestricted` (or `--no-sandbox`) with `--header` and `--cookie` (see [chapter 11](#unrestricted)). Neither host is safe for unreviewed scripts.

| Scenario | Installation |
| --- | --- |
| Test a local change | Choose a ZIP under Me → Source Management → Install Plugin. |
| Share one package | In supported versions paste a direct HTTPS ZIP URL in Source Management and confirm the manifest. |
| Distribute connectors and updates | Me → Source Management → Source Directory → Repositories (top right). Paste the HTTPS `index.json` URL, refresh, select and confirm. |

`smoke` uses the default `baseUrl` (including path) and `activeOrigin`, not the phone's mirror. Search-only connectors need `--query`. For stage 3 or 4 failures, try `--skip-media` to isolate contract errors, then restore media probes. A Node VM approximates the app, not a security boundary. Arguments and signed URLs may appear in reports or history. Never supply real credentials or publish raw output.

| Error | First check |
| --- | --- |
| `PERMISSION_DENIED` | Check sites, redirects, CDNs, ports and headers against the manifest. Approve new domains. |
| `OUTPUT_INVALID` | Check detail ID, pagination, nonempty content, MIME types and expiry. |
| `PARSE_ERROR` | Compare encoding, fields and selectors with sanitized responses. Check for a login page. |
| `AUTH_REQUIRED` | Sign in again and call `profile` if the session is missing or stale. |
| `ACCESS_DENIED` | Check account permissions. For anti-bot/Cloudflare challenges, attach an approved `verifyUrl` to open the isolated WebView drawer for manual user verification and in-memory session continuation; omit without a legitimate page. |
| `CAPTCHA_REQUIRED` | Let the user complete the challenge in the isolated WebView verification drawer and retry. |
| `RATE_LIMITED` | Honor the wait, converting seconds to `retryAfterMs`. Avoid concurrent retries. |
| `NETWORK_ERROR` / `TIMEOUT` | Check connectivity, public HTTPS certificates (invalid certs and HTTPS downgrade redirects are rejected) and reachability. Plaintext HTTP for legacy sites requires the user opt-in toggle in extension settings. |
| `SOURCE_ERROR` / `UNSUPPORTED_MEDIA` | Upstream service error or unsupported stream format; check the response and the 8 video / 12 audio MIME types. |
| `PAYMENT_REQUIRED` / `VIP_REQUIRED` | Paid or member-only content at the source; return the matching error directly. |
| `UNSUPPORTED_METHOD` | Check feature names, exported methods and host version. |

On a real phone, import, authorize domains, search and open the text or start playback. Fixture URLs cannot prove connectivity, audio decoding, login or installation.

<a id="publish"></a>

## 8. Publish a free subscription catalog

Put each connector in `plugins/<name>/`. Bump the manifest version for updates, then regenerate the root index and ZIP files:

```sh
npm run market:build
npm test
npm run market:validate
```

**GitHub Pages.** Fork the repository with `main` as its default branch and enable Actions. Under Settings → Pages → Build and deployment, choose GitHub Actions as Source. Run **Publish connector subscription** manually in Actions. After deployment, append `/index.json` to the Pages URL. Later pushes to `main` redeploy automatically. Use the Pages root including its project path, not the repository URL.

**Cloudflare Pages.** Connect your repository using [Pages build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/). Leave the root empty, build with `npm run market:build -- --site-dir _site`, select `_site` as output and use Node 20 or later. Cloudflare supplies `CF_PAGES_URL`. Set `MARKET_BASE_URL` to pin a custom domain. For Direct Upload without a repository connection:

```sh
npm run market:build -- --base-url https://connectors.example.com --site-dir _site
node market/validate-index.mjs _site/index.json --verify-dist
npm run docs:build -- --site-dir _site
```

Upload `_site` to your HTTPS site. For clients that resolve relative URLs, you can deploy the existing root `index.json` and `dist/` without a base URL.

**Verify.** Open the deployed `index.json`, download one listed ZIP, then subscribe and install in Orbis. Deploy the index and ZIPs together. On SHA-256 mismatch, republish matching files and refresh the subscription rather than skipping verification. New domains require user approval. Distribute only connectors you have permission to share.

<a id="compat"></a>

## 9. Compatibility with single-file JavaScript extensions

Alongside native `.zip` packages, Orbis accepts the script header below and a static JSON array index. `fikushon` means novels, `manga` comics and `bangumi` video. Domain approval and the same sandbox rules apply (public HTTPS by default, optional user-enabled legacy plaintext HTTP compatibility, and the isolated WebView verification drawer). Separate `@mirrors` entries with commas or spaces. When switching, `this.webSite` keeps the primary site's path.

This fictional `coast.js` makes no network requests. `latest` / `search` list items, `detail` builds contents from `episodes[].urls`, and `watch` returns novel `content`, manga image `urls` or video resources.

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
    return page === 1 ? [{title:'The Coast', url:'/books/1'}] : [];
  }
  async search(query, page) {
    return (await this.latest(page)).filter(row => row.title.includes(query));
  }
  async detail(url) {
    return {title:'The Coast', url, desc:'A fictional short story',
      episodes:[{title:'Text', urls:[{name:'Chapter 1', url:'/books/1/1'}]}]};
  }
  async watch(url) { return {content:['The tide went out at dawn.']}; }
}
export default Coast;
```

The compatibility index is a top-level array. Fields match the header and `url` points to one script. Host this separately from the native ZIP index in chapter 8. Never mix the two formats.

```json
[
  {"package":"org.example.coast","name":"Coast Example","version":"1.0.0",
   "author":"Example","type":"fikushon","url":"https://catalog.example.com/coast.js"}
]
```

<a id="cms-vod"></a>

## 10. Standard CMS VOD APIs (XML/JSON) and pure-data media manifests

Alongside native `.zip` plugins and single-file `.js` extensions, Orbis natively supports importing **standard CMS VOD endpoints** (`type: 0` XML / `type: 1` JSON, typically under `/provide/vod/` with `ac=list`, `ac=detail`, `t`, `pg`, `wd`, `ids`) and **pure-data single-repo or multi-repo media manifests** (JSON documents containing `sites` / `lives` / `urls` / `storeHouse`). Users confirm each origin when importing external endpoints.

Below is a minimal pure-data manifest example (example domains have no live service):

```json
{
  "sites": [
    {"key": "demo-vod", "name": "Self-hosted Video Archive", "type": 1, "api": "https://vod.example.com/api.php/provide/vod/"}
  ],
  "lives": [
    {"name": "Public Channels", "type": 0, "url": "https://vod.example.com/live/channels.m3u"}
  ],
  "urls": [
    {"name": "Single Repo Example", "url": "https://manifest.example.com/single.json"}
  ],
  "storeHouse": [
    {"sourceName": "Multi-Repo Example", "sourceUrl": "https://manifest.example.com/multi.json"}
  ]
}
```

### Wrapping a custom CMS endpoint as a standard Orbis video plugin

When an upstream CMS requires custom authentication, field mapping, filters or update checks, you can also wrap it as a standard Orbis `video` plugin inside the JS sandbox. The concise example below implements `filters`, `latest`, `search`, `detail`, `chapters`, `resolve` and `checkUpdate`, parsing multi-line playlists delimited by `$$$` and episodes delimited by `#` and `$`:

```js
const ORIGIN = 'https://vod.example.com';
const API = ORIGIN + '/api.php/provide/vod/';
const STREAM_ORIGINS = ['https://vod.example.com', 'https://cdn.example.com'];

function parseLines(row) {
  const names = String(row.vod_play_from || 'default').split('$$$');
  const groups = String(row.vod_play_url || '').split('$$$');
  return groups.map((group, gi) => {
    const lineId = `line-${gi + 1}`;
    const lineTitle = (names[gi] || `Line ${gi + 1}`).trim() || lineId;
    const episodes = group.split('#').map((entry, ei) => {
      const idx = entry.indexOf('$');
      const title = (idx >= 0 ? entry.slice(0, idx) : `EP ${ei + 1}`).trim();
      const url = (idx >= 0 ? entry.slice(idx + 1) : entry).trim();
      return url ? {key: `ep-${ei + 1}`, title: title || `EP ${ei + 1}`, url, episodeNumber: ei + 1} : null;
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
    if (res.status === 404) throw host.error('NOT_FOUND', 'VOD item not found');
    if (res.status === 429) throw host.error('RATE_LIMITED', 'Rate limited');
    if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
    try { return JSON.parse(res.body); } catch { throw host.error('PARSE_ERROR', 'Invalid CMS JSON'); }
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
      const options = {'': 'All'};
      for (const c of data.class || []) options[String(c.type_id)] = String(c.type_name);
      return {items: {type: {title: 'Category', options, default: ''}}};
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
      if (!row) throw host.error('NOT_FOUND', 'VOD item not found');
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
      if (!row) throw host.error('NOT_FOUND', 'VOD item not found');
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
      if (!row) throw host.error('NOT_FOUND', 'VOD item not found');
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
      if (!sources.length) throw host.error('NOT_FOUND', 'No playable stream in allowed origins');
      return {kind: 'video', sources, subtitles: []};
    },
    async checkUpdate({itemId}) {
      const row = (await getJson(`ac=detail&ids=${encodeURIComponent(itemId)}`)).list?.[0];
      return row?.vod_remarks ? {update: String(row.vod_remarks)} : {};
    },
  };
}
```

### Supported scope: pure-data endpoints and cross-platform JS runtime

To keep Android and iOS behavior identical, Orbis supports the following execution scope for media manifests:

- **Unified execution for pure-data APIs and JS plugins**: standard CMS VOD endpoints (`type: 0` XML / `type: 1` JSON), pure-data manifests and Orbis JS plugins share the same origin permissions and memory caps on both platforms.
- **No external `jar` / `spider` native bytecode**: external JVM/DEX bytecode does not run cross-platform on iOS, so those entries are skipped; write custom parsing logic as a standard Orbis JS plugin instead.
- **Modular extension model**: all source parsers are added on demand via standard plugins or pure-data feeds, keeping the core player focused and consistent across devices.

<a id="unrestricted"></a>

## 11. Unrestricted mode and custom request client guide

Orbis supports two network execution modes: **default isolated mode** (active for newly installed extensions, scoping requests to public HTTPS origins declared in `manifest.permissions.network.origins`) and **unrestricted / relaxed network mode** (active when the user enables per-plugin trust in extension details or enables global relaxed mode in Source Management). Public web connectors should target default mode whenever possible; self-hosted services, LAN tools and custom HTTP protocol stacks can use relaxed mode for full HTTP control.

### Comparing the three modes: default sandbox, per-plugin trust, and global relaxed mode

| Dimension | Default sandbox (untrusted default) | Per-plugin trust (enabled per extension) | Global network sandbox off (Source Management) |
| --- | --- | --- | --- |
| Scope | All newly installed or untrusted plugins | Only the specific plugin trusted by the user | All installed plugins (recommended only for self-hosted/dev setups) |
| Origins & schemes | Public HTTPS origins in `manifest.permissions.network.origins` (legacy HTTP requires opt-in and never sends credentials) | Valid `http://` and `https://` URLs (including `127.0.0.1`, LAN, and dynamic mirrors); still blocks `file://`, `javascript:` and control-char injection | Same as left; allows dynamic hosts and private services while blocking dangerous schemes and CRLF injection |
| HTTP methods & headers | `GET` / `POST` only; custom headers require `account` and reserved headers are blocked | `GET` / `POST` / `PUT` / `DELETE` / `PATCH` / `HEAD` and custom protocol headers | Same as left, with full response headers and `setCookies` exposed |
| Redirects & cookies | Automatic HTTPS redirects; strict `cookieMode: 'isolated'` encrypted jar | `followRedirects: false` to handle 3xx manually; `cookieMode: 'isolated' \| 'manual'` | Additionally supports `cookieMode: 'shared'` across the session |
| Binary payloads & cap | UTF-8 / declared charset text; standard response limit | `bodyEncoding: 'base64'`, `responseEncoding: 'base64'`, and `maxBytes` up to 32 MB | Same as left, up to 32 MB streaming cap |
| Best for | Public catalogs, shared subscriptions, standard public web connectors | Personal NAS, LAN services, custom REST or binary protocol plugins | Local development and multi-plugin LAN gateway sessions |

In every mode, the JS runtime exposes no local filesystem (`fs`) APIs; site verification challenges are handed off to the in-app visible WebView via `verifyUrl`.

### Building a Custom Request Client inside a plugin

In unrestricted / relaxed mode, wrap `host.http.request(...)` (an alias of `host.request(...)`) into a reusable client that controls `method`, custom protocol headers, binary `base64` payloads, manual `3xx` handling via `followRedirects: false` (reading `headers.location` and `setCookies`), manual session management via `cookieMode: 'manual'`, and standard `CAPTCHA_REQUIRED` / `ACCESS_DENIED` errors with `verifyUrl` so the app opens a visible WebView for the user to verify manually.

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
      if (res.status === 401) throw host.error('AUTH_REQUIRED', 'Sign in required');
      if (res.status === 403 && res.headers['x-verify-path']) {
        // Hand off to the app's visible WebView for manual user verification; never bypass
        throw host.error('CAPTCHA_REQUIRED', 'Complete verification in the web page', {
          verifyUrl: baseUrl + res.headers['x-verify-path'],
        });
      }
      if (res.status < 200 || res.status >= 300) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      return res;
    }
    throw host.error('HTTP_ERROR', 'Too many redirects');
  };
}
```

### Local debugging and automated checks with `--unrestricted`

`scripts/smoke.mjs` runs the full four-stage check in unrestricted mode and clearly stamps the active mode (`mode: "unrestricted"` vs `"sandbox"`) in both console and `--json` reports. Point it at `http://127.0.0.1:8080` or a LAN endpoint and pass repeatable `--header` and `--cookie` flags for local integration. For offline unit tests, use `createTestHost({manifest, unrestricted: true, request})` and `validateResult(method, res, manifest, input, {unrestricted: true})`.

```sh
# Run 4-stage verification in unrestricted mode (--no-sandbox is an alias)
npm run smoke -- ./plugins/my-plugin --query="sea" --unrestricted \
  --header "X-Client-Proto: 2.0" --header "X-Trace-Id: dev-1" \
  --cookie "session=dev_fixture"

# Emit JSON report including the active mode field for CI assertions
npm run smoke -- ./plugins/my-plugin --query="sea" --no-sandbox --json
```

| Symptom | Cause and fix |
| --- | --- |
| Default `smoke` fails with `PERMISSION_DENIED` | Strict `sandbox` mode blocks `http://`, loopback IPs, `PUT`/`PATCH`/`DELETE`/`HEAD`, `base64` payloads and undeclared headers. Pass `--unrestricted` for local dev, and still verify strict mode before publishing public connectors. |
| Missing `setCookies` with `followRedirects: false` | Run with `--unrestricted` and read `res.setCookies` (string array) rather than a single joined header string. |
| Cookies not sent automatically with `cookieMode: 'manual'` | `manual` mode bypasses the host cookie jar by design; store `res.setCookies` in your client and pass `headers.Cookie` explicitly. |
| `BAD_INPUT` with `bodyEncoding: 'base64'` | Verify `body` is valid Base64 with no stray newlines or illegal characters. |
| Large response hits `maxBytes` | Unrestricted requests accept `maxBytes` up to `33554432` (32 MB); stream larger media files via the native downloader or player. |

### Seven general `host.*` capabilities and the `custom-protocol` starter template

Beyond basic HTTP and HTML helpers, the Orbis 0.1 runtime and local test/smoke hosts (`createTestHost` and `scripts/smoke.mjs`) expose **seven aligned groups of general `host.*` primitives** so plugins can handle caching, zero-copy streaming bytes, RFC/GB signing and encryption, compression, session cookies, runtime introspection, and polite backoff without any browser or Node globals:

| Capability group | Methods / properties | Behavior & bounds |
| --- | --- | --- |
| `host.http` | `host.http.request(req)` (alias of `host.request`) | Custom HTTP methods (`GET`/`POST`/`PUT`/`DELETE`/`PATCH`/`HEAD`), custom headers, `followRedirects: false`, `cookieMode`, `base64` binary payloads, `maxBytes` (up to 32 MB in unrestricted mode), and **`responseCacheKey` / `responseCacheTtlMs`** (`1000..3600000` ms, default `600000`) to write raw response bytes directly into `host.cache` with `body: ''`, `bodyCacheKey`, `byteLength`/`bodyLength`, and full metadata headers (`content-range`, `content-length`, `accept-ranges`, `content-type`) |
| `host.cache` | `get`, `readSlice`, `set`, `copySlice`, `writeSlice`, `compose` / `concat`, `has`, `size`, `remove`, `keys`, `clear` | Per-plugin **16 MiB pure in-memory volatile LRU byte cache (never persisted to disk)** for zero-copy slicing, patching, and composing binary segments without Base64 JS heap churn |
| `host.storage` | `get(key)`, `set(key, value, {ttlMs?})`, `remove(key)`, `keys()`, `clear()` | Isolated per-plugin key-value store with optional `ttlMs` expiration; quota capped at **128 keys / 256 KiB total** |
| `host.crypto` | `sm3`, upgraded `md5`/`sha1`/`sha256`/`sha512` (binary + `cacheKey`), `hmacSha1`/`hmacSha512`, `aesEncrypt`/`aesDecrypt` (`padding: 'pkcs7' \| 'none'`), `aesGcm*`, `aesCtr*`, **`aesCtrEncryptBatch`/`aesCtrDecryptBatch`**, `gzip*`, `zlibDeflate` | Standard GB/T 32905-2016 `sm3`, binary & `cacheKey` hashing, no-padding AES, batch unaligned AES-CTR (8/16-byte IVs, arbitrary `skipBytes >= 0`, `cacheKey` → `outputCacheKey`), and gzip/zlib streams bounded at 2 MiB output |
| `host.cookies` | `get(url)`, `set(url, cookieHeader)`, `clear(url?)` | Domain-scoped session cookie helper supporting `Set-Cookie` attributes and `k=v; ...` pairs, synchronized with the plugin jar; strict sandbox still checks origins and blocks defense cookies |
| `host.runtime` | Frozen readonly object: `platform`, `apiVersion: '0.1'`, `unrestricted`, `userAgent` | Synchronously reports host platform, API version, whether unrestricted mode is active, and default UA |
| `host.sleep` | `sleep(ms)` | Cancellable bounded delay clamped to `0..10000` ms for polite short-backoff retries (rejects with `CANCELLED` on abort) |

The ready-to-run [custom-protocol](../templates/custom-protocol/index.js) template demonstrates all seven groups together with the loopback `proxy()` hook (encrypted handshake + manual 302 redirect + `host.storage` token/route caching with TTL + `hmacSha512` request signing + `gzipDecompress` binary response decoding + `responseCacheKey` / `host.cache` / `sm3({cacheKey})` / `aesCtrDecryptBatch(skipBytes)` + random Range Seek via `proxy()` + `ACCESS_DENIED` with `verifyUrl` for visible WebView user verification):

```sh
# 1. Scaffold a custom-protocol connector
npm run create -- --template custom-protocol \
  --id org.example.myproto --name "My Protocol Source" \
  --origin https://api.example.com --out plugins/my-proto

# 2. Run 4-stage unrestricted smoke verification against a local dev server
npm run smoke -- plugins/my-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}'
```

```js
// Combining all 6 host.* groups (neutral example domain, zero Node/browser globals)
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

### Quick reference for new capabilities: live interaction, nested replies, manga tile transforms, and large-scale filters

| Area | New types / methods / fields | Purpose |
| --- | --- | --- |
| Live interaction | `sendDanmaku`, `liveEmotes`, `PluginLiveEmote`, `PluginLiveEmoteGroup`, extended `DanmakuComment` (`sender` / `badge` / `emoteUrl` / `emoteText` / `emoteWidth` / `emoteHeight`), `liveDanmaku.emotes` | Send live room messages/stickers, load grouped emote pickers, and render sender names, badges, and image emotes in live danmaku |
| Nested review replies | `postReview({itemId, parentId, replyToId, replyToAuthor, content})`, `Review` (`parentId` / `replyToAuthor` / `replies`) | Post direct replies to specific reviews or nested comments and return inline nested reply trees |
| Manga tile unscrambling | `Resource.imageTransform` (`horizontalReverse` / `verticalReverse` / `grid` / `slices` + `remainder: 'even' \| 'last' \| 'first'`) and `imageTransform` / `decodeImage` hooks | Declaratively reassemble sliced manga strips/grids; compute recipes dynamically once dimensions are known via `imageTransform({url, width, height})` or decode bytes via `decodeImage` |
| Large-scale discovery filters | `FilterGroup.optionGroups` and `{keep: true}` | Group hundreds or thousands of discovery options into collapsible sub-sections and return `{keep: true}` for unchanged filter dimensions to reuse the host cache |

```js
// 1) Live emotes & rich danmaku  2) Nested replies  3) Manga imageTransform  4) Grouped filters + keep cache
export const snippets = {
  liveEmotes: async () => ({
    groups: [{
      id: 'basic', title: 'Basic',
      emotes: [{id: 'wave', text: '[wave]', url: 'https://live.example.com/e/wave.png', width: 48, height: 48}],
    }],
  }),
  sendDanmaku: async ({itemId, text, color = '#FFFFFF', emoteId}) => ({ok: true, message: `${itemId}:${emoteId || text}:${color}`}),
  nestedReview: {
    id: 'r1', author: 'Reader A', content: 'Well paced',
    replies: [{id: 'r1-1', parentId: 'r1', author: 'Reader B', replyToAuthor: 'Reader A', content: 'Agreed'}],
  },
  mangaPage: {
    url: 'https://img.example.com/ch1/01.jpg',
    imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
  },
  filters: async ({filter = {}}) => ({
    items: {
      catalog: filter.catalog?.length ? {keep: true} : {
        title: 'Catalog',
        optionGroups: [{title: 'Literature', options: {classic: 'Classics', essay: 'Essays'}}],
      },
    },
  }),
};
```

### 16 MiB volatile memory cache, crypto upgrades, and universal loopback stream proxy (`host.cache` / `proxy()`)

For general streaming scenarios such as dynamic M3U8 playlist rewriting, short-lived signed URL `Range` renewal, and random Range Seek over self-hosted privately encrypted streams, Orbis 0.1 provides zero-copy host byte handles and a universal loopback stream proxy contract:

| Area | APIs / fields | Behavior & guarantees |
| --- | --- | --- |
| Direct HTTP -> cache write | `host.http.request({ responseCacheKey, responseCacheTtlMs? })` | TTL `1000..3600000` ms (default `600000`). Writes raw response bytes directly into `host.cache` and returns `body: ''`, `bodyCacheKey`, `byteLength`/`bodyLength`, plus `content-range`, `content-length`, `accept-ranges`, `content-type` (and full headers in relaxed mode) |
| 16 MiB volatile byte cache | `host.cache.{get, readSlice, set, copySlice, writeSlice, compose, concat, has, size, remove, keys, clear}` | Per-plugin **16 MiB pure in-memory LRU cache, never written to disk**. `readSlice` defaults to `'base64'`; `writeSlice` / `compose` / `concat` accept both `{ cacheKey, offset?, length? }` and `{ data, encoding? }` sources |
| Crypto upgrades | `host.crypto.sm3`, upgraded `md5`/`sha1`/`sha256`/`sha512`, `aesEncrypt`/`aesDecrypt(padding)`, `aesCtrEncryptBatch`/`aesCtrDecryptBatch` | `sm3` defaults to 64-char lowercase hex; all five hashes accept binary `inputEncoding` and `{ cacheKey, offset?, length? }` (keeping string 2nd-arg compatibility on `sha256`/`sha512`); AES supports `padding: 'pkcs7' \| 'none'` (positive multiple of 16 bytes for `'none'`); batch AES-CTR supports 8/16-byte IVs, arbitrary non-16-byte-aligned `skipBytes >= 0`, and `outputCacheKey` zero-copy output |
| Universal loopback proxy | `VideoSource.proxy: { path?, params? }` + exported `proxy(input, host)` | When `proxy` is set, `url` may be omitted and multiple lines in one `resolve()` may carry distinct `params`. `VideoGateway` forwards `HEAD` and raw `Range` verbatim, supports `body` / `bodyBase64` / `bodyCacheKey` (`releaseAfterSend: true` pins the cache key against LRU eviction while streaming and releases it automatically on send/disconnect) or `upstream`, enforces a 30 s per-request timeout, and cancels in-flight requests on player seek/disconnect |

```js
// Random Range Seek over a self-hosted privately encrypted stream (neutral example.com, zero Base64 heap churn)
export const streamProxyExample = {
  resolve: async ({chapterId}) => ({
    kind: 'video',
    sources: [{
      id: 'private-mp4', label: '1080P Loopback Proxy', mimeType: 'video/mp4', expiresAt: null,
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

### Universal account collections/sync/item actions, multi-sub-source isolation & source-switching metadata (Orbis `v0.1.3+`)

For connectors offering remote collections, cross-device state sync, contextual item actions, or multi-source aggregation, SDK `v1.3.0` (aligned with Orbis `v0.1.3+`) adds a backward-compatible protocol set:

| Area | APIs / fields | Bounds & host behavior |
| --- | --- | --- |
| Remote collections | `features: ["accountCollections"]` + `accountCollections` / `mutateCollection` | Up to 128 unique collections (opaque `id` 1..128 chars without control chars, `title` ≤ 80, `subtitle` ≤ 160, `kind`: `favorite\|playlist\|watchlist\|shelf\|custom`, root-level `canCreate`); `mutateCollection` accepts `action: 'add' \| 'remove' \| 'create'` (`title` required on `'create'`) |
| Scoped account sync | `features: ["accountSync"]` or `["accountSync:<scope>"]` + `syncAccountState` | Broad `accountSync` syncs `favorite` and `progress`; explicit scopes match `/^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/` (e.g. `favorite`, `progress`, `history`, `bookshelf`, `watchLater`). Automatically skipped with zero outbound calls in private mode or on space switch |
| Contextual item actions | `features: ["itemActions"]` + `itemActions` / `runItemAction` | Up to 16 actions per `contextMenu`/`detail`/`player` placement (`id` 1..128, `label` 1..64, `subtitle` ≤ 140, `confirmText`/`confirm` ≤ 240, 15 allowlisted icons, optional `picker` with ≤ 64 options); `runItemAction` returns `{ ok, active?, message? }` (`message` ≤ 240) |
| Multi-sub-source & switching | `subSources`, `loginUi` (`scopeKey`/`origin`), `subSourceId`, switching metadata, `settings()` `role: 'line'`, filtered `search()` | Declaring `subSources` in `manifest.json` or `loginUi()` isolates credentials per sub-source (failing closed if `subSourceId` is omitted); items carry `subSourceId` and `sourceName`/`subSource`/`siteName`/`latestChapter`/`chapterCount`/`isComplete`; `settings()` `role: 'line'` links to Discover's route switcher and `search()` handles `filter`/`field`/`authorId`/`tagId` |

```js
// Multi-sub-source isolation, account collections/sync/item actions & Discover line linkage (neutral example.com)
export const accountAndSubSourceExample = {
  settings: async () => ({
    items: [{key: 'line', title: 'Discover Route', type: 'radio', role: 'line', defaultValue: 'alpha', options: {alpha: 'Catalog Alpha', beta: 'Catalog Beta'}}],
  }),
  loginUi: async () => ({
    scopeKey: 'site', defaultSubSource: 'alpha',
    subSources: [
      {id: 'alpha', label: 'Catalog Alpha', origin: 'https://alpha.example.com', fields: [{key: 'token', label: 'Token', type: 'password', secret: true}]},
      {id: 'beta', label: 'Catalog Beta', origin: 'https://beta.example.com', fields: [{key: 'token', label: 'Token', type: 'password', secret: true}]},
    ],
  }),
  search: async ({query, filter, field, authorId, tagId}) => ({
    items: [{
      id: 'alpha:b1', title: `Starlight Letter (${query || field || 'all'})`, url: 'https://alpha.example.com/b/1',
      subSourceId: 'alpha', sourceName: 'Catalog Alpha', latestChapter: 'Chapter 88', chapterCount: 88, isComplete: false,
      metadata: {subSourceId: 'alpha', latestChapter: 'Chapter 88', chapterCount: 88, filter, authorId, tagId},
    }],
    nextPage: null,
  }),
  accountCollections: async ({subSourceId}) => ({
    canCreate: true,
    collections: [{id: `${subSourceId}:fav`, title: 'Favorites', kind: 'favorite', count: 6, writable: true, containsItem: false}],
  }),
  mutateCollection: async ({action, collectionId, title, subSourceId}) => ({
    ok: true, collectionId: collectionId || `${subSourceId}:col-1`, message: `${action}:${title || collectionId}`,
  }),
  syncAccountState: async ({event, itemId, active, progress, subSourceId}) => ({
    ok: true, synced: true, message: `${subSourceId}:${event}:${itemId}:${active ?? progress ?? ''}`,
  }),
  itemActions: async ({placement}) => ({
    actions: [{
      id: 'move-folder', label: 'Move to Folder', subtitle: placement, icon: 'folder', confirmText: 'Apply folder change?',
      picker: {title: 'Choose Folders', multiSelect: true, options: [{id: 'g1', label: 'Featured', selected: true}, {id: 'g2', label: 'Reading List'}]},
    }],
  }),
  runItemAction: async ({actionId, selectedOptionIds = []}) => ({ok: true, active: true, message: `${actionId}:${selectedOptionIds.join(',')}`}),
};
```

### Adapting existing scripts and streaming protocols → Orbis `host.*`

When porting an existing Python/JS catalog script, custom HTTP client, or local stream adapter into a cross-platform Android/iOS Orbis 0.1 plugin, map each piece directly onto Orbis's native host capabilities instead of relying on Node/browser globals or external packages:

| Existing script / protocol pattern | Orbis 0.1 native equivalent | Porting notes & bounds |
| --- | --- | --- |
| HTTP client (`requests` / `fetch` / `axios`) | `host.http.request(...)` | Use `responseCacheKey` for binary `Range` streams; when custom methods/headers, `followRedirects: false`, `cookieMode: 'manual'`, or LAN/HTTP origins are required, note in `manifest.description` that users should enable **Per-Plugin Trust / Relaxed Network Mode** in Orbis extension details (Orbis `v0.1.2+`) |
| Local HTTP stream proxy / `Range` rewriter / byte-offset stream adapter | `VideoSource.proxy: { path, params }` + exported `async proxy(input, host)` | Do **not** try to open a local TCP socket or spawn an HTTP server in JS; return zero-copy `bodyCacheKey` + `releaseAfterSend: true` backed by `host.cache.{readSlice,writeSlice,copySlice,compose}` (16 MiB volatile RAM LRU cache) |
| Crypto / compression / segmented stream transforms | `host.crypto.*` (`md5`, `sha1`, `sha256`, `sha512`, `sm3`, `hmac*`, `aesEncrypt`/`aesDecrypt` with `padding: 'none'`, `aesGcm*`, `aesCtr*`, `aesCtrDecryptBatch`, `gzip*`, `zlib*`) | `aesCtrDecryptBatch` supports 8/16-byte IVs and arbitrary non-16-byte-aligned `skipBytes` directly over `host.cache`; write pure JS only for primitives not exposed natively (e.g., elliptic-curve / P-256) |
| Persistent state & sessions | `host.storage.{get,set,remove}` & `host.cookies.{get,set,clear}` | `host.storage` supports `ttlMs` expiration (128 keys / 256 KiB); `host.cookies` manages domain-scoped session cookies |
| HTML / XPath / legacy charsets | `host.html.{select,first,xpath,blocks}` & `host.charset.{encodeComponent,encodeForm}` | Static snapshots (`node.attrs.*`) and UTF-8 / GBK / GB18030 / Latin-1 encoding |
| Concurrency & rate control on mobile | `host.sleep(ms)` + bounded `Promise.all` | Keep mobile-friendly concurrency (e.g. 4–6 in-flight requests) instead of desktop thread pools |

<a id="ratings"></a>

## 12. Universal multi-platform ratings and reviews plugins (`features: ["ratings"]`)

Orbis defines a single universal ratings and reviews contract (`features: ["ratings"]` + `lookupRating(input)`) so developers can connect any rating platform covering films, series, anime, books, comics and music. Users can install multiple independent rating plugins side by side: when opening a work in Orbis, the host queries all enabled rating plugins concurrently and aggregates their score cards, star distributions, ranks and community reviews.

### The `lookupRating(input)` contract and multi-scale scores

A pure rating plugin declares `"features": ["ratings"]` in `manifest.json` and only needs to export `lookupRating(input)` (plus optional `settings()`), with no dummy `search`/`detail`/`chapters`/`resolve` methods required. Existing catalog connectors can also opt in to `"ratings"` as hybrid plugins. Scores support any positive `scale` (default `10`, naturally covering 5-point, 10-point and 100-point systems), and returning `null` signals no confident match.

| Direction & fields | Types and meaning |
| --- | --- |
| Input `title` / `originalTitle` | Required title and optional original title for exact or alias matching |
| Input `year` / `season` / `author` | Optional release year, season number and author/creator to disambiguate homonyms |
| Input `mediaType` / `mediaKind` / `externalIds` | Media type (`video` / `novel` / `manga` / `audio`), sub-kind and standard external IDs (e.g. `catalogId`, `isbn`, `isrc`) |
| Input `maxReviews` / `settings` | Requested review cap and user-configured plugin settings such as optional API key or preferred language |
| Output `score` / `scale` / `votes` / `rank` | Score (`0 <= score <= scale`), positive scale (default `10`; e.g. `5`, `10`, `100`), vote count and positive rank |
| Output `distribution` / `summary` / `tags` | Optional 5-bucket or 10-bucket star distribution (nonnegative counts or ratios), summary text and tags |
| Output `provider` / `providerWorkId` / `url` / `reviews` | Provider label, external work ID, allowlisted work URL and `Review[]` supporting inline nested `replies` |

### Scaffolding with `--template rating-provider` and testing with `smoke --rating-title`

The ready-to-use [rating-provider](../templates/rating-provider/index.js) template demonstrates optional `settings()` (API key, language and scale preference), priority `externalIds` matching, weighted multi-signal candidate scoring, `host.storage` TTL caching, multi-scale adaptation and compliant `verifyUrl` user verification (see [template README](../templates/rating-provider/README.md)):

```sh
# 1. Scaffold a universal rating provider plugin
npm run create -- --template rating-provider \
  --id org.example.myratings --name "Sample Ratings" \
  --origin https://ratings.example.com --out plugins/my-ratings

# 2. Smoke-test lookupRating with --rating-title / --rating-year / --rating-media
npm run smoke -- plugins/my-ratings \
  --rating-title="Letters from the Star Sea" --rating-year=2026 --rating-media=video

# 3. Emit a JSON report or target a local dev server with --unrestricted
npm run smoke -- plugins/my-ratings \
  --rating-title="Letters from the Star Sea" --rating-year=2026 --rating-media=video \
  --unrestricted --settings='{"baseUrl":"http://127.0.0.1:8080"}' --json
```

```js
// Minimal rating provider example (neutral domain, 5/10/100 scale support & host.storage cache)
export default function createPlugin(host) {
  const origin = 'https://ratings.example.com';
  return {
    async settings() {
      return {items: [{key: 'apiKey', title: 'API key (optional)', type: 'secret', secret: true}]};
    },
    async lookupRating({title, year, mediaType, externalIds, maxReviews = 5, settings = {}}) {
      if (!title?.trim()) throw host.error('BAD_INPUT', 'Work title required');
      const key = 'rating:' + (await host.crypto.sha256(`${title}|${year || ''}|${mediaType || ''}`, 'hex')).slice(0, 24);
      const cached = await host.storage.get(key);
      if (cached) return JSON.parse(cached);
      const query = `q=${encodeURIComponent(title.trim())}${year ? '&year=' + encodeURIComponent(year) : ''}` +
        `${settings.apiKey ? '&api_key=' + encodeURIComponent(settings.apiKey) : ''}`;
      const res = await host.request({url: `${origin}/v1/search?${query}`, headers: {Accept: 'application/json'}});
      if (res.status === 403) throw host.error('ACCESS_DENIED', 'Complete verification', {verifyUrl: origin + '/verify'});
      if (res.status === 404) return null;
      if (res.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);
      const hit = JSON.parse(res.body).items?.[0];
      if (!hit) return null;
      const result = {
        provider: 'Sample Ratings', providerWorkId: String(hit.id), url: `${origin}/works/${encodeURIComponent(hit.id)}`,
        score: hit.score, scale: hit.scale ?? 10, votes: hit.votes, rank: hit.rank,
        distribution: hit.distribution, tags: hit.tags,
        reviews: (hit.reviews ?? []).slice(0, maxReviews), // supports nested replies
      };
      await host.storage.set(key, JSON.stringify(result), {ttlMs: 1800_000});
      return result;
    },
  };
}
```

This repository provides the Orbis 0.1 connector specification, eight starter templates, offline test harness, Agent Skill and public-domain reference examples.

**Notice & Disclaimer**

- All URLs and payloads in this tutorial and its examples are `example.com` placeholders or synthetic fixture data; this repository does not provide, host or bundle copyrighted third-party content or commercial site connectors.
- Developers and users should connect only to lawful public, public-domain or authorized data sources, comply with applicable laws and target service terms, and respect intellectual property rights and access restrictions.
- Extensions authored, installed or distributed by third parties are the sole responsibility of their respective authors and users, with no affiliation with or endorsement by this open-source project.
