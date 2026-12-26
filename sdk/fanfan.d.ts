/** Orbis 0.1 数据插件。入口：export default function createPlugin(host)。 */
export type MediaType = 'novel' | 'manga' | 'video' | 'audio';
export type Feature = 'browse' | 'filters' | 'account' | 'library' | 'bookshelf' | 'recommend'
  | 'tags' | 'authorSearch' | 'tagSearch'
  | 'related' | 'accountProfile' | 'accountCollections' | 'accountSync'
  | 'accountSync:favorite' | 'accountSync:progress' | 'accountSync:history'
  | `accountSync:${string}` | 'itemActions'
  | 'removeFromLibrary' | 'likeReview' | 'spoiler' | 'reviewSort'
  | 'reviews' | 'chapterReviews' | 'paragraphComments' | 'pageComments'
  | 'postReview' | 'checkIn' | 'lyrics' | 'comments' | 'danmaku'
  | 'sendDanmaku' | 'liveEmotes' | 'ratings';
export type Charset = 'utf-8' | 'gbk' | 'gb18030' | 'latin1';
/** Declared upstream sub-source inside an aggregate (multi-source) plugin. */
export interface DeclaredSubSource {
  /** Opaque sub-source identifier (1–128 chars, no ASCII control characters). */
  id: string;
  /** Human-readable label shown in account drawers and source labels (1–128 chars). */
  label?: string;
  name?: string;
  title?: string;
  /** Scope key passed to login / credential forms (e.g. 'site' | 'source' | 'provider' | 'subSource'). */
  scopeKey?: string;
  /** Optional visual group / category label. */
  group?: string;
  /** Optional declared HTTPS origin used to scope credentials and cookies. */
  origin?: string;
  webLoginUrl?: string;
  /** Optional per-sub-source login fields. */
  fields?: LoginField[];
}
export interface Manifest {
  id: string; name: string; version: string; apiVersion: '0.1';
  mediaType: MediaType; entry: 'index.js'; languages: string[];
  author: string; license: string; description?: string;
  /** Public HTTPS base (may include an API prefix); mirrors need a declared network origin. */
  baseUrl?: string;
  mirrors?: (string | {label?: string; url: string})[];
  /** Opt in to the corresponding App controls; a method alone does not enable its control. */
  features?: Feature[];
  /** Optional static multi-sub-source catalog for aggregate plugins requiring isolated per-sub-source credentials. */
  subSources?: (string | DeclaredSubSource)[] | Record<string, string | DeclaredSubSource>;
  /** Optional default sub-source identifier when subSources are declared. */
  defaultSubSource?: string;
  /** Optional scope key name for per-sub-source account forms (e.g. 'site', 'source', 'provider', 'subSource'). */
  subSourceKey?: string;
  /** Dynamic per-site account UI backed by settings(). */
  perSite?: boolean;
  subSourceSettingKey?: string;
  /** Optional static account/loginUi declaration. */
  account?: LoginUi;
  loginUi?: LoginUi;
  /** Miru package IDs for which this native plugin provides a replacement. */
  replacesMiruPackages?: string[];
  /** Exact HTTPS origins; https://*.example.com covers subdomains, not example.com. */
  permissions: { network: { origins: string[] } };
}
export interface Request {
  url: string;
  /** Default sandbox allows GET/POST; unrestricted / relaxed mode also allows PUT, DELETE, PATCH and HEAD. */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD';
  /** Default sandbox restricts headers to public/account allowlist; unrestricted / relaxed mode permits custom protocol headers. */
  headers?: Record<string, string>;
  body?: string;
  /** Request body encoding; defaults to 'utf8'. Use 'base64' for raw binary payloads in unrestricted mode. */
  bodyEncoding?: 'utf8' | 'base64';
  /** Response body encoding; defaults to 'utf8'. Use 'base64' to receive raw binary bytes without text decoding. */
  responseEncoding?: 'utf8' | 'base64';
  /** Charset for the request body and response bytes. Encode query/form fields separately. */
  charset?: Charset;
  /** Follow HTTP redirects automatically (default true). Set false in unrestricted mode to inspect raw 3xx status, headers.location and setCookies. */
  followRedirects?: boolean;
  /** Cookie handling: 'isolated' (default per-plugin jar), 'manual' (plugin manages Cookie/Set-Cookie), or 'shared' (shared session in global relaxed mode). */
  cookieMode?: 'isolated' | 'manual' | 'shared';
  /** Optional response size cap in bytes (unrestricted mode supports up to 32 MiB / 33,554,432 bytes). */
  maxBytes?: number;
  /** Write raw response bytes directly into host.cache instead of returning them through the JS heap. */
  responseCacheKey?: string;
  /** Optional TTL in ms (1,000..3,600,000; default 600,000) when responseCacheKey is set. */
  responseCacheTtlMs?: number;
}
export interface Response {
  status: number;
  /** Final URL after redirects (or the requested URL when followRedirects is false). */
  url?: string;
  /** Header names are normalized to lower case; standard metadata headers (including content-range, content-length, accept-ranges, content-type) are retained, and unrestricted / relaxed mode returns full response headers. */
  headers: Record<string, string>;
  /** Raw Set-Cookie header values (returned in unrestricted / manual cookie mode). */
  setCookies?: string[];
  /** Negotiated wire protocol when available, e.g. 'h2' or 'http/1.1'. */
  protocol?: string;
  body: string;
  /** Cache key populated when responseCacheKey is enabled (body is ''). */
  bodyCacheKey?: string;
  /** Raw response byte length when responseCacheKey is enabled. */
  byteLength?: number;
  /** Alias of byteLength when responseCacheKey is enabled. */
  bodyLength?: number;
}
export interface HostHttp {
  /** Alias of host.request(...) for plugins building custom HTTP protocol clients. */
  request(request: Request): Promise<Response>;
}
export type ErrorCode = 'BAD_INPUT' | 'AUTH_REQUIRED' | 'ACCESS_DENIED'
  | 'CAPTCHA_REQUIRED' | 'NETWORK_ERROR' | 'UNSUPPORTED_METHOD'
  | 'RATE_LIMITED' | 'NOT_FOUND' | 'HTTP_ERROR' | 'PARSE_ERROR'
  | 'PERMISSION_DENIED' | 'OUTPUT_INVALID' | 'CANCELLED' | 'TIMEOUT'
  | 'SOURCE_ERROR' | 'UNSUPPORTED_MEDIA' | 'PAYMENT_REQUIRED' | 'VIP_REQUIRED';
