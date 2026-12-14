# Connect your first source to Orbis

Pick one item you have permission to use. Find it, open its details, then read a chapter or play a track. Add rankings, filters, lyrics and sign-in once that path works.

1. [Six templates and a ten-minute quick start](#start)
2. [Optional features: manifest.features](#features)
3. [HTML selectors, embedded JSON, SSR and GBK](#data)
4. [Streams, mirrors and domain switching in Discover](#lines)
5. [Account sign-in and user verification](#login)
6. [Cryptography and synchronized lyrics](#lyrics)
7. [Tests, live smoke checks and diagnostics](#test)
8. [Publish a free subscription catalog](#publish)
9. [Compatibility with single-file JavaScript extensions](#compat)

<a id="start"></a>

## 1. Six templates and a ten-minute quick start

To start with AI, choose “Copy AI prompt” in the notebook and attach sanitized responses for the listing, details, contents and reading or playback. Supply missing samples before testing the result in chapter 7.

Run this at the repository root with Node.js 20 or later:

```sh
npm run create -- --template novel --id org.example.books \
  --name "My library" --origin https://books.example.com --out plugins/my-books
```

The `novel` template works with the offline test in chapter 7. Before going online, replace the example domain (there is no live API), author and license. Keep a reverse-domain ID, `apiVersion: "0.1"` and `entry: "index.js"`. Declare origins for the API, covers, subtitles and media CDNs, such as `https://img.example.com`. Use `https://*.img.example.com` only if needed. It matches subdomains, not the apex or nonstandard ports. Orbis requires reachable public HTTPS domains.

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
| [video](../templates/video/index.js) | Separate seasons, episodes and streams. Return MP4, HLS or DASH from `resolve`, with subtitles listed separately or `[]`. | Switch streams for one episode. |
| [audio](../templates/audio/index.js) | Distinguish albums, playlists and tracks. Return authorized audio from `resolve` and use milliseconds for `durationMs`. | Play a full track or mark a preview `trial:true`. |

All connectors use `search({query,page,filter})`, `detail({itemId})` and `chapters({itemId,page})`. Lists and contents return `{items,nextPage}`. Start at page 1; end with `nextPage: null`. Use stable source IDs for works, chapters, episodes and tracks, never titles, indexes or temporary URLs. Limit contents to 1,000 entries per page and 10,000 distinct IDs overall. Implement the methods behind declared features such as `browse`, `filters` and `lyrics`. The detail ID must match the input. See the [type definitions](../sdk/fanfan.d.ts).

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
| `account` | Use the host credential form or implement `loginUi`, `login` and `profile` / `account` as in chapter 5. |
| `accountProfile` | `accountProfile()` reads `signedIn`, `displayName`, `handle`, `avatarUrl`, `tierLabel`, `vipActive`, `vipExpiresAt` and `quotaSummary`. |
| `library` | `library({page})` lists remote favorites. Throw `AUTH_REQUIRED` when signed out. |
| `bookshelf` | `addToLibrary({itemId})` adds to the remote shelf. |
| `removeFromLibrary` | `removeFromLibrary({itemId})` removes from that shelf. Declare read, add and remove separately. |
| `related` | `related({itemId,relation,page})` lists related works by page without writing. |
| `recommend` | `recommend({itemId})` submits a recommendation, not a lookup. |
| `reviews` | `reviews({itemId,page})` lists reviews. Return `threadId` for replies and pass it back to this method. |
| `chapterReviews` | Pass `chapterId` to `reviews` for chapter reviews. |
| `reviewSort` | `reviews` accepts `sort`: omit for default, or use `newest` or `popular`. |
| `postReview` | `postReview({itemId,content,title,chapterId,threadId,spoiler})` posts or replies. Omit unused optional fields. |
| `spoiler` | Read and write the `spoiler` boolean to flag spoilers. |
| `likeReview` | `likeReview({itemId,reviewId,liked})` sets the intended state. Include `chapterId` or `threadId` when relevant. |
| `checkIn` | Run `checkIn()` on user request, never while reading a profile. |
| `lyrics` | `lyrics({itemId,chapterId})` returns lyrics and their format. |
| `comments` | `comments({itemId,chapterId,page})` returns short track, video or chapter comments as `{items,nextPage}`. |
| `danmaku` | `searchDanmaku({query,episode})` returns `{animes}` with `animeId,animeTitle,episodes` per item. `getDanmaku({episodeId})` returns e.g. `{comments:[{timeMs:1200,text:'Sea breeze'}]}`. |

Return review pages as `{items,nextPage}`. Include at least `id,author,content` and optionally `liked,likeCount,spoiler,sort`. Return `{ok:true}` only after the service confirms a write. Add this linked filter to the object returned by your factory. Send option keys, not labels, upstream. Discard stale selections when the category changes.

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

In `resolve`, select by `chapterId`. Use `video/mp4` for MP4, `application/vnd.apple.mpegurl` for HLS and `application/dash+xml` for DASH. Expiration is Unix milliseconds or `null` if unknown. Return an empty subtitle array if none. An optional `resolveShareUrl` must handle only authorized links and return the same video structure.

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

The WebView captures specified cookies within approved HTTPS origins. Declare every login and probe page. All listed cookies are required unless the service explicitly accepts any one of them; only then set `requireAnyCookie: true`. Check `profile()` after capture. Closing the WebView or receiving a cookie alone does not prove sign-in. Never collect unrelated cookies, gateway challenge cookies or a user's primary account password.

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

The host displays the QR code and polls. Do not start timers in JS. `expiresIn` is in seconds, capped at 900; nonpositive values mean expired. `scanned` means scanned, not approved. Wait for confirmation or start over on expiry. Pass state in `context` rather than globals.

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

If the server explicitly requests human verification, throw the following error so the user can complete it in a visible WebView. Use only an approved same-origin URL, never arbitrary redirect parameters. Use `ACCESS_DENIED` for insufficient access. Omit `verifyUrl` without a legitimate page. Do not automate challenges or retry in a loop.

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
| `npm run check` | Validates the six official templates' manifests and methods against offline fixtures. | After SDK or template changes |
| `npm test` | Runs repeatable offline tests with sanitized data. | Before every commit |
| `npm run smoke -- <dir> [--query=term] [--settings='{...}']` | Four live stages: manifest, syntax and VM checks; `latest` / `search`; `detail`, cover HTTP probe and `chapters`; `read` / `resolve` plus an ebook, first image or stream probe. | After implementation or repairs, before installation |
| `npm run pack -- <dir> [output.zip]` | Checks manifest and JS syntax, then packages root `manifest.json` and `index.js` without execution. | After tests, before importing |

`smoke` runs in an isolated Node VM without `fetch`, `URL`, `Buffer` or `process`. It enforces Orbis domain and header rules; custom headers require `account` in `manifest.features`. Options include `--item=<id>`, `--chapter=<id>`, `--timeout=15000`, `--skip-media` and `--json`. Neither host is safe for unreviewed scripts.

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
| `ACCESS_DENIED` | Check account permissions. Open a verification page only when allowed. |
| `CAPTCHA_REQUIRED` | Let the user complete the source's challenge and retry. |
| `RATE_LIMITED` | Honor the wait, converting seconds to `retryAfterMs`. Avoid concurrent retries. |
| `NETWORK_ERROR` / `TIMEOUT` | Check connectivity, HTTPS certificates and service availability. |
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

Alongside native `.zip` packages, Orbis accepts the script header below and a static JSON array index. `fikushon` means novels, `manga` comics and `bangumi` video. The same sandbox restrictions and user confirmation for HTTPS domains apply. Separate `@mirrors` entries with commas or spaces. When switching, `this.webSite` keeps the primary site's path.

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

This repository provides interoperability specifications and public domain examples. It does not host, mirror or recommend unauthorized third-party content repositories.
