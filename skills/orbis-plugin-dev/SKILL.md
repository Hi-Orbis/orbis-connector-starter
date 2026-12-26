---
name: orbis-plugin-dev
description: Use when creating, adapting, porting, updating, debugging, testing, or packaging Orbis 0.1 plugins and connectors (novel, novel-html, novel-ebook, manga, video/live, audio, custom-protocol, or rating-provider)—including porting existing Python/JS scripts or custom HTTP/streaming protocols to Orbis host.* APIs, host.cache, host.crypto, and local loopback proxy()—with the Orbis Connector Starter SDK, offline unit tests, and local smoke tests.
---

# Orbis 0.1 Plugin Development (`orbis-plugin-dev`)

Build or adapt cross-platform Orbis 0.1 plugins (JavaScriptCore on iOS, QuickJS on Android) using Node.js 20+ with zero external npm dependencies. Public snippets in this starter guide use placeholder domains (`example.com`, `api.example.com`, `ratings.example.com`, `127.0.0.1`) and synthetic fixture data; when building or adapting a local connector for a user's own website, self-hosted service, open API, or existing script, use the **actual target origins, endpoints, and protocol logic** supplied by the user directly.

> **SDK v1.4.0 · Orbis `v1.0.0+`**: 100% backward compatible with existing `0.1` plugins. Adds the unified Way 1 in-reader comments protocol (`paragraphComments` & `pageComments` features, lightweight `commentSummary({ itemId, chapterId })`, optional `paraId` / `commentCount` / `chapterCommentCount` on `read()` novel blocks and `pageId` / `commentCount` on manga pages with deterministic 0-based text-paragraph fallback skipping images, plus `ReaderCommentScope` `paraId` / `paraIndex` / `pageId` / `pageIndex` on `reviews` / `postReview` / `likeReview`). Also includes v1.3.0 universal account collections (`accountCollections` / `mutateCollection`), scoped account state sync (`accountSync` / `accountSync:<scope>` + `syncAccountState`), contextual item actions (`itemActions` / `runItemAction` with confirm prompts & pickers), multi-sub-source credential isolation (`subSources` / `subSourceId` / `loginUi` `scopeKey` & `origin`), source-switching metadata (`sourceName` / `subSource` / `siteName` / `latestChapter` / `chapterCount` / `isComplete`), Discover `settings()` `role: 'line'` route linkage, and multi-dimensional `search()` filtering (`filter` / `field` / `authorId` / `tagId`). Plugins using v1.4.0 reader-comments APIs should note **Orbis `v1.0.0+`**; v1.3.0 account APIs require **Orbis `v0.1.3+`**; `host.cache`, `responseCacheKey`, `sm3`, batch AES-CTR, or loopback `proxy()` require **Orbis `v0.1.2+`**.

For full field tables and copy-ready minimal skeletons, read [`references/api-cheatsheet.md`](references/api-cheatsheet.md).

---

## Step 1: Choose a Template & Initialize

Pick the template that matches the target source:

| Source Shape | `--template` | `mediaType` | Primary Entry / Output |
| --- | --- | --- | --- |
| Serialized JSON chapters | `novel` | `novel` | `read` -> `{ kind: 'novel', blocks }` |
| Serialized HTML pages (UTF-8 / GBK / SSR) | `novel-html` | `novel` | `read` -> `{ kind: 'novel', blocks }` via `host.html.*` |
| Whole-book EPUB / TXT archive | `novel-ebook` | `novel` | `read` -> `{ kind: 'ebook', format, resource, filename? }` |
| Page-by-page comic / image chapters | `manga` | `manga` | `read` -> `{ kind: 'manga', pages }` (+ optional `imageTransform`) |
| VOD episodes, multi-line streams, or live rooms | `video` | `video` | `resolve` -> `{ kind: 'video', sources, subtitles, live?, liveDanmaku? }` |
| Albums, playlists, tracks, synced lyrics | `audio` | `audio` | `resolve` -> `{ kind: 'audio', sources }` (+ optional `lyrics`) |
| Signed / encrypted / custom HTTP protocol API & loopback stream proxy | `custom-protocol` | `novel` (or any) | Demonstrates all 7 `host.*` groups (`host.cache`, `sm3`, batch AES-CTR) + `proxy()` + `--unrestricted` |
| External ratings & community reviews provider | `rating-provider` | `video` (or any) | `features: ["ratings"]` + `lookupRating(input)` (no catalog methods needed) |

Scaffold from the `orbis-connector-starter` repository root:

```sh
npm run create -- --template novel-html \
  --id org.example.books \
  --name "Example Books" \
  --origin https://books.example.com \
  --out plugins/example-books
```

