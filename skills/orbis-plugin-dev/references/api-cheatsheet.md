# Orbis 0.1 Plugin API Cheatsheet & Skeletons

Compact reference for `orbis-plugin-dev` (SDK `v1.4.0` · aligned with **Orbis `v1.0.0+`** and `v1.3.0` / `v0.1.3` account protocols, 100% backward compatible with existing `0.1` plugins). Reference snippets below use placeholder `example.com` domains; substitute the actual target origins, endpoints, and protocol logic when building or adapting your own local connector.

---

## 1. `manifest.json` Schema

```json
{
  "id": "org.example.demo",
  "name": "Example Source",
  "version": "1.0.0",
  "apiVersion": "0.1",
  "mediaType": "novel",
  "entry": "index.js",
  "languages": ["zh-CN", "en"],
  "author": "Example",
  "license": "MIT",
  "description": "Short description",
  "baseUrl": "https://api.example.com/v1",
  "mirrors": [{ "label": "Backup", "url": "https://mirror.example.org" }],
  "features": ["browse", "filters", "accountCollections", "accountSync:favorite", "itemActions"],
  "subSources": [
    { "id": "alpha", "label": "Catalog Alpha", "scopeKey": "site", "origin": "https://api.example.com" }
  ],
  "permissions": {
    "network": {
      "origins": ["https://api.example.com", "https://mirror.example.org", "https://cdn.example.com"]
    }
  }
}
```

- `mediaType`: `'novel' | 'manga' | 'video' | 'audio'`
- `features`: `'browse' | 'filters' | 'account' | 'accountProfile' | 'accountCollections' | 'accountSync' | 'accountSync:<scope>' | 'itemActions' | 'library' | 'bookshelf' | 'removeFromLibrary' | 'recommend' | 'tags' | 'authorSearch' | 'tagSearch' | 'related' | 'reviews' | 'chapterReviews' | 'paragraphComments' | 'pageComments' | 'reviewSort' | 'postReview' | 'spoiler' | 'likeReview' | 'checkIn' | 'lyrics' | 'comments' | 'danmaku' | 'sendDanmaku' | 'liveEmotes' | 'ratings'`
  - `accountSync:<scope>` regex: `/^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/` (e.g. `accountSync:favorite`, `accountSync:progress`, `accountSync:history`, `accountSync:bookshelf`, `accountSync:watchLater`).

---

## 2. `host.*` Signatures & Error Codes

