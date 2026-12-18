// Neutral reference template for Orbis 0.1 universal multi-platform rating providers.
// Demonstrates features: ["ratings"], lookupRating(input), optional settings() (API key / language / scale),
// multi-signal work matching (externalIds -> title/originalTitle + year + author + mediaType + season),
// multi-scale scores (5 / 10 / 100), star distributions, nested review replies, host.storage TTL caching,
// and compliant visible WebView verification via verifyUrl (never bypasses challenges).
// This file is self-contained: no Node, DOM, fetch, URL, Buffer or remote imports.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const DEFAULT_ORIGIN = 'https://ratings.example.com';
  const PROVIDER_NAME = '示例评分库';
  const HIT_CACHE_TTL_MS = 30 * 60 * 1000;
  const MISS_CACHE_TTL_MS = 5 * 60 * 1000;
  const EXTERNAL_ID_PRIORITY = ['providerId', 'catalogId', 'workCode', 'isbn', 'isrc'];
  const CATEGORY_MAP = {
    video: 'screen',
    novel: 'book',
    manga: 'comic',
    audio: 'music',
  };

  function cleanOrigin(raw) {
    if (typeof raw !== 'string') return DEFAULT_ORIGIN;
    const trimmed = raw.trim().replace(/\/+$/, '');
    const pattern = host.runtime?.unrestricted
      ? /^https?:\/\/[^\s/\\?#]+$/i
      : /^https:\/\/[^\s/\\?#]+$/i;
    return pattern.test(trimmed) ? trimmed : DEFAULT_ORIGIN;
  }

  function normalizeText(value) {
    return String(value ?? '')
      .toLowerCase()
      .replace(/[\s\p{P}\p{S}]+/gu, '')
      .trim();
  }

  function parseYear(value) {
    const match = /\b(19\d{2}|20\d{2}|21\d{2})\b/.exec(String(value ?? ''));
    return match ? Number(match[1]) : null;
  }

  function parseRetryAfterMs(headers) {
    const raw = headers['retry-after'];
    if (raw && /^\d+$/.test(raw.trim())) {
      const ms = Number(raw.trim()) * 1000;
      return Number.isSafeInteger(ms) ? ms : undefined;
    }
    return undefined;
  }

  function extractSafePath(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!/^\/(?!\/)[^\s\\]+$/.test(trimmed) || trimmed.includes('..')) return null;
    return trimmed;
  }

  function extractVerifyChallenge(res) {
    const captchaPath = extractSafePath(res.headers['x-captcha-path']);
    if (captchaPath) return {code: 'CAPTCHA_REQUIRED', path: captchaPath};
    const verifyPath = extractSafePath(res.headers['x-verify-path']);
    if (verifyPath) return {code: 'ACCESS_DENIED', path: verifyPath};
    try {
      const body = JSON.parse(res.body);
      const bodyPath = extractSafePath(body?.verifyPath);
      if (bodyPath) {
        return {code: body?.captcha ? 'CAPTCHA_REQUIRED' : 'ACCESS_DENIED', path: bodyPath};
      }
    } catch {}
    return null;
  }

  function buildUrl(origin, path, params = {}, apiKey = '') {
    const parts = [];
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    }
    // Many public metadata APIs accept a read-only query parameter without requiring account headers.
    // If your upstream requires Authorization or X-Api-Key headers in strict sandbox mode,
    // declare "account" in manifest.features and attach the header on host.request.
    if (apiKey) {
      parts.push('api_key=' + encodeURIComponent(apiKey));
    }
    return origin + path + (parts.length ? '?' + parts.join('&') : '');
  }

  async function requestJson(origin, path, {params = {}, language = 'zh-CN', apiKey = '', allowNotFound = false} = {}) {
    const url = buildUrl(origin, path, params, apiKey);
    const res = await host.request({
      url,
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Accept-Language': language,
      },
    });
    if (allowNotFound && res.status === 404) return null;
    if (res.status === 401) {
      throw host.error('AUTH_REQUIRED', '评分服务需要有效 API 密钥或登录态');
    }
    if (res.status === 403) {
      const challenge = extractVerifyChallenge(res);
      if (challenge) {
        // Hand off to Orbis's visible in-app WebView for manual user verification; never bypass.
        throw host.error(challenge.code, '评分平台需要人工安全校验，请在网页完成验证后重试', {
          verifyUrl: origin + challenge.path,
        });
      }
      throw host.error('ACCESS_DENIED', '评分服务拒绝访问');
    }
    if (res.status === 404) {
      throw host.error('NOT_FOUND', '未找到对应评分条目');
    }
    if (res.status === 429) {
      throw host.error('RATE_LIMITED', '评分服务请求过于频繁', {
        retryAfterMs: parseRetryAfterMs(res.headers),
      });
    }
    if (res.status < 200 || res.status >= 300) {
      throw host.error('HTTP_ERROR', '评分服务暂时不可用（HTTP ' + res.status + '）');
    }
    try {
      return JSON.parse(res.body);
    } catch {
      throw host.error('PARSE_ERROR', '评分服务没有返回有效 JSON');
    }
  }

  function scoreCandidate(candidate, input) {
    if (!candidate || typeof candidate !== 'object' || !candidate.id || !candidate.title) return -1;
    let points = 0;
    const wantTitle = normalizeText(input.title);
    const wantOriginal = normalizeText(input.originalTitle);
    const candTitles = [candidate.title, candidate.originalTitle, ...(Array.isArray(candidate.aliases) ? candidate.aliases : [])]
      .map(normalizeText)
      .filter(Boolean);

    if (candTitles.includes(wantTitle) || (wantOriginal && candTitles.includes(wantOriginal))) {
      points += 60;
    } else if (candTitles.some(t => t.includes(wantTitle) || wantTitle.includes(t) ||
      (wantOriginal && (t.includes(wantOriginal) || wantOriginal.includes(t))))) {
      points += 30;
    }

    if (input.mediaType) {
      const wantCategory = CATEGORY_MAP[input.mediaType] ?? input.mediaType;
      const candType = String(candidate.mediaType ?? candidate.category ?? '').toLowerCase();
      if (candType) {
        if (candType === input.mediaType || candType === wantCategory) points += 20;
        else points -= 40;
      }
    }
    if (input.mediaKind && candidate.mediaKind) {
      if (String(candidate.mediaKind).toLowerCase() === String(input.mediaKind).toLowerCase()) points += 10;
    }

    const wantYear = parseYear(input.year);
    const candYear = parseYear(candidate.year);
    if (wantYear !== null && candYear !== null) {
      const diff = Math.abs(wantYear - candYear);
      if (diff === 0) points += 25;
      else if (diff === 1) points += 10;
      else points -= 20;
    }

    if (input.author) {
      const wantAuthor = normalizeText(input.author);
      const candAuthors = [candidate.author, ...(Array.isArray(candidate.authors) ? candidate.authors : [])]
        .map(normalizeText)
        .filter(Boolean);
      if (wantAuthor && candAuthors.some(a => a === wantAuthor || a.includes(wantAuthor) || wantAuthor.includes(a))) {
        points += 25;
      }
    }

    if (Number.isSafeInteger(input.season) && Number.isSafeInteger(candidate.season)) {
      points += input.season === candidate.season ? 15 : -10;
    }

    return points;
  }

  function pickBestMatch(candidates, input) {
    if (!Array.isArray(candidates) || !candidates.length) return null;
    let best = null;
    let bestPoints = -Infinity;
    let bestVotes = -1;
    for (const candidate of candidates) {
      const points = scoreCandidate(candidate, input);
      const votes = Number.isSafeInteger(candidate?.votes) ? candidate.votes : 0;
      if (points > bestPoints || (points === bestPoints && votes > bestVotes)) {
        best = candidate;
        bestPoints = points;
        bestVotes = votes;
      }
    }
    return bestPoints >= 40 ? best : null;
  }

  function normalizeReviews(list, limit, depth = 0) {
    if (!Array.isArray(list) || depth >= 4) return [];
    const seen = new Set();
    const out = [];
    for (const row of list) {
      if (!row || typeof row !== 'object') continue;
      const id = String(row.id ?? '').trim();
      const author = String(row.author ?? '').trim();
      const content = String(row.content ?? '').trim();
      if (!id || !author || !content || seen.has(id)) continue;
      seen.add(id);
      const entry = {id, author, content};
      if (typeof row.title === 'string') entry.title = row.title;
      if (typeof row.date === 'string') entry.date = row.date;
      if (typeof row.createdAt === 'string' && row.createdAt.trim()) entry.createdAt = row.createdAt.trim();
      if (typeof row.parentId === 'string' && row.parentId.trim()) entry.parentId = row.parentId.trim();
      if (typeof row.threadId === 'string' && row.threadId.trim()) entry.threadId = row.threadId.trim();
      if (typeof row.replyToAuthor === 'string' && row.replyToAuthor.trim()) entry.replyToAuthor = row.replyToAuthor.trim();
      if (typeof row.spoiler === 'boolean') entry.spoiler = row.spoiler;
      if (Number.isFinite(row.rating)) entry.rating = row.rating;
      if (Number.isSafeInteger(row.likeCount) && row.likeCount >= 0) entry.likeCount = row.likeCount;
      if (Number.isSafeInteger(row.replyCount) && row.replyCount >= 0) entry.replyCount = row.replyCount;
      if (Array.isArray(row.replies) && row.replies.length && depth < 3) {
        const nested = normalizeReviews(row.replies, 20, depth + 1);
        if (nested.length) entry.replies = nested;
      }
      out.push(entry);
      if (out.length >= limit) break;
    }
    return out;
  }

  function adaptScore(rawScore, rawScale, preferredScale) {
    const sourceScale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 10;
    if (!Number.isFinite(rawScore) || rawScore < 0) return {score: undefined, scale: sourceScale};
    const clampedScore = Math.min(rawScore, sourceScale);
    const target = preferredScale && preferredScale !== 'default' ? Number(preferredScale) : sourceScale;
    if (!Number.isFinite(target) || target <= 0 || target === sourceScale) {
      return {score: Math.round(clampedScore * 100) / 100, scale: sourceScale};
    }
    const scaled = (clampedScore / sourceScale) * target;
    return {score: Math.round(scaled * 10) / 10, scale: target};
  }

  function formatRatingResult(origin, workId, payload, {preferredScale, maxReviews}) {
    const {score, scale} = adaptScore(payload.score, payload.scale, preferredScale);
    const safePath = extractSafePath(payload.path) ?? ('/works/' + encodeURIComponent(workId));
    const result = {
      provider: typeof payload.provider === 'string' && payload.provider.trim()
        ? payload.provider.trim()
        : PROVIDER_NAME,
      providerWorkId: workId,
      url: origin + safePath,
      scale,
    };
    if (score !== undefined) result.score = score;
    if (Number.isSafeInteger(payload.votes) && payload.votes >= 0) result.votes = payload.votes;
    if (Number.isSafeInteger(payload.rank) && payload.rank >= 1) result.rank = payload.rank;
    if (Array.isArray(payload.distribution) && payload.distribution.length > 0 && payload.distribution.length <= 20 &&
      payload.distribution.every(n => Number.isFinite(n) && n >= 0)) {
      result.distribution = payload.distribution;
    }
    if (typeof payload.summary === 'string' && payload.summary.trim()) {
      result.summary = payload.summary.trim().slice(0, 16384);
    }
    if (Array.isArray(payload.tags)) {
      const tags = payload.tags
        .map(tag => String(tag ?? '').trim())
        .filter(Boolean)
        .slice(0, 32);
      if (tags.length) result.tags = tags;
    }
    if (maxReviews > 0 && Array.isArray(payload.reviews)) {
      const reviews = normalizeReviews(payload.reviews, maxReviews);
      if (reviews.length) result.reviews = reviews;
    }
    return result;
  }

  async function buildCacheKey(origin, input, {language, preferredScale, hasApiKey, maxReviews}) {
    const normalizedIds = input.externalIds && typeof input.externalIds === 'object'
      ? Object.entries(input.externalIds)
        .filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && v.trim())
        .sort(([a], [b]) => a.localeCompare(b))
      : [];
    const fingerprint = JSON.stringify({
      origin,
      language,
      preferredScale,
      auth: hasApiKey ? 1 : 0,
      maxReviews,
      title: normalizeText(input.title),
      originalTitle: normalizeText(input.originalTitle),
      year: parseYear(input.year),
      season: Number.isSafeInteger(input.season) ? input.season : null,
      mediaType: input.mediaType ?? null,
      mediaKind: input.mediaKind ?? null,
      author: normalizeText(input.author),
      externalIds: normalizedIds,
    });
    const digest = await host.crypto.sha256(fingerprint, 'hex');
    return 'rating:' + digest.slice(0, 24);
  }

  return {
    async settings() {
      return {
        items: [
          {
            key: 'apiKey',
            title: 'API 密钥（可选）',
            description: '部分评分平台要求只读 API Key；留空仅请求公开接口',
            type: 'secret',
            secret: true,
          },
          {
            key: 'language',
            title: '偏好语言',
            description: '优先返回对应语言的简介、标签与短评',
            type: 'radio',
            defaultValue: 'zh-CN',
            options: {
              'zh-CN': '简体中文',
              'en-US': 'English',
              'ja-JP': '日本語',
            },
          },
          {
            key: 'scoreScale',
            title: '评分刻度显示',
            description: '支持跟随上游原刻度，或换算为 5 / 10 / 100 分制',
            type: 'radio',
            defaultValue: 'default',
            options: {
              default: '跟随上游原刻度',
              '10': '10 分制',
              '5': '5 分制',
              '100': '100 分制',
            },
          },
          {
            key: 'baseUrl',
            title: '评分服务地址（可选）',
            description: '默认对接示例评分接口；本地联调可填 http://127.0.0.1:端口 并加 --unrestricted',
            role: 'baseUrl',
            type: 'text',
            defaultValue: DEFAULT_ORIGIN,
          },
        ],
      };
    },

    async lookupRating(input = {}) {
      if (typeof input?.title !== 'string' || !input.title.trim()) {
        throw host.error('BAD_INPUT', '缺少待查询作品标题');
      }
      const settings = input.settings ?? {};
      const origin = cleanOrigin(settings.baseUrl || input.baseUrl || DEFAULT_ORIGIN);
      const apiKey = typeof settings.apiKey === 'string' ? settings.apiKey.trim() : '';
      const language = typeof settings.language === 'string' && settings.language.trim()
        ? settings.language.trim()
        : 'zh-CN';
      const preferredScale = typeof settings.scoreScale === 'string' && settings.scoreScale.trim()
        ? settings.scoreScale.trim()
        : 'default';
      const maxReviews = Number.isSafeInteger(input.maxReviews)
        ? Math.max(0, Math.min(50, input.maxReviews))
        : 5;

      const cacheKey = await buildCacheKey(origin, input, {
        language,
        preferredScale,
        hasApiKey: Boolean(apiKey),
        maxReviews,
      });

      const cachedRaw = await host.storage.get(cacheKey);
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw);
          if (cached?.matched === false) return null;
          if (cached?.matched === true && cached.result && typeof cached.result === 'object') {
            return cached.result;
          }
        } catch {}
      }

      let matchedWorkId = null;

      // 1. Highest-precision lookup via externalIds when available.
      if (input.externalIds && typeof input.externalIds === 'object') {
        const keys = [
          ...EXTERNAL_ID_PRIORITY.filter(k => typeof input.externalIds[k] === 'string' && input.externalIds[k].trim()),
          ...Object.keys(input.externalIds).filter(k => !EXTERNAL_ID_PRIORITY.includes(k) &&
            typeof input.externalIds[k] === 'string' && input.externalIds[k].trim()),
        ];
        for (const idType of keys) {
          const hit = await requestJson(origin, '/v1/works/by-id', {
            params: {type: idType, id: input.externalIds[idType].trim(), lang: language},
            language,
            apiKey,
            allowNotFound: true,
          });
          if (hit?.id) {
            matchedWorkId = String(hit.id);
            break;
          }
        }
      }

      // 2. Fallback to multi-signal title/year/author/mediaType candidate search.
      if (!matchedWorkId) {
        const searchData = await requestJson(origin, '/v1/search', {
          params: {
            q: input.title.trim(),
            category: input.mediaType ? (CATEGORY_MAP[input.mediaType] ?? input.mediaType) : undefined,
            kind: input.mediaKind,
            year: input.year,
            author: input.author,
            lang: language,
          },
          language,
          apiKey,
          allowNotFound: true,
        });
        const best = pickBestMatch(searchData?.items, input);
        if (!best) {
          await host.storage.set(cacheKey, JSON.stringify({matched: false}), {ttlMs: MISS_CACHE_TTL_MS});
          return null;
        }
        matchedWorkId = String(best.id);
      }

      // 3. Fetch full rating summary, star distribution, tags and nested reviews.
      const detail = await requestJson(origin, '/v1/works/' + encodeURIComponent(matchedWorkId) + '/rating', {
        params: {lang: language, maxReviews},
        language,
        apiKey,
        allowNotFound: true,
      });
      if (!detail || typeof detail !== 'object') {
        await host.storage.set(cacheKey, JSON.stringify({matched: false}), {ttlMs: MISS_CACHE_TTL_MS});
        return null;
      }

      const result = formatRatingResult(origin, matchedWorkId, detail, {preferredScale, maxReviews});
      await host.storage.set(cacheKey, JSON.stringify({matched: true, result}), {ttlMs: HIT_CACHE_TTL_MS});
      return result;
    },
  };
}