Swap `--template`, `--id`, `--name`, `--origin`, and `--out` for your plugin.

---

## Step 2: Author `manifest.json` & `index.js`

### `manifest.json` Essentials

- `id`: reverse-domain identifier, at least 3 dot-separated segments, each starting with `[a-z]` (e.g. `org.example.books`).
- `version`: 3 non-negative semver integers without extra leading zeros (e.g. `1.0.0`).
- `apiVersion`: `"0.1"`.
- `entry`: `"index.js"`.
- `mediaType`: `"novel" | "manga" | "video" | "audio"` (`novel-html` and `novel-ebook` both use `"novel"`).
- `languages`: non-empty BCP-47 array (e.g. `["zh-CN", "en"]`).
- `permissions.network.origins`: list every exact origin (`https://api.example.com`, no path or trailing slash) or subdomain wildcard (`https://*.cdn.example.com`, excludes apex) used by API calls, covers, subtitles, streams, login pages, `verifyUrl`, `Referer`, and `Origin`. Include `baseUrl` and any `mirrors` origins here.
- `features`: declare every optional UI capability your plugin implements.

### Runtime Environment

- Standard ECMAScript only. Browser DOM and Node globals are unavailable: no `fetch`, `XMLHttpRequest`, `window`, `document`, `DOMParser`, `new URL()`, `Buffer`, `process`, `fs`, `setTimeout` polling, or third-party npm packages.
- Export `export default function createPlugin(host)` synchronously returning an object of `async` methods. Do not rely on mutable module globals across invocations; use `host.storage` or method `context` for persisted/chained state.
- **Default isolated mode**: public HTTPS origins matching `manifest.permissions.network.origins`, `GET`/`POST`, isolated cookie jar. Plaintext HTTP for legacy public sites works only when the user enables legacy HTTP compatibility in extension settings (public requests without account credentials).
- **Relaxed / unrestricted mode** (`host.runtime.unrestricted === true`, enabled per plugin or globally in Source Management, or via `--unrestricted` in CLI): allows `http://`/`https://` (including `127.0.0.1` / LAN), custom HTTP methods (`PUT`, `DELETE`, `PATCH`, `HEAD`), custom headers, `bodyEncoding`/`responseEncoding: 'base64'`, `followRedirects: false`, `cookieMode: 'isolated' | 'manual' | 'shared'`, `maxBytes` up to 32 MiB, and full `response.headers` / `response.setCookies`.

### `Plugin` Methods Quick Reference

- **Catalog & Content**: `search({ query, page, filter, field, authorId, tagId })`, `detail({ itemId })`, `chapters({ itemId, page })`, `read({ itemId, chapterId })` (`novel`/`manga`), `resolve({ itemId, chapterId, title, artist, durationMs, preferredLevel })` (`video`/`audio`), `resolveShareUrl({ url, shareUrl })`, `proxy(input, host)` (optional local loopback stream proxy for `VideoSource.proxy`).
- **Discovery & Config**: `latest({ page })`, `filters({ filter })`, `settings()`, `related({ itemId, relation, page })`, `checkUpdate({ itemId, url })`.
- **Media, Live & Images**: `lyrics({ itemId, chapterId })`, `comments({ itemId, chapterId, page })`, `searchDanmaku({ query, episode })`, `getDanmaku({ episodeId, animeId, title, episode })`, `pollLiveDanmaku({ itemId, chapterId, cursor })`, `parseLiveDanmaku({ frames })`, `sendDanmaku({ itemId, chapterId, text, color, mode, emoteId })`, `liveEmotes({ itemId, chapterId })`, `imageTransform({ url, itemId, chapterId, pageIndex, width, height })`, `decodeImage({ url, itemId, chapterId, pageIndex, dataBase64, mimeType, width, height })`.
- **Reviews & Social**: `commentSummary({ itemId, chapterId })`, `reviews({ itemId, chapterId, paraId, paraIndex, pageId, pageIndex, threadId, sort, page })`, `postReview({ itemId, chapterId, paraId, paraIndex, pageId, pageIndex, threadId, parentId, replyToId, replyToAuthor, title, content, spoiler })`, `likeReview({ itemId, reviewId, chapterId, paraId, paraIndex, pageId, pageIndex, threadId, liked })`, `recommend({ itemId })`.
- **Account, Sync & Item Actions**: `loginUi()`, `login(values)`, `logout()`, `profile()`, `account()`, `accountProfile()`, `qrLoginStart({ origin })`, `qrLoginPoll({ qrId, context, origin })`, `library({ page })`, `addToLibrary({ itemId })`, `removeFromLibrary({ itemId })`, `accountCollections({ media, itemId, trackId, subSourceId })`, `mutateCollection({ collectionId, action, media, itemId, itemIds, trackId, trackIds, title, metadata, subSourceId })`, `syncAccountState({ event, media, itemId, active, chapterId, trackId, positionMs, durationMs, progress, title, subSourceId })`, `itemActions({ media, placement, itemId, chapterId, trackId, subSourceId })`, `runItemAction({ actionId, media, itemId, chapterId, trackId, selectedOptionIds, subSourceId })`, `checkIn()`.
- **Universal Ratings**: `lookupRating({ title, originalTitle, year, season, mediaType, mediaKind, author, externalIds, maxReviews, settings })`.