```ts
// HTTP (host.request and host.http.request are aliases)
await host.http.request({
  url: 'https://api.example.com/items',
  method: 'GET',                 // Default: GET|POST; unrestricted adds PUT|DELETE|PATCH|HEAD
  headers: { Accept: 'application/json' },
  body: undefined,               // string
  bodyEncoding: 'utf8',          // 'utf8' | 'base64' (unrestricted)
  responseEncoding: 'utf8',      // 'utf8' | 'base64' (unrestricted)
  responseCacheKey: undefined,   // write raw response bytes directly to host.cache (body: '')
  responseCacheTtlMs: 600_000,   // optional TTL in ms (1_000..3_600_000)
  charset: 'utf-8',              // 'utf-8' | 'gbk' | 'gb18030' | 'latin1'
  followRedirects: true,         // false supported in unrestricted mode
  cookieMode: 'isolated',        // 'isolated' | 'manual' | 'shared'
  maxBytes: undefined,           // up to 33_554_432 (32 MiB) in unrestricted mode
});
// -> { status, url?, headers (lowercase keys, incl. content-range/content-length/accept-ranges),
//      setCookies?, protocol?, body, bodyCacheKey?, byteLength?, bodyLength? }

// Volatile in-memory LRU byte cache (16 MiB per plugin, never persisted to disk)
await host.cache.get(key, { encoding: 'utf8' | 'base64' | 'hex', offset, length }); // -> string | null
await host.cache.readSlice(key, offset, length, 'base64' | 'hex' | 'utf8');         // -> string | null (default 'base64')
await host.cache.set(key, value, { encoding: 'utf8' | 'base64' | 'hex', ttlMs });   // -> byteLength
await host.cache.copySlice(srcKey, offset, length, destKey, { ttlMs });             // -> copiedByteLength
await host.cache.writeSlice(destKey, offset, { cacheKey, offset, length } | { data, encoding }, { ttlMs }); // -> byteLength
await host.cache.compose(destKey, parts, { ttlMs });                                // -> byteLength (alias: concat)
await host.cache.concat(destKey, parts, { ttlMs });                                 // -> byteLength
await host.cache.has(key);                                                          // -> boolean
await host.cache.size(key);                                                         // -> number | null
await host.cache.remove(key);                                                       // -> boolean
await host.cache.keys();                                                            // -> string[]
await host.cache.clear();                                                           // -> void

// Isolated KV cache (128 keys / 256 KiB per plugin)
await host.storage.get(key);                          // -> string | null
await host.storage.set(key, value, { ttlMs: 60000 }); // -> void
await host.storage.remove(key);
await host.storage.keys();                            // -> string[]
await host.storage.clear();

// Cookies (domain-scoped)
await host.cookies.get('https://api.example.com');
await host.cookies.set('https://api.example.com', 'sid=abc; Path=/');
await host.cookies.clear('https://api.example.com');  // omit url to clear all

// HTML & Charset
await host.html.select(html, '.book a');              // -> HtmlNode[] ({ text, html, outerHtml, attrs })
await host.html.first(html, 'h1.title');              // -> HtmlNode | null
await host.html.xpath(html, '//a/@href');             // -> { text, texts, attr, attrs, htmls }
await host.html.blocks(html, '#content', { baseUrl, referer, imageAttrs, removeSelectors });
await host.charset.encodeComponent(query, 'gbk');
await host.charset.encodeForm({ q: query }, 'gbk');

// Crypto (all async)
await host.crypto.md5(input, options?);     // string | { data?|text?|cacheKey?, inputEncoding?, offset?, length?, outputEncoding? }
await host.crypto.sha1(input, options?);
await host.crypto.sha256(input, 'hex' | 'base64' | 'base64url' | { inputEncoding?, outputEncoding? });
await host.crypto.sha512(input, encodingOrOptions?);
await host.crypto.sm3(input, options?);     // GB/T 32905-2016; default 64-char lowercase hex
await host.crypto.hmacSha1(key, text, encoding);
await host.crypto.hmacSha256(key, text, encoding);
await host.crypto.hmacSha512(key, text, encoding);
await host.crypto.base64Encode(text);
await host.crypto.base64Decode(base64);
await host.crypto.aesEncrypt({ mode: 'cbc' | 'ecb', padding: 'pkcs7' | 'none', key, iv, data, keyEncoding, ivEncoding, dataEncoding, outputEncoding });
await host.crypto.aesDecrypt({ mode: 'cbc' | 'ecb', padding: 'pkcs7' | 'none', key, iv, data, keyEncoding, ivEncoding, dataEncoding, outputEncoding });
await host.crypto.aesGcmEncrypt({ key, iv, data, aad, keyEncoding, ivEncoding, aadEncoding, dataEncoding, outputEncoding });
await host.crypto.aesGcmDecrypt({ key, iv, data, tag, aad, keyEncoding, ivEncoding, tagEncoding, aadEncoding, dataEncoding, outputEncoding });
await host.crypto.aesCtrEncrypt({ key, iv, data, keyEncoding, ivEncoding, dataEncoding, outputEncoding });
await host.crypto.aesCtrDecrypt({ key, iv, data, keyEncoding, ivEncoding, dataEncoding, outputEncoding });
await host.crypto.aesCtrEncryptBatch({ key, keyEncoding, data?, dataEncoding?, cacheKey?, outputCacheKey?, outputEncoding?, ttlMs?, segments: [{ offset, length, iv, ivEncoding?, skipBytes? }] });
await host.crypto.aesCtrDecryptBatch({ key, keyEncoding, data?, dataEncoding?, cacheKey?, outputCacheKey?, outputEncoding?, ttlMs?, segments: [{ offset, length, iv, ivEncoding?, skipBytes? }] });
// -> { cacheKey, byteLength } when outputCacheKey is set, otherwise encoded string (supports 8/16-byte IV & non-16-byte-aligned skipBytes >= 0)
await host.crypto.rsaModPow({ messageHex, exponentHex, modulusHex, padHexLength });
await host.crypto.gzipCompress(data, inputEncoding);
await host.crypto.gzipDecompress(base64Data, outputEncoding);
await host.crypto.zlibDeflate(data, inputEncoding);
await host.crypto.zlibInflate(base64Data, outputEncoding);
await host.crypto.krcDecode(base64Data);

// Runtime, Sleep, Random, Error
host.runtime;                      // { platform, apiVersion: '0.1', unrestricted, userAgent }
await host.sleep(250);             // clamped 0..10000 ms
host.random(16);                   // ArrayBuffer (0..65536 bytes)
throw host.error('RATE_LIMITED', 'Too many requests', { retryAfterMs: 3000 });
throw host.error('ACCESS_DENIED', 'Verify required', { verifyUrl: 'https://api.example.com/verify' });
```

### HTTP Status -> `ErrorCode` Mapping

