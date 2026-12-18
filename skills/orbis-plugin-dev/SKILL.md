---
name: orbis-plugin-dev
description: Use when creating, updating, debugging, testing, or packaging Orbis 0.1 plugins and connectors (novel, novel-html, novel-ebook, manga, video/live, audio, custom-protocol, or rating-provider) with the Orbis Connector Starter SDK, host.* APIs, offline unit tests, and local smoke tests.
---

# Orbis 0.1 Plugin Development (`orbis-plugin-dev`)

Build cross-platform Orbis 0.1 plugins (JavaScriptCore on iOS, QuickJS on Android) using Node.js 20+ with zero external npm dependencies. All examples below use placeholder domains (`example.com`, `api.example.com`, `ratings.example.com`, `127.0.0.1`) and synthetic fixture data.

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
| Signed / encrypted / custom HTTP protocol API | `custom-protocol` | `novel` (or any) | Demonstrates all 6 `host.*` capability groups + `--unrestricted` |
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

- **Catalog & Content**: `search({ query, page, filter, field, authorId, tagId })`, `detail({ itemId })`, `chapters({ itemId, page })`, `read({ itemId, chapterId })` (`novel`/`manga`), `resolve({ itemId, chapterId, title, artist, durationMs, preferredLevel })` (`video`/`audio`), `resolveShareUrl({ url, shareUrl })`.
- **Discovery & Config**: `latest({ page })`, `filters({ filter })`, `settings()`, `related({ itemId, relation, page })`, `checkUpdate({ itemId, url })`.
- **Media, Live & Images**: `lyrics({ itemId, chapterId })`, `comments({ itemId, chapterId, page })`, `searchDanmaku({ query, episode })`, `getDanmaku({ episodeId, animeId, title, episode })`, `pollLiveDanmaku({ itemId, chapterId, cursor })`, `parseLiveDanmaku({ frames })`, `sendDanmaku({ itemId, chapterId, text, color, mode, emoteId })`, `liveEmotes({ itemId, chapterId })`, `imageTransform({ url, itemId, chapterId, pageIndex, width, height })`, `decodeImage({ url, itemId, chapterId, pageIndex, dataBase64, mimeType, width, height })`.
- **Reviews & Social**: `reviews({ itemId, chapterId, threadId, sort, page })`, `postReview({ itemId, chapterId, threadId, parentId, replyToId, replyToAuthor, title, content, spoiler })`, `likeReview({ itemId, reviewId, chapterId, threadId, liked })`, `recommend({ itemId })`.
- **Account & Remote Library**: `loginUi()`, `login(values)`, `logout()`, `profile()`, `account()`, `accountProfile()`, `qrLoginStart({ origin })`, `qrLoginPoll({ qrId, context, origin })`, `library({ page })`, `addToLibrary({ itemId })`, `removeFromLibrary({ itemId })`, `checkIn()`.
- **Universal Ratings**: `lookupRating({ title, originalTitle, year, season, mediaType, mediaKind, author, externalIds, maxReviews, settings })`.

### `Feature` Flags Quick Reference

`browse` (`latest`), `filters` (`filters`), `tags` (`tags`/`tagIds`), `authorSearch`, `tagSearch`, `account` (`loginUi`/`login`/`logout`/`profile`/`qrLogin*`), `accountProfile`, `library`, `bookshelf` (`addToLibrary`), `removeFromLibrary`, `related`, `recommend`, `reviews`, `chapterReviews`, `reviewSort`, `postReview`, `spoiler`, `likeReview`, `checkIn`, `lyrics`, `comments`, `danmaku`, `sendDanmaku`, `liveEmotes`, `ratings` (`lookupRating`).

### `host.*` API Quick Reference