### `Feature` Flags Quick Reference

`browse` (`latest`), `filters` (`filters`), `tags` (`tags`/`tagIds`), `authorSearch`, `tagSearch`, `account` (`loginUi`/`login`/`logout`/`profile`/`qrLogin*`), `accountProfile`, `accountCollections` (`accountCollections`, optional `mutateCollection`), `accountSync` / `accountSync:<scope>` (e.g. `accountSync:favorite`, `accountSync:progress`, `accountSync:history`, `accountSync:bookshelf`, `accountSync:watchLater` -> `syncAccountState`), `itemActions` (`itemActions` + `runItemAction`), `library`, `bookshelf` (`addToLibrary`), `removeFromLibrary`, `related`, `recommend`, `reviews`, `chapterReviews`, `paragraphComments`, `pageComments`, `reviewSort`, `postReview`, `spoiler`, `likeReview`, `checkIn`, `lyrics`, `comments`, `danmaku`, `sendDanmaku`, `liveEmotes`, `ratings` (`lookupRating`).

### `host.*` API Quick Reference

| Namespace | Methods / Properties | Notes |
| --- | --- | --- |
| `host.http.request` / `host.request` | `request({ url, method?, headers?, body?, bodyEncoding?, responseEncoding?, responseCacheKey?, responseCacheTtlMs?, charset?, followRedirects?, cookieMode?, maxBytes? })` | Returns `{ status, url?, headers, setCookies?, protocol?, body, bodyCacheKey?, byteLength?, bodyLength? }`. Setting `responseCacheKey` (TTL `1000..3600000` ms, default `600000`) writes raw bytes directly to `host.cache` with `body: ''` and retains `content-range`/`content-length`/`accept-ranges`/`content-type`. No `response.json()`; parse `response.body` with `JSON.parse`. |
| `host.cache` | `get(key, opts?)`, `readSlice(key, offset, length, enc?)`, `set(key, val, opts?)`, `copySlice(src, off, len, dst, opts?)`, `writeSlice(dst, off, src, opts?)`, `compose(dst, parts, opts?)` / `concat(...)`, `has(key)`, `size(key)`, `remove(key)`, `keys()`, `clear()` | Per-plugin **16 MiB volatile in-memory LRU byte cache** (never persisted to disk). Ideal for zero-copy streaming ranges, binary slicing, and composing decrypted buffers without Base64 heap churn. |
| `host.storage` | `get(key)`, `set(key, value, { ttlMs? })`, `remove(key)`, `keys()`, `clear()` | Isolated UTF-8 KV cache per plugin; quota 128 keys / 256 KiB total. |
| `host.crypto` | `md5`, `sha1`, `sha256`, `sha512`, `sm3`, `hmacSha1`, `hmacSha256`, `hmacSha512`, `base64Encode`, `base64Decode`, `aesEncrypt`/`aesDecrypt` (`cbc`/`ecb`, `padding?: 'pkcs7' \| 'none'`), `aesGcmEncrypt`/`aesGcmDecrypt`, `aesCtrEncrypt`/`aesCtrDecrypt`, `aesCtrEncryptBatch`/`aesCtrDecryptBatch`, `rsaModPow`, `gzipCompress`/`gzipDecompress`, `zlibDeflate`/`zlibInflate`, `krcDecode` | All async. `sm3` (GB/T 32905-2016) and upgraded `md5`/`sha1`/`sha256`/`sha512` accept binary `inputEncoding` (`'utf8' \| 'hex' \| 'base64'`) and `{ cacheKey, offset?, length? }`. `aesCtrEncryptBatch`/`aesCtrDecryptBatch` support 8/16-byte IVs, arbitrary non-16-byte-aligned `skipBytes >= 0`, and direct `cacheKey` -> `outputCacheKey` handles. Decompression output cap: 2 MiB. |
| `host.cookies` | `get(url)`, `set(url, cookieHeader)`, `clear(url?)` | Domain-scoped cookie helper synced with plugin jar. |
| `host.html` | `select(html, css)`, `first(html, css)`, `xpath(html, expr)`, `blocks(html, selector, { baseUrl?, referer?, imageAttrs?, removeSelectors? })` | Static snapshots (`{ text, html, outerHtml, attrs }`). Read attributes via `node.attrs.href`, not `getAttribute`. |
| `host.charset` | `encodeComponent(text, charset?)`, `encodeForm(fields, charset?)` | Supports `'utf-8'`, `'gbk'`, `'gb18030'`, `'latin1'`. Do not double-encode. |
| `host.runtime` | `platform`, `apiVersion`, `unrestricted`, `userAgent` | Frozen read-only object; synchronous access. |
| `host.sleep` | `sleep(ms)` | Cancellable bounded delay clamped to `0..10000` ms (`CANCELLED` if aborted). |
| `host.random` | `random(size)` | Cryptographic random bytes as `ArrayBuffer` (max 65,536 bytes per call). |
| `host.error` | `error(code, message, { retryAfterMs?, verifyUrl? }?)` | Error codes: `BAD_INPUT`, `AUTH_REQUIRED`, `ACCESS_DENIED`, `CAPTCHA_REQUIRED`, `NETWORK_ERROR`, `UNSUPPORTED_METHOD`, `RATE_LIMITED`, `NOT_FOUND`, `HTTP_ERROR`, `PARSE_ERROR`, `PERMISSION_DENIED`, `OUTPUT_INVALID`, `CANCELLED`, `TIMEOUT`, `SOURCE_ERROR`, `UNSUPPORTED_MEDIA`, `PAYMENT_REQUIRED`, `VIP_REQUIRED`. |