| Condition | `ErrorCode` | Extra |
| --- | --- | --- |
| Invalid input args | `BAD_INPUT` | — |
| HTTP 401 / expired session | `AUTH_REQUIRED` | — |
| HTTP 403 / access challenge | `ACCESS_DENIED` | `{ verifyUrl }` if allowlisted challenge page exists |
| Captcha / human verification | `CAPTCHA_REQUIRED` | `{ verifyUrl }` |
| HTTP 404 / missing entity | `NOT_FOUND` | — |
| HTTP 429 | `RATE_LIMITED` | `{ retryAfterMs }` |
| Other non-2xx HTTP | `HTTP_ERROR` | — |
| Invalid JSON / missing selector | `PARSE_ERROR` | — |
| Paid / member-only item | `PAYMENT_REQUIRED` / `VIP_REQUIRED` | — |
| Unsupported stream format | `UNSUPPORTED_MEDIA` | — |
| Upstream service error | `SOURCE_ERROR` | — |

### Adapting Existing Scripts & Streaming Protocols -> Orbis `host.*`

| Existing Script / Protocol Pattern | Orbis 0.1 Equivalent | Practical Notes |
| --- | --- | --- |
| HTTP client (`requests` / `fetch` / `axios`) | `host.http.request(...)` | Use `responseCacheKey` for binary `Range` streams; if custom methods/headers, `followRedirects: false`, `cookieMode: 'manual'`, or LAN/HTTP are needed, note **Per-Plugin Trust / Relaxed Network Mode (`单插件信任 / 宽松网络模式`)** in `manifest.description` (Orbis `v0.1.2+`). |
| Local HTTP stream proxy / `Range` rewriter / byte-offset stream adapter | `VideoSource.proxy: { path, params }` + exported `async proxy(input, host)` | Do **not** open local TCP sockets or spawn servers in JS; return zero-copy `bodyCacheKey` + `releaseAfterSend: true` backed by `host.cache.{readSlice,writeSlice,copySlice,compose}` (16 MiB volatile RAM LRU cache). |
| Crypto / compression / segmented stream transforms | `host.crypto.*` (`md5`, `sha1`, `sha256`, `sha512`, `sm3`, `hmac*`, `aesEncrypt`/`aesDecrypt` with `padding: 'none'`, `aesGcm*`, `aesCtr*`, `aesCtrDecryptBatch`, `gzip*`, `zlib*`) | `aesCtrDecryptBatch` supports 8/16-byte IVs + arbitrary non-16-byte-aligned `skipBytes` directly over `host.cache`; write pure JS only for primitives not exposed natively (e.g., elliptic-curve / P-256). |
| Persistent state & sessions | `host.storage.{get,set,remove}` & `host.cookies.{get,set,clear}` | `host.storage` supports TTL (128 keys / 256 KiB); `host.cookies` syncs with the domain-scoped plugin jar. |
| HTML / XPath / legacy charsets | `host.html.{select,first,xpath,blocks}` & `host.charset.{encodeComponent,encodeForm}` | Static HTML snapshots (`node.attrs.*`) and UTF-8 / GBK / GB18030 / Latin-1 encoding. |
| Concurrency & rate control on mobile | `host.sleep(ms)` + bounded `Promise.all` | Keep mobile-friendly concurrency (e.g. 4–6) instead of desktop thread pools. |

---

## 3. Supported Media MIME Types & Formats

- **Video `mimeType` (8)**: `video/mp4`, `video/x-flv`, `video/x-matroska`, `video/webm`, `video/quicktime`, `video/mp2t`, `application/vnd.apple.mpegurl`, `application/dash+xml`.
- **Subtitle `mimeType` (11)**: `text/vtt`, `application/x-subrip`, `text/srt`, `text/x-ssa`, `text/x-ass`, `text/plain`, `application/ttml+xml`, `application/xml`, `text/xml`, `application/zip`, `application/x-zip-compressed`.
- **Audio `mimeType` (12)**: `audio/mpeg`, `audio/mp3`, `audio/mp4`, `audio/aac`, `audio/flac`, `audio/x-flac`, `audio/wav`, `audio/x-wav`, `audio/ogg`, `audio/webm`, `application/vnd.apple.mpegurl`, `application/x-mpegurl` (optional clip/trial lyric timing ms fields on Orbis `v1.0.2+`: `trialStartMs`, `trialEndMs`, `clipStartMs`, `clipEndMs`, `lyricOffsetMs`).
- **Lyrics `format` (7)**: `'lrc' | 'yrc' | 'krc' | 'qrc' | 'vtt' | 'srt' | 'ttml'`.
- **Host Alignment (`Orbis v1.0.2+`)**: `chapters()` total unique ID cap raised to **30,000** (1,000/page; 10,000 on earlier hosts); novel `paragraph` blocks normalize CRLF and split single-`\n` lines while keeping `paraId`/`commentCount` aligned; video player HUD reconciles quality badges against real decoded resolution.

