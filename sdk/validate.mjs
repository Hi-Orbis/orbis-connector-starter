// Contract checks for trusted development fixtures, not a plugin sandbox.
const kinds = ['novel', 'manga', 'video', 'audio'];
export const FEATURE_METHODS = {
  browse: ['latest'], filters: ['filters'], account: [], library: ['library'],
  tags: [], authorSearch: [], tagSearch: [],
  bookshelf: ['addToLibrary'], recommend: ['recommend'],
  removeFromLibrary: ['removeFromLibrary'], related: ['related'], accountProfile: ['accountProfile'],
  accountCollections: ['accountCollections'],
  accountSync: ['syncAccountState'],
  'accountSync:favorite': ['syncAccountState'],
  'accountSync:progress': ['syncAccountState'],
  'accountSync:history': ['syncAccountState'],
  itemActions: ['itemActions', 'runItemAction'],
  likeReview: ['likeReview'], spoiler: [], reviewSort: ['reviews'],
  reviews: ['reviews'], chapterReviews: ['reviews'],
  paragraphComments: ['reviews'], pageComments: ['reviews'],
  postReview: ['postReview'],
  checkIn: ['checkIn'], lyrics: ['lyrics'], comments: ['comments'],
  danmaku: ['searchDanmaku', 'getDanmaku'],
  sendDanmaku: ['sendDanmaku'], liveEmotes: ['liveEmotes'],
  ratings: ['lookupRating'],
};
const featureMethods = FEATURE_METHODS;
const accountSyncSubFeature = /^accountSync:[a-z][a-zA-Z0-9_-]{0,27}$/;
const isKnownFeature = name => Object.hasOwn(featureMethods, name) || accountSyncSubFeature.test(name);
const methodsForFeature = name => Object.hasOwn(featureMethods, name) ? featureMethods[name] : ['syncAccountState'];
export const ACCOUNT_COLLECTION_KINDS = ['favorite', 'favorites', 'liked', 'playlist', 'watchlist', 'shelf', 'bookshelf', 'custom'];
export const ACCOUNT_SYNC_EVENTS = ['favorite', 'progress', 'history', 'bookshelf', 'watchLater'];
export const ITEM_ACTION_ICONS = [
  'heart', 'heartFilled', 'star', 'thumbsUp', 'bookmark', 'playlist',
  'folder', 'userPlus', 'share', 'sparkles', 'flag', 'clock',
  'check', 'trash', 'more',
];
const itemActionIconSet = new Set(ITEM_ACTION_ICONS);
const opaqueControlChars = /[\x00-\x1f\x7f]/;
const headerToken = /^[a-z0-9!#$%&'*+.^_`|~-]+$/i;
const forbiddenResourceHeaders = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);
const imageTransformTypes = ['horizontalReverse', 'verticalReverse', 'grid', 'slices'];
const imageTransformRemainders = ['even', 'last', 'first'];
const subdomains = /^https:\/\/\*\.([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/;
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function object(value, label) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), label);
}
function text(value, label, max = Infinity) {
  requireValue(typeof value === 'string' && value.trim().length > 0 && value.length <= max, label);
}
export function validateOpaqueAccountId(value, label = 'invalid opaque id', max = 128) {
  requireValue(
    typeof value === 'string' && value.trim().length > 0 && value.length <= max && !opaqueControlChars.test(value),
    label
  );
  return value;
}
export function isReservedAccountKey(key) {
  if (typeof key !== 'string') return true;
  const trimmed = key.trim();
  return !trimmed || opaqueControlChars.test(key) || trimmed.startsWith('@') || key.startsWith('__sub') || trimmed.startsWith('__sub');
}
function scopeKey(value, label) {
  validateOpaqueAccountId(value, label, 64);
  requireValue(!isReservedAccountKey(value), label + ' uses reserved prefix');
}
function optionalType(value, key, type) {
  requireValue(value[key] === undefined || typeof value[key] === type, key + ' must be ' + type);
}
function strings(value, label, maxItems = Infinity, maxChars = Infinity) {
  requireValue(Array.isArray(value) && value.length <= maxItems, label);
  value.forEach((entry) => text(entry, label, maxChars));
}
function https(value) {
  text(value, 'URL must be a string', 8192);
  const url = new URL(value);
  requireValue(/^https:\/\//i.test(value) && url.protocol === 'https:' && !url.username && !url.password, 'HTTPS required');
  return url;
}
function publicEndpoint(value) {
  const url = https(value);
  const labels = url.hostname.split('.');
  requireValue(/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?(?=[/?#]|$)/i.test(value) &&
    !/[\x00-\x20\x7f\\]/.test(value) && url.port !== '0' && url.hostname.length <= 253 &&
    labels.length > 1 && !/^(?:\d+|0x[0-9a-f]*)$/i.test(labels.at(-1)) &&
    !/\.(?:localhost|local|internal|lan|home\.arpa)$/i.test(url.hostname) &&
    labels.every(s => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s)), 'public HTTPS endpoint required');
}
/** Shared by package, fixture and market validators. No all-host wildcard. */
export function validateOrigin(origin) {
  text(origin, 'HTTPS origin required', 512);
  if (subdomains.test(origin)) return;
  const url = https(origin);
  requireValue(!url.hostname.includes('*') && url.origin === origin, 'exact HTTPS origin or https://*.example.com required');
}
export function originMatches(origins, value) {
  let url;
  try { url = https(value); } catch { return false; }
  if (/[:*]/.test(url.hostname) || /^\d+(?:\.\d+){3}$/.test(url.hostname)) return false;
  return origins.some(origin => {
    const match = subdomains.exec(origin);
    return match ? !url.port && url.hostname.endsWith('.' + match[1]) : url.origin === origin;
  });
}
// A WebView navigation must not rely on a URL parser correcting whitespace or backslashes.
export function browserUrlMatches(origins, value) {
  return typeof value === 'string' && !/[\x00-\x20\\]/.test(value) && originMatches(origins, value);
}
export function unrestrictedUrlMatches(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 8192) return false;
  if (/[\x00-\x20\x7f\\]/.test(value)) return false;
  if (!/^https?:\/\//i.test(value)) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  return (url.protocol === 'http:' || url.protocol === 'https:') &&
    Boolean(url.hostname) && !url.username && !url.password && url.port !== '0';
}
export function validateImageTransform(transform) {
  object(transform, 'imageTransform must be an object');
  const kind = transform.type ?? transform.mode;
  requireValue(imageTransformTypes.includes(kind), 'invalid imageTransform type');
  if (transform.type !== undefined && transform.mode !== undefined) {
    requireValue(transform.type === transform.mode, 'imageTransform type and mode must match');
  }
  if (transform.remainder !== undefined) {
    requireValue(imageTransformRemainders.includes(transform.remainder), 'invalid imageTransform remainder');
  }
  for (const key of ['count', 'cols', 'rows']) {
    if (transform[key] !== undefined) {
      requireValue(Number.isSafeInteger(transform[key]) && transform[key] >= 1 && transform[key] <= 1024, 'invalid imageTransform ' + key);
    }
  }
  if (transform.direction !== undefined) {
    requireValue(['vertical', 'horizontal'].includes(transform.direction), 'invalid imageTransform direction');
  }
  if (transform.order !== undefined) {
    requireValue(Array.isArray(transform.order) && transform.order.length > 0 && transform.order.length <= 4096, 'invalid imageTransform order');
    for (const idx of transform.order) {
      requireValue(Number.isSafeInteger(idx) && idx >= 0 && idx < transform.order.length, 'invalid imageTransform order index');
    }
    requireValue(new Set(transform.order).size === transform.order.length, 'duplicate imageTransform order index');
  }
  if (transform.slices !== undefined) {
    requireValue(Array.isArray(transform.slices) && transform.slices.length > 0 && transform.slices.length <= 4096, 'invalid imageTransform slices');
    for (const slice of transform.slices) {
      object(slice, 'imageTransform slice must be an object');
      for (const k of ['sx', 'sy', 'sw', 'sh', 'dx', 'dy', 'dw', 'dh']) {
        if (slice[k] !== undefined) requireValue(Number.isFinite(slice[k]) && slice[k] >= 0, 'invalid imageTransform slice ' + k);
      }
      for (const k of ['src', 'dst']) {
        if (slice[k] !== undefined) requireValue(Number.isSafeInteger(slice[k]) && slice[k] >= 0, 'invalid imageTransform slice ' + k);
      }
    }
  }
  if (kind === 'grid') {
    requireValue(transform.cols !== undefined && transform.rows !== undefined, 'grid imageTransform requires cols and rows');
  }
  if (kind === 'slices') {
    requireValue(transform.slices !== undefined || transform.order !== undefined || transform.count !== undefined,
      'slices imageTransform requires slices, order or count');
  }
  if (transform.seed !== undefined) {
    requireValue(typeof transform.seed === 'string' || Number.isFinite(transform.seed), 'invalid imageTransform seed');
  }
  return transform;
}
export function validateManifest(manifest, {unrestricted = false} = {}) {
  object(manifest, 'manifest required');
  text(manifest.id, 'id required', 160);
  requireValue(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){2,}$/.test(manifest.id), 'reverse-domain id required');
  for (const key of ['name', 'author', 'license']) text(manifest[key], key + ' required', key === 'name' ? 100 : 200);
  requireValue(typeof manifest.version === 'string' && manifest.version.length <= 40 && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version), 'version must be x.y.z');
  requireValue(manifest.apiVersion === '0.1', 'unsupported apiVersion');
  requireValue(manifest.entry === 'index.js', 'entry must be index.js');
  requireValue(kinds.includes(manifest.mediaType), 'unsupported mediaType');
  strings(manifest.languages, 'languages required', 30, 35);
  requireValue(manifest.languages.length > 0, 'language required');
  if (manifest.features !== undefined) {
    strings(manifest.features, 'invalid features', 64, 40);
    for (const name of manifest.features) requireValue(isKnownFeature(name), 'unknown feature: ' + name);
  }
  if (manifest.description !== undefined) requireValue(typeof manifest.description === 'string', 'description must be text');
  if (manifest.replacesMiruPackages !== undefined) strings(manifest.replacesMiruPackages, 'invalid Miru package IDs', 10000, 70);
  object(manifest.permissions, 'permissions required');
  requireValue(Object.keys(manifest.permissions).every(k => k === 'network'), 'unsupported permission');
  const origins = manifest.permissions?.network?.origins;
  strings(origins, 'network origins required', 256, 512);
  requireValue(new Set(origins).size === origins.length, 'unique origins required');
  if (unrestricted) {
    for (const origin of origins) {
      if (!subdomains.test(origin)) {
        requireValue(unrestrictedUrlMatches(origin) && new URL(origin).origin === origin, 'valid http(s) origin required');
      }
    }
  } else {
    requireValue(origins.length > 0, 'unique origins required');
    origins.forEach(validateOrigin);
  }
  if (manifest.baseUrl !== undefined) {
    if (unrestricted) requireValue(unrestrictedUrlMatches(manifest.baseUrl), 'valid http(s) baseUrl required');
    else publicEndpoint(manifest.baseUrl);
  }
  if (manifest.mirrors !== undefined) {
    requireValue(Array.isArray(manifest.mirrors) && manifest.mirrors.length <= 256, 'invalid mirrors');
    for (const mirror of manifest.mirrors) {
      const url = typeof mirror === 'string' ? mirror : mirror?.url;
      if (unrestricted) {
        requireValue(unrestrictedUrlMatches(url), 'valid http(s) mirror URL required');
      } else {
        publicEndpoint(url);
        requireValue(originMatches(origins, url), 'undeclared mirror origin');
      }
      if (mirror.label !== undefined) text(mirror.label, 'invalid mirror label', 120);
    }
  }
  if (manifest.subSources !== undefined) {
    validateSubSources(manifest.subSources, manifest, {unrestricted});
  }
  if (manifest.defaultSubSource !== undefined) validateOpaqueAccountId(manifest.defaultSubSource, 'invalid defaultSubSource', 128);
  if (manifest.subSourceKey !== undefined) scopeKey(manifest.subSourceKey, 'invalid subSourceKey');
  if (manifest.subSourceSettingKey !== undefined) scopeKey(manifest.subSourceSettingKey, 'invalid subSourceSettingKey');
  optionalType(manifest, 'perSite', 'boolean');
  return manifest;
}
/** For trusted fixtures: check the actual factory result against a validated manifest, without calling any actions. */
export function validateMethods(plugin, manifest) {
  object(plugin, 'plugin required');
  const features = manifest.features ?? [];
  const content = ['audio', 'video'].includes(manifest.mediaType) ? 'resolve' : 'read';
  const featureRequired = features.flatMap(name => methodsForFeature(name));
  const required = features.includes('ratings')
    ? featureRequired
    : ['search', 'detail', 'chapters', content, ...featureRequired];
  for (const method of new Set(required)) requireValue(typeof plugin[method] === 'function', 'Missing method: ' + method);
  for (const name of [
    'search', 'detail', 'chapters', 'read', 'resolve', 'settings', 'lookupRating', 'proxy',
    'removeFromLibrary', 'qrLoginStart', 'qrLoginPoll', 'resolveShareUrl',
    'pollLiveDanmaku', 'parseLiveDanmaku', 'sendDanmaku', 'liveEmotes',
    'imageTransform', 'decodeImage', 'checkUpdate', 'logout', 'commentSummary',
    'syncAccountState', 'accountCollections', 'mutateCollection', 'itemActions', 'runItemAction',
  ]) {
    optionalType(plugin, name, 'function');
  }
  return plugin;
}
export function validateResource(resource, manifest, {stream = false, unrestricted = false, allowMissingUrl = false} = {}) {
  object(resource, 'resource required');
  const origins = manifest?.permissions?.network?.origins ?? [];
  if (!allowMissingUrl || resource.url !== undefined) {
    if (unrestricted) {
      requireValue(unrestrictedUrlMatches(resource.url), 'valid http(s) resource URL required');
    } else {
      requireValue(originMatches(origins, resource.url), 'undeclared resource origin');
    }
  }
  for (const [key, max] of [['language', 64], ['format', 64], ['label', 512], ['mimeType', 128]]) {
    if (resource[key] !== undefined) requireValue(typeof resource[key] === 'string' && resource[key].length <= max, 'invalid ' + key);
  }
  if (resource.headers !== undefined) {
    object(resource.headers, 'headers must be an object');
    for (const [key, value] of Object.entries(resource.headers)) {
      const name = key.toLowerCase();
      if (unrestricted) {
        requireValue(headerToken.test(key) && !forbiddenResourceHeaders.has(name) && !name.startsWith('proxy-'), 'unsupported resource header');
        text(value, 'header must be text', 8192);
        requireValue(!/[\r\n\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), 'invalid header');
        if (name === 'referer' || name === 'origin') {
          requireValue(unrestrictedUrlMatches(value), 'invalid ' + name + ' URL');
        }
      } else {
        requireValue(['referer', 'user-agent', 'accept', 'accept-language', 'origin'].includes(name) ||
          (stream && name === 'authorization' && manifest.features?.includes('account')), 'unsupported resource header');
        text(value, 'header must be text', 4096);
        requireValue(!/[\r\n]/.test(value), 'invalid header');
        if (name === 'referer' || name === 'origin') {
          requireValue(originMatches(origins, value), 'undeclared ' + name + ' origin');
        }
      }
    }
  }
  if (resource.imageTransform !== undefined) validateImageTransform(resource.imageTransform);
}
const times = ['introStartMs', 'introEndMs', 'creditsStartMs', 'creditsEndMs'];
const chapterKeys = ['seasonId', 'seasonTitle', 'editionId', 'lineId', 'lineTitle', 'airDate', 'synopsis',
  'stillUrl', 'seasonNumber', 'episodeNumber', 'durationMs'];