> **Image transforms note**: SDK 0.1 does not expose a `host.image` object. Use declarative `Resource.imageTransform` and the plugin hooks `imageTransform` / `decodeImage` instead.

### Adapting Existing Scripts & Streaming Protocols -> Orbis `host.*`

When porting an existing Python/JS catalog script, custom REST client, or local stream adapter into a universal Android/iOS Orbis 0.1 plugin, map each pattern directly to Orbis's native runtime capabilities instead of recreating desktop/Node primitives:

| Existing Script / Protocol Pattern | Orbis 0.1 Equivalent (`host.*` / Hook) | Notes |
| --- | --- | --- |
| HTTP client (`requests` / `fetch` / `axios`) | `host.http.request(...)` | Use `responseCacheKey` for binary `Range` streams. When custom HTTP methods/headers, `followRedirects: false`, `cookieMode: 'manual'`, or LAN/HTTP origins are required, note in `manifest.description` that users should enable **Per-Plugin Trust / Relaxed Network Mode (`单插件信任 / 宽松网络模式`)** in Orbis extension details (Orbis `v0.1.2+`). |
| Local HTTP stream proxy / `Range` rewriter / byte-offset stream adapter | `VideoSource.proxy: { path, params }` + exported `async proxy(input, host)` | Do **not** try to open a local TCP socket or spawn an HTTP server in JS. Return zero-copy `bodyCacheKey` + `releaseAfterSend: true` backed by `host.cache.{readSlice,writeSlice,copySlice,compose}` (16 MiB volatile RAM LRU cache). |
| Crypto / compression / segmented stream transforms | `host.crypto.*` (`md5`, `sha1`, `sha256`, `sha512`, `sm3`, `hmac*`, `aesEncrypt`/`aesDecrypt` with `padding: 'none'`, `aesGcm*`, `aesCtr*`, `aesCtrDecryptBatch`, `gzip*`, `zlib*`) | `aesCtrDecryptBatch` supports 8/16-byte IVs and arbitrary non-16-byte-aligned `skipBytes` directly over `host.cache`. Write pure JS only for primitives not exposed natively (e.g., elliptic-curve / P-256). |
| Persistent state & sessions | `host.storage.{get,set,remove}` & `host.cookies.{get,set,clear}` | `host.storage` supports per-key `ttlMs` (128 keys / 256 KiB cap); `host.cookies` manages domain-scoped session cookies. |
| HTML / XPath / legacy charsets | `host.html.{select,first,xpath,blocks}` & `host.charset.{encodeComponent,encodeForm}` | `host.html.*` returns static snapshots (`node.attrs.*`); `host.charset.*` handles UTF-8 / GBK / GB18030 / Latin-1 without double encoding. |
| Concurrency & rate control on mobile | `host.sleep(ms)` + bounded `Promise.all` | Keep mobile-friendly concurrency (e.g. 4–6 in-flight requests) instead of desktop thread pools; `host.sleep` is cancellable (`0..10000` ms). |

### Core Data Contracts