---

## 4. Minimal Skeletons (`example.com`)

### 4.1 Novel (Serialized JSON / Whole-Book Ebook)

```js
export default function createPlugin(host) {
  const origin = 'https://books.example.com';
  async function getJson(path) {
    const r = await host.request({ url: origin + path, headers: { Accept: 'application/json' } });
    if (r.status === 404) throw host.error('NOT_FOUND', 'Not found');
    if (r.status === 429) throw host.error('RATE_LIMITED', 'Rate limited', { retryAfterMs: 3000 });
    if (r.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + r.status);
    try { return JSON.parse(r.body); } catch { throw host.error('PARSE_ERROR', 'Invalid JSON'); }
  }
  return {
    async search({ query, page = 1 }) {
      const data = await getJson(`/api/search?q=${encodeURIComponent(query)}&page=${page}`);
      return {
        items: data.items.map(b => ({ id: String(b.id), title: b.title, url: `${origin}/book/${b.id}` })),
        nextPage: data.hasMore ? page + 1 : null,
      };
    },
    async detail({ itemId }) {
      const b = await getJson(`/api/books/${encodeURIComponent(itemId)}`);
      return { id: itemId, title: b.title, url: `${origin}/book/${itemId}`, description: b.desc ?? '', authors: b.authors ?? [] };
    },
    async chapters({ itemId, page = 1 }) {
      const data = await getJson(`/api/books/${encodeURIComponent(itemId)}/chapters?page=${page}`);
      return {
        items: data.items.map(c => ({ id: String(c.id), title: c.title })),
        nextPage: data.hasMore ? page + 1 : null,
      };
    },
    async read({ itemId, chapterId }) {
      const data = await getJson(`/api/books/${encodeURIComponent(itemId)}/chapters/${encodeURIComponent(chapterId)}`);
      // For novel-ebook, return: { kind: 'ebook', format: 'epub', resource: { url }, filename: '42.epub' }
      return { kind: 'novel', blocks: data.paragraphs.map(text => ({ type: 'paragraph', text })) };
    },
  };
}
```

### 4.2 Manga with Tile Unscrambling (`imageTransform` / `decodeImage`)

```js
export default function createPlugin(host) {
  const origin = 'https://comics.example.com';
  const cdn = 'https://img.example.com';
  return {
    async search({ query, page = 1 }) {
      return { items: [{ id: 'm1', title: `Harbor (${query || 'all'})`, url: `${origin}/m/m1` }], nextPage: null };
    },
    async detail({ itemId }) {
      return { id: itemId, title: 'Harbor', url: `${origin}/m/${itemId}`, description: 'Sample comic.', authors: ['Author A'] };
    },
    async chapters({ itemId }) {
      return { items: [{ id: 'ch1', title: 'Chapter 1' }], nextPage: null };
    },
    async read({ itemId, chapterId }) {
      return {
        kind: 'manga',
        pages: [{
          url: `${cdn}/${encodeURIComponent(itemId)}/${encodeURIComponent(chapterId)}/01.jpg`,
          headers: { Referer: `${origin}/` },
          imageTransform: { type: 'verticalReverse', count: 10, remainder: 'last' },
        }],
      };
    },
    async imageTransform({ url, width, height }) {
      if (!height || height < 1000) return null;
      return { type: 'verticalReverse', count: height > 2000 ? 12 : 8, remainder: 'last', seed: url };
    },
  };
}
```

### 4.3 Video / Live with Danmaku, Emotes & Vertical Metadata

