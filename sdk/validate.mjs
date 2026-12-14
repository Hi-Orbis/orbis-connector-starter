// Contract checks for trusted development fixtures, not a plugin sandbox.
const kinds = ['novel', 'manga', 'video', 'audio'];
const featureMethods = {
  browse: ['latest'], filters: ['filters'], account: [], library: ['library'],
  tags: [], authorSearch: [], tagSearch: [],
  bookshelf: ['addToLibrary'], recommend: ['recommend'],
  removeFromLibrary: ['removeFromLibrary'], related: ['related'], accountProfile: ['accountProfile'],
  likeReview: ['likeReview'], spoiler: [], reviewSort: ['reviews'],
  reviews: ['reviews'], chapterReviews: ['reviews'], postReview: ['postReview'],
  checkIn: ['checkIn'], lyrics: ['lyrics'], comments: ['comments'],
  danmaku: ['searchDanmaku', 'getDanmaku'],
};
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
export function validateManifest(manifest) {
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
    for (const name of manifest.features) requireValue(Object.hasOwn(featureMethods, name), 'unknown feature: ' + name);
  }
  if (manifest.description !== undefined) requireValue(typeof manifest.description === 'string', 'description must be text');
  if (manifest.replacesMiruPackages !== undefined) strings(manifest.replacesMiruPackages, 'invalid Miru package IDs', 10000, 70);
  object(manifest.permissions, 'permissions required');
  requireValue(Object.keys(manifest.permissions).every(k => k === 'network'), 'unsupported permission');
  const origins = manifest.permissions?.network?.origins;
  strings(origins, 'network origins required', 256, 512);
  requireValue(origins.length > 0 && new Set(origins).size === origins.length, 'unique origins required');
  origins.forEach(validateOrigin);
  if (manifest.baseUrl !== undefined) publicEndpoint(manifest.baseUrl);
  if (manifest.mirrors !== undefined) {
    requireValue(Array.isArray(manifest.mirrors) && manifest.mirrors.length <= 256, 'invalid mirrors');
    for (const mirror of manifest.mirrors) {
      const url = typeof mirror === 'string' ? mirror : mirror?.url;
      publicEndpoint(url);
      requireValue(originMatches(origins, url), 'undeclared mirror origin');
      if (mirror.label !== undefined) text(mirror.label, 'invalid mirror label', 120);
    }
  }
  return manifest;
}
/** For trusted fixtures: check the actual factory result against a validated manifest, without calling any actions. */
export function validateMethods(plugin, manifest) {
  object(plugin, 'plugin required');
  const content = ['audio', 'video'].includes(manifest.mediaType) ? 'resolve' : 'read';
  const required = ['search', 'detail', 'chapters', content, ...(manifest.features ?? []).flatMap(name => featureMethods[name])];
  for (const method of new Set(required)) requireValue(typeof plugin[method] === 'function', 'Missing method: ' + method);
  for (const name of ['removeFromLibrary', 'qrLoginStart', 'qrLoginPoll', 'resolveShareUrl']) {
    optionalType(plugin, name, 'function');
  }
  return plugin;
}
export function validateResource(resource, manifest, {stream = false} = {}) {
  object(resource, 'resource required');
  const origins = manifest.permissions.network.origins;
  requireValue(originMatches(origins, resource.url), 'undeclared resource origin');
  for (const [key, max] of [['language', 64], ['format', 64], ['label', 512], ['mimeType', 128]]) {
    if (resource[key] !== undefined) requireValue(typeof resource[key] === 'string' && resource[key].length <= max, 'invalid ' + key);
  }
  if (resource.headers !== undefined) {
    object(resource.headers, 'headers must be an object');
    for (const [key, value] of Object.entries(resource.headers)) {
      const name = key.toLowerCase();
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
const times = ['introStartMs', 'introEndMs', 'creditsStartMs', 'creditsEndMs'];
const chapterKeys = ['seasonId', 'seasonTitle', 'editionId', 'lineId', 'lineTitle', 'airDate', 'synopsis',
  'stillUrl', 'seasonNumber', 'episodeNumber', 'durationMs'];
function catalogFields(row, manifest, isChapter = false) {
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
        validateResource(resource, manifest);
        publicEndpoint(resource.url);
      }
      if (key === 'subtitles') {
        requireValue(Array.isArray(child), 'invalid subtitles');
        child.forEach(track => validateResource(track, manifest));
      }
    }
  }
  const keys = ['credits', 'cast', 'crew', 'rating', 'ratingInfo', 'reviews', 'embeddedReviews',
    'externalIds', 'trailer', 'trailerUrl', 'wordCount', 'subtitles', 'markers', ...times,
    ...(isChapter ? chapterKeys : [])];
  if (row.metadata !== undefined) {
    object(row.metadata, 'metadata must be an object');
    walk(row.metadata);
  }
  walk(Object.fromEntries(keys.filter(k => row[k] !== undefined).map(k => [k, row[k]])));
  const fields = {...row.metadata, ...row};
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
function item(value, manifest) {
  object(value, 'item required');
  text(value.id, 'item id required', 2048); text(value.title, 'item title required', 1024);
  validateResource({url: value.url}, manifest);
  if (value.cover !== undefined) validateResource(value.cover, manifest);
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
  catalogFields(value, manifest);
  if (manifest.mediaType === 'audio') {
    if (value.artist !== undefined) text(value.artist, 'artist must be text');
    if (value.sourceName !== undefined) text(value.sourceName, 'sourceName must be text');
  }
}
function chapter(value, manifest) {
  object(value, 'chapter required');
  catalogFields(value, manifest, true);
  text(value.id, 'chapter id required', 2048); text(value.title, 'chapter title required', 1024);
  if (value.cover !== undefined) validateResource(value.cover, manifest);
  if (value.isrc !== undefined) text(value.isrc, 'isrc must be text', 64);
  if (value.group !== undefined) {
    text(value.group, 'chapter group must be text');
    requireValue(value.group.length <= 1024, 'chapter group too long');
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
}
function review(value) {
  object(value, 'review required');
  discussion(value);
  text(value.id, 'review id required (max 2048)', 2048);
  if (value.threadId !== undefined) text(value.threadId, 'review threadId must be non-empty text (max 2048)', 2048);
  text(value.author, 'review author required (max 512)', 512);
  text(value.content, 'review content required (max 65536)', 65536);
  for (const key of ['title', 'date']) {
    if (value[key] !== undefined) requireValue(typeof value[key] === 'string' && value[key].length <= 1024, key + ' must be text up to 1024 chars');
  }
  for (const key of ['replyCount', 'likeCount']) {
    if (value[key] !== undefined) requireValue(Number.isSafeInteger(value[key]) && value[key] >= 0, key + ' must be a non-negative integer');
  }
  if (value.rating !== undefined) requireValue(Number.isFinite(value.rating), 'rating must be a finite number');
}
function loginUi(value, manifest) {
  for (const key of ['webLoginUrl', 'webLoginDesktopUrl', 'registerUrl']) {
    if (value[key] !== undefined) requireValue(browserUrlMatches(manifest.permissions.network.origins, value[key]), key + ' must match a declared HTTPS origin');
  }
  optionalType(value, 'tips', 'string');
  optionalType(value, 'captureWebCookies', 'boolean');
  optionalType(value, 'qrLogin', 'boolean');
  optionalType(value, 'requireAnyCookie', 'boolean');
  if (value.webUserAgent !== undefined) {
    text(value.webUserAgent, 'webUserAgent must be text', 1024);
    requireValue(!/[\r\n]/.test(value.webUserAgent), 'invalid webUserAgent');
  }
  if (value.requiredCookies !== undefined) {
    strings(value.requiredCookies, 'requiredCookies must be a list of cookie names', 32, 128);
    requireValue(value.requiredCookies.every(key => /^[a-zA-Z0-9!#$%&'*+.^_`|~-]+$/.test(key)), 'invalid required cookie name');
  }
  if (value.cookieProbeUrls !== undefined) {
    strings(value.cookieProbeUrls, 'cookieProbeUrls must be a list of HTTPS URLs', 16, 8192);
    requireValue(value.cookieProbeUrls.every(url => browserUrlMatches(manifest.permissions.network.origins, url)),
      'cookieProbeUrls must match declared HTTPS origins');
  }
  if (value.fields === undefined) return;
  requireValue(Array.isArray(value.fields), 'fields must be an array');
  const keys = new Set();
  for (const field of value.fields) {
    object(field, 'login field required');
    text(field.key, 'field key required');
    text(field.label, 'field label required');
    requireValue(!keys.has(field.key), 'duplicate field key: ' + field.key);
    keys.add(field.key);
    if (field.type !== undefined) requireValue(['text', 'password', 'captcha'].includes(field.type), 'invalid field type');
    if (field.imageUrl !== undefined) validateResource({url: field.imageUrl}, manifest);
    optionalType(field, 'secret', 'boolean');
  }
}
function qrContext(value) {
  if (value === undefined) return;
  object(value, 'context must be an object');
  requireValue(new TextEncoder().encode(JSON.stringify(value)).length <= 16 * 1024, 'QR context exceeds 16 KiB');
}
function qrStart(value, manifest) {
  qrContext(value.context);
  for (const key of ['qrText', 'qrUrl']) if (value[key] !== undefined) text(value[key], key, 4096);
  if (value.imageBase64 !== undefined) {
    text(value.imageBase64, 'imageBase64 required');
    const encoded = value.imageBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    requireValue(encoded.length > 0 && encoded.length <= 4 * Math.ceil(512 * 1024 / 3) &&
      /^[a-z0-9+/]+={0,2}$/i.test(encoded) && atob(encoded).length <= 512 * 1024, 'invalid QR image');
  }
  if (value.imageUrl !== undefined) validateResource({url: value.imageUrl}, manifest);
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
function qrPoll(value, manifest) {
  qrContext(value.context);
  requireValue(['pending', 'scanned', 'confirmed', 'expired', 'error'].includes(value.status), 'invalid QR status');
  optionalType(value, 'message', 'string');
  const scoped = raw => requireValue(originMatches(manifest.permissions.network.origins, raw), 'undeclared login origin');
  const headerValue = raw => requireValue(typeof raw === 'string' && !/[\r\n]/.test(raw), 'invalid header value');
  const values = raw => {
    object(raw, 'key/value map required');
    for (const [key, v] of Object.entries(raw)) {
      requireValue(/^[a-z0-9!#$%&'*+.^_`|~-]+$/i.test(key), 'invalid header name');
      headerValue(v);
    }
  };
  if (value.origin !== undefined) scoped(value.origin);
  for (const key of ['token', 'authorization']) if (value[key] !== undefined) headerValue(value[key]);
  optionalType(value, 'cookie', 'string');
  for (const key of ['cookies', 'headers']) if (value[key] !== undefined) values(value[key]);
  if (value.cookiesByOrigin !== undefined) {
    object(value.cookiesByOrigin, 'cookiesByOrigin must be an object');
    for (const [origin, cookies] of Object.entries(value.cookiesByOrigin)) {
      scoped(origin);
      if (typeof cookies !== 'string') values(cookies);
    }
  }
  if (value.user !== undefined && typeof value.user !== 'string') {
    object(value.user, 'invalid QR user');
    for (const key of ['nickname', 'name', 'username']) optionalType(value.user, key, 'string');
  }
}
export function validateResult(method, value, manifest, input = {}) {
  object(value, 'result must be an object');
  if (['search', 'latest', 'library', 'related', 'chapters', 'reviews'].includes(method)) {
    requireValue(Array.isArray(value.items) && value.items.length <= 1000, 'items must be an array of at most 1000 entries per page');
    const row = method === 'reviews' ? review : method === 'chapters' ? chapter : item;
    value.items.forEach(entry => row(entry, manifest));
    uniqueIds(value.items);
    requireValue(value.nextPage === null || (Number.isSafeInteger(value.nextPage) && value.nextPage > (input.page ?? 1) && value.nextPage <= 1000000), 'nextPage must advance or be null');
  } else if (['postReview', 'likeReview', 'addToLibrary', 'removeFromLibrary', 'recommend', 'checkIn'].includes(method)) {
    optionalType(value, 'ok', 'boolean');
    optionalType(value, 'message', 'string');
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
    if (value.url !== undefined || value.headers !== undefined) validateResource(value, manifest);
    if (value.comments !== undefined) {
      requireValue(Array.isArray(value.comments), 'comments must be an array');
      for (const c of value.comments) {
        object(c, 'comment must be an object');
        text(c.text, 'comment text required');
        requireValue(Number.isFinite(c.timeMs) && c.timeMs >= 0 || typeof c.p === 'string' && c.p.length > 0, 'comment timeMs or p required');
      }
    }
  } else if (method === 'loginUi') {
    loginUi(value, manifest);
  } else if (method === 'qrLoginStart') {
    qrStart(value, manifest);
    if (value.expiresIn !== undefined) {
      return {...value, expiresIn: Math.max(0, Math.min(900, value.expiresIn))};
    }
  } else if (method === 'qrLoginPoll') {
    qrPoll(value, manifest);
  } else if (method === 'login') {
    requireValue(typeof value.success === 'boolean', 'login success must be boolean');
    if (value.session !== undefined) {
      object(value.session, 'session must be an object');
      for (const key of ['cookie', 'token']) {
        optionalType(value.session, key, 'string');
        if (value.session[key] !== undefined) requireValue(!/[\r\n]/.test(value.session[key]), 'invalid session ' + key);
      }
    }
  } else if (method === 'accountProfile') {
    for (const key of ['displayName', 'handle', 'tierLabel', 'vipExpiresAt', 'quotaSummary']) {
      if (value[key] !== undefined) text(value[key], 'invalid ' + key, 512);
    }
    if (value.avatarUrl !== undefined) validateResource({url: value.avatarUrl}, manifest);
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
      requireValue(entry.role === undefined || ['mirror', 'line', 'domain', 'baseUrl'].includes(entry.role), 'invalid setting role');
      if (entry.type === 'secret') optionalType(entry, 'defaultValue', 'string');
      requireValue(entry.defaultValue === undefined || ['string', 'boolean'].includes(typeof entry.defaultValue), 'invalid setting default');
      if (entry.options !== undefined) {
        object(entry.options, 'setting options must be an object');
        for (const label of Object.values(entry.options)) text(label, 'setting option label required');
      }
    }
  } else if (method === 'filters') {
    object(value.items, 'filter items must be an object');
    for (const [key, group] of Object.entries(value.items)) {
      text(key, 'filter key required');
      object(group, 'filter group required');
      text(group.title, 'filter title required');
      object(group.options, 'filter options must be an object');
      for (const label of Object.values(group.options)) text(label, 'filter option label required');
      if (group.default !== undefined) requireValue(typeof group.default === 'string' && (!group.default || Object.hasOwn(group.options, group.default)), 'invalid filter default');
      for (const bound of ['min', 'max']) {
        if (group[bound] !== undefined) requireValue(Number.isSafeInteger(group[bound]) && group[bound] >= 0, 'invalid filter ' + bound);
      }
      requireValue((group.min ?? 0) <= (group.max ?? 1), 'invalid filter bounds');
    }
  } else if (method === 'detail') {
    item(value, manifest);
    requireValue(value.id === input.itemId, 'detail id changed');
    requireValue(typeof value.description === 'string', 'description must be text');
    if (manifest.mediaType === 'audio' && value.authors === undefined) text(value.artist, 'artist must be text');
    else strings(value.authors, 'authors must be an array');
  } else if (method === 'read' && manifest.mediaType === 'novel') {
    if (value.kind === 'ebook') {
      requireValue(['epub', 'txt'].includes(value.format), 'ebook format must be epub or txt');
      validateResource(value.resource, manifest);
      if (value.filename !== undefined) {
        text(value.filename, 'invalid ebook filename', 255);
        requireValue(!/[\/\\\x00-\x1f\x7f]|^\.\.?$/.test(value.filename), 'ebook filename must be a safe basename');
      }
    } else {
      requireValue(value.kind === 'novel' && Array.isArray(value.blocks) && value.blocks.length > 0, 'novel blocks required');
      for (const block of value.blocks) {
        object(block, 'block required');
        if (block.type === 'paragraph') text(block.text, 'paragraph text required');
        else if (block.type === 'image') validateResource(block.resource, manifest);
        else throw new Error('unsupported novel block');
      }
    }
  } else if (method === 'read' && manifest.mediaType === 'manga') {
    requireValue(value.kind === 'manga' && Array.isArray(value.pages) && value.pages.length > 0, 'manga pages required');
    value.pages.forEach((page) => validateResource(page, manifest));
  } else if (method === 'resolve' && ['video', 'audio'].includes(manifest.mediaType) ||
      method === 'resolveShareUrl' && manifest.mediaType === 'video') {
    const audio = manifest.mediaType === 'audio';
    if (audio) {
      if (value.fallbackQuery !== undefined) text(value.fallbackQuery, 'fallbackQuery must be text', 1024);
      optionalType(value, 'previewOnly', 'boolean');
    }
    requireValue(value.kind === manifest.mediaType && Array.isArray(value.sources) &&
      (value.sources.length > 0 || audio && (value.fallbackQuery || value.previewOnly === true)) &&
      (!audio || value.sources.length <= 30), manifest.mediaType + ' sources required');
    for (const source of value.sources) {
      validateResource(source, manifest, {stream: true});
      text(source.id, 'stream id required'); text(source.label, 'stream label required');
      const mime = manifest.mediaType === 'audio'
        ? [
          'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac',
          'audio/flac', 'audio/x-flac', 'audio/wav', 'audio/x-wav',
          'audio/ogg', 'audio/webm',
          'application/vnd.apple.mpegurl', 'application/x-mpegurl',
        ]
        : ['video/mp4', 'application/vnd.apple.mpegurl', 'application/dash+xml'];
      requireValue(mime.includes(source.mimeType), 'unsupported stream type');
      requireValue(source.expiresAt === null || (Number.isSafeInteger(source.expiresAt) && source.expiresAt > 0), 'expiresAt must be epoch ms or null');
      if (audio) optionalType(source, 'trial', 'boolean');
    }
    uniqueIds(value.sources);
    if (manifest.mediaType === 'video') {
      requireValue(Array.isArray(value.subtitles) && value.subtitles.length <= 30, 'subtitles must be an array of at most 30 entries');
      for (const subtitle of value.subtitles) {
        validateResource(subtitle, manifest);
        if (subtitle.language !== undefined) text(subtitle.language, 'subtitle language must be text');
        text(subtitle.label, 'subtitle label required', 100);
        requireValue(['text/vtt', 'application/x-subrip', 'text/srt', 'text/x-ssa', 'text/x-ass', 'text/plain',
          'application/ttml+xml', 'application/xml', 'text/xml', 'application/zip', 'application/x-zip-compressed'].includes(subtitle.mimeType), 'unsupported subtitle type');
      }
      if (value.danmaku !== undefined) {
        requireValue(Array.isArray(value.danmaku) && value.danmaku.length <= 16, 'invalid danmaku list');
        for (const track of value.danmaku) {
          validateResource(track, manifest);
          if (track.label !== undefined) text(track.label, 'invalid danmaku label', 100);
          if (track.mimeType !== undefined) requireValue(['application/xml', 'text/xml', 'application/json', 'text/plain'].includes(track.mimeType), 'unsupported danmaku type');
        }
      }
    }
  } else throw new Error('method does not match mediaType');
  return value;
}