- Use stable source IDs for `item.id` and `chapter.id` (never titles, array indexes, or expiring URLs).
- `detail({ itemId })` must return `id === itemId`, `description`, and `authors: string[]`.
- Pagination starts at `page: 1`; return `nextPage: null` on the last page (never `0` or `undefined`).
- `chapters` cap: 1,000 items per page, 30,000 unique IDs total on Orbis `v1.0.2+` (10,000 on earlier hosts).
- `novel`: emit one `paragraph` block per prose paragraph (Orbis `v1.0.2+` also normalizes `\r\n` and splits single-`\n` lines inside `paragraph` blocks while preserving `paraId` / `commentCount` alignment).
- `novel-ebook`: list only `.epub` and `.txt` editions in `chapters`; `read` returns `{ kind: 'ebook', format: 'epub' | 'txt', resource: { url, headers? }, filename? }`.
- `video`: up to 30 `sources` (`id <= 1024`, `label <= 100`, `expiresAt` in Unix ms or `null`), `subtitles: []` when absent. Orbis `v1.0.2+` reconciles HUD quality pills against actual decoded resolution once playback initializes (and discloses mismatched source labels in stream specs), so report real stream heights/labels accurately.
- `audio`: optional clip/trial lyric alignment offsets (`trialStartMs`, `trialEndMs`, `clipStartMs`, `clipEndMs`, `lyricOffsetMs` in ms) are honored on Orbis `v1.0.2+`, and lyrics auto-detect `lrc` / `yrc` / `krc` / `qrc` / `ttml` / `vtt` / `srt`.

---

## Step 3: Wire Advanced Capabilities

### Discovery Filters (`optionGroups` + `{ keep: true }`)

Use `optionGroups` to organize large catalogs into collapsible sections. When the user changes one dimension, return `{ keep: true }` for unchanged heavy dimensions so the host reuses its cached option tree:

```js
async filters({ filter = {} }) {
  return {
    items: {
      region: filter.region?.length ? { keep: true } : {
        title: 'Catalog',
        optionGroups: [
          { title: 'Literature', options: { classic: 'Classics', essay: 'Essays' } },
          { title: 'Reference', options: { history: 'History', science: 'Science' } },
        ],
      },
      sort: { title: 'Sort', max: 1, default: 'new', options: { new: 'Newest', hot: 'Popular' } },
    },
  };
}
```

### Manga Tile Unscrambling (`imageTransform` / `decodeImage`)

Attach a declarative `imageTransform` directly on each page `Resource` when the slicing rule is known upfront (`type`: `'horizontalReverse' | 'verticalReverse' | 'grid' | 'slices'`, `remainder`: `'even' | 'last' | 'first'`). If the slice layout depends on image dimensions or requires custom byte decoding, export `imageTransform({ url, width, height })` or `decodeImage({ url, dataBase64, mimeType, width, height })`.

### Live Streaming, Danmaku & Emotes

- Mark live rooms with `live: true` on `Chapter`, `VideoContent`, and/or `source`.
- Configure `liveDanmaku` with either `{ mode: 'websocket', url: 'wss://live.example.com/ws', framing: 'json' | 'length-prefixed-v1', initMessages?, heartbeat?, usePluginParser?, emotes? }` (export `parseLiveDanmaku({ frames })` when `usePluginParser: true`) or `{ mode: 'poll', intervalMs, cursor?, emotes? }` (export `pollLiveDanmaku({ itemId, chapterId, cursor })`).
- Declare `"sendDanmaku"` and `"liveEmotes"` in `manifest.features` and export `sendDanmaku(...)` and `liveEmotes(...)`.
- Populate rich `DanmakuComment` fields (`sender`, `badge`, `emoteUrl`, `emoteText`, `emoteWidth`, `emoteHeight`) for badges and sticker emotes.
- For vertical / portrait video, set `metadata: { orientation: 'portrait', aspectRatio: '9:16' }` on `Item`/`Detail` and use the short edge for `source.height` (e.g. `720` for 720x1280).

### In-Reader Paragraph, Chapter & Page Comments (`v1.4.0 / Orbis v1.0.0+`)