```js
export default function createPlugin(host) {
  const origin = 'https://live.example.com';
  return {
    async search({ query }) {
      return {
        items: [{
          id: 'room-1', title: `Live Studio (${query || 'live'})`, url: `${origin}/room/room-1`,
          metadata: { orientation: 'portrait', aspectRatio: '9:16' },
        }],
        nextPage: null,
      };
    },
    async detail({ itemId }) {
      return {
        id: itemId, title: 'Live Studio', url: `${origin}/room/${itemId}`,
        description: 'Sample live room.', authors: ['Host A'],
        metadata: { orientation: 'portrait', aspectRatio: '9:16' },
      };
    },
    async chapters() {
      return { items: [{ id: 'live-main', title: 'Main Feed', live: true }], nextPage: null };
    },
    async resolve({ itemId }) {
      return {
        kind: 'video',
        live: true,
        liveDanmaku: {
          mode: 'websocket',
          url: 'wss://live.example.com/ws/' + encodeURIComponent(itemId),
          framing: 'json',
          heartbeat: { data: '{"op":"ping"}', encoding: 'utf8', intervalMs: 30000 },
          usePluginParser: true,
        },
        sources: [{
          id: 'hls-720', label: '720P', line: 'Main', quality: '720p', height: 720,
          live: true, url: `${origin}/hls/${encodeURIComponent(itemId)}.m3u8`,
          mimeType: 'application/vnd.apple.mpegurl', expiresAt: null,
        }],
        subtitles: [],
      };
    },
    async parseLiveDanmaku({ frames }) {
      return {
        comments: frames.map(raw => {
          const msg = JSON.parse(raw);
          return { text: msg.text, sender: msg.user, badge: msg.badge, color: '#FFFFFF', emoteUrl: msg.emoteUrl };
        }),
      };
    },
    async liveEmotes() {
      return {
        groups: [{
          id: 'basic', title: 'Basic',
          emotes: [{ id: 'wave', text: '[wave]', url: `${origin}/emotes/wave.png`, width: 48, height: 48 }],
        }],
      };
    },
    async sendDanmaku({ itemId, text, color = '#FFFFFF', emoteId }) {
      const res = await host.request({
        url: `${origin}/api/rooms/${encodeURIComponent(itemId)}/danmaku`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, color, emoteId }),
      });
      if (res.status === 401) throw host.error('AUTH_REQUIRED', 'Sign in to chat');
      return { ok: res.status === 200 };
    },
  };
}
```

### 4.4 Audio with Synced Lyrics

```js
export default function createPlugin(host) {
  const origin = 'https://audio.example.com';
  return {
    async search({ query }) {
      return { items: [{ id: 'alb-1', title: `Harbor Songs (${query || 'all'})`, url: `${origin}/album/alb-1`, kind: 'album' }], nextPage: null };
    },
    async detail({ itemId }) {
      return { id: itemId, title: 'Harbor Songs', url: `${origin}/album/${itemId}`, description: 'Sample album.', authors: ['Artist A'] };
    },
    async chapters() {
      return { items: [{ id: 'trk-1', title: 'Sea Breeze', artist: 'Artist A', durationMs: 215000 }], nextPage: null };
    },
    async resolve({ chapterId }) {
      return {
        kind: 'audio',
        sources: [{
          id: 'flac', label: 'Lossless', mimeType: 'audio/flac',
          url: `${origin}/stream/${encodeURIComponent(chapterId)}.flac`, expiresAt: null,
        }],
      };
    },
    async lyrics() {
      return {
        format: 'lrc',
        text: '[00:05.00]Sea breeze across the pier',
        translation: '[00:05.00]海风吹过码头',
      };
    },
  };
}
```

### 4.5 Custom Protocol (All 6 `host.*` Groups, `--unrestricted`)

```js
export default function createPlugin(host) {
  const base = 'https://api.example.com';
  const toHex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

  async function ensureToken(root) {
    const cached = await host.storage.get('proto:token');
    if (cached) return cached;
    const iv = toHex(host.random(12));
    const sealed = await host.crypto.aesGcmEncrypt({
      key: '0123456789abcdef0123456789abcdef', iv, ivEncoding: 'hex', aad: 'v2',
      data: JSON.stringify({ platform: host.runtime.platform, unrestricted: host.runtime.unrestricted }),
    });
    const sig = await host.crypto.hmacSha512('example-secret', sealed, 'hex');
    const res = await host.http.request({
      url: root + '/v2/handshake', method: 'POST',
      headers: { 'X-Signature': sig, 'User-Agent': host.runtime.userAgent },
      body: sealed, followRedirects: false, cookieMode: 'manual',
    });
    if (res.status === 429) { await host.sleep(500); throw host.error('RATE_LIMITED', 'Retry', { retryAfterMs: 1000 }); }
    if (res.status === 403) throw host.error('ACCESS_DENIED', 'Verify required', { verifyUrl: root + '/verify' });
    if (res.setCookies?.[0]) await host.cookies.set(root, res.setCookies[0]);
    const token = JSON.parse(res.body).token;
    await host.storage.set('proto:token', token, { ttlMs: 300_000 });
    return token;
  }

  return {
    async search({ query, settings = {} }) {
      const root = settings.baseUrl || base;
      const token = await ensureToken(root);
      const cookie = await host.cookies.get(root);
      const res = await host.http.request({
        url: root + '/v2/search', method: 'PUT',
        headers: { 'X-Token': token, ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify({ q: query }), responseEncoding: 'base64', cookieMode: 'manual',
      });
      const data = JSON.parse(await host.crypto.gzipDecompress(res.body));
      return { items: data.items, nextPage: null };
    },
    async detail({ itemId }) { return { id: itemId, title: itemId, url: `${base}/item/${itemId}`, description: '', authors: [] }; },
    async chapters() { return { items: [{ id: 'c1', title: 'Chapter 1' }], nextPage: null }; },
    async read() { return { kind: 'novel', blocks: [{ type: 'paragraph', text: 'Sample text.' }] }; },
  };
}
```