| Namespace | Methods / Properties | Notes |
| --- | --- | --- |
| `host.http.request` / `host.request` | `request({ url, method?, headers?, body?, bodyEncoding?, responseEncoding?, charset?, followRedirects?, cookieMode?, maxBytes? })` | Returns `{ status, url?, headers, setCookies?, protocol?, body }`. No `response.json()`; parse `response.body` with `JSON.parse` and throw `PARSE_ERROR` on failure. |
| `host.storage` | `get(key)`, `set(key, value, { ttlMs? })`, `remove(key)`, `keys()`, `clear()` | Isolated UTF-8 KV cache per plugin; quota 128 keys / 256 KiB total. |
| `host.crypto` | `md5`, `sha1`, `sha256`, `sha512`, `hmacSha1`, `hmacSha256`, `hmacSha512`, `base64Encode`, `base64Decode`, `aesEncrypt`/`aesDecrypt` (`cbc`/`ecb`), `aesGcmEncrypt`/`aesGcmDecrypt`, `aesCtrEncrypt`/`aesCtrDecrypt`, `rsaModPow`, `gzipCompress`/`gzipDecompress`, `zlibDeflate`/`zlibInflate`, `krcDecode` | All async. Digests default to lowercase hex (`'hex' | 'base64' | 'base64url'`). Decompression output cap: 2 MiB. |
| `host.cookies` | `get(url)`, `set(url, cookieHeader)`, `clear(url?)` | Domain-scoped cookie helper synced with plugin jar. |
| `host.html` | `select(html, css)`, `first(html, css)`, `xpath(html, expr)`, `blocks(html, selector, { baseUrl?, referer?, imageAttrs?, removeSelectors? })` | Static snapshots (`{ text, html, outerHtml, attrs }`). Read attributes via `node.attrs.href`, not `getAttribute`. |
| `host.charset` | `encodeComponent(text, charset?)`, `encodeForm(fields, charset?)` | Supports `'utf-8'`, `'gbk'`, `'gb18030'`, `'latin1'`. Do not double-encode. |
| `host.runtime` | `platform`, `apiVersion`, `unrestricted`, `userAgent` | Frozen read-only object; synchronous access. |
| `host.sleep` | `sleep(ms)` | Cancellable bounded delay clamped to `0..10000` ms (`CANCELLED` if aborted). |
| `host.random` | `random(size)` | Cryptographic random bytes as `ArrayBuffer` (max 65,536 bytes per call). |
| `host.error` | `error(code, message, { retryAfterMs?, verifyUrl? }?)` | Error codes: `BAD_INPUT`, `AUTH_REQUIRED`, `ACCESS_DENIED`, `CAPTCHA_REQUIRED`, `NETWORK_ERROR`, `UNSUPPORTED_METHOD`, `RATE_LIMITED`, `NOT_FOUND`, `HTTP_ERROR`, `PARSE_ERROR`, `PERMISSION_DENIED`, `OUTPUT_INVALID`, `CANCELLED`, `TIMEOUT`, `SOURCE_ERROR`, `UNSUPPORTED_MEDIA`, `PAYMENT_REQUIRED`, `VIP_REQUIRED`. |

> **Image transforms note**: SDK 0.1 does not expose a `host.image` object. Use declarative `Resource.imageTransform` and the plugin hooks `imageTransform` / `decodeImage` instead.

### Core Data Contracts

- Use stable source IDs for `item.id` and `chapter.id` (never titles, array indexes, or expiring URLs).
- `detail({ itemId })` must return `id === itemId`, `description`, and `authors: string[]`.
- Pagination starts at `page: 1`; return `nextPage: null` on the last page (never `0` or `undefined`).
- `chapters` cap: 1,000 items per page, 10,000 unique IDs total.
- `novel-ebook`: list only `.epub` and `.txt` editions in `chapters`; `read` returns `{ kind: 'ebook', format: 'epub' | 'txt', resource: { url, headers? }, filename? }`.
- `video`: up to 30 `sources` (`id <= 1024`, `label <= 100`, `expiresAt` in Unix ms or `null`), `subtitles: []` when absent.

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

### Nested Comment Replies (`postReview` & `Review.replies`)

- Return nested child comments via `Review.replies` (setting `parentId` and `replyToAuthor` on each child reply).
- Support direct replies in `postReview({ itemId, chapterId, threadId, parentId, replyToId, replyToAuthor, title, content, spoiler })`.

### Multi-Platform Ratings (`features: ["ratings"]` & `lookupRating`)

- Pure rating plugins only need `"features": ["ratings"]`, `lookupRating(input)`, and optional `settings()` (e.g. API key, language, scale).
- Match by `input.externalIds` first when available, then score candidates by `title` / `originalTitle`, `year`, `mediaType` / `mediaKind`, `author`, and `season`. Return `null` when there is no confident match.
- Support any positive `scale` (`5`, `10`, `100`, etc.), optional 5- or 10-bucket `distribution`, `votes`, `rank`, `summary`, `tags`, and `reviews` (with inline `replies`). Cache lookups in `host.storage` with `ttlMs`.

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

# Relaxed / unrestricted mode (custom HTTP methods, headers, local dev server)
npm run smoke -- plugins/example-proto --query="sea" --unrestricted \
  --settings='{"baseUrl":"http://127.0.0.1:8080"}' \
  --header "X-Proto-Version: 2" --cookie "sid=dev"

# Universal rating provider smoke test
npm run smoke -- plugins/example-ratings \
  --rating-title="Starlight Letter" --rating-year=2026 --rating-media=video --json
```

Useful `smoke` flags: `--item=<id>`, `--chapter=<id>`, `--skip-media`, `--timeout=15000`, `--settings='{...}'`, `--json`.

### 3. Package & Publish

```sh
# Build standalone plugin ZIP (validates manifest.json + index.js syntax without executing code)
npm run pack -- plugins/example-books example-books.zip

# Build & verify self-hosted subscription index (from plugins/ -> index.json + dist/*.zip)
npm run market:build
npm run market:validate
```

---

## Scope & Notice

- Use this skill only to build connectors for lawful public, public-domain, or authorized data sources in compliance with applicable laws, intellectual property rights, and target service terms; third-party extensions remain the responsibility of their authors and users.
- Keep all documentation, templates, and fixture examples strictly on `example.com` placeholder domains and synthetic test data, with no bundled copyrighted content or commercial site connectors.