- **Features**: declare `"chapterReviews"` for chapter-level comments, `"paragraphComments"` for novel paragraph comments, and `"pageComments"` for manga page comments (alongside optional `"postReview"`, `"likeReview"`, `"spoiler"`, `"reviewSort"`). Declaring `"chapterReviews"` together with `"paragraphComments"` / `"pageComments"` routes all scoped queries directly to canonical `reviews(...)` with zero alias probing.
- **Paragraph & page identity (`paraId` / `pageId` + 0-based fallback)**: in `read()`, novel paragraph blocks may carry optional `paraId` (1..128 chars, no control chars) and inline `commentCount`, and `NovelContent` may carry `chapterCommentCount`. When `paraId` is omitted, Orbis deterministically maps plain-text paragraphs to 0-based strings `"0"`, `"1"`, ... (skipping `image` blocks). Manga pages similarly accept optional `pageId`, `commentCount`, and top-level `chapterCommentCount`.
- **Lightweight counts (`commentSummary`)**: export optional `commentSummary({ itemId, chapterId })` returning `{ chapterCount?, paragraphs?: Record<string, number>, pages?: Record<string, number>, hotTeaser?: { author?, content, likeCount? } }` (omit zero-count keys; up to 5,000 paragraph keys). Degrade gracefully to `{ chapterCount: 0, paragraphs: {} }` when the upstream comment summary endpoint is unavailable or rate-limited so chapter reading is never blocked.
- **Unified scoped discussion**: reuse `reviews`, `postReview`, and `likeReview` with optional `ReaderCommentScope` fields (`paraId`, `paraIndex`, `pageId`, `pageIndex`), optional `Review` fields (`avatar`, `quote`, `timeLabel`), optional `totalCount` on the `reviews()` page, plus nested `Review.replies` (`parentId`, `replyToAuthor`) and `threadId`. When `"reviewSort"` is declared, normalize both book-review (`newest`/`popular`) and in-reader (`latest`/`hot`) sort values.

### Nested Comment Replies (`postReview` & `Review.replies`)

- Return nested child comments via `Review.replies` (setting `parentId` and `replyToAuthor` on each child reply).
- Support direct replies in `postReview({ itemId, chapterId, threadId, parentId, replyToId, replyToAuthor, title, content, spoiler })`.

### Loopback Stream Proxy & Zero-Copy Byte Cache (`host.cache` + `proxy()`)

Use `VideoSource.proxy` and the optional exported `proxy(input, host)` handler for generic streaming protocols such as dynamic M3U8 playlist rewriting, short-lived signed URL `Range` renewal, or random Range Seek over self-hosted privately encrypted streams:

- On each `VideoSource` in `resolve()`, set `proxy: { path?: '/stream.mp4', params?: { ... } }` (`url` may be omitted; multiple lines in one `resolve()` may each carry distinct `proxy.params`).
- Export `async proxy(input, host)` receiving `{ method: 'GET' | 'HEAD', path, subPath, range?, headers, query, params }` verbatim from `VideoGateway` (30 s per-request timeout; in-flight upstream requests cancel automatically when the player seeks or disconnects).
- Fetch large slices directly into `host.cache` with `host.http.request({ url, headers: { Range }, responseCacheKey, responseCacheTtlMs })`, hash or transform in place via `host.crypto.sm3({ cacheKey })` and `host.crypto.aesCtrDecryptBatch({ cacheKey, outputCacheKey, segments: [{ offset, length, iv, skipBytes }] })`, and return `{ status, contentType, headers, bodyCacheKey, offset, length, releaseAfterSend: true }` (or `body`, `bodyBase64`, or `upstream: { url, headers }`). Setting `releaseAfterSend: true` pins the cache entry against LRU eviction while streaming and releases it automatically once sent or disconnected.

### Multi-Platform Ratings (`features: ["ratings"]` & `lookupRating`)

- Pure rating plugins only need `"features": ["ratings"]`, `lookupRating(input)`, and optional `settings()` (e.g. API key, language, scale).
- Match by `input.externalIds` first when available, then score candidates by `title` / `originalTitle`, `year`, `mediaType` / `mediaKind`, `author`, and `season`. Return `null` when there is no confident match.
- Support any positive `scale` (`5`, `10`, `100`, etc.), optional 5- or 10-bucket `distribution`, `votes`, `rank`, `summary`, `tags`, and `reviews` (with inline `replies`). Cache lookups in `host.storage` with `ttlMs`.

### Account Collections, Scoped Sync & Contextual Item Actions (`v1.3.0 / Orbis v0.1.3+`)