### 4.6 Universal Rating Provider (`features: ["ratings"]`)

```js
export default function createPlugin(host) {
  const origin = 'https://ratings.example.com';
  return {
    async settings() {
      return { items: [{ key: 'apiKey', title: 'API Key (optional)', type: 'secret', secret: true }] };
    },
    async lookupRating({ title, year, mediaType, externalIds, maxReviews = 5, settings = {} }) {
      if (!title?.trim()) throw host.error('BAD_INPUT', 'title is required');
      const cacheKey = 'r:' + (await host.crypto.sha256(`${title}|${year || ''}|${mediaType || ''}`, 'hex')).slice(0, 24);
      const cached = await host.storage.get(cacheKey);
      if (cached) return JSON.parse(cached);

      const url = externalIds?.catalogId
        ? `${origin}/v1/works/${encodeURIComponent(externalIds.catalogId)}`
        : `${origin}/v1/search?q=${encodeURIComponent(title.trim())}${year ? '&year=' + encodeURIComponent(year) : ''}`;
      const headers = { Accept: 'application/json', ...(settings.apiKey ? { 'X-API-Key': settings.apiKey } : {}) };
      const res = await host.http.request({ url, headers });
      if (res.status === 403) throw host.error('ACCESS_DENIED', 'Verify required', { verifyUrl: `${origin}/verify` });
      if (res.status === 404) return null;
      if (res.status !== 200) throw host.error('HTTP_ERROR', 'HTTP ' + res.status);

      const hit = JSON.parse(res.body).work ?? JSON.parse(res.body).items?.[0];
      if (!hit) return null;
      const result = {
        provider: 'Sample Ratings',
        providerWorkId: String(hit.id),
        url: `${origin}/works/${encodeURIComponent(hit.id)}`,
        score: hit.score,
        scale: hit.scale ?? 10,           // supports 5, 10, 100 or any positive scale
        votes: hit.votes,
        rank: hit.rank,
        distribution: hit.distribution,   // 5-bucket or 10-bucket array
        summary: hit.summary,
        tags: hit.tags,
        reviews: (hit.reviews ?? []).slice(0, maxReviews), // supports nested Review.replies
      };
      await host.storage.set(cacheKey, JSON.stringify(result), { ttlMs: 1_800_000 });
      return result;
    },
  };
}
```

### 4.7 Loopback Stream Proxy (`VideoSource.proxy` + `proxy()` + `host.cache` + Batch AES-CTR)

```js
export default function createPlugin(host) {
  const origin = 'https://stream.example.com';
  const keyHex = '00112233445566778899aabbccddeeff';
  const iv8Hex = '0102030405060708';
  return {
    async search() { return { items: [{ id: 'v1', title: 'Private Stream', url: `${origin}/v/v1` }], nextPage: null }; },
    async detail({ itemId }) { return { id: itemId, title: 'Private Stream', url: `${origin}/v/${itemId}`, description: 'Sample', authors: ['Example'] }; },
    async chapters() { return { items: [{ id: 'ep1', title: 'Episode 1' }], nextPage: null }; },
    async resolve({ chapterId }) {
      return {
        kind: 'video',
        sources: [{
          id: 'enc-mp4', label: '1080P (Loopback Proxy)', mimeType: 'video/mp4', expiresAt: null,
          // url may be omitted when proxy is declared; each line can carry its own params
          proxy: { path: `/${encodeURIComponent(chapterId)}/stream.mp4`, params: { streamPath: '/streams/demo.bin', headerBytes: 16 } },
        }],
        subtitles: [],
      };
    },
    async proxy(req, h) {
      const active = h ?? host;
      const upstreamUrl = origin + String(req.params.streamPath || '/streams/demo.bin');
      if (req.method === 'HEAD') {
        const head = await active.http.request({ url: upstreamUrl, method: 'HEAD' });
        return {
          status: 200,
          contentType: 'video/mp4',
          headers: { 'accept-ranges': 'bytes', 'content-length': head.headers['content-length'] || '0' },
        };
      }
      const rawKey = 'raw:' + (await active.crypto.sm3(`${req.path}|${req.range || 'full'}`)).slice(0, 16);
      const outKey = 'plain:' + rawKey.slice(4);
      const res = await active.http.request({
        url: upstreamUrl,
        headers: req.range ? { Range: req.range } : {},
        responseCacheKey: rawKey,
        responseCacheTtlMs: 60_000,
      });
      try {
        const m = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(res.headers['content-range'] || '');
        const start = m ? Number(m[1]) : 0;
        const headerBytes = Number(req.params.headerBytes ?? 16);
        const encStart = Math.max(start, headerBytes);
        const segOffset = encStart - start;
        const segLength = (res.byteLength ?? 0) - segOffset;
        const batch = await active.crypto.aesCtrDecryptBatch({
          key: keyHex, keyEncoding: 'hex',
          cacheKey: rawKey, outputCacheKey: outKey, ttlMs: 60_000,
          segments: segLength > 0 ? [{ offset: segOffset, length: segLength, iv: iv8Hex, ivEncoding: 'hex', skipBytes: encStart - headerBytes }] : [],
        });
        const digest = await active.crypto.sm3({ cacheKey: rawKey });
        return {
          status: res.status === 206 ? 206 : 200,
          contentType: 'video/mp4',
          headers: {
            'accept-ranges': 'bytes',
            'content-length': String(batch.byteLength),
            ...(res.headers['content-range'] ? { 'content-range': res.headers['content-range'] } : {}),
            'x-raw-sm3': digest,
          },
          bodyCacheKey: outKey,
          offset: 0,
          length: batch.byteLength,
          releaseAfterSend: true,
        };
      } finally {
        await active.cache.remove(rawKey);
      }
    },
  };
}
```