function catalogFields(row, manifest, isChapter = false, opts = {}) {
  let chars = 65536, nodes = 2048;
  function walk(value, depth = 0) {
    requireValue(--nodes >= 0 && depth <= 6, 'metadata size or depth exceeded');
    if (typeof value === 'string') {
      requireValue(value.length <= 16384 && (chars -= value.length) >= 0, 'metadata text too long');
      return;
    }
    if (value === null || typeof value === 'boolean' || Number.isFinite(value)) return;
    requireValue(typeof value === 'object' && Object.keys(value).length <= 128, 'invalid metadata value');
    for (const [key, child] of Object.entries(value)) {
      if (!Array.isArray(value)) {
        text(key, 'invalid metadata key', 128);
        requireValue((chars -= key.length) >= 0, 'metadata text too long');
      }
      walk(child, depth + 1);
      if (['trailer', 'trailerUrl', 'stillUrl'].includes(key)) {
        const resource = typeof child === 'string' ? {url: child} : child;
        validateResource(resource, manifest, opts);
        if (!opts.unrestricted) publicEndpoint(resource.url);
      }
      if (key === 'subtitles') {
        requireValue(Array.isArray(child), 'invalid subtitles');
        child.forEach(track => validateResource(track, manifest, opts));
      }
    }
  }
  const keys = ['subSourceId', 'credits', 'cast', 'crew', 'rating', 'ratingInfo', 'reviews', 'embeddedReviews',
    'externalIds', 'trailer', 'trailerUrl', 'wordCount', 'subtitles', 'markers', ...times,
    ...(isChapter ? chapterKeys : [])];
  if (row.metadata !== undefined) {
    object(row.metadata, 'metadata must be an object');
    walk(row.metadata);
  }
  walk(Object.fromEntries(keys.filter(k => row[k] !== undefined).map(k => [k, row[k]])));
  const fields = {...row.metadata, ...row};
  if (fields.subSourceId !== undefined) {
    validateOpaqueAccountId(fields.subSourceId, 'invalid subSourceId (1..128 chars, no control chars)', 128);
  }
  for (const key of ['wordCount', ...times, ...(isChapter ? ['seasonNumber', 'durationMs'] : [])]) {
    const n = fields[key] ?? fields.markers?.[key];
    if (n !== undefined) requireValue(Number.isSafeInteger(n) && n >= 0, 'invalid ' + key);
  }
  if (isChapter) {
    for (const key of ['seasonId', 'seasonTitle', 'editionId', 'lineId', 'lineTitle', 'airDate', 'synopsis']) {
      if (fields[key] !== undefined) text(fields[key], 'invalid ' + key, key === 'synopsis' ? 16384 : 1024);
    }
    if (fields.episodeNumber !== undefined) requireValue(Number.isFinite(fields.episodeNumber) && fields.episodeNumber >= 0, 'invalid episodeNumber');
  }
  for (const rating of [fields.rating, fields.ratingInfo]) {
    if (rating === undefined || Number.isFinite(rating)) continue;
    object(rating, 'invalid rating');
    requireValue(Number.isFinite(rating.value), 'invalid rating value');
    if (rating.scale !== undefined) requireValue(Number.isFinite(rating.scale) && rating.scale > 0, 'invalid rating scale');
    for (const key of ['voteCount', 'rank']) {
      if (rating[key] !== undefined) requireValue(Number.isSafeInteger(rating[key]) && rating[key] >= 0, 'invalid ' + key);
    }
    if (rating.distribution !== undefined) requireValue(rating.distribution && typeof rating.distribution === 'object' &&
      Object.values(rating.distribution).every(n => Number.isFinite(n) && n >= 0), 'invalid distribution');
  }
  if (fields.credits !== undefined && !Array.isArray(fields.credits)) object(fields.credits, 'invalid credits');
  for (const rows of [fields.cast, fields.crew, fields.credits?.cast, fields.credits?.crew,
    Array.isArray(fields.credits) ? fields.credits : undefined]) {
    if (rows === undefined) continue;
    requireValue(Array.isArray(rows), 'invalid credits list');
    for (const entry of rows) text(typeof entry === 'string' ? entry : entry?.name, 'invalid credit name');
  }
  if (fields.externalIds !== undefined) object(fields.externalIds, 'invalid externalIds');
}
function item(value, manifest, opts = {}) {
  object(value, 'item required');
  text(value.id, 'item id required', 2048); text(value.title, 'item title required', 1024);
  validateResource({url: value.url}, manifest, opts);
  if (value.cover !== undefined) validateResource(value.cover, manifest, opts);
  if (value.authors !== undefined) strings(value.authors, 'authors must be an array', 100, 1024);
  if (value.authorId !== undefined) text(value.authorId, 'invalid authorId', 1024);
  if (value.description !== undefined) requireValue(typeof value.description === 'string' && value.description.length <= 65536, 'description must be text');
  if (value.tags !== undefined) strings(value.tags, 'invalid tags', 16, 64);
  if (value.tagIds !== undefined) {
    object(value.tagIds, 'tagIds must be an object');
    const entries = Object.entries(value.tagIds);
    requireValue(entries.length <= 16, 'tagIds must have at most 16 entries');
    for (const [label, id] of entries) {
      text(label, 'invalid tagIds label', 64);
      text(id, 'invalid tagIds value', 512);
    }
  }
  if (value.isComplete !== undefined) requireValue(typeof value.isComplete === 'boolean', 'isComplete must be boolean');
  for (const key of ['lastUpdate', 'update']) {
    if (value[key] !== undefined) requireValue(typeof value[key] === 'string', key + ' must be text');
  }
  for (const key of ['sourceName', 'subSource', 'siteName', 'latestChapter']) {
    if (value[key] !== undefined) text(value[key], key + ' must be text', 512);
  }
  if (value.chapterCount !== undefined) {
    requireValue(Number.isSafeInteger(value.chapterCount) && value.chapterCount >= 0, 'invalid chapterCount');
  }
  catalogFields(value, manifest, false, opts);
  if (manifest.mediaType === 'audio') {
    if (value.artist !== undefined) text(value.artist, 'artist must be text');
  }
}
function chapter(value, manifest, opts = {}) {
  object(value, 'chapter required');
  catalogFields(value, manifest, true, opts);
  text(value.id, 'chapter id required', 2048); text(value.title, 'chapter title required', 1024);
  if (value.cover !== undefined) validateResource(value.cover, manifest, opts);
  if (value.isrc !== undefined) text(value.isrc, 'isrc must be text', 64);
  optionalType(value, 'live', 'boolean');
  if (value.group !== undefined) {
    text(value.group, 'chapter group must be text');
    requireValue(value.group.length <= 1024, 'chapter group too long');
  }
  if (value.commentCount !== undefined) {
    requireValue(Number.isSafeInteger(value.commentCount) && value.commentCount >= 0, 'invalid chapter commentCount');
  }
  if (value.commentsWebUrl !== undefined) {
    validateResource({url: value.commentsWebUrl}, manifest, opts);
  }
}
function uniqueIds(items) {
  requireValue(new Set(items.map((entry) => entry.id)).size === items.length, 'duplicate id');
}
function discussion(value) {
  for (const key of ['liked', 'spoiler']) optionalType(value, key, 'boolean');
  for (const key of ['createdAt', 'sort', 'chapterId']) {
    if (value[key] !== undefined) text(value[key], 'invalid ' + key, key === 'chapterId' ? 2048 : 1024);
  }
  if (value.likeCount !== undefined) requireValue(Number.isSafeInteger(value.likeCount) && value.likeCount >= 0, 'invalid likeCount');
  if (value.paraId !== undefined) validateOpaqueAccountId(value.paraId, 'invalid paraId (1..128 chars, no control chars)', 128);
  if (value.pageId !== undefined) validateOpaqueAccountId(value.pageId, 'invalid pageId (1..128 chars, no control chars)', 128);
  for (const key of ['paraIndex', 'pageIndex']) {
    if (value[key] !== undefined) requireValue(Number.isSafeInteger(value[key]) && value[key] >= 0, 'invalid ' + key);
  }
}
function validateCommentCountMap(raw, label, maxEntries) {
  object(raw, label + ' must be an object');
  const entries = Object.entries(raw);
  requireValue(entries.length <= maxEntries, label + ' exceeds ' + maxEntries + ' entries');
  for (const [key, count] of entries) {
    validateOpaqueAccountId(key, 'invalid ' + label + ' key (1..128 chars, no control chars)', 128);
    requireValue(Number.isSafeInteger(count) && count >= 0, 'invalid ' + label + ' count for ' + key);
  }
}
export function validateCommentSummary(value) {
  object(value, 'commentSummary result must be an object');
  if (value.chapterCount !== undefined) {
    requireValue(Number.isSafeInteger(value.chapterCount) && value.chapterCount >= 0, 'invalid commentSummary chapterCount');
  }
  if (value.paragraphs !== undefined) validateCommentCountMap(value.paragraphs, 'commentSummary paragraphs', 5000);
  if (value.pages !== undefined) validateCommentCountMap(value.pages, 'commentSummary pages', 2048);
  if (value.hotTeaser !== undefined && value.hotTeaser !== null) {
    object(value.hotTeaser, 'commentSummary hotTeaser must be an object');
    text(value.hotTeaser.content, 'commentSummary hotTeaser content required (max 2048)', 2048);
    if (value.hotTeaser.author !== undefined) text(value.hotTeaser.author, 'commentSummary hotTeaser author must be text (max 200)', 200);
    if (value.hotTeaser.likeCount !== undefined) {
      requireValue(Number.isSafeInteger(value.hotTeaser.likeCount) && value.hotTeaser.likeCount >= 0, 'invalid commentSummary hotTeaser likeCount');
    }
  }
  return value;
}
function review(value, _manifest, _opts, depth = 0) {
  object(value, 'review required');
  discussion(value);
  text(value.id, 'review id required (max 2048)', 2048);
  if (value.threadId !== undefined) text(value.threadId, 'review threadId must be non-empty text (max 2048)', 2048);
  if (value.parentId !== undefined) text(value.parentId, 'review parentId must be non-empty text (max 2048)', 2048);
  if (value.replyToAuthor !== undefined) text(value.replyToAuthor, 'review replyToAuthor must be text (max 512)', 512);
  if (value.avatar !== undefined) requireValue(typeof value.avatar === 'string' && value.avatar.length <= 2048, 'avatar must be text up to 2048 chars');
  text(value.author, 'review author required (max 512)', 512);
  text(value.content, 'review content required (max 65536)', 65536);
  for (const key of ['title', 'date', 'timeLabel', 'quote']) {
    if (value[key] !== undefined) requireValue(typeof value[key] === 'string' && value[key].length <= 1024, key + ' must be text up to 1024 chars');
  }
  for (const key of ['replyCount', 'likeCount']) {
    if (value[key] !== undefined) requireValue(Number.isSafeInteger(value[key]) && value[key] >= 0, key + ' must be a non-negative integer');
  }
  if (value.rating !== undefined) requireValue(Number.isFinite(value.rating), 'rating must be a finite number');
  if (value.replies !== undefined) {
    requireValue(depth < 4, 'review replies nesting depth exceeded');
    requireValue(Array.isArray(value.replies) && value.replies.length <= 200, 'review replies must be an array of at most 200 entries');
    value.replies.forEach(child => review(child, _manifest, _opts, depth + 1));
    uniqueIds(value.replies);
  }
}
function validateLoginFields(fields, manifest, opts = {}) {
  const urlAllowed = url => opts.unrestricted
    ? unrestrictedUrlMatches(url)
    : browserUrlMatches(manifest.permissions.network.origins, url);
  requireValue(Array.isArray(fields), 'fields must be an array');
  const keys = new Set();
  for (const field of fields) {
    object(field, 'login field required');
    text(field.key, 'field key required');
    text(field.label, 'field label required');
    const subTag = field.subSourceId ?? field.subSource ?? field.site ?? field.source ?? field.provider;
    if (subTag !== undefined) validateOpaqueAccountId(subTag, 'invalid login field subSource tag', 128);
    const dedupKey = subTag !== undefined ? `${subTag}:${field.key}` : field.key;
    requireValue(!keys.has(dedupKey), 'duplicate field key: ' + field.key);
    keys.add(dedupKey);
    if (field.type !== undefined) requireValue(['text', 'password', 'captcha', 'radio', 'select'].includes(field.type), 'invalid field type');
    if (field.imageUrl !== undefined) validateResource({url: field.imageUrl}, manifest, opts);
    if (field.origin !== undefined) requireValue(urlAllowed(field.origin), 'field origin must match a declared HTTPS origin');
    if (field.webLoginUrl !== undefined) requireValue(urlAllowed(field.webLoginUrl), 'field webLoginUrl must match a declared HTTPS origin');
    if (field.options !== undefined) {
      requireValue(Array.isArray(field.options) || (field.options && typeof field.options === 'object'), 'field options must be an array or object');
    }
    optionalType(field, 'secret', 'boolean');
  }
}
function validateSubSources(raw, manifest, opts = {}) {
  const urlAllowed = url => opts.unrestricted
    ? unrestrictedUrlMatches(url)
    : browserUrlMatches(manifest.permissions.network.origins, url);
  const isArray = Array.isArray(raw);
  requireValue(isArray || (raw && typeof raw === 'object'), 'subSources must be an array or object');
  const entries = isArray ? raw.map(item => [null, item]) : Object.entries(raw);
  requireValue(entries.length <= 256, 'subSources exceeds 256 entries');
  const seen = new Set();
  for (const [mapKey, entry] of entries) {
    if (typeof entry === 'string') {
      const id = mapKey ?? entry;
      validateOpaqueAccountId(id, 'subSource id required (1..128 chars, no control chars)', 128);
      text(entry, 'subSource label must be text', 128);
      requireValue(!seen.has(id), 'duplicate subSource id: ' + id);
      seen.add(id);
      continue;
    }
    object(entry, 'subSource entry must be a string or object');
    const id = entry.id ?? entry.site ?? entry.source ?? entry.provider ?? entry.subSource ?? entry.subSourceId ?? entry.key ?? mapKey;
    validateOpaqueAccountId(id, 'subSource id required (1..128 chars, no control chars)', 128);
    requireValue(!seen.has(id), 'duplicate subSource id: ' + id);
    seen.add(id);
    for (const k of ['label', 'name', 'title', 'group']) {
      if (entry[k] !== undefined) text(entry[k], 'invalid subSource ' + k, 128);
    }
    if (entry.scopeKey !== undefined) scopeKey(entry.scopeKey, 'invalid subSource scopeKey');
    for (const k of ['origin', 'webLoginUrl']) {
      if (entry[k] !== undefined) requireValue(urlAllowed(entry[k]), 'subSource ' + k + ' must match a declared HTTPS origin');
    }
    if (entry.fields !== undefined) validateLoginFields(entry.fields, manifest, opts);
  }
}
function loginUi(value, manifest, opts = {}) {
  const urlAllowed = url => opts.unrestricted
    ? unrestrictedUrlMatches(url)
    : browserUrlMatches(manifest.permissions.network.origins, url);
  for (const key of ['webLoginUrl', 'webLoginDesktopUrl', 'registerUrl', 'origin']) {
    if (value[key] !== undefined) requireValue(urlAllowed(value[key]), key + ' must match a declared HTTPS origin');
  }
  optionalType(value, 'tips', 'string');
  optionalType(value, 'captureWebCookies', 'boolean');
  optionalType(value, 'qrLogin', 'boolean');
  optionalType(value, 'requireAnyCookie', 'boolean');
  optionalType(value, 'perSite', 'boolean');
  optionalType(value, 'perSiteAccount', 'boolean');
  for (const key of ['scopeKey', 'subSourceKey', 'siteKey', 'sourceKey', 'providerKey', 'subSourceSettingKey']) {
    if (value[key] !== undefined) scopeKey(value[key], 'invalid ' + key);
  }
  for (const key of ['defaultSubSource', 'defaultSite', 'defaultSource']) {
    if (value[key] !== undefined) validateOpaqueAccountId(value[key], 'invalid ' + key, 128);
  }
  for (const key of ['subSources', 'accounts', 'sites', 'providers', 'sources']) {
    if (value[key] !== undefined) validateSubSources(value[key], manifest, opts);
  }
  for (const key of ['webUserAgent', 'webDesktopUserAgent']) {
    if (value[key] === undefined) continue;
    text(value[key], key + ' must be text', 1024);
    requireValue(!/[\r\n]/.test(value[key]), 'invalid ' + key);
  }
  if (value.requiredCookies !== undefined) {
    strings(value.requiredCookies, 'requiredCookies must be a list of cookie names', 32, 128);
    requireValue(value.requiredCookies.every(key => /^[a-zA-Z0-9!#$%&'*+.^_`|~-]+$/.test(key)), 'invalid required cookie name');
  }
  if (value.cookieProbeUrls !== undefined) {
    strings(value.cookieProbeUrls, 'cookieProbeUrls must be a list of HTTPS URLs', 16, 8192);
    requireValue(value.cookieProbeUrls.every(url => urlAllowed(url)),
      'cookieProbeUrls must match declared HTTPS origins');
  }
  if (value.fields === undefined) return;
  validateLoginFields(value.fields, manifest, opts);
}
function qrContext(value) {
  if (value === undefined) return;
  object(value, 'context must be an object');
  requireValue(new TextEncoder().encode(JSON.stringify(value)).length <= 16 * 1024, 'QR context exceeds 16 KiB');
}
function qrStart(value, manifest, opts = {}) {
  qrContext(value.context);
  for (const key of ['qrText', 'qrUrl']) if (value[key] !== undefined) text(value[key], key, 4096);
  if (value.imageBase64 !== undefined) {
    text(value.imageBase64, 'imageBase64 required');
    const encoded = value.imageBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    requireValue(encoded.length > 0 && encoded.length <= 4 * Math.ceil(512 * 1024 / 3) &&
      /^[a-z0-9+/]+={0,2}$/i.test(encoded) && atob(encoded).length <= 512 * 1024, 'invalid QR image');
  }
  if (value.imageUrl !== undefined) validateResource({url: value.imageUrl}, manifest, opts);
  requireValue(value.qrText || value.qrUrl || value.imageUrl || value.imageBase64, 'QR content required');
  if (value.expiresIn !== undefined) requireValue(Number.isFinite(value.expiresIn), 'invalid expiresIn');
  if (value.launchUrl !== undefined) {
    text(value.launchUrl, 'invalid launchUrl', 8192);
    requireValue(!/[\s\x00-\x1f\x7f-\x9f\\]/u.test(value.launchUrl) &&
      /^[a-z][a-z0-9+.-]*:/i.test(value.launchUrl) && !/^(?:javascript|data|file|intent):/i.test(value.launchUrl), 'invalid launchUrl');
  }
  optionalType(value, 'qrId', 'string');
  optionalType(value, 'message', 'string');
}
function isDefenseCookie(name) {
  const key = String(name).trim().toLowerCase();
  return key.startsWith('cf_') || key.startsWith('__cf') || key === '_cfuvid';
}
function headerValue(raw) {
  requireValue(typeof raw === 'string' && !/[\r\n]/.test(raw), 'invalid header value');
}
function cookieString(raw) {
  requireValue(typeof raw === 'string' && !/[\r\n]/.test(raw), 'invalid cookie value');
  for (const part of raw.split(';')) {
    const name = part.split('=')[0];
    requireValue(!isDefenseCookie(name), 'browser defense cookie not allowed');
  }
}
function cookieMap(raw) {
  object(raw, 'key/value map required');
  for (const [key, v] of Object.entries(raw)) {
    requireValue(/^[a-z0-9!#$%&'*+.^_`|~-]+$/i.test(key), 'invalid cookie name');
    requireValue(!isDefenseCookie(key), 'browser defense cookie not allowed');
    headerValue(v);
  }
}
function qrPoll(value, manifest, opts = {}) {
  qrContext(value.context);
  requireValue(['pending', 'scanned', 'confirmed', 'expired', 'error'].includes(value.status), 'invalid QR status');
  optionalType(value, 'message', 'string');
  const scoped = raw => requireValue(
    opts.unrestricted ? unrestrictedUrlMatches(raw) : originMatches(manifest.permissions.network.origins, raw),
    'undeclared login origin'
  );
  const reservedHeaders = ['host', 'connection', 'content-length', 'transfer-encoding', 'range', 'accept-encoding'];
  const headerMap = raw => {
    object(raw, 'key/value map required');
    for (const [key, v] of Object.entries(raw)) {
      const name = key.toLowerCase();
      requireValue(/^[a-z0-9!#$%&'*+.^_`|~-]+$/i.test(key), 'invalid header name');
      requireValue(!reservedHeaders.includes(name) && !name.startsWith('proxy-'), 'reserved header not allowed: ' + key);
      requireValue(typeof v === 'string' && !/[\x00-\x1f\x7f]/.test(v), 'invalid header value');
    }
  };
  if (value.origin !== undefined) scoped(value.origin);
  for (const key of ['token', 'authorization']) if (value[key] !== undefined) headerValue(value[key]);
  if (value.cookie !== undefined) cookieString(value.cookie);
  if (value.cookies !== undefined) cookieMap(value.cookies);
  if (value.headers !== undefined) headerMap(value.headers);
  if (value.cookiesByOrigin !== undefined) {
    object(value.cookiesByOrigin, 'cookiesByOrigin must be an object');
    for (const [origin, cookies] of Object.entries(value.cookiesByOrigin)) {
      scoped(origin);
      if (typeof cookies === 'string') cookieString(cookies);
      else cookieMap(cookies);
    }
  }
  if (value.user !== undefined && typeof value.user !== 'string') {
    object(value.user, 'invalid QR user');
    for (const key of ['nickname', 'name', 'username']) optionalType(value.user, key, 'string');
  }
}
function validateLiveEmote(emote, manifest, opts = {}) {
  object(emote, 'live emote must be an object');
  text(emote.id, 'live emote id required', 256);
  text(emote.text, 'live emote text required', 128);
  if (emote.label !== undefined) text(emote.label, 'invalid live emote label', 128);
  validateResource({url: emote.url, ...(emote.headers !== undefined ? {headers: emote.headers} : {})}, manifest, opts);
  for (const dim of ['width', 'height']) {
    if (emote[dim] !== undefined) requireValue(Number.isFinite(emote[dim]) && emote[dim] > 0 && emote[dim] <= 1024, 'invalid live emote ' + dim);
  }
}
function validateLiveEmoteGroup(group, manifest, opts = {}) {
  object(group, 'live emote group must be an object');
  text(group.id, 'live emote group id required', 256);
  text(group.title, 'live emote group title required', 128);
  if (group.iconUrl !== undefined) validateResource({url: group.iconUrl}, manifest, opts);
  requireValue(Array.isArray(group.emotes) && group.emotes.length <= 512, 'live emote group emotes must be an array');
  group.emotes.forEach(e => validateLiveEmote(e, manifest, opts));
  uniqueIds(group.emotes);
}
function validateLiveEmotesList(list, manifest, opts = {}) {
  requireValue(Array.isArray(list) && list.length <= 512, 'live emotes must be an array');
  for (const entry of list) {
    object(entry, 'live emote entry must be an object');
    if (Array.isArray(entry.emotes)) validateLiveEmoteGroup(entry, manifest, opts);
    else validateLiveEmote(entry, manifest, opts);
  }
}
function liveDanmakuFrame(frame) {
  object(frame, 'liveDanmaku frame must be an object');
  requireValue(typeof frame.data === 'string' && frame.data.length <= 65536, 'invalid liveDanmaku frame data');
  const encoding = frame.encoding ?? 'utf8';
  requireValue(['utf8', 'base64', 'hex'].includes(encoding), 'invalid liveDanmaku frame encoding');
  if (encoding === 'hex') {
    requireValue(frame.data.length % 2 === 0 && !/[^0-9a-f]/i.test(frame.data), 'invalid hex liveDanmaku frame');
  } else if (encoding === 'base64') {
    requireValue(/^[a-z0-9+/]*={0,2}$/i.test(frame.data) && frame.data.length % 4 === 0, 'invalid base64 liveDanmaku frame');
    atob(frame.data);
  }
}
function liveDanmakuConfig(config, manifest, opts = {}) {
  object(config, 'liveDanmaku must be an object');
  requireValue(['poll', 'websocket'].includes(config.mode), 'invalid liveDanmaku mode');
  if (config.emotes !== undefined) validateLiveEmotesList(config.emotes, manifest, opts);
  if (config.mode === 'poll') {
    if (config.intervalMs !== undefined) requireValue(Number.isFinite(config.intervalMs) && config.intervalMs >= 250, 'invalid liveDanmaku intervalMs');
    if (config.cursor !== undefined) requireValue(typeof config.cursor === 'string' && config.cursor.length <= 4096, 'invalid liveDanmaku cursor');
    return;
  }
  text(config.url, 'liveDanmaku url required', 8192);
  if (opts.unrestricted) {
    requireValue(/^wss?:\/\//i.test(config.url) && !/[\x00-\x20\x7f\\]/.test(config.url), 'liveDanmaku ws(s) URL required');
    const wsUrl = new URL(config.url);
    requireValue((wsUrl.protocol === 'wss:' || wsUrl.protocol === 'ws:') && !wsUrl.hash && !wsUrl.username && !wsUrl.password, 'liveDanmaku ws(s) URL required');
    const httpUrl = config.url.replace(/^ws(s?):/i, 'http$1:');
    validateResource({url: httpUrl, ...(config.headers !== undefined ? {headers: config.headers} : {})}, manifest, opts);
  } else {
    requireValue(/^wss:\/\//i.test(config.url) && !/[\x00-\x20\\]/.test(config.url), 'liveDanmaku wss URL required');
    const wsUrl = new URL(config.url);
    requireValue(wsUrl.protocol === 'wss:' && !wsUrl.hash && !wsUrl.username && !wsUrl.password, 'liveDanmaku wss URL required');
    const httpsUrl = config.url.replace(/^wss:/i, 'https:');
    validateResource({url: httpsUrl, ...(config.headers !== undefined ? {headers: config.headers} : {})}, manifest, opts);
  }
  const framing = config.framing ?? 'json';
  requireValue(['json', 'length-prefixed-v1'].includes(framing), 'invalid liveDanmaku framing');
  optionalType(config, 'usePluginParser', 'boolean');
  if (config.initMessages !== undefined) {
    requireValue(Array.isArray(config.initMessages) && config.initMessages.length <= 16, 'invalid liveDanmaku initMessages');
    config.initMessages.forEach(liveDanmakuFrame);
  }
  if (config.heartbeat !== undefined) {
    liveDanmakuFrame(config.heartbeat);
    if (config.heartbeat.intervalMs !== undefined) {
      requireValue(Number.isFinite(config.heartbeat.intervalMs) && config.heartbeat.intervalMs >= 250, 'invalid liveDanmaku heartbeat intervalMs');
    }
  }
}
function danmakuRichFields(c, manifest, opts = {}) {
  if (c.mode !== undefined) requireValue(typeof c.mode === 'string' || Number.isFinite(c.mode), 'invalid comment mode');
  if (c.color !== undefined) requireValue(typeof c.color === 'string' || Number.isFinite(c.color), 'invalid comment color');
  if (c.sender !== undefined) text(c.sender, 'invalid comment sender', 200);
  if (c.badge !== undefined) text(c.badge, 'invalid comment badge', 80);
  if (c.emoteUrl !== undefined) validateResource({url: c.emoteUrl}, manifest, opts);
  if (c.emoteText !== undefined) text(c.emoteText, 'invalid comment emoteText', 128);
  for (const dim of ['emoteWidth', 'emoteHeight']) {
    if (c[dim] !== undefined) requireValue(Number.isFinite(c[dim]) && c[dim] > 0 && c[dim] <= 1024, 'invalid comment ' + dim);
  }
}
function liveDanmakuComments(list, manifest, opts = {}) {
  requireValue(Array.isArray(list), 'comments must be an array');
  for (const c of list) {
    object(c, 'comment must be an object');
    if (c.emoteUrl !== undefined && (c.text === undefined || c.text === '')) {
      optionalType(c, 'text', 'string');
    } else {
      text(c.text, 'comment text required', 512);
    }
    danmakuRichFields(c, manifest, opts);
  }
}
function danmakuTracks(list, manifest, opts = {}) {
  requireValue(Array.isArray(list) && list.length <= 16, 'invalid danmaku list');
  for (const track of list) {
    validateResource(track, manifest, opts);
    if (track.label !== undefined) text(track.label, 'invalid danmaku label', 100);
    if (track.mimeType !== undefined) requireValue(['application/xml', 'text/xml', 'application/json', 'text/plain'].includes(track.mimeType), 'unsupported danmaku type');
  }
}
function byteRange(value, label) {
  text(value, label, 64);
  requireValue(/^\d+-\d+$/.test(value.trim()), label);
}
function validateProxyConfig(proxy) {
  object(proxy, 'proxy must be an object');
  if (proxy.path !== undefined) {
    text(proxy.path, 'invalid proxy path', 1024);
    requireValue(!/[\x00-\x20\x7f\\]/.test(proxy.path) && !proxy.path.includes('..'), 'invalid proxy path');
  }
  if (proxy.params !== undefined) {
    object(proxy.params, 'proxy.params must be an object');
    let serialized;
    try { serialized = JSON.stringify(proxy.params); } catch { throw new Error('proxy.params must be JSON-serializable'); }
    requireValue(typeof serialized === 'string' && new TextEncoder().encode(serialized).length <= 64 * 1024, 'proxy.params exceeds 64 KiB');
  }
}
const forbiddenProxyResponseHeaders = new Set(['host', 'connection', 'transfer-encoding']);
export function validateProxyResponse(value, manifest, options = {}) {
  const opts = {unrestricted: Boolean(options?.unrestricted)};
  object(value, 'proxy response must be an object');
  if (value.status !== undefined) {
    requireValue(Number.isSafeInteger(value.status) && value.status >= 100 && value.status <= 599, 'invalid proxy response status');
  }
  if (value.contentType !== undefined) {
    text(value.contentType, 'invalid proxy contentType', 256);
    requireValue(!/[\r\n\x00-\x1f\x7f]/.test(value.contentType), 'invalid proxy contentType');
  }
  if (value.headers !== undefined) {
    object(value.headers, 'proxy response headers must be an object');
    for (const [key, val] of Object.entries(value.headers)) {
      const lower = key.toLowerCase();
      requireValue(headerToken.test(key) && !forbiddenProxyResponseHeaders.has(lower) && !lower.startsWith('proxy-'), 'unsupported proxy response header: ' + key);
      requireValue(typeof val === 'string' && val.length <= 8192 && !/[\r\n\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(val), 'invalid proxy response header value');
    }
  }
  const modes = ['body', 'bodyBase64', 'bodyCacheKey', 'upstream'].filter(k => value[k] !== undefined);
  requireValue(modes.length <= 1, 'proxy response may specify at most one of body, bodyBase64, bodyCacheKey, or upstream');
  if (value.body !== undefined) {
    requireValue(typeof value.body === 'string', 'proxy response body must be text');
  }
  if (value.bodyBase64 !== undefined) {
    requireValue(typeof value.bodyBase64 === 'string', 'invalid proxy bodyBase64');
    const body = value.bodyBase64.replace(/=+$/, '');
    requireValue(/^[a-z0-9+/]*={0,2}$/i.test(value.bodyBase64) && body.length % 4 !== 1 &&
      (body === value.bodyBase64 || (value.bodyBase64.length % 4 === 0 && body.length % 4 !== 0)), 'invalid proxy bodyBase64');
    if (value.bodyBase64.length > 0) atob(value.bodyBase64);
  }
  if (value.bodyCacheKey !== undefined) {
    text(value.bodyCacheKey, 'invalid proxy bodyCacheKey', 256);
    requireValue(new TextEncoder().encode(value.bodyCacheKey).length <= 256, 'invalid proxy bodyCacheKey');
  }
  if (value.offset !== undefined) {
    requireValue(Number.isSafeInteger(value.offset) && value.offset >= 0, 'invalid proxy offset');
  }
  if (value.length !== undefined) {
    requireValue(Number.isSafeInteger(value.length) && value.length >= 0, 'invalid proxy length');
  }
  optionalType(value, 'releaseAfterSend', 'boolean');
  if (value.upstream !== undefined) {
    validateResource(value.upstream, manifest, {stream: true, ...opts});
  }
  return value;
}
export function validateRatingResult(result, manifest, options = {}) {
  const opts = {unrestricted: Boolean(options?.unrestricted)};
  if (result === null) return null;
  object(result, 'rating result must be an object or null');
  if (result.provider !== undefined) text(result.provider, 'rating provider must be non-empty text', 200);
  if (result.providerWorkId !== undefined) text(result.providerWorkId, 'rating providerWorkId must be non-empty text', 512);
  if (result.url !== undefined) validateResource({url: result.url}, manifest, opts);
  if (result.scale !== undefined) {
    requireValue(Number.isFinite(result.scale) && result.scale > 0, 'invalid rating scale');
  }
  if (result.score !== undefined) {
    requireValue(Number.isFinite(result.score) && result.score >= 0, 'invalid rating score');
    const effectiveScale = result.scale ?? 10;
    requireValue(result.score <= effectiveScale, 'rating score exceeds scale');
  }
  if (result.votes !== undefined) {
    requireValue(Number.isSafeInteger(result.votes) && result.votes >= 0, 'invalid rating votes');
  }
  if (result.rank !== undefined) {
    requireValue(Number.isSafeInteger(result.rank) && result.rank >= 1, 'invalid rating rank');
  }
  if (result.distribution !== undefined) {
    requireValue(
      Array.isArray(result.distribution) && result.distribution.length > 0 && result.distribution.length <= 20,
      'invalid rating distribution'
    );
    for (const bucket of result.distribution) {
      requireValue(Number.isFinite(bucket) && bucket >= 0, 'invalid rating distribution entry');
    }
  }
  if (result.summary !== undefined) {
    requireValue(typeof result.summary === 'string' && result.summary.length <= 16384, 'rating summary must be text');
  }
  if (result.tags !== undefined) {
    strings(result.tags, 'invalid rating tags', 32, 64);
  }
  if (result.reviews !== undefined) {
    requireValue(Array.isArray(result.reviews) && result.reviews.length <= 200, 'rating reviews must be an array of at most 200 entries');
    result.reviews.forEach(entry => review(entry, manifest, opts));
    uniqueIds(result.reviews);
  }
  return result;
}
export function validateResult(method, value, manifest, input = {}, options = {}) {
  const opts = {unrestricted: Boolean(options?.unrestricted ?? input?.unrestricted)};
  if (method === 'lookupRating') return validateRatingResult(value, manifest, opts);
  if (method === 'proxy') return validateProxyResponse(value, manifest, opts);
  if (method === 'commentSummary') return validateCommentSummary(value);
  if (value === null && (method === 'imageTransform' || method === 'decodeImage')) return null;
  object(value, 'result must be an object');
  if (['search', 'latest', 'library', 'related', 'chapters', 'reviews'].includes(method)) {
    requireValue(Array.isArray(value.items) && value.items.length <= 1000, 'items must be an array of at most 1000 entries per page');
    const row = method === 'reviews' ? review : method === 'chapters' ? chapter : item;
    value.items.forEach(entry => row(entry, manifest, opts));
    uniqueIds(value.items);
    if (method === 'reviews' && value.totalCount !== undefined) {
      requireValue(Number.isSafeInteger(value.totalCount) && value.totalCount >= 0, 'invalid reviews totalCount');
    }
    requireValue(value.nextPage === null || (Number.isSafeInteger(value.nextPage) && value.nextPage > (input.page ?? 1) && value.nextPage <= 1000000), 'nextPage must advance or be null');
  } else if (['postReview', 'likeReview', 'addToLibrary', 'removeFromLibrary', 'recommend', 'checkIn', 'logout', 'sendDanmaku'].includes(method)) {
    optionalType(value, 'ok', 'boolean');
    optionalType(value, 'message', 'string');
  } else if (method === 'syncAccountState') {
    optionalType(value, 'ok', 'boolean');
    if (value.message !== undefined) requireValue(typeof value.message === 'string' && value.message.length <= 1024, 'invalid syncAccountState message');
    optionalType(value, 'synced', 'boolean');
  } else if (method === 'mutateCollection') {
    optionalType(value, 'ok', 'boolean');
    if (value.message !== undefined) requireValue(typeof value.message === 'string' && value.message.length <= 1024, 'invalid mutateCollection message');
    if (value.collectionId !== undefined) validateOpaqueAccountId(value.collectionId, 'invalid collectionId (1..128 chars, no control chars)', 128);
  } else if (method === 'accountCollections') {
    const list = value.collections ?? value.items;
    requireValue(Array.isArray(list) && list.length <= 128, 'accountCollections collections or items must be an array of at most 128 entries');
    for (const entry of list) {
      object(entry, 'collection required');
      validateOpaqueAccountId(entry.id, 'collection id required (1..128 chars, no control chars)', 128);
      text(entry.title, 'collection title required (max 80 chars)', 80);
      if (entry.subtitle !== undefined) requireValue(typeof entry.subtitle === 'string' && entry.subtitle.length <= 160, 'invalid collection subtitle (max 160 chars)');
      if (entry.count !== undefined) requireValue(Number.isSafeInteger(entry.count) && entry.count >= 0, 'invalid collection count');
      if (entry.kind !== undefined) {
        requireValue(typeof entry.kind === 'string' && ACCOUNT_COLLECTION_KINDS.includes(entry.kind.trim().toLowerCase()), 'invalid collection kind');
      }
      optionalType(entry, 'writable', 'boolean');
      optionalType(entry, 'containsItem', 'boolean');
      optionalType(entry, 'canCreate', 'boolean');
    }
    uniqueIds(list);
    optionalType(value, 'canCreate', 'boolean');
  } else if (method === 'itemActions') {
    const list = value.actions ?? value.items;
    requireValue(Array.isArray(list) && list.length <= 16, 'itemActions actions or items must be an array of at most 16 entries');
    for (const action of list) {
      object(action, 'item action required');
      validateOpaqueAccountId(action.id, 'item action id required (1..128 chars, no control chars)', 128);
      text(action.label, 'item action label required (max 64 chars)', 64);
      if (action.subtitle !== undefined) requireValue(typeof action.subtitle === 'string' && action.subtitle.length <= 140, 'invalid item action subtitle (max 140 chars)');
      if (action.icon !== undefined) requireValue(typeof action.icon === 'string' && itemActionIconSet.has(action.icon), 'invalid item action icon');
      optionalType(action, 'active', 'boolean');
      optionalType(action, 'destructive', 'boolean');
      optionalType(action, 'requiresAuth', 'boolean');
      optionalType(action, 'disabled', 'boolean');
      if (action.confirmText !== undefined) text(action.confirmText, 'invalid item action confirmText (max 240 chars)', 240);
      if (action.confirm !== undefined) {
        requireValue(
          typeof action.confirm === 'boolean' || (typeof action.confirm === 'string' && action.confirm.trim().length > 0 && action.confirm.length <= 240),
          'invalid item action confirm'
        );
      }
      if (action.picker !== undefined) {
        object(action.picker, 'item action picker must be an object');
        if (action.picker.title !== undefined) text(action.picker.title, 'item action picker title must be text (max 80 chars)', 80);
        optionalType(action.picker, 'multiSelect', 'boolean');
        const options = action.picker.options ?? action.picker.items;
        requireValue(Array.isArray(options) && options.length > 0 && options.length <= 64, 'item action picker options must be a non-empty array of at most 64 entries');
        for (const opt of options) {
          object(opt, 'item action picker option required');
          validateOpaqueAccountId(opt.id, 'item action picker option id required (1..128 chars, no control chars)', 128);
          text(opt.label, 'item action picker option label required (max 80 chars)', 80);
          if (opt.subtitle !== undefined) requireValue(typeof opt.subtitle === 'string' && opt.subtitle.length <= 160, 'invalid item action picker option subtitle (max 160 chars)');
          optionalType(opt, 'selected', 'boolean');
        }
        uniqueIds(options);
      }
    }
    uniqueIds(list);
  } else if (method === 'runItemAction') {
    optionalType(value, 'ok', 'boolean');
    if (value.message !== undefined) requireValue(typeof value.message === 'string' && value.message.length <= 240, 'invalid runItemAction message (max 240 chars)');
    optionalType(value, 'active', 'boolean');
  } else if (method === 'liveEmotes') {
    const hasGroups = value.groups !== undefined;
    const hasItems = value.items !== undefined;
    const hasEmotes = value.emotes !== undefined;
    requireValue(hasGroups || hasItems || hasEmotes, 'liveEmotes groups, items or emotes required');
    if (hasGroups) {
      requireValue(Array.isArray(value.groups) && value.groups.length <= 64, 'liveEmotes groups must be an array');
      value.groups.forEach(g => validateLiveEmoteGroup(g, manifest, opts));
      uniqueIds(value.groups);
    }
    if (hasItems) {
      requireValue(Array.isArray(value.items) && value.items.length <= 64, 'liveEmotes items must be an array');
      value.items.forEach(g => validateLiveEmoteGroup(g, manifest, opts));
      uniqueIds(value.items);
    }
    if (hasEmotes) {
      requireValue(Array.isArray(value.emotes) && value.emotes.length <= 512, 'liveEmotes emotes must be an array');
      value.emotes.forEach(e => validateLiveEmote(e, manifest, opts));
      uniqueIds(value.emotes);
    }
  } else if (method === 'imageTransform') {
    validateImageTransform(value);
  } else if (method === 'decodeImage') {
    if (value.type !== undefined || value.mode !== undefined) {
      validateImageTransform(value);
    } else {
      requireValue(value.dataBase64 !== undefined || value.imageTransform !== undefined, 'decodeImage dataBase64 or imageTransform required');
      if (value.dataBase64 !== undefined) {
        text(value.dataBase64, 'invalid decodeImage dataBase64');
        const encoded = value.dataBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
        requireValue(encoded.length > 0 && /^[a-z0-9+/]+={0,2}$/i.test(encoded) && encoded.length % 4 === 0, 'invalid decodeImage dataBase64');
        atob(encoded);
      }
      if (value.mimeType !== undefined) text(value.mimeType, 'invalid decodeImage mimeType', 128);
      if (value.imageTransform !== undefined) validateImageTransform(value.imageTransform);
    }
  } else if (method === 'checkUpdate') {
    optionalType(value, 'update', 'string');
  } else if (method === 'pollLiveDanmaku') {
    liveDanmakuComments(value.comments, manifest, opts);
    if (value.cursor !== undefined) requireValue(typeof value.cursor === 'string' && value.cursor.length <= 4096, 'invalid cursor');
  } else if (method === 'parseLiveDanmaku') {
    liveDanmakuComments(value.comments, manifest, opts);
  } else if (method === 'searchDanmaku') {
    requireValue(Array.isArray(value.animes), 'animes must be an array');
    for (const anime of value.animes) {
      object(anime, 'anime must be an object');
      text(anime.animeId, 'animeId required'); text(anime.animeTitle, 'animeTitle required');
      optionalType(anime, 'season', 'string');
      requireValue(Array.isArray(anime.episodes), 'episodes must be an array');
      for (const ep of anime.episodes) {
        object(ep, 'episode must be an object');
        text(ep.episodeId, 'episodeId required'); text(ep.episodeTitle, 'episodeTitle required');
        requireValue(ep.episodeNumber === undefined || Number.isSafeInteger(ep.episodeNumber) && ep.episodeNumber >= 0, 'invalid episodeNumber');
      }
    }
  } else if (method === 'getDanmaku') {
    requireValue(value.format === undefined || ['xml', 'json'].includes(value.format), 'invalid danmaku format');
    requireValue(value.content !== undefined || value.url !== undefined || Array.isArray(value.comments), 'danmaku content, url or comments required');
    optionalType(value, 'content', 'string');
    if (value.url !== undefined || value.headers !== undefined) validateResource(value, manifest, opts);
    if (value.comments !== undefined) {
      requireValue(Array.isArray(value.comments), 'comments must be an array');
      for (const c of value.comments) {
        object(c, 'comment must be an object');
        if (c.emoteUrl !== undefined && (c.text === undefined || c.text === '')) {
          optionalType(c, 'text', 'string');
        } else {
          text(c.text, 'comment text required');
        }
        requireValue(Number.isFinite(c.timeMs) && c.timeMs >= 0 || typeof c.p === 'string' && c.p.length > 0, 'comment timeMs or p required');
        danmakuRichFields(c, manifest, opts);
      }
    }
  } else if (method === 'loginUi') {
    loginUi(value, manifest, opts);
  } else if (method === 'qrLoginStart') {
    qrStart(value, manifest, opts);
    if (value.expiresIn !== undefined) {
      return {...value, expiresIn: Math.max(0, Math.min(900, value.expiresIn))};
    }
  } else if (method === 'qrLoginPoll') {
    qrPoll(value, manifest, opts);
  } else if (method === 'login') {
    requireValue(typeof (value.loggedIn ?? value.success ?? value.ok) === 'boolean', 'login result must have boolean loggedIn, success, or ok');
    if (value.session !== undefined) {
      object(value.session, 'session must be an object');
      if (value.session.cookie !== undefined) cookieString(value.session.cookie);
      if (value.session.cookies !== undefined) cookieMap(value.session.cookies);
      if (value.session.token !== undefined) {
        optionalType(value.session, 'token', 'string');
        requireValue(!/[\r\n]/.test(value.session.token), 'invalid session token');
      }
    }
  } else if (method === 'accountProfile') {
    for (const key of ['displayName', 'handle', 'tierLabel', 'vipExpiresAt', 'quotaSummary']) {
      if (value[key] !== undefined) text(value[key], 'invalid ' + key, 512);
    }
    if (value.avatarUrl !== undefined) validateResource({url: value.avatarUrl}, manifest, opts);
    for (const key of ['vipActive', 'signedIn']) optionalType(value, key, 'boolean');
  } else if (method === 'profile' || method === 'account') {
    optionalType(value, 'loggedIn', 'boolean');
    optionalType(value, 'nickname', 'string');
    optionalType(value, 'name', 'string');
  } else if (method === 'lyrics' && manifest.mediaType === 'audio') {
    requireValue(['lrc', 'yrc', 'krc', 'qrc', 'vtt', 'srt', 'ttml'].includes(value.format), 'invalid lyrics format');
    requireValue(typeof value.text === 'string' && value.text.length <= 262144, 'lyrics text required');
    for (const key of ['translation', 'romaji', 'plainText']) {
      optionalType(value, key, 'string');
      if (value[key] !== undefined) requireValue(value[key].length <= 262144, key + ' is too long');
    }
    optionalType(value, 'instrumental', 'boolean');
  } else if (method === 'comments') {
    requireValue(Array.isArray(value.items) && value.items.length <= 100, 'comments.items must be an array of at most 100 entries');
    for (const entry of value.items) {
      object(entry, 'comment required');
      discussion(entry);
      if (entry.id !== undefined) text(entry.id, 'invalid comment id', 256);
      if (entry.author !== undefined) text(entry.author, 'invalid comment author', 200);
      text(entry.content, 'comment content required', 4096);
      if (entry.likedCount !== undefined) requireValue(Number.isSafeInteger(entry.likedCount) && entry.likedCount >= 0, 'invalid likedCount');
      if (entry.replyAuthor !== undefined) text(entry.replyAuthor, 'replyAuthor must be text', 200);
      if (entry.replyContent !== undefined) text(entry.replyContent, 'replyContent must be text', 2048);
      if (entry.timeLabel !== undefined) requireValue(typeof entry.timeLabel === 'string' && entry.timeLabel.length <= 80, 'invalid timeLabel');
    }
    optionalType(value, 'hasMore', 'boolean');
    if (value.nextPage !== undefined) {
      requireValue(value.nextPage === null || (Number.isSafeInteger(value.nextPage) && value.nextPage > (input.page ?? 1) && value.nextPage <= 1000000), 'nextPage must advance or be null');
    }
  } else if (method === 'settings') {
    requireValue(Array.isArray(value.items) && value.items.length <= 100, 'settings.items must be an array');
    const keys = new Set();
    for (const entry of value.items) {
      object(entry, 'setting required');
      text(entry.key, 'setting key required', 100);
      text(entry.title, 'setting title required');
      requireValue(!keys.has(entry.key), 'duplicate setting key');
      keys.add(entry.key);
      optionalType(entry, 'description', 'string');
      optionalType(entry, 'secret', 'boolean');
      requireValue(entry.type === undefined || ['text', 'toggle', 'radio', 'secret'].includes(entry.type), 'invalid setting type');
      requireValue(entry.role === undefined || ['mirror', 'line', 'domain', 'baseUrl', 'route', 'source', 'site', 'provider', 'subSource'].includes(entry.role), 'invalid setting role');
      if (entry.type === 'secret') optionalType(entry, 'defaultValue', 'string');
      requireValue(entry.defaultValue === undefined || ['string', 'boolean'].includes(typeof entry.defaultValue), 'invalid setting default');
      if (entry.options !== undefined) {
        object(entry.options, 'setting options must be an object');
        for (const label of Object.values(entry.options)) text(label, 'setting option label required');
      }
      if (entry.optionGroups !== undefined) {
        object(entry.optionGroups, 'setting optionGroups must be an object');
        for (const label of Object.values(entry.optionGroups)) text(label, 'setting optionGroups label required');
      }
    }
  } else if (method === 'filters') {
    object(value.items, 'filter items must be an object');
    for (const [key, group] of Object.entries(value.items)) {
      text(key, 'filter key required');
      object(group, 'filter group required');
      optionalType(group, 'keep', 'boolean');
      if (group.keep === true && group.title === undefined && group.options === undefined && group.optionGroups === undefined) {
        continue;
      }
      text(group.title, 'filter title required');
      const allKeys = new Set();
      if (group.options !== undefined) {
        object(group.options, 'filter options must be an object');
        for (const [optKey, label] of Object.entries(group.options)) {
          text(label, 'filter option label required');
          allKeys.add(optKey);
        }
      }
      if (group.optionGroups !== undefined) {
        requireValue(Array.isArray(group.optionGroups) && group.optionGroups.length <= 256, 'filter optionGroups must be an array');
        for (const sub of group.optionGroups) {
          object(sub, 'filter optionGroup required');
          text(sub.title, 'filter optionGroup title required');
          object(sub.options, 'filter optionGroup options must be an object');
          for (const [optKey, label] of Object.entries(sub.options)) {
            text(label, 'filter option label required');
            allKeys.add(optKey);
          }
        }
      }
      requireValue(group.options !== undefined || group.optionGroups !== undefined, 'filter options or optionGroups required');
      if (group.default !== undefined) requireValue(typeof group.default === 'string' && (!group.default || allKeys.has(group.default)), 'invalid filter default');
      for (const bound of ['min', 'max']) {
        if (group[bound] !== undefined) requireValue(Number.isSafeInteger(group[bound]) && group[bound] >= 0, 'invalid filter ' + bound);
      }
      requireValue((group.min ?? 0) <= (group.max ?? 1), 'invalid filter bounds');
    }
  } else if (method === 'detail') {
    item(value, manifest, opts);
    requireValue(value.id === input.itemId, 'detail id changed');
    requireValue(typeof value.description === 'string', 'description must be text');
    if (manifest.mediaType === 'audio' && value.authors === undefined) text(value.artist, 'artist must be text');
    else strings(value.authors, 'authors must be an array');
  } else if (method === 'read' && manifest.mediaType === 'novel') {
    if (value.kind === 'ebook') {
      requireValue(['epub', 'txt'].includes(value.format), 'ebook format must be epub or txt');
      validateResource(value.resource, manifest, opts);
      if (value.filename !== undefined) {
        text(value.filename, 'invalid ebook filename', 255);
        requireValue(!/[\/\\\x00-\x1f\x7f]|^\.\.?$/.test(value.filename), 'ebook filename must be a safe basename');
      }
    } else {
      requireValue(value.kind === 'novel' && Array.isArray(value.blocks) && value.blocks.length > 0, 'novel blocks required');
      if (value.chapterCommentCount !== undefined) {
        requireValue(Number.isSafeInteger(value.chapterCommentCount) && value.chapterCommentCount >= 0, 'invalid chapterCommentCount');
      }
      for (const block of value.blocks) {
        object(block, 'block required');
        if (block.type === 'paragraph') {
          text(block.text, 'paragraph text required');
          if (block.paraId !== undefined) validateOpaqueAccountId(block.paraId, 'invalid paragraph paraId (1..128 chars, no control chars)', 128);
          if (block.commentCount !== undefined) {
            requireValue(Number.isSafeInteger(block.commentCount) && block.commentCount >= 0, 'invalid paragraph commentCount');
          }
        } else if (block.type === 'image') validateResource(block.resource, manifest, opts);
        else throw new Error('unsupported novel block');
      }
    }
  } else if (method === 'read' && manifest.mediaType === 'manga') {
    requireValue(value.kind === 'manga' && Array.isArray(value.pages) && value.pages.length > 0, 'manga pages required');
    if (value.chapterCommentCount !== undefined) {
      requireValue(Number.isSafeInteger(value.chapterCommentCount) && value.chapterCommentCount >= 0, 'invalid chapterCommentCount');
    }
    for (const page of value.pages) {
      validateResource(page, manifest, opts);
      if (page.pageId !== undefined) validateOpaqueAccountId(page.pageId, 'invalid manga pageId (1..128 chars, no control chars)', 128);
      if (page.commentCount !== undefined) {
        requireValue(Number.isSafeInteger(page.commentCount) && page.commentCount >= 0, 'invalid manga page commentCount');
      }
    }
  } else if (method === 'resolve' && ['video', 'audio'].includes(manifest.mediaType) ||
      method === 'resolveShareUrl' && manifest.mediaType === 'video') {
    const audio = manifest.mediaType === 'audio';
    if (audio) {
      if (value.fallbackQuery !== undefined) text(value.fallbackQuery, 'fallbackQuery must be text', 1024);
      optionalType(value, 'previewOnly', 'boolean');
    } else {
      optionalType(value, 'live', 'boolean');
      if (value.liveDanmaku !== undefined) liveDanmakuConfig(value.liveDanmaku, manifest, opts);
    }
    requireValue(value.kind === manifest.mediaType && Array.isArray(value.sources) &&
      (value.sources.length > 0 || audio && (value.fallbackQuery || value.previewOnly === true)) &&
      value.sources.length <= 30, manifest.mediaType + ' sources required');
    for (const source of value.sources) {
      if (!audio && source?.proxy !== undefined) validateProxyConfig(source.proxy);
      validateResource(source, manifest, {stream: true, allowMissingUrl: !audio && source?.proxy !== undefined, ...opts});
      text(source.id, 'stream id required', audio ? Infinity : 1024);
      text(source.label, 'stream label required', audio ? Infinity : 100);
      const mime = audio
        ? [
          'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac',
          'audio/flac', 'audio/x-flac', 'audio/wav', 'audio/x-wav',
          'audio/ogg', 'audio/webm',
          'application/vnd.apple.mpegurl', 'application/x-mpegurl',
        ]
        : [
          'video/mp4', 'video/x-flv', 'video/x-matroska', 'video/webm',
          'video/quicktime', 'video/mp2t',
          'application/vnd.apple.mpegurl', 'application/dash+xml',
        ];
      requireValue(mime.includes(source.mimeType), 'unsupported stream type');
      requireValue(source.expiresAt === null || (Number.isSafeInteger(source.expiresAt) && source.expiresAt > 0), 'expiresAt must be epoch ms or null');
      if (audio) {
        optionalType(source, 'trial', 'boolean');
        for (const key of ['trialStartMs', 'trialEndMs', 'clipStartMs', 'clipEndMs', 'lyricOffsetMs', 'startMs', 'endMs']) {
          if (source[key] !== undefined) {
            requireValue(Number.isFinite(source[key]) && source[key] >= 0 && source[key] <= 86400000, 'invalid audio ' + key);
          }
        }
      } else {
        optionalType(source, 'live', 'boolean');
        optionalType(source, 'trial', 'boolean');
        if (source.liveDanmaku !== undefined) liveDanmakuConfig(source.liveDanmaku, manifest, opts);
        if (source.danmaku !== undefined) danmakuTracks(source.danmaku, manifest, opts);
        if (source.audio !== undefined) {
          validateResource(source.audio, manifest, {stream: true, ...opts});
          if (source.audio.initRange !== undefined) byteRange(source.audio.initRange, 'invalid audio initRange');
          if (source.audio.indexRange !== undefined) byteRange(source.audio.indexRange, 'invalid audio indexRange');
          if (source.audio.codecs !== undefined) text(source.audio.codecs, 'invalid audio codecs', 120);
        }
        if (source.initRange !== undefined) byteRange(source.initRange, 'invalid stream initRange');
        if (source.indexRange !== undefined) byteRange(source.indexRange, 'invalid stream indexRange');
        if (source.codecs !== undefined) text(source.codecs, 'invalid stream codecs', 120);
        if (source.quality !== undefined) text(source.quality, 'invalid stream quality', 40);
        if (source.line !== undefined) text(source.line, 'invalid stream line', 60);
        if (source.height !== undefined) requireValue(Number.isFinite(source.height) && source.height >= 0, 'invalid stream height');
        if (source.bandwidth !== undefined) requireValue(Number.isFinite(source.bandwidth) && source.bandwidth >= 0, 'invalid stream bandwidth');
      }
    }
    uniqueIds(value.sources);
    if (manifest.mediaType === 'video') {
      requireValue(Array.isArray(value.subtitles) && value.subtitles.length <= 30, 'subtitles must be an array of at most 30 entries');
      for (const subtitle of value.subtitles) {
        validateResource(subtitle, manifest, opts);
        if (subtitle.language !== undefined) text(subtitle.language, 'subtitle language must be text');
        text(subtitle.label, 'subtitle label required', 100);
        requireValue(['text/vtt', 'application/x-subrip', 'text/srt', 'text/x-ssa', 'text/x-ass', 'text/plain',
          'application/ttml+xml', 'application/xml', 'text/xml', 'application/zip', 'application/x-zip-compressed'].includes(subtitle.mimeType), 'unsupported subtitle type');
      }
      if (value.danmaku !== undefined) danmakuTracks(value.danmaku, manifest, opts);
    }
  } else throw new Error('method does not match mediaType');
  return value;
}