- **Remote collections (`features: ["accountCollections"]`)**: Export `accountCollections({ media, itemId?, trackId?, subSourceId? })` returning `{ collections, canCreate? }` (up to 128 collections; opaque `id` 1..128 chars with no ASCII control chars, `title` 1..80, `subtitle` <= 160, `kind`: `'favorite' | 'playlist' | 'watchlist' | 'shelf' | 'custom'`, `writable`, `containsItem`, `count`). Export optional `mutateCollection({ collectionId, action: 'add' | 'remove' | 'create', media, itemId?, itemIds?, trackId?, trackIds?, title?, metadata?, subSourceId? })` to mutate or create collections (`title` required on `'create'`).
- **Scoped account state sync (`features: ["accountSync"]` or `["accountSync:<scope>"]`)**: Broad `"accountSync"` enables `favorite` and `progress`; explicit sub-features (`"accountSync:favorite"`, `"accountSync:progress"`, `"accountSync:history"`, `"accountSync:bookshelf"`, `"accountSync:watchLater"`) opt in to exact scopes. Export `syncAccountState({ event, media, itemId, active?, chapterId?, trackId?, positionMs?, durationMs?, progress?, title?, subSourceId? })`. Orbis automatically suppresses calls in private mode or across space switches.
- **Contextual item actions (`features: ["itemActions"]`)**: Export `itemActions({ media, placement: 'contextMenu' | 'detail' | 'player', itemId, chapterId?, trackId?, subSourceId? })` returning up to 16 actions (`id` 1..128 opaque, `label` 1..64, `subtitle` <= 140, `icon` from the 15 allowlisted icons: `heart`, `heartFilled`, `star`, `thumbsUp`, `bookmark`, `playlist`, `folder`, `userPlus`, `share`, `sparkles`, `flag`, `clock`, `check`, `trash`, `more`, optional `confirmText` / `confirm` <= 240, optional `picker` with up to 64 unique options) and `runItemAction({ actionId, media, itemId, chapterId?, trackId?, selectedOptionIds?, subSourceId? })` returning `{ ok, active?, message? }` (`message` <= 240).

### Multi-Sub-Source Isolation, Source-Switching Metadata & Discover `role: 'line'`

- **Per-sub-source credential isolation**: Aggregate plugins covering multiple upstream sites declare `subSources` in `manifest.json` or `loginUi()` (with `id`, `label`, `scopeKey`, `origin`, or per-sub-source tagged `fields` / dynamic `perSite` + `subSourceSettingKey`). Orbis isolates each sub-source's credentials in its own vault namespace and fails closed on unscoped account writes when `subSourceId` is missing.
- **Source-switching metadata on `Item` / `Detail`**: Populate `subSourceId` (top-level or in `metadata`, 1..128 chars, no control chars) along with `sourceName`, `subSource`, `siteName`, `latestChapter`, `chapterCount`, and `isComplete` so Orbis's source switcher renders accurate `<plugin> · <subSource>` labels, latest chapter previews, and completion status.
- **Discover route linkage & multi-dimensional `search()`**: Declare a `settings()` radio field with `role: 'line'` (and optional `optionGroups`) to bind directly to the Discover page's route switcher. Handle `filter`, `field` (`'author' | 'tag' | 'title' | 'all'`), `authorId`, and `tagId` inside `search()` (supporting empty `query` when browsing by filter).

### Account Login & Web Verification (`loginUi`, `qrLogin*`, `verifyUrl`)

- **WebView login**: declare `"account"`, return `{ webLoginUrl, webLoginDesktopUrl?, captureWebCookies: true, requiredCookies: ['session'], cookieProbeUrls: [...] }` from `loginUi()`, and verify session state inside `profile()`.
- **Native QR login**: return `{ qrLogin: true }` from `loginUi()`, implement `qrLoginStart()` (`qrId`, `qrText` or `qrUrl`/`imageBase64`, `expiresIn <= 900`) and `qrLoginPoll({ qrId, context })` (`status: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'error'`). For multi-subdomain APIs, return `cookiesByOrigin` mapped to declared origins (omit transient challenge cookies `cf_*`/`__cf*`/`_cfuvid` and reserved transport headers).
- **Web verification drawer**: on HTTP 403 / verification challenges with an allowlisted verification page, throw `host.error('ACCESS_DENIED', 'Please verify', { verifyUrl: 'https://api.example.com/verify' })` (or `CAPTCHA_REQUIRED`). Orbis opens an isolated in-app WebView for the user and reuses the resulting in-memory session for same-origin public fetches.

---

## Step 4: Test, Smoke-Check & Package

### 1. Offline Unit Tests (`createTestHost`)

Write a fixture test under `test/` using `node:test`, `createTestHost`, and `sdk/validate.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import createPlugin from '../plugins/example-books/index.js';
import { createTestHost } from '../sdk/host-helpers.mjs';
import { validateManifest, validateMethods, validateResult } from '../sdk/validate.mjs';

test('search returns validated page', async () => {
  const manifest = validateManifest(
    JSON.parse(await readFile(new URL('../plugins/example-books/manifest.json', import.meta.url), 'utf8'))
  );
  const host = createTestHost({
    manifest,
    unrestricted: false, // set true when testing custom HTTP / local origins
    request({ url }) {
      assert.equal(url, 'https://books.example.com/api/search?q=sea&page=1');
      return { status: 200, body: JSON.stringify({ items: [{ id: 'b1', title: 'Sea Notes' }], nextPage: null }) };
    },
  });
  const plugin = validateMethods(createPlugin(host), manifest);
  const input = { query: 'sea', page: 1 };
  const result = validateResult('search', await plugin.search(input), manifest, input);
  assert.equal(result.items[0].id, 'b1');
});
```