### 4.8 Account Collections, Scoped Sync, Item Actions & Multi-Sub-Source Isolation (`v1.3.0 / Orbis v0.1.3+`)

```js
export default function createPlugin(host) {
  const origins = { alpha: 'https://alpha.example.com', beta: 'https://beta.example.com' };
  return {
    async settings() {
      return {
        items: [{
          key: 'line', title: 'Discover Route', type: 'radio', role: 'line',
          defaultValue: 'alpha', options: { alpha: 'Alpha Catalog', beta: 'Beta Catalog' },
        }],
      };
    },
    async loginUi() {
      return {
        scopeKey: 'site',
        defaultSubSource: 'alpha',
        subSources: [
          { id: 'alpha', label: 'Alpha Catalog', origin: origins.alpha, fields: [{ key: 'token', label: 'Token', type: 'password', secret: true }] },
          { id: 'beta', label: 'Beta Catalog', origin: origins.beta, fields: [{ key: 'token', label: 'Token', type: 'password', secret: true }] },
        ],
      };
    },
    async search({ query, page = 1, filter, field, authorId, tagId, settings = {} }) {
      const sub = settings.line === 'beta' ? 'beta' : 'alpha';
      return {
        items: [{
          id: `${sub}:b1`, title: `Harbor Notes (${query || field || 'all'})`, url: `${origins[sub]}/books/b1`,
          subSourceId: sub, sourceName: sub === 'alpha' ? 'Alpha Catalog' : 'Beta Catalog',
          latestChapter: 'Chapter 42', chapterCount: 42, isComplete: false,
          metadata: { subSourceId: sub, latestChapter: 'Chapter 42', chapterCount: 42, filter, authorId, tagId },
        }],
        nextPage: null,
      };
    },
    async detail({ itemId }) {
      const sub = itemId.startsWith('beta:') ? 'beta' : 'alpha';
      return {
        id: itemId, title: 'Harbor Notes', url: `${origins[sub]}/books/b1`,
        description: 'Sample multi-sub-source work.', authors: ['Author A'], subSourceId: sub,
      };
    },
    async chapters() { return { items: [{ id: 'ch-1', title: 'Chapter 1' }], nextPage: null }; },
    async read() { return { kind: 'novel', blocks: [{ type: 'paragraph', text: 'Sample chapter.' }] }; },
    // features: ["accountCollections"] -> max 128 collections, id<=128, title<=80, subtitle<=160
    async accountCollections({ media, itemId, subSourceId }) {
      return {
        canCreate: true,
        collections: [{
          id: `${subSourceId}:fav`, title: 'Favorites', subtitle: `Media: ${media}`,
          count: 8, kind: 'favorite', writable: true, containsItem: Boolean(itemId),
        }],
      };
    },
    async mutateCollection({ collectionId, action, title, subSourceId }) {
      return { ok: true, collectionId: collectionId || `${subSourceId}:col-new`, message: `${action}:${title || collectionId}` };
    },
    // features: ["accountSync:favorite", "accountSync:progress"]
    async syncAccountState({ event, itemId, active, progress, subSourceId }) {
      return { ok: true, synced: true, message: `${subSourceId}:${event}:${itemId}:${active ?? progress ?? ''}` };
    },
    // features: ["itemActions"] -> max 16 actions, id<=128, label<=64, 15 allowlisted icons, picker<=64 options
    async itemActions({ placement, subSourceId }) {
      return {
        actions: [{
          id: 'move-folder', label: 'Move to Folder', subtitle: `${placement} · ${subSourceId}`,
          icon: 'folder', confirmText: 'Apply folder change?',
          picker: { title: 'Select Folders', multiSelect: true, options: [{ id: 'f1', label: 'Reading', selected: true }, { id: 'f2', label: 'Archive' }] },
        }],
      };
    },
    async runItemAction({ actionId, selectedOptionIds = [] }) {
      return { ok: true, active: true, message: `${actionId}:${selectedOptionIds.join(',')}` };
    },
  };
}
```