export interface PluginError extends Error {
  code: ErrorCode; retryAfterMs?: number; verifyUrl?: string;
}
/** Serializable snapshot, not a DOM handle. html is inner markup. */
export interface HtmlNode {
  text: string; html: string; outerHtml: string; attrs: Record<string, string>;
}
export interface XPathResult {
  /** First node's text and all node texts in document order; '' / [] when absent. */
  text: string; texts: string[]; attr: string; attrs: string[]; htmls: string[];
}
export interface HtmlBlocksOptions {
  /** URL of the fetched page, for relative image URLs. */
  baseUrl?: string;
  referer?: string;
  /** Try image URLs in this order, skipping placeholders and unauthorized origins. */
  imageAttrs?: string[];
  removeSelectors?: string[];
}
export interface HostHtml {
  select(content: string, selector: string): Promise<HtmlNode[]>;
  first(content: string, selector: string): Promise<HtmlNode | null>;
  xpath(content: string, expression: string): Promise<XPathResult>;
  /** Extract ordered paragraphs and images; never returns executable page markup. */
  blocks(content: string, selector: string, options?: HtmlBlocksOptions): Promise<NovelBlock[]>;
}
export interface HostCharset {
  /** Encode text to percent-escaped bytes; charset defaults to UTF-8. */
  encodeComponent(text: string, charset?: Charset): Promise<string>;
  encodeForm(fields: Record<string, string>, charset?: Charset): Promise<string>;
}
export type DigestEncoding = 'hex' | 'base64' | 'base64url';
export type ByteEncoding = 'utf8' | 'hex' | 'base64';
export interface CryptoHashInput {
  data?: string;
  text?: string;
  inputEncoding?: ByteEncoding;
  cacheKey?: string;
  offset?: number;
  length?: number;
  outputEncoding?: DigestEncoding;
  encoding?: DigestEncoding;
}
export interface CryptoHashOptions {
  inputEncoding?: ByteEncoding;
  outputEncoding?: DigestEncoding;
}
export interface AesInput {
  mode: 'cbc' | 'ecb'; key: string; iv?: string; data: string;
  keyEncoding?: ByteEncoding; ivEncoding?: ByteEncoding;
  /** Block padding scheme; defaults to 'pkcs7'. 'none' requires a positive multiple of 16 bytes. */
  padding?: 'pkcs7' | 'none';
}
export interface AesGcmInput {
  key: string; iv: string; data: string; aad?: string;
  keyEncoding?: ByteEncoding; ivEncoding?: ByteEncoding; aadEncoding?: ByteEncoding;
}
export interface AesCtrInput {
  key: string; iv: string; data: string;
  keyEncoding?: ByteEncoding; ivEncoding?: ByteEncoding;
}
export interface AesCtrBatchSegment {
  offset: number;
  length: number;
  /** 8-byte (64-bit nonce + 64-bit zero counter) or 16-byte initial counter block. */
  iv: string;
  /** Defaults to 'hex'. */
  ivEncoding?: 'hex' | 'base64' | 'utf8';
  /** Byte offset into this segment's CTR keystream (supports non-16-byte-aligned values >= 0). */
  skipBytes?: number;
}
export interface AesCtrBatchInput {
  key: string;
  keyEncoding?: ByteEncoding;
  data?: string;
  dataEncoding?: 'base64' | 'hex';
  cacheKey?: string;
  outputCacheKey?: string;
  outputEncoding?: 'base64' | 'hex';
  /** Optional TTL in ms (1,000..3,600,000; default 600,000) when outputCacheKey is set. */
  ttlMs?: number;
  segments: AesCtrBatchSegment[];
}
export interface AesCtrBatchResult {
  cacheKey: string;
  byteLength: number;
}
export type CacheSliceSource =
  | {cacheKey: string; offset?: number; length?: number}
  | {data: string; encoding?: 'base64' | 'hex' | 'utf8'};