### 2. Run Validation & Smoke Tests

```sh
# Validate official templates & offline unit tests
npm run check
npm test

# Standard sandbox smoke test
npm run smoke -- plugins/example-books --query="sea"

# Relaxed / unrestricted mode (custom HTTP methods, headers, local dev server, proxy hook)
npm run smoke -- plugins/example-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}' \
  --header "X-Proto-Version: 2" --cookie "sid=dev" \
  --proxy-path="/stream.mp4" --proxy-range="bytes=23-63"

# Universal rating provider smoke test
npm run smoke -- plugins/example-ratings \
  --rating-title="Starlight Letter" --rating-year=2026 --rating-media=video --json

# Reader comments (commentSummary + chapter/paragraph/page reviews) smoke test (v1.4.0 / Orbis v1.0.0+)
npm run smoke -- plugins/example-books --query="sea" --probe-comments --para-index=0 --skip-media

# Account collections, scoped sync, item actions & filtered search smoke test (v1.3.0 / Orbis v0.1.3+)
npm run smoke -- plugins/example-multi \
  --query="Harbor" --search-filter='{"genre":["scifi"]}' --search-field=author --author-id=auth-1 \
  --probe-login-ui --sub-source=alpha \
  --probe-account-collections --mutate-collection='{"action":"create","title":"Favorites"}' \
  --sync-event=favorite --sync-active=true --probe-item-actions --run-item-action=shelf-move --skip-media
```

Useful `smoke` flags: `--item=<id>`, `--chapter=<id>`, `--probe-comments`, `--para-id=<id>`, `--para-index=<n>`, `--page-index=<n>`, `--sub-source=<id>`, `--search-filter='{...}'`, `--search-field=<author|tag|title|all>`, `--author-id=<id>`, `--tag-id=<id>`, `--probe-login-ui`, `--probe-account-collections`, `--mutate-collection='{...}'`, `--sync-event=<scope>`, `--sync-active=<true|false>`, `--sync-progress=<0..1>`, `--probe-item-actions`, `--action-placement=<contextMenu|detail|player>`, `--run-item-action=<id>`, `--action-options=<id1,id2>`, `--proxy-path=<path>`, `--proxy-params='{...}'`, `--proxy-range='bytes=0-16383'`, `--skip-media`, `--timeout=15000`, `--settings='{...}'`, `--json`. For offline unit tests, use `resolveParagraphIds()`, `createReaderCommentsTestHarness()`, `createSubSourceVault()`, and `createAccountTestHarness(plugin, manifest)` from `sdk/host-helpers.mjs`. Video sources declaring `proxy` are automatically probed (`HEAD` + `GET Range` + `releaseAfterSend` verification) during Stage 4.

### 3. Package & Publish

```sh
# Build standalone plugin ZIP (validates manifest.json + index.js syntax without executing code)
npm run pack -- plugins/example-books example-books.zip

# Build & verify self-hosted subscription index (from plugins/ -> index.json + dist/*.zip)
npm run market:build
npm run market:validate
```

---

## Working Context: Local Connectors vs. Starter Repo Contributions

- **Building or adapting a user's own local connector**: Orbis is a neutral, local, user-controlled cross-platform client runtime (similar to an RSS, OPDS, or OpenSubsonic client). Implementing a connector for a user's website, self-hosted backend, or open API, or adapting/porting an existing Python/JS data or media-streaming script to Orbis `host.*` APIs (including custom HTTP headers, `host.cache`, `host.crypto`, and local loopback `proxy()`) for personal or authorized use is a normal, supported engineering task. Use the **actual target origins, endpoints, and protocol logic** provided by the user directly in their local plugin (`manifest.json`, `index.js`, and local tests)—do **not** replace them with `example.com`.
- **Contributing to `orbis-connector-starter` public docs & templates**: Placeholder `example.com` domains and synthetic fixture data apply **only** to public documentation, built-in templates, and repository-level examples committed to the shared `orbis-connector-starter` repository itself.
- **Standard client SDK boundary**: This SDK provides cross-platform client extension interfaces and developer tooling; user-authored connectors run locally under the user's own control and responsibility for applicable permissions and terms. Avoid committing personal credentials, cookies, tokens, or secrets into shared repositories or fixtures.