### 4.9 In-Reader Paragraph, Chapter & Page Comments (`v1.4.0 / Orbis v1.0.0+`)

```js
// manifest.json: "features": ["chapterReviews", "paragraphComments", "reviewSort", "spoiler", "postReview", "likeReview"]
export default function createPlugin(host) {
  const origin = 'https://books.example.com';
  return {
    async search() { return { items: [{ id: 'b1', title: 'Harbor Notes', url: `${origin}/books/b1` }], nextPage: null }; },
    async detail({ itemId }) { return { id: itemId, title: 'Harbor Notes', url: `${origin}/books/${itemId}`, description: 'Sample', authors: ['Author A'] }; },
    async chapters() { return { items: [{ id: 'ch1', title: 'Chapter 1', commentCount: 18 }], nextPage: null }; },
    async read({ itemId, chapterId }) {
      return {
        kind: 'novel',
        chapterCommentCount: 18,
        blocks: [
          { type: 'paragraph', text: 'First paragraph.', paraId: 'p_0', commentCount: 5 },
          { type: 'image', resource: { url: `${origin}/img/plate-1.jpg` } },
          // Omitting paraId falls back deterministically to 0-based plain-text paragraph index "1" (skipping images)
          { type: 'paragraph', text: 'Second paragraph.' },
        ],
      };
    },
    async commentSummary({ itemId, chapterId }) {
      const res = await host.http.request({ url: `${origin}/api/books/${encodeURIComponent(itemId)}/chapters/${encodeURIComponent(chapterId)}/comment-summary` });
      if (res.status === 429 || res.status === 401) return { chapterCount: 0, paragraphs: {} };
      const data = JSON.parse(res.body);
      return {
        chapterCount: data.total || 0,
        paragraphs: data.byParagraph || {},
        ...(data.topComment ? { hotTeaser: { author: data.topComment.author, content: data.topComment.text, likeCount: data.topComment.likes ?? 0 } } : {}),
      };
    },
    async reviews({ itemId, chapterId, paraId, paraIndex, threadId, sort, page = 1 }) {
      // Book reviews pass 'newest' | 'popular'; the in-reader comments drawer passes 'latest' | 'hot'.
      const normSort = sort === 'hot' || sort === 'popular' ? 'hot' : (sort === 'latest' || sort === 'newest' ? 'latest' : '');
      const scope = paraId != null ? `&paraId=${encodeURIComponent(paraId)}` : (paraIndex != null ? `&paraIndex=${paraIndex}` : '');
      const url = threadId
        ? `${origin}/api/threads/${encodeURIComponent(threadId)}?page=${page}`
        : `${origin}/api/books/${encodeURIComponent(itemId)}/chapters/${encodeURIComponent(chapterId || '')}/comments?page=${page}${scope}${normSort ? '&sort=' + normSort : ''}`;
      const data = JSON.parse((await host.http.request({ url })).body);
      return {
        items: (data.items || []).map(c => ({
          id: String(c.id), author: c.author || 'Reader', avatar: c.avatar, content: c.text,
          quote: c.quote, date: c.date, likeCount: c.likes ?? 0, replyCount: c.replyTotal ?? 0,
          spoiler: Boolean(c.spoiler), threadId: c.threadId, chapterId, paraId, paraIndex,
        })),
        ...(typeof data.total === 'number' ? { totalCount: data.total } : {}),
        nextPage: data.hasMore ? page + 1 : null,
      };
    },
    async postReview({ itemId, chapterId, paraId, paraIndex, threadId, parentId, content, spoiler }) {
      const res = await host.http.request({
        url: `${origin}/api/comments`, method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, chapterId, paraId, paraIndex, threadId, parentId, content, spoiler }),
      });
      if (res.status === 401) throw host.error('AUTH_REQUIRED', 'Sign in to comment');
      return { ok: res.status === 200 };
    },
    async likeReview({ itemId, reviewId, chapterId, paraId, liked }) {
      const res = await host.http.request({
        url: `${origin}/api/comments/${encodeURIComponent(reviewId)}/like`, method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, chapterId, paraId, liked }),
      });
      if (res.status === 401) throw host.error('AUTH_REQUIRED', 'Sign in to like');
      return { ok: res.status === 200 };
    },
  };
}
```