export interface HostCache {
  /** Read bytes from the 16 MiB volatile in-memory LRU cache (never persisted to disk); default encoding is 'utf8'. */
  get(key: string, options?: {encoding?: ByteEncoding; offset?: number; length?: number}): Promise<string | null>;
  /** Read a byte slice from a cache entry (default encoding: 'base64'); returns null when absent or expired. */
  readSlice(key: string, offset: number, length: number, encoding?: 'base64' | 'hex' | 'utf8'): Promise<string | null>;
  /** Store bytes into the volatile memory cache (default encoding: 'utf8', TTL 1,000..3,600,000 ms, default 600,000 ms); returns byte length. */
  set(key: string, value: string, options?: {encoding?: ByteEncoding; ttlMs?: number}): Promise<number>;
  /** Copy a byte slice from srcKey into destKey without crossing the JS heap; returns copied byte length. */
  copySlice(srcKey: string, offset: number, length: number, destKey: string, options?: {ttlMs?: number}): Promise<number>;
  /** Write bytes from another cache slice or encoded string into destKey at offset; returns resulting byte length. */
  writeSlice(destKey: string, offset: number, source: CacheSliceSource, options?: {ttlMs?: number}): Promise<number>;
  /** Concatenate ordered byte sources into destKey without crossing the JS heap; returns resulting byte length. */
  compose(destKey: string, parts: CacheSliceSource[], options?: {ttlMs?: number}): Promise<number>;
  /** Alias of compose(destKey, parts, options). */
  concat(destKey: string, parts: CacheSliceSource[], options?: {ttlMs?: number}): Promise<number>;
  has(key: string): Promise<boolean>;
  size(key: string): Promise<number | null>;
  remove(key: string): Promise<boolean>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
export interface HostStorage {
  /** Read a cached value by key; returns null when absent or expired. */
  get(key: string): Promise<string | null>;
  /** Store a UTF-8 string value (optional ttlMs expiry; quota: 128 keys / 256 KiB total). */
  set(key: string, value: string, options?: {ttlMs?: number}): Promise<void>;
  remove(key: string): Promise<void>;
  /** Return all non-expired keys in this plugin's isolated storage. */
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
export interface HostCookies {
  /** Return Cookie header string ("k=v; ...") matching the URL's domain scope. */
  get(url: string): Promise<string>;
  /** Parse and store a Set-Cookie or "k=v; ..." header for the URL's domain scope. */
  set(url: string, cookieHeader: string): Promise<void>;
  /** Clear cookies for the given URL's domain scope, or all plugin cookies when omitted. */
  clear(url?: string): Promise<void>;
}
export interface HostRuntime {
  readonly platform: string;
  readonly apiVersion: '0.1';
  readonly unrestricted: boolean;
  readonly userAgent: string;
}
export interface HostCrypto {
  md5(input: string | CryptoHashInput, options?: CryptoHashOptions): Promise<string>;
  sha1(input: string | CryptoHashInput, options?: CryptoHashOptions): Promise<string>;
  /** Digest encodings default to hex; base64url is unpadded (OAuth PKCE). */
  sha256(input: string | CryptoHashInput, options?: DigestEncoding | CryptoHashOptions): Promise<string>;
  sha512(input: string | CryptoHashInput, options?: DigestEncoding | CryptoHashOptions): Promise<string>;
  /** SM3 cryptographic hash (GB/T 32905-2016 / ISO/IEC 10118-3:2018); defaults to 64-char lowercase hex. */
  sm3(input: string | CryptoHashInput, options?: CryptoHashOptions): Promise<string>;
  hmacSha1(key: string, text: string, encoding?: DigestEncoding): Promise<string>;
  hmacSha256(key: string, text: string, encoding?: DigestEncoding): Promise<string>;
  hmacSha512(key: string, text: string, encoding?: DigestEncoding): Promise<string>;
  base64Encode(text: string): Promise<string>;
  base64Decode(text: string): Promise<string>;
  /** AES-128/192/256 CBC/ECB with PKCS#7 (default) or padding:'none'; CBC requires a 16-byte IV. */
  aesEncrypt(input: AesInput & {dataEncoding?: ByteEncoding; outputEncoding?: 'base64' | 'hex'}): Promise<string>;
  aesDecrypt(input: AesInput & {dataEncoding?: 'base64' | 'hex'; outputEncoding?: ByteEncoding}): Promise<string>;
  /** Authenticated AES-128/192/256-GCM (12-byte IV recommended); output appends the 16-byte auth tag. */
  aesGcmEncrypt(input: AesGcmInput & {dataEncoding?: ByteEncoding; outputEncoding?: 'base64' | 'hex'}): Promise<string>;
  /** Decrypt AES-GCM payload with appended 16-byte tag, or supply tag/tagEncoding separately. */
  aesGcmDecrypt(input: AesGcmInput & {tag?: string; tagEncoding?: ByteEncoding; dataEncoding?: 'base64' | 'hex'; outputEncoding?: ByteEncoding}): Promise<string>;
  /** AES-128/192/256-CTR with a 16-byte initial counter block (IV). */
  aesCtrEncrypt(input: AesCtrInput & {dataEncoding?: ByteEncoding; outputEncoding?: 'base64' | 'hex'}): Promise<string>;
  aesCtrDecrypt(input: AesCtrInput & {dataEncoding?: 'base64' | 'hex'; outputEncoding?: ByteEncoding}): Promise<string>;
  /** Batch AES-CTR encryption over multiple segments supporting 8/16-byte IVs, non-16-byte-aligned skipBytes and host.cache handles. */
  aesCtrEncryptBatch(input: AesCtrBatchInput): Promise<AesCtrBatchResult | string>;
  /** Batch AES-CTR decryption over multiple segments supporting 8/16-byte IVs, non-16-byte-aligned skipBytes and host.cache handles. */
  aesCtrDecryptBatch(input: AesCtrBatchInput): Promise<AesCtrBatchResult | string>;
  /** Raw integer modular exponentiation, without an RSA padding scheme. */
  rsaModPow(input: {messageHex: string; exponentHex: string; modulusHex: string; padHexLength?: number}): Promise<string>;
  /** Gzip-compress input (default UTF-8) and return Base64 bytes. */
  gzipCompress(data: string, inputEncoding?: ByteEncoding): Promise<string>;
  /** Decompress Base64 gzip stream (capped at 2 MiB output; default UTF-8). */
  gzipDecompress(base64Data: string, outputEncoding?: ByteEncoding): Promise<string>;
  /** Zlib-compress input (RFC 1950, default UTF-8) and return Base64 bytes. */
  zlibDeflate(data: string, inputEncoding?: ByteEncoding): Promise<string>;
  /** Decompress Base64 zlib or raw deflate stream (capped at 2 MiB output; default UTF-8). */
  zlibInflate(base64Data: string, outputEncoding?: ByteEncoding): Promise<string>;
  krcDecode(base64Data: string): Promise<string>;
}
export interface Host {
  /** Only approved origins in default sandbox; unrestricted / relaxed mode unlocks custom HTTP methods, headers, redirects and binary payloads. */
  request(request: Request): Promise<Response>;
  /** HTTP client namespace (alias of host.request). */
  http: HostHttp;
  /** Per-plugin 16 MiB volatile in-memory LRU byte cache (never persisted to disk). */
  cache: HostCache;
  /** Isolated per-plugin key-value cache with optional TTL and quota limits (128 keys / 256 KiB). */
  storage: HostStorage;
  /** Domain-scoped session cookie helper synchronized with the plugin cookie jar. */
  cookies: HostCookies;
  /** Frozen runtime metadata describing the active host platform and network mode. */
  runtime: HostRuntime;
  /** Bounded cancellable delay clamped to 0..10,000 ms for polite retry/backoff. */
  sleep(ms: number): Promise<void>;
  /** ACCESS_DENIED / CAPTCHA_REQUIRED 可附白名单 verifyUrl，由用户在可见的应用内 WebView 完成验证。 */
  error(code: ErrorCode, message: string, extra?: {retryAfterMs?: number; verifyUrl?: string}): PluginError;
  html: HostHtml;
  charset: HostCharset;
  crypto: HostCrypto;
  /** Secure random bytes; up to 65,536 per call. */
  random(size: number): ArrayBuffer;
}
export type MetadataScalar = string | number | boolean | null;
export type MetadataValue = MetadataScalar | MetadataValue[] | {[key: string]: MetadataValue};
export interface Credit { name: string; id?: string; role?: string; character?: string; job?: string; avatarUrl?: string }
export interface RatingInfo {
  value: number; scale?: number; voteCount?: number; rank?: number;
  distribution?: number[] | Record<string, number>; source?: string;
}
export interface Markers { introStartMs?: number; introEndMs?: number; creditsStartMs?: number; creditsEndMs?: number }
export interface CatalogFields extends Markers {
  /**
   * Optional opaque sub-source ID (1–128 chars, no ASCII control characters) identifying which
   * upstream sub-source owns this item/chapter inside an aggregate multi-source plugin.
   */
  subSourceId?: string;
  /**
   * Arbitrary structured metadata. Recognized source-switching and display keys include:
   * `subSourceId`, `sourceName`, `subSource`, `siteName`, `originName`,
   * `latestChapter`, `latestChapterTitle`, `chapterCount`, `isComplete`,
   * `update`, `lastUpdate`, `orientation`, `aspectRatio`, `genre`, `genres`.
   */
  metadata?: Record<string, MetadataValue>; markers?: Markers | MetadataValue[];
  credits?: {cast?: Credit[]; crew?: Credit[]} | Credit[]; cast?: Credit[]; crew?: Credit[];
  rating?: number | RatingInfo; ratingInfo?: RatingInfo; reviews?: Review[]; embeddedReviews?: Review[];
  wordCount?: number; externalIds?: Record<string, string | number>;
  trailer?: Resource | string; trailerUrl?: string; subtitles?: Resource[];
}
export interface Item extends CatalogFields {
  /** Stable source identifier, never a title, index or expiring playback URL. */
  id: string;
  title: string;
  url: string;
  cover?: Resource;
  authors?: string[];
  /** Opaque author identity for a source-scoped search (1–1024 characters). */
  authorId?: string;
  artist?: string;
  description?: string;
  /** Upstream source / sub-source display labels for source switching and multi-source aggregation. */
  sourceName?: string;
  subSource?: string;
  siteName?: string;
  /** Latest chapter title and total chapter count surfaced in source-switcher candidate rows. */
  latestChapter?: string;
  chapterCount?: number;
  tags?: string[];
  /** Display label → opaque tag identity; up to 16 non-empty pairs (key ≤64, ID ≤512). */
  tagIds?: Record<string, string>;
  isComplete?: boolean;
  lastUpdate?: string;
  update?: string;
  /** Optional display metadata for albums/playlists. */
  kind?: string; subtitle?: string; trackCount?: number;
}
/** Page numbers start at 1. Use null, not 0, to mark the last page. */
export interface Page<T> { items: T[]; nextPage: number | null }
export interface AccountProfile { loggedIn?: boolean; nickname?: string; name?: string }
export interface SourceAccountProfile {
  displayName?: string; handle?: string; avatarUrl?: string; tierLabel?: string;
  vipActive?: boolean; vipExpiresAt?: string; quotaSummary?: string; signedIn?: boolean;
}
/** Semantic kind of a remote collection owned by a source account. */
export type PluginAccountCollectionKind = 'favorite' | 'playlist' | 'watchlist' | 'shelf' | 'custom';
/** Sanitized remote collection returned by accountCollections(). */
export interface PluginAccountCollection {
  /** Opaque stable collection identifier (1–128 chars, no ASCII control characters). */
  id: string;
  /** Display title (1–80 chars). */
  title: string;
  /** Optional subtitle / description (≤ 160 chars). */
  subtitle?: string;
  /** Optional non-negative item count. */
  count?: number;
  /** Semantic collection kind; defaults to 'custom'. */
  kind?: PluginAccountCollectionKind;
  /** Whether items can be added/removed (default true). */
  writable?: boolean;
  /** Whether the queried item/track is already in this collection. */
  containsItem?: boolean;
  /** Whether creating new collections is supported. */
  canCreate?: boolean;
}
export interface PluginAccountCollectionsInput extends PluginInput {
  media: MediaType;
  itemId?: string;
  trackId?: string;
  subSourceId?: string;
}
export interface PluginAccountCollectionsResult {
  /** Up to 128 unique remote collections (host also accepts items alias). */
  collections?: PluginAccountCollection[];
  items?: PluginAccountCollection[];
  /** Root-level creation capability preserved even when collections is empty. */
  canCreate?: boolean;
}
export type PluginCollectionAction = 'add' | 'remove' | 'create';
export interface MutateCollectionInput extends PluginInput {
  /** Target collection ID (1–128 chars; may be '' when action is 'create'). */
  collectionId: string;
  action: PluginCollectionAction;
  media: MediaType;
  itemId?: string;
  itemIds?: string[];
  trackId?: string;
  trackIds?: string[];
  /** Required when action is 'create' (1–80 chars). */
  title?: string;
  metadata?: Record<string, MetadataValue>;
  subSourceId?: string;
}
export interface MutateCollectionResult extends ActionResult {
  /** Newly created or mutated collection ID when applicable (1–128 chars). */
  collectionId?: string;
}
/** Lifecycle events synchronized back to the source account when explicitly enabled. */
export type PluginAccountSyncEvent = 'favorite' | 'progress' | 'history' | 'bookshelf' | 'watchLater' | (string & {});
export interface PluginAccountSyncInput extends PluginInput {
  event: PluginAccountSyncEvent;
  media: MediaType;
  itemId: string;
  active?: boolean;
  chapterId?: string;
  trackId?: string;
  positionMs?: number;
  durationMs?: number;
  /** Normalized playback or reading progress in [0, 1]. */
  progress?: number;
  title?: string;
  subSourceId?: string;
}
export interface PluginAccountSyncResult extends ActionResult {
  synced?: boolean;
}
export type PluginItemActionPlacement = 'contextMenu' | 'detail' | 'player';
export type PluginItemActionIcon =
  | 'heart' | 'heartFilled' | 'star' | 'thumbsUp' | 'bookmark' | 'playlist'
  | 'folder' | 'userPlus' | 'share' | 'sparkles' | 'flag' | 'clock'
  | 'check' | 'trash' | 'more';
export interface PluginItemActionOption {
  /** Opaque option ID (1–128 chars, no ASCII control characters). */
  id: string;
  /** Display label (1–80 chars). */
  label: string;
  /** Optional subtitle (≤ 160 chars). */
  subtitle?: string;
  selected?: boolean;
}
export interface PluginItemActionPicker {
  /** Picker dialog title (≤ 80 chars). */
  title: string;
  multiSelect?: boolean;
  /** 1–64 unique selectable options. */
  options: PluginItemActionOption[];
}
export interface PluginItemAction {
  /** Opaque action ID (1–128 chars, no ASCII control characters). */
  id: string;
  /** Display label (1–64 chars). */
  label: string;
  /** Optional subtitle (≤ 140 chars). */
  subtitle?: string;
  /** Semantic icon key from the host allowlist; defaults to 'sparkles'. */
  icon?: PluginItemActionIcon;
  /** Active / toggled visual state. */
  active?: boolean;
  destructive?: boolean;
  /** Optional confirmation prompt shown before execution (≤ 240 chars). */
  confirmText?: string;
  /** Optional confirmation flag or prompt text alias (≤ 240 chars). */
  confirm?: boolean | string;
  /** Optional option picker presented before calling runItemAction(). */
  picker?: PluginItemActionPicker;
  requiresAuth?: boolean;
  disabled?: boolean;
}
export interface PluginItemActionsInput extends PluginInput {
  media: MediaType;
  placement: PluginItemActionPlacement;
  itemId: string;
  chapterId?: string;
  trackId?: string;
  subSourceId?: string;
}
export interface PluginItemActionsResult {
  /** Up to 16 contextual actions (host also accepts items alias). */
  actions?: PluginItemAction[];
  items?: PluginItemAction[];
}
export interface RunItemActionInput extends PluginInput {
  actionId: string;
  media: MediaType;
  itemId: string;
  chapterId?: string;
  trackId?: string;
  selectedOptionIds?: string[];
  subSourceId?: string;
}
export interface PluginItemActionResult extends ActionResult {
  /** Updated active / toggled state after execution. */
  active?: boolean;
}
export interface LoginField {
  key: string; label: string; type?: 'text' | 'password' | 'captcha' | 'radio' | 'select'; secret?: boolean;
  /** captcha 图可指向同站的 /checkcode.php 等白名单 HTTPS 地址；宿主用本插件的会话取图，供用户输入。 */
  imageUrl?: string;
  /** Selectable options when type is 'radio' or 'select' (e.g. sub-source picker). */
  options?: Record<string, string | {label?: string; title?: string; name?: string; group?: string; origin?: string; webLoginUrl?: string}> | (string | DeclaredSubSource)[];
  defaultValue?: string;
  /** Tag an individual field with its owning sub-source for isolated credential vaulting. */
  subSourceId?: string; subSource?: string; site?: string; source?: string; provider?: string;
  subSourceName?: string; siteName?: string; sourceName?: string; providerName?: string;
  group?: string; origin?: string; webLoginUrl?: string;
}
export interface LoginUi {
  qrLogin?: boolean;
  fields?: LoginField[];
  /** 站点正式登录页：用户在应用内网页登录、扫码或过验证码，无需插件重写登录表单。 */
  webLoginUrl?: string;
  webLoginDesktopUrl?: string;
  captureWebCookies?: boolean;
  requiredCookies?: string[];
  requireAnyCookie?: boolean;
  cookieProbeUrls?: string[];
  webUserAgent?: string;
  webDesktopUserAgent?: string;
  registerUrl?: string;
  tips?: string;
  /** Multi-sub-source credential isolation declarations (per-sub-source vault scoping). */
  subSources?: (string | DeclaredSubSource)[] | Record<string, string | DeclaredSubSource>;
  accounts?: (string | DeclaredSubSource)[] | Record<string, string | DeclaredSubSource>;
  sites?: (string | DeclaredSubSource)[] | Record<string, string | DeclaredSubSource>;
  providers?: (string | DeclaredSubSource)[] | Record<string, string | DeclaredSubSource>;
  sources?: (string | DeclaredSubSource)[] | Record<string, string | DeclaredSubSource>;
  /** Default active sub-source ID. */
  defaultSubSource?: string; defaultSite?: string; defaultSource?: string;
  /** Scope key name used for per-sub-source account isolation (e.g. 'site', 'source', 'provider', 'subSource'). */
  scopeKey?: string; subSourceKey?: string; siteKey?: string; sourceKey?: string; providerKey?: string;
  /** Dynamic per-site account UI backed by settings(). */
  perSite?: boolean; perSiteAccount?: boolean; subSourceSettingKey?: string;
  /** Optional explicit HTTPS origin scoping for this login surface. */
  origin?: string;
}
export interface QrLoginInput extends PluginInput {
  origin?: string;
}
export interface QrLoginStart {
  qrText?: string; qrUrl?: string; imageBase64?: string; imageUrl?: string;
  /** Seconds from receipt. Defaults to 180, capped at 900. Nonpositive means expired. */
  expiresIn?: number;
  launchUrl?: string; qrId?: string;
  context?: Record<string, unknown>; message?: string;
}
export interface QrLoginPollInput extends QrLoginInput {
  qrId?: string; context?: Record<string, unknown>;
}
export interface QrLoginPoll {
  status: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'error';
  message?: string; context?: Record<string, unknown>;
  cookie?: string; cookies?: Record<string, string>;
  cookiesByOrigin?: Record<string, Record<string, string> | string>;
  token?: string; authorization?: string; headers?: Record<string, string>; origin?: string;
  user?: string | {nickname?: string; name?: string; username?: string};
}
export type FilterValues = Record<string, string[]>;
export interface FilterOptionGroup {
  title: string;
  /** Stable option key → localized label. */
  options: Record<string, string>;
}
export interface FilterGroup {
  title?: string; default?: string; min?: number; max?: number;
  /** Stable option key → localized label. */
  options?: Record<string, string>;
  /** Optional grouped sub-sections for large discovery catalogs. */
  optionGroups?: FilterOptionGroup[];
  /** Incremental dimension cache marker: when true, reuse the host's cached options for this filter key. */
  keep?: boolean;
}
export type PluginFilterGroup = FilterGroup;
export interface Setting {
  key: string; title: string; description?: string;
  /**
   * Protocol role linking this setting to the Discover page route/mirror bar.
   * Declaring `role: 'line'` (or `'mirror'`, `'domain'`, `'baseUrl'`, etc.) surfaces the
   * switcher directly in Discover and re-runs `filters()` / `latest()` on change.
   */
  role?: 'mirror' | 'line' | 'domain' | 'baseUrl' | 'route' | 'source' | 'site' | 'provider' | 'subSource';
  type?: 'text' | 'toggle' | 'radio' | 'secret'; options?: Record<string, string>;
  /** Optional group label per option key for large route/line pickers. */
  optionGroups?: Record<string, string>;
  secret?: boolean;
  defaultValue?: string | boolean;
}
/** Includes the same optional tags, update status and metadata as a list Item. */
export interface Detail extends Item { description: string; authors: string[] }
/** chapters({itemId, page}) returns at most 1,000 per page and 30,000 unique IDs in total (Orbis v1.0.2+; 10,000 on earlier hosts). */
export interface Chapter extends CatalogFields {
  /** Opaque and stable within its item, including across seasons and lines. */
  id: string; title: string;
  /** Optional video season / catalogue group label. */
  group?: string;
  live?: boolean;
  seasonId?: string; seasonTitle?: string; seasonNumber?: number; episodeNumber?: number;
  editionId?: string; lineId?: string; lineTitle?: string;
  airDate?: string; synopsis?: string; stillUrl?: string; tags?: string[];
  artist?: string;
  artistId?: string; album?: string; albumId?: string;
  isrc?: string;
  durationMs?: number; cover?: Resource; playable?: boolean; trial?: boolean;
  vip?: boolean; quality?: string;
  /** Optional total chapter/episode comment count. */
  commentCount?: number;
  /** Optional declared-origin HTTPS URL for external chapter comments fallback. */
  commentsWebUrl?: string;
}
export type ImageTransformType = 'horizontalReverse' | 'verticalReverse' | 'grid' | 'slices';
export type ImageTransformRemainder = 'even' | 'last' | 'first';
export interface ImageSliceRect {
  sx?: number; sy?: number; sw?: number; sh?: number;
  dx?: number; dy?: number; dw?: number; dh?: number;
  src?: number; dst?: number;
}
export interface ImageTransform {
  type: ImageTransformType;
  mode?: ImageTransformType;
  count?: number;
  cols?: number;
  rows?: number;
  order?: number[];
  direction?: 'vertical' | 'horizontal';
  slices?: ImageSliceRect[];
  remainder?: ImageTransformRemainder;
  seed?: string | number;
}
export type PluginImageTransform = ImageTransform;
export interface Resource {
  url: string;
  label?: string; language?: string; format?: string; mimeType?: string;
  /** Referer, User-Agent, Accept, Accept-Language or Origin. Account-enabled resolve streams also accept vault-bound Authorization. Unrestricted mode permits custom protocol headers. */
  headers?: Record<string, string>;
  /** Optional declarative manga/image tile unscrambling recipe. */
  imageTransform?: ImageTransform;
}
export type PluginResource = Resource;
export type NovelBlock =
  | {
      type: 'paragraph';
      text: string;
      /**
       * Optional stable opaque upstream paragraph ID (1–128 chars, no ASCII control chars).
       * When omitted, the host falls back to the deterministic 0-based plain-text paragraph index
       * ("0", "1", ...), skipping image blocks.
       */
      paraId?: string;
      /** Optional inline comment count for this paragraph to warm-fill badges without a separate commentSummary() call. */
      commentCount?: number;
    }
  | {type: 'image'; resource: Resource};
export interface NovelContent {
  kind: 'novel';
  /** Non-empty, in reading order. A pure illustration chapter needs no dummy paragraph. */
  blocks: NovelBlock[];
  /** Optional total chapter comment count to warm-fill the chapter comment entry. */
  chapterCommentCount?: number;
}
export interface EbookContent {
  kind: 'ebook';
  /** Whole-book archive or plain-text file downloaded and opened natively by the Orbis reader. */
  format: 'epub' | 'txt';
  resource: Resource;
  /** Optional suggested file basename (e.g. 'pg1342.epub'). */
  filename?: string;
}
export interface MangaPageResource extends Resource {
  /**
   * Optional stable opaque upstream page ID (1–128 chars, no ASCII control chars).
   * When omitted, the host falls back to the 0-based page index ("0", "1", ...).
   */
  pageId?: string;
  /** Optional inline comment count for this manga page. */
  commentCount?: number;
}
export interface MangaContent {
  kind: 'manga';
  pages: MangaPageResource[];
  /** Optional total chapter/episode comment count. */
  chapterCommentCount?: number;
}
export interface PluginLiveEmote {
  /** Stable emote ID or shortcode (e.g. '[wave]' or 'emote_01'). */
  id: string;
  /** Shortcode or label text inserted when selecting this emote. */
  text: string;
  label?: string;
  url: string;
  headers?: Record<string, string>;
  width?: number;
  height?: number;
}
export interface PluginLiveEmoteGroup {
  id: string;
  title: string;
  iconUrl?: string;
  emotes: PluginLiveEmote[];
}
export interface LiveDanmakuFrame {
  data: string;
  encoding?: 'utf8' | 'base64' | 'hex';
}
export type LiveDanmakuConfig =
  | {
      mode: 'poll';
      intervalMs?: number;
      cursor?: string;
      emotes?: PluginLiveEmoteGroup[] | PluginLiveEmote[];
    }
  | {
      mode: 'websocket';
      url: string;
      headers?: Resource['headers'];
      framing?: 'json' | 'length-prefixed-v1';
      initMessages?: LiveDanmakuFrame[];
      heartbeat?: LiveDanmakuFrame & {intervalMs?: number};
      usePluginParser?: boolean;
      emotes?: PluginLiveEmoteGroup[] | PluginLiveEmote[];
    };
export interface DanmakuComment {
  text: string;
  timeMs?: number;
  p?: string;
  mode?: number | string;
  color?: number | string;
  sender?: string;
  badge?: string;
  emoteUrl?: string;
  emoteText?: string;
  emoteWidth?: number;
  emoteHeight?: number;
}
export type LiveDanmakuComment = DanmakuComment;
export interface LiveDanmakuResult {
  comments: LiveDanmakuComment[];
  cursor?: string;
}
export interface VideoSourceProxy {
  /** Virtual path on the local loopback VideoGateway (e.g. '/stream.mp4' or '/index.m3u8'). */
  path?: string;
  /** Per-line opaque parameters forwarded to plugin.proxy(). */
  params?: Record<string, unknown>;
}
export type VideoSource = Omit<Resource, 'url'> & {
  /** Direct playback URL; may be omitted when proxy is declared. */
  url?: string;
  /** Route playback through the host's local loopback VideoGateway backed by plugin.proxy(). */
  proxy?: VideoSourceProxy;
  id: string; label: string;
  mimeType:
    | 'video/mp4'
    | 'video/x-flv'
    | 'video/x-matroska'
    | 'video/webm'
    | 'video/quicktime'
    | 'video/mp2t'
    | 'application/vnd.apple.mpegurl'
    | 'application/dash+xml';
  live?: boolean;
  liveDanmaku?: LiveDanmakuConfig;
  danmaku?: Resource[];
  audio?: Resource & {initRange?: string; indexRange?: string; codecs?: string};
  initRange?: string;
  indexRange?: string;
  codecs?: string;
  quality?: string;
  line?: string;
  height?: number;
  bandwidth?: number;
  trial?: boolean;
  /** Unix epoch milliseconds, null when unknown; not a cache lifetime guarantee. */
  expiresAt: number | null;
};
export interface PluginProxyRequest extends PluginInput {
  method: 'GET' | 'HEAD';
  path: string;
  subPath: string;
  range?: string;
  headers: Record<string, string>;
  query: Record<string, string>;
  params: Record<string, unknown>;
}
export interface PluginProxyUpstream {
  url: string;
  headers?: Record<string, string>;
}
export interface PluginProxyResponse {
  status?: number;
  contentType?: string;
  headers?: Record<string, string>;
  body?: string;
  bodyBase64?: string;
  bodyCacheKey?: string;
  offset?: number;
  length?: number;
  /** Lock bodyCacheKey against LRU eviction while streaming and automatically release after send or disconnect. */
  releaseAfterSend?: boolean;
  /** Delegate streaming directly to an upstream URL through VideoGateway. */
  upstream?: PluginProxyUpstream;
}
export interface VideoContent {
  kind: 'video';
  live?: boolean;
  liveDanmaku?: LiveDanmakuConfig;
  sources: VideoSource[];
  /** Return [] if the episode has no subtitles. */
  subtitles: (Resource & {
    label: string; language?: string;
    mimeType: 'text/vtt' | 'application/x-subrip' | 'text/srt' | 'text/x-ssa' | 'text/x-ass' | 'text/plain'
      | 'application/ttml+xml' | 'application/xml' | 'text/xml' | 'application/zip' | 'application/x-zip-compressed';
  })[];
  danmaku?: (Resource & {label?: string; mimeType?: 'application/xml' | 'text/xml' | 'application/json' | 'text/plain'})[];
}
export interface AudioContent {
  kind: 'audio';
  /** The source may explicitly identify a permitted preview segment. */
  notice?: string;
  /** Search hint when this catalogue cannot supply a complete track. */
  fallbackQuery?: string;
  /** Signals preview/catalogue-only playback, including when sources is empty. */
  previewOnly?: boolean;
  sources: (Resource & {
    id: string; label: string;
    mimeType:
      | 'audio/mpeg'
      | 'audio/mp3'
      | 'audio/mp4'
      | 'audio/aac'
      | 'audio/flac'
      | 'audio/x-flac'
      | 'audio/wav'
      | 'audio/x-wav'
      | 'audio/ogg'
      | 'audio/webm'
      | 'application/vnd.apple.mpegurl'
      /** Legacy SDK alias; use application/vnd.apple.mpegurl for App playback. */
      | 'application/x-mpegurl';
    trial?: boolean;
    /** Optional millisecond clip/trial window & lyric alignment offsets (Orbis v1.0.2+). */
    trialStartMs?: number;
    trialEndMs?: number;
    clipStartMs?: number;
    clipEndMs?: number;
    lyricOffsetMs?: number;
    expiresAt: number | null;
  })[];
}
export interface Lyrics {
  format: 'lrc' | 'yrc' | 'krc' | 'qrc' | 'vtt' | 'srt' | 'ttml'; text: string;
  translation?: string; romaji?: string; instrumental?: boolean;
  /** Untimed fallback when text has no valid synchronized lines. */
  plainText?: string;
}
/** Optional paragraph/page scope passed to reviews(), postReview(), likeReview() and carried on Review/Comment items. */
export interface ReaderCommentScope {
  /** Opaque upstream paragraph ID (1–128 chars, no ASCII control chars); falls back to 0-based text paragraph index string. */
  paraId?: string;
  /** Deterministic 0-based plain-text paragraph index (skipping image blocks). */
  paraIndex?: number;
  /** Opaque upstream manga page ID (1–128 chars, no ASCII control chars). */
  pageId?: string;
  /** 0-based manga page index. */
  pageIndex?: number;
}
export interface DiscussionFields extends ReaderCommentScope {
  spoiler?: boolean; liked?: boolean; likeCount?: number; sort?: string; createdAt?: string; chapterId?: string;
}
export interface CommentSummaryInput extends ChapterInput {}
/** Optional hot-comment preview returned alongside a chapter comment summary. */
export interface CommentTeaser {
  author?: string;
  content: string;
  likeCount?: number;
}
/** Lightweight per-chapter / per-paragraph / per-page comment counts returned by commentSummary(). */
export interface CommentSummary {
  /** Optional total comment count for the chapter/episode. */
  chapterCount?: number;
  /** Optional map from paraId (or 0-based text paragraph index string "0", "1", ...) to comment count (up to 5,000 entries); omit zero-count keys. */
  paragraphs?: Record<string, number>;
  /** Optional map from pageId (or 0-based page index string "0", "1", ...) to comment count (up to 2,048 entries); omit zero-count keys. */
  pages?: Record<string, number>;
  /** Optional hot-comment teaser preview for the chapter. */
  hotTeaser?: CommentTeaser;
}
export type PluginCommentSummary = CommentSummary;
export interface Comment extends DiscussionFields {
  id?: string; author?: string; content: string; likedCount?: number; timeLabel?: string;
  replyAuthor?: string; replyContent?: string;
}
/** A work review, chapter comment or reply. IDs are stable at the source. */
export interface Review extends DiscussionFields {
  id: string;
  /** Non-empty when this item has a readable reply thread via reviews({ ..., threadId }). */
  threadId?: string;
  /** Parent review ID when this entry is a nested reply. */
  parentId?: string;
  /** Display name of the author being replied to. */
  replyToAuthor?: string;
  /** Optional inline nested replies. */
  replies?: Review[];
  /** Optional author avatar URL. */
  avatar?: string;
  /** Optional quoted excerpt or original paragraph text. */
  quote?: string;
  /** Optional human-readable relative time label. */
  timeLabel?: string;
  title?: string; author: string; content: string; date?: string;
  replyCount?: number; rating?: number;
}
export type PluginReview = Review;
export interface ReviewPage extends Page<Review> {
  /** Optional total comment count for the active scope/thread. */
  totalCount?: number;
}
export interface ActionResult { ok?: boolean; message?: string }
export interface DanmakuAnime {
  animeId: string; animeTitle: string; season?: string;
  episodes: {episodeId: string; episodeTitle: string; episodeNumber?: number}[];
}
export interface DanmakuResult {
  format?: 'xml' | 'json'; content?: string;
  url?: string; headers?: Resource['headers'];
  comments?: (({timeMs: number} | {p: string}) & DanmakuComment)[];
}
export interface PluginInput {
  settings?: Record<string, string>;
  /** Local selection; baseUrl retains the declared base's path. */
  activeOrigin?: string; baseUrl?: string;
  /** Active upstream sub-source ID for multi-sub-source aggregate plugins. */
  subSourceId?: string;
}
export interface ChapterInput extends PluginInput { itemId: string; chapterId: string }
export interface AudioSettingsInput extends PluginInput {}
export interface ResolveInput extends ChapterInput, AudioSettingsInput {
  title?: string; artist?: string; durationMs?: number; preferredLevel?: string;
}
export interface RatingLookupInput extends PluginInput {
  title: string;
  originalTitle?: string;
  year?: string;
  season?: number;
  mediaType?: MediaType;
  mediaKind?: string;
  author?: string;
  externalIds?: Record<string, string>;
  maxReviews?: number;
}
export interface RatingLookupResult {
  provider?: string;
  providerWorkId?: string;
  url?: string;
  score?: number;
  /** Rating scale ceiling; defaults to 10. Supports 5, 10, 100 or any positive scale. */
  scale?: number;
  votes?: number;
  rank?: number;
  /** Optional 5-bucket or 10-bucket star distribution (counts or ratios). */
  distribution?: number[];
  summary?: string;
  tags?: string[];
  /** Optional reviews, including inline nested replies. */
  reviews?: Review[];
}
export interface Plugin {
  /** Optional with account: omit these methods to use the host's cookie/token form. */
  loginUi?(input?: PluginInput): Promise<LoginUi>;
  qrLoginStart?(input: QrLoginInput): Promise<QrLoginStart>;
  qrLoginPoll?(input: QrLoginPollInput): Promise<QrLoginPoll>;
  login?(values: PluginInput & {[field: string]: string | Record<string, string> | undefined}): Promise<({loggedIn: boolean} | {success: boolean} | {ok: boolean})
    & {session?: {cookie?: string; token?: string}}>;
  logout?(input?: PluginInput): Promise<ActionResult>;
  profile?(input?: PluginInput): Promise<AccountProfile>;
  account?(input?: PluginInput): Promise<AccountProfile>;
  accountProfile?(input?: PluginInput): Promise<SourceAccountProfile>;
  /** Required when manifest.features contains accountCollections. Lists remote writable/readable collections. */
  accountCollections?(input: PluginAccountCollectionsInput): Promise<PluginAccountCollectionsResult>;
  /** Optional write companion to accountCollections: add/remove items or create a new remote collection. */
  mutateCollection?(input: MutateCollectionInput): Promise<MutateCollectionResult>;
  /** Required when manifest.features contains accountSync or accountSync:<scope>. */
  syncAccountState?(input: PluginAccountSyncInput): Promise<PluginAccountSyncResult>;
  /** Required when manifest.features contains itemActions. Returns contextual actions for contextMenu/detail/player. */
  itemActions?(input: PluginItemActionsInput): Promise<PluginItemActionsResult>;
  /** Required when manifest.features contains itemActions. Executes a contextual action returned by itemActions(). */
  runItemAction?(input: RunItemActionInput): Promise<PluginItemActionResult>;
  /**
   * Search catalog entries. Supports multi-dimensional discovery `filter` values (including empty `query`
   * when browsing by filter) and scoped lookups via `field` (`'author' | 'tag' | 'title' | 'all'`),
   * `authorId` and `tagId`.
   */
  search(input: {
    query: string; page: number; filter?: FilterValues;
    field?: 'author' | 'tag' | 'title' | 'all'; authorId?: string; tagId?: string;
  } & AudioSettingsInput): Promise<Page<Item>>;
  /** Required when manifest.features contains browse. */
  latest?(input: {page: number} & AudioSettingsInput): Promise<Page<Item>>;
  /** Personal collection using the host session; AUTH_REQUIRED if signed out. */
  library?(input: {page: number} & AudioSettingsInput): Promise<Page<Item>>;
  /** bookshelf enables writes to the remote collection; independent of library (listing). */
  addToLibrary?(input: PluginInput & {itemId: string}): Promise<ActionResult>;
  removeFromLibrary?(input: PluginInput & {itemId: string}): Promise<ActionResult>;
  recommend?(input: PluginInput & {itemId: string}): Promise<ActionResult>;
  related?(input: PluginInput & {itemId: string; relation?: string; page: number}): Promise<Page<Item>>;
  /**
   * Optional lightweight comment count summary for a chapter (chapter total + non-zero paragraph/page counts).
   * Used with features: ['chapterReviews' | 'paragraphComments' | 'pageComments'].
   */
  commentSummary?(input: CommentSummaryInput): Promise<CommentSummary>;
  /**
   * Book reviews, chapter comments, paragraph comments (paraId/paraIndex), manga page comments (pageId/pageIndex),
   * and nested reply threads (threadId) share one unified reader.
   * When reviewSort is declared, book reviews pass `'newest' | 'popular'` while the in-reader comment drawer passes `'hot' | 'latest'`.
   */
  reviews?(input: PluginInput & ReaderCommentScope & {itemId: string; chapterId?: string; threadId?: string; sort?: string; page: number}): Promise<ReviewPage>;
  postReview?(input: PluginInput & ReaderCommentScope & {
    itemId: string; chapterId?: string; threadId?: string;
    parentId?: string; replyToId?: string; replyToAuthor?: string;
    title?: string; content: string; spoiler?: boolean;
  }): Promise<ActionResult>;
  likeReview?(input: PluginInput & ReaderCommentScope & {itemId: string; reviewId: string; chapterId?: string; threadId?: string; liked: boolean}): Promise<ActionResult>;
  checkIn?(input?: PluginInput): Promise<ActionResult>;
  filters?(input: PluginInput & {filter?: FilterValues}): Promise<{items: Record<string, FilterGroup>}>;
  settings?(input?: PluginInput): Promise<{items: Setting[]}>;
  /** Optional lightweight freshness check for a saved item. */
  checkUpdate?(input: PluginInput & {itemId: string; url: string}): Promise<{update?: string}>;
  detail(input: {itemId: string} & AudioSettingsInput): Promise<Detail>;
  chapters(input: {itemId: string; page: number} & AudioSettingsInput): Promise<Page<Chapter>>;
  read?(input: ChapterInput): Promise<NovelContent | EbookContent | MangaContent>;
  /** Optional dynamic manga/image transform hook invoked after image dimensions are known. */
  imageTransform?(input: PluginInput & {
    url: string; itemId?: string; chapterId?: string; pageIndex?: number; width?: number; height?: number;
  }): Promise<ImageTransform | null>;
  /** Optional image decode hook returning either decoded base64 bytes or a declarative ImageTransform recipe. */
  decodeImage?(input: PluginInput & {
    url: string; itemId?: string; chapterId?: string; pageIndex?: number;
    dataBase64?: string; mimeType?: string; width?: number; height?: number;
  }): Promise<{dataBase64?: string; mimeType?: string; imageTransform?: ImageTransform} | ImageTransform | null>;
  resolve?(input: ResolveInput): Promise<VideoContent | AudioContent>;
  resolveShareUrl?(input: ResolveInput & {url: string; shareUrl: string}): Promise<VideoContent>;
  /** Optional local loopback stream proxy handler invoked by VideoGateway (HEAD/Range passthrough, 30s timeout, cancel-on-seek). */
  proxy?(input: PluginProxyRequest, host: Host): Promise<PluginProxyResponse>;
  /** Required when manifest.features contains lyrics. */
  lyrics?(input: ChapterInput & AudioSettingsInput): Promise<Lyrics>;
  searchDanmaku?(input: {query: string; episode?: number} & AudioSettingsInput): Promise<{animes: DanmakuAnime[]}>;
  getDanmaku?(input: {episodeId: string; animeId?: string; title?: string; episode?: number} & AudioSettingsInput): Promise<DanmakuResult>;
  pollLiveDanmaku?(input: PluginInput & {itemId?: string; chapterId?: string; cursor?: string}): Promise<LiveDanmakuResult>;
  parseLiveDanmaku?(input: PluginInput & {frames: string[]}): Promise<{comments: LiveDanmakuComment[]}>;
  /** Send a live room danmaku message or emote. */
  sendDanmaku?(input: PluginInput & {
    itemId: string; chapterId?: string; text: string; color?: number | string; mode?: number | string; emoteId?: string;
  }): Promise<ActionResult>;
  /** Return live room emote groups / stickers for the danmaku composer. */
  liveEmotes?(input: PluginInput & {itemId: string; chapterId?: string}): Promise<{
    groups?: PluginLiveEmoteGroup[]; emotes?: PluginLiveEmote[]; items?: PluginLiveEmoteGroup[];
  }>;
  /** Optional chapter, audio or video comments. */
  comments?(input: PluginInput & {itemId?: string; chapterId: string; page?: number}): Promise<{items: Comment[]; nextPage?: number | null; hasMore?: boolean}>;
  /** Required when manifest.features contains ratings. Return null when no match is found. */
  lookupRating?(input: RatingLookupInput): Promise<RatingLookupResult | null>;
}
export type PluginFactory = (host: Host) => Plugin;
