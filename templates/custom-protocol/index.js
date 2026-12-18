// Neutral reference template demonstrating all 6 groups of Orbis 0.1 host.* capabilities:
// host.http, host.storage, host.crypto, host.cookies, host.runtime, and host.sleep.
// Replace the example origin, signing secret, cipher key and routes with your own authorized service.
// This file is self-contained: no Node, DOM, fetch, URL, Buffer or remote imports.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const DEFAULT_BASE = 'https://api.example.com';
  const PROTOCOL_VERSION = '2.0';
  const SIGNING_SECRET = 'orbis-example-hmac-secret';
  const HANDSHAKE_KEY = '0123456789abcdef0123456789abcdef';
  const TOKEN_KEY = 'proto:token';
  const ROUTE_KEY = 'proto:route';
  const TOKEN_TTL_MS = 10 * 60 * 1000;
  const ROUTE_TTL_MS = 5 * 60 * 1000;
  const MAX_REDIRECT_HOPS = 3;
  const MAX_POLITE_RETRY_MS = 1000;

  function toHex(buffer) {
    return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('');
  }

  function cleanOrigin(raw) {
    if (typeof raw !== 'string') return DEFAULT_BASE;
    const trimmed = raw.trim().replace(/\/+$/, '');
    const pattern = host.runtime.unrestricted
      ? /^https?:\/\/[^\s/\\?#]+$/i
      : /^https:\/\/[^\s/\\?#]+$/i;
    return pattern.test(trimmed) ? trimmed : DEFAULT_BASE;
  }

  function originFromUrl(url) {
    const match = /^(https?:\/\/[^\s/\\?#]+)/i.exec(String(url));
    return match ? match[1] : DEFAULT_BASE;
  }

  function resolvePath(baseOrigin, location) {
    if (typeof location !== 'string' || !location.trim() || /[\x00-\x20\\]/.test(location)) {
      throw host.error('HTTP_ERROR', '重定向地址无效');
    }
    const target = location.trim();
    if (/^https?:\/\//i.test(target)) return target;
    if (target.startsWith('//') || target.includes('..')) {
      throw host.error('HTTP_ERROR', '拒绝不安全的相对跳转路径');
    }
    return baseOrigin + (target.startsWith('/') ? target : '/' + target);
  }

  function requireId(value) {
    if (typeof value !== 'string' || !value.trim()) {
      throw host.error('BAD_INPUT', '缺少作品或章节标识');
    }
    return value.trim();
  }

  function requirePage(value) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw host.error('BAD_INPUT', '页码必须从 1 开始');
    }
    return value;
  }

  function parseJson(text) {
    try {
      return JSON.parse(text);
    } catch {
      throw host.error('PARSE_ERROR', '来源没有返回有效 JSON');
    }
  }

  function parseRetryAfterMs(headers) {
    const msHeader = headers['x-retry-after-ms'];
    if (msHeader && /^\d+$/.test(msHeader)) return Number(msHeader);
    const raw = headers['retry-after'];
    if (raw && /^\d+$/.test(raw)) {
      const ms = Number(raw) * 1000;
      return Number.isSafeInteger(ms) ? ms : undefined;
    }
    return undefined;
  }

  function extractVerifyPath(res) {
    const headerPath = res.headers['x-verify-path'];
    if (typeof headerPath === 'string' && /^\/(?!\/)[^\s\\]+$/.test(headerPath.trim())) {
      return headerPath.trim();
    }
    try {
      const data = JSON.parse(res.body);
      if (typeof data?.verifyPath === 'string' && /^\/(?!\/)[^\s\\]+$/.test(data.verifyPath.trim())) {
        return data.verifyPath.trim();
      }
    } catch {}
    return null;
  }

  function createProtocolClient(origin) {
    async function persistCookies(url, setCookies) {
      if (!Array.isArray(setCookies) || !setCookies.length) return;
      for (const line of setCookies) {
        if (typeof line === 'string' && line.trim()) {
          await host.cookies.set(url, line);
        }
      }
    }

    async function rawSend(pathOrUrl, {
      method = 'GET',
      headers = {},
      body,
      bodyEncoding = 'utf8',
      responseEncoding = 'utf8',
      token = '',
      maxBytes,
    } = {}) {
      let currentUrl = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : origin + pathOrUrl;
      let currentMethod = method;
      let currentBody = body;
      let currentBodyEncoding = bodyEncoding;

      for (let attempt = 0; attempt < 2; attempt++) {
        let hopUrl = currentUrl;
        let hopMethod = currentMethod;
        let hopBody = currentBody;
        let hopBodyEncoding = currentBodyEncoding;
        let shouldRetry = false;

        for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
          const timestamp = String(Date.now());
          const canonical = `${hopMethod}\n${hopUrl}\n${timestamp}\n${hopBody ?? ''}`;
          const signature = await host.crypto.hmacSha512(SIGNING_SECRET, canonical, 'hex');
          const cookieHeader = await host.cookies.get(hopUrl);

          const reqHeaders = {
            Accept: responseEncoding === 'base64' ? 'application/octet-stream' : 'application/json',
            'User-Agent': host.runtime.userAgent,
            'X-Protocol-Version': PROTOCOL_VERSION,
            'X-Client-Platform': host.runtime.platform,
            'X-Client-Api': host.runtime.apiVersion,
            'X-Client-Mode': host.runtime.unrestricted ? 'unrestricted' : 'sandbox',
            'X-Timestamp': timestamp,
            'X-Signature': signature,
            ...(token ? {'X-Session-Token': token} : {}),
            ...(cookieHeader ? {Cookie: cookieHeader} : {}),
            ...headers,
          };

          const res = await host.http.request({
            url: hopUrl,
            method: hopMethod,
            headers: reqHeaders,
            ...(hopBody !== undefined ? {body: hopBody, bodyEncoding: hopBodyEncoding} : {}),
            responseEncoding,
            followRedirects: false,
            cookieMode: 'manual',
            ...(maxBytes ? {maxBytes} : {}),
          });

          await persistCookies(hopUrl, res.setCookies);

          if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
            if (hop === MAX_REDIRECT_HOPS) {
              throw host.error('HTTP_ERROR', '重定向次数超过上限');
            }
            hopUrl = resolvePath(originFromUrl(hopUrl), res.headers.location);
            if (res.status === 303 || ((res.status === 301 || res.status === 302) && hopMethod === 'POST')) {
              hopMethod = 'GET';
              hopBody = undefined;
              hopBodyEncoding = 'utf8';
            }
            continue;
          }

          if ((res.status === 429 || res.status === 503) && attempt === 0) {
            const retryAfterMs = parseRetryAfterMs(res.headers);
            if (retryAfterMs !== undefined && retryAfterMs <= MAX_POLITE_RETRY_MS) {
              await host.sleep(retryAfterMs);
              shouldRetry = true;
              break;
            }
          }

          if (res.status === 401) {
            await host.storage.remove(TOKEN_KEY);
            await host.cookies.clear(origin);
            throw host.error('AUTH_REQUIRED', '会话已失效，请重新连接来源');
          }
          if (res.status === 403) {
            const verifyPath = extractVerifyPath(res);
            if (verifyPath) {
              // Hand off to Orbis's visible in-app WebView for manual user verification; never bypass.
              throw host.error('ACCESS_DENIED', '来源需要人工安全校验，请在网页完成验证后重试', {
                verifyUrl: originFromUrl(hopUrl) + verifyPath,
              });
            }
            throw host.error('ACCESS_DENIED', '来源拒绝访问');
          }
          if (res.status === 404) {
            throw host.error('NOT_FOUND', '来源内容不存在');
          }
          if (res.status === 429) {
            throw host.error('RATE_LIMITED', '来源请求过于频繁', {
              retryAfterMs: parseRetryAfterMs(res.headers),
            });
          }
          if (res.status < 200 || res.status >= 300) {
            throw host.error('HTTP_ERROR', '来源暂时不可用（HTTP ' + res.status + '）');
          }
          return {res, finalUrl: hopUrl};
        }

        if (!shouldRetry) break;
      }

      throw host.error('HTTP_ERROR', '请求未能完成');
    }

    async function ensureSession() {
      const cachedToken = await host.storage.get(TOKEN_KEY);
      const cachedRoute = await host.storage.get(ROUTE_KEY);
      if (cachedToken && cachedRoute) {
        return {token: cachedToken, route: cachedRoute};
      }

      const ivHex = toHex(host.random(12));
      const envelope = await host.crypto.aesGcmEncrypt({
        key: HANDSHAKE_KEY,
        iv: ivHex,
        ivEncoding: 'hex',
        aad: 'orbis-proto-v2',
        data: JSON.stringify({
          platform: host.runtime.platform,
          apiVersion: host.runtime.apiVersion,
          ts: Date.now(),
        }),
        outputEncoding: 'base64',
      });
      const encodedBody = await host.crypto.base64Encode(JSON.stringify({iv: ivHex, payload: envelope}));

      const {res, finalUrl} = await rawSend('/v2/handshake', {
        method: 'POST',
        headers: {'Content-Type': 'application/octet-stream', 'X-Payload-Format': 'aes-gcm-v2'},
        body: encodedBody,
        bodyEncoding: 'base64',
      });
      const data = parseJson(res.body);
      if (typeof data.token !== 'string' || !data.token.trim()) {
        throw host.error('PARSE_ERROR', '握手响应缺少有效令牌');
      }
      const route = typeof data.route === 'string' && data.route.startsWith('/')
        ? data.route.replace(/\/+$/, '')
        : '/v2';
      const tokenTtl = Number.isFinite(data.ttlMs) && data.ttlMs > 0 ? data.ttlMs : TOKEN_TTL_MS;
      await host.storage.set(TOKEN_KEY, data.token.trim(), {ttlMs: tokenTtl});
      await host.storage.set(ROUTE_KEY, route, {ttlMs: ROUTE_TTL_MS});
      // Preserve negotiated edge origin metadata if handshake redirected within allowed host.
      const resolvedOrigin = originFromUrl(finalUrl);
      if (resolvedOrigin !== origin) {
        await host.storage.set('proto:edge', resolvedOrigin, {ttlMs: ROUTE_TTL_MS});
      }
      return {token: data.token.trim(), route};
    }

    return {
      async requestJson(subPath, options = {}) {
        const {token, route} = await ensureSession();
        const {res} = await rawSend(route + subPath, {...options, token});
        return parseJson(res.body);
      },
      async requestGzipJson(subPath, options = {}) {
        const {token, route} = await ensureSession();
        const {res} = await rawSend(route + subPath, {
          ...options,
          token,
          responseEncoding: 'base64',
          headers: {'X-Accept-Encoding': 'gzip+base64', ...(options.headers ?? {})},
        });
        const plain = await host.crypto.gzipDecompress(res.body);
        return parseJson(plain);
      },
    };
  }

  function clientFor(input) {
    const origin = cleanOrigin(input?.settings?.baseUrl || input?.baseUrl || DEFAULT_BASE);
    return {origin, client: createProtocolClient(origin)};
  }

  function toItem(origin, row) {
    return {
      id: String(row.id),
      title: String(row.title),
      url: origin + '/v2/items/' + encodeURIComponent(String(row.id)),
      ...(row.cover ? {cover: {url: row.cover}} : {}),
      ...(row.authors ? {authors: row.authors} : {}),
    };
  }

  return {
    async settings() {
      return {
        items: [{
          key: 'baseUrl',
          title: '自定义协议服务地址',
          description: '替换为你的获授权服务地址；本地联调可填 http://127.0.0.1:8080 并启用非沙箱模式',
          role: 'baseUrl',
          type: 'text',
          defaultValue: DEFAULT_BASE,
        }],
      };
    },
    async latest(input = {}) {
      const pageNumber = requirePage(input.page);
      const {origin, client} = clientFor(input);
      const data = await client.requestJson('/latest?page=' + pageNumber, {method: 'GET'});
      return {items: data.items.map(row => toItem(origin, row)), nextPage: data.nextPage};
    },
    async search(input = {}) {
      if (typeof input.query !== 'string') throw host.error('BAD_INPUT', '搜索词必须是文字');
      const pageNumber = requirePage(input.page);
      const {origin, client} = clientFor(input);
      const data = await client.requestJson('/search', {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({query: input.query, page: pageNumber}),
      });
      return {items: data.items.map(row => toItem(origin, row)), nextPage: data.nextPage};
    },
    async detail(input = {}) {
      const itemId = requireId(input.itemId);
      const {origin, client} = clientFor(input);
      const data = await client.requestJson('/items/' + encodeURIComponent(itemId), {method: 'GET'});
      return {
        ...toItem(origin, data),
        id: itemId,
        description: data.description,
        authors: data.authors,
      };
    },
    async chapters(input = {}) {
      const itemId = requireId(input.itemId);
      const pageNumber = requirePage(input.page);
      const {client} = clientFor(input);
      const data = await client.requestJson('/items/' + encodeURIComponent(itemId) + '/chapters?page=' + pageNumber, {
        method: 'GET',
      });
      return {
        items: data.items.map(row => ({id: String(row.id), title: String(row.title)})),
        nextPage: data.nextPage,
      };
    },
    async read(input = {}) {
      const itemId = requireId(input.itemId);
      const chapterId = requireId(input.chapterId);
      const {client} = clientFor(input);
      const encoded = await host.crypto.base64Encode(JSON.stringify({itemId, chapterId}));
      const data = await client.requestGzipJson('/chapters/read', {
        method: 'POST',
        headers: {'Content-Type': 'application/octet-stream'},
        body: encoded,
        bodyEncoding: 'base64',
        maxBytes: 4 * 1024 * 1024,
      });
      return {
        kind: 'novel',
        blocks: data.blocks.map(block => block.type === 'image'
          ? {type: 'image', resource: {url: block.url}}
          : {type: 'paragraph', text: block.text}),
      };
    },
  };
}
