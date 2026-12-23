#!/usr/bin/env node
// Four-stage live smoke test CLI for Orbis 0.1 connectors.
// Mirrors Orbis's in-app 来源检测 (PluginHealthCheck) in an isolated Node VM sandbox.
import {readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import vm from 'node:vm';
import {validatePackageFiles} from '../market/package.mjs';
import {createCacheStore, createCookieStore, createTestHost, resolveParagraphIds} from '../sdk/host-helpers.mjs';
import {originMatches, unrestrictedUrlMatches, validateCommentSummary, validateMethods, validateOpaqueAccountId, validateProxyResponse, validateRatingResult, validateResource, validateResult} from '../sdk/validate.mjs';

const USAGE = [
  '用法：',
  '  npm run smoke -- <plugin-dir> [选项]',
  '  node scripts/smoke.mjs <plugin-dir> [--query=关键词] [--settings=\'{"key":"val"}\'] [--unrestricted]',
  '',
  '选项：',
  '  --query <文本>                搜索关键词（仅支持搜索的连接器必填；支持 browse 或 --search-filter 时可选）',
  '  --search-filter <JSON>        传入 search() 的多维筛选对象，例如 \'{"genre":["scifi"]}\'',
  '  --search-field <字段>         search() 的检索字段（author | tag | title | all）',
  '  --author-id <ID>              传入 search() 的 authorId（配合 --search-field=author 使用）',
  '  --tag-id <ID>                 传入 search() 的 tagId（配合 --search-field=tag 使用）',
  '  --settings <JSON>             传入插件设置的 JSON 对象，例如 \'{"line":"main","region":"0"}\'',
  '  --sub-source <ID>             指定多子源扩展的 subSourceId（用于账号收藏夹/同步/动作探测）',
  '  --item <itemId>               指定第 3 步详情与目录使用的作品 ID（默认取列表第一项）',
  '  --chapter <id>                指定第 4 步阅读或解析使用的章节 ID（默认取目录第一项）',
  '  --rating-title <标题>         评分查询标题（声明 ratings 能力时使用，默认中立测试词「星海来信」）',
  '  --rating-year <年份>          评分查询年份（可选，如 2026）',
  '  --rating-media <类型>         评分查询媒体类型（video | novel | manga | audio，默认取清单 mediaType）',
  '  --proxy-path <路径>           显式探测插件导出的 proxy(input, host) 钩子（如 /stream.mp4 或 /index.m3u8）',
  '  --proxy-params <JSON>         传入 proxy() 的 params JSON 对象（配合 --proxy-path 使用）',
  '  --proxy-range <Range>         自定义 proxy() GET 探测使用的 Range 头（默认 bytes=0-16383）',
  '  --probe-login-ui              在第 1 步校验 loginUi() 返回结构与多子源凭据声明',
  '  --probe-account-collections   探测 accountCollections() 远端收藏夹列表与 canCreate 契约',
  '  --mutate-collection <JSON>    探测 mutateCollection()（如 \'{"collectionId":"fav","action":"add"}\'）',
  '  --sync-event <事件>           探测 syncAccountState()（如 favorite | progress | history | bookshelf | watchLater）',
  '  --sync-active <true|false>    配合 --sync-event 传入 active 布尔值',
  '  --sync-progress <0..1>        配合 --sync-event 传入 progress 归一化进度（0..1）',
  '  --probe-item-actions          探测 itemActions() 条目上下文动作与 picker/confirm 契约',
  '  --action-placement <位置>     配合 --probe-item-actions 指定位置（contextMenu | detail | player，默认 detail）',
  '  --run-item-action <actionId>  探测 runItemAction() 执行指定条目动作',
  '  --action-options <id1,id2>    配合 --run-item-action 传入逗号分隔的 selectedOptionIds',
  '  --probe-comments              探测阅读器评论协议（commentSummary 与章评/段评/页评 reviews）',
  '  --para-id <ID>                配合 --probe-comments 指定段评 paraId（未指定时自动取汇总首段或 0）',
  '  --para-index <序号>           配合 --probe-comments 指定 0-based 正文段号 paraIndex',
  '  --page-index <序号>           配合 --probe-comments 指定 0-based 漫画页号 pageIndex',
  '  --timeout <毫秒>              单次网络请求超时时间（默认 15000）',
  '  --unrestricted                非沙箱宽松网络模式（允许 http://、本机/局域网、自定义方法/请求头、',
  '  --no-sandbox                  followRedirects:false、base64 载荷、cookieMode:"manual" 及完整响应头）',
  '  -H, --header <Key:Val>        附加默认请求头，可重复指定（用于本地联调自定义协议头）',
  '  --cookie <Cookie串>           附加默认会话 Cookie（用于本地带会话联调）',
  '  --skip-media                  跳过封面、插图、整本电子书与音视频流的可达性探测',
  '  --json                        以 JSON 格式输出完整检测报告',
  '  --help                        显示帮助',
].join('\n');

const VALID_RATING_MEDIA = new Set(['novel', 'manga', 'video', 'audio']);
const VALID_SEARCH_FIELDS = new Set(['author', 'tag', 'title', 'all']);
const VALID_ACTION_PLACEMENTS = new Set(['contextMenu', 'detail', 'player']);
const DEFAULT_RATING_TITLE = '星海来信';

const PUBLIC_HEADERS = new Set(['referer', 'accept', 'accept-language', 'user-agent', 'origin']);
const FORBIDDEN_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'range', 'accept-encoding']);
const FORBIDDEN_UNRESTRICTED_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);
const UNRESTRICTED_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD']);
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const TOKEN_HEADER = /^[a-z0-9!#$%&'*+.^_`|~-]+$/;

function parseHeaderEntries(entries = []) {
  const parsed = {};
  for (const raw of entries) {
    const idx = String(raw).indexOf(':');
    if (idx <= 0) throw new Error(`无效的 --header 参数（格式需为 Key:Value）：${raw}`);
    const key = raw.slice(0, idx).trim();
    const val = raw.slice(idx + 1).trim();
    if (!key || !TOKEN_HEADER.test(key.toLowerCase()) || /[\r\n\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(val)) {
      throw new Error(`无效的 --header 参数：${raw}`);
    }
    parsed[key] = val;
  }
  return parsed;
}

function mergeDefaultHeaders(defaults, explicit) {
  const out = {...explicit};
  const existingLower = new Set(Object.keys(out).map(k => k.toLowerCase()));
  for (const [k, v] of Object.entries(defaults ?? {})) {
    if (!existingLower.has(k.toLowerCase())) {
      out[k] = v;
      existingLower.add(k.toLowerCase());
    }
  }
  return out;
}

function combineCookieStrings(baseCookie, jarCookie) {
  if (!baseCookie) return jarCookie;
  if (!jarCookie) return baseCookie;
  const merged = new Map();
  for (const raw of [baseCookie, jarCookie]) {
    for (const part of String(raw).split(';')) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      merged.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }
  return [...merged.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function allowedRequestHeader(key, accountHeaders) {
  const lower = key.toLowerCase();
  if (PUBLIC_HEADERS.has(lower) || lower === 'content-type' || lower === 'cookie') return true;
  return Boolean(
    accountHeaders &&
    TOKEN_HEADER.test(lower) &&
    !FORBIDDEN_HEADERS.has(lower) &&
    !lower.startsWith('proxy-')
  );
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function looksLikeImage(bytes, contentType = '') {
  if (bytes.length < 4) return false;
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json')) return false;
  // JPEG, PNG, GIF, RIFF/WebP, AVIF/HEIF (ftyp), BMP, SVG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes.length >= 12 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return true;
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return true;
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true;
  return ct.startsWith('image/');
}

function extractOriginsFromSettings(settings) {
  const extra = [];
  for (const value of Object.values(settings ?? {})) {
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (!/^https:\/\//i.test(trimmed)) continue;
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')) {
        extra.push(u.origin);
      }
    } catch {}
  }
  return extra;
}

/**
 * Evaluate a connector ES module inside a clean Node VM context (no process,
 * fetch, URL, Buffer, fs, or timers), approximating Orbis's QuickJS / JSC sandbox.
 */
async function instantiateInSandbox(sourceText, filename, host) {
  const transformed = rewriteDefaultExport(sourceText);
  if (transformed) {
    const sandbox = vm.createContext({
      console: {log() {}, warn() {}, error() {}},
    });
    const factory = new vm.Script(transformed + '\n__orbisDefaultExport;', {filename}).runInContext(sandbox);
    if (typeof factory !== 'function') {
      throw new Error('入口文件必须 default export 一个 createPlugin(host) 工厂函数');
    }
    return factory(host);
  }
  // Fallback for multi-export ES modules that cannot be rewritten with simple export-default replacement.
  const {default: createPlugin} = await import('data:text/javascript;base64,' + Buffer.from(sourceText, 'utf8').toString('base64'));
  if (typeof createPlugin !== 'function') {
    throw new Error('入口文件必须 default export 一个 createPlugin(host) 工厂函数');
  }
  return createPlugin(host);
}

function rewriteDefaultExport(source) {
  // Refuse any static import statements (Orbis connectors must be self-contained).
  if (/^\s*import\s+(?:[\w*{}\s,]+\s+from\s+)?['"]/m.test(source)) {
    throw new Error('连接器 index.js 必须是自包含文件，不允许使用 import 语句');
  }
  const fnDecl = /^([ \t]*)export\s+default\s+(async\s+)?function\s*(\*)?\s*([A-Za-z_$][\w$]*)?\s*\(/m;
  if (fnDecl.test(source)) {
    return source.replace(fnDecl, (_, indent = '', asyncKw = '', star = '', name = '') =>
      `${indent}const __orbisDefaultExport = ${asyncKw}function${star} ${name}(`);
  }
  const exprDecl = /^([ \t]*)export\s+default\s+/m;
  if (exprDecl.test(source)) {
    return source.replace(exprDecl, (_, indent = '') => `${indent}const __orbisDefaultExport = `);
  }
  return null;
}

function createLiveHost({
  manifest,
  extraOrigins = [],
  settings = {},
  timeoutMs = 15000,
  fetchImpl = fetch,
  unrestricted = false,
  defaultHeaders = {},
  defaultCookie = '',
}) {
  const effectiveManifest = {
    ...manifest,
    permissions: {
      network: {
        origins: [...new Set([...manifest.permissions.network.origins, ...extraOrigins])],
      },
    },
  };
  const accountHeaders = Boolean(manifest.features?.includes('account'));
  const allowed = url => unrestricted
    ? unrestrictedUrlMatches(url)
    : typeof url === 'string' && URL.canParse(url) && originMatches(effectiveManifest.permissions.network.origins, url);
  const cookieStore = createCookieStore({allowed, unrestricted});
  const cacheStore = createCacheStore();
  let requestCount = 0;
  let stageController = null;

  function extractSetCookies(res) {
    return typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
  }

  async function doFetch(url, options) {
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await fetchImpl(url, {
          ...options,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        lastErr = err;
        const code = err?.cause?.code || err?.code;
        if (attempt === 0 && (code === 'UND_ERR_SOCKET' || code === 'ECONNRESET')) continue;
        throw err;
      }
    }
    throw lastErr;
  }

  async function readResponseBytes(res, {sampleBytes = 0, maxBytes = 0} = {}) {
    if (sampleBytes && res.body) {
      const buf = new Uint8Array(sampleBytes);
      let offset = 0;
      for await (const chunk of res.body) {
        const part = chunk.subarray(0, sampleBytes - offset);
        buf.set(part, offset);
        offset += part.length;
        if (offset === sampleBytes) break;
      }
      return buf.subarray(0, offset);
    }
    if (maxBytes && res.body) {
      const chunks = [];
      let total = 0;
      for await (const chunk of res.body) {
        total += chunk.byteLength;
        if (total > maxBytes) {
          throw baseHost.error('HTTP_ERROR', `响应体超出 maxBytes (${maxBytes}) 限制`);
        }
        chunks.push(chunk);
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return out;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (maxBytes && buf.byteLength > maxBytes) {
      throw baseHost.error('HTTP_ERROR', `响应体超出 maxBytes (${maxBytes}) 限制`);
    }
    return buf;
  }

  async function performHttp(input, {sampleBytes = 0, extraHeaders = {}} = {}) {
    const requestLimit = unrestricted ? 128 : 64;
    if (++requestCount > requestLimit) {
      throw baseHost.error('REQUEST_LIMIT', `单次调用的网络请求超过 ${requestLimit} 次限制`);
    }
    let method = unrestricted ? String(input.method ?? 'GET').toUpperCase() : (input.method ?? 'GET');
    if (unrestricted) {
      if (!UNRESTRICTED_METHODS.has(method)) {
        throw baseHost.error('PERMISSION_DENIED', `不支持的 HTTP 方法：${method}`);
      }
    } else if (!['GET', 'POST'].includes(method)) {
      throw baseHost.error('PERMISSION_DENIED', '仅支持 GET 或 POST');
    }

    const followRedirects = input.followRedirects ?? true;
    const cookieMode = input.cookieMode ?? 'isolated';
    const bodyEncoding = input.bodyEncoding ?? 'utf8';
    const maxBytes = input.maxBytes ?? (unrestricted ? 32 * 1024 * 1024 : 8 * 1024 * 1024);

    let currentUrl = input.url;
    const pluginHeaders = {};
    for (const [k, v] of Object.entries(input.headers ?? {})) {
      const lower = k.toLowerCase();
      if (unrestricted) {
        if (!TOKEN_HEADER.test(lower) || FORBIDDEN_UNRESTRICTED_HEADERS.has(lower) || lower.startsWith('proxy-')) {
          throw baseHost.error('PERMISSION_DENIED', `请求头 "${k}" 不受允许`);
        }
      } else if (!allowedRequestHeader(k, accountHeaders)) {
        throw baseHost.error(
          'PERMISSION_DENIED',
          `请求头 "${k}" 不受 Orbis 支持（非公共请求头需在 manifest.features 中声明 "account"；本地自定义协议头联调可使用 --unrestricted）`
        );
      }
      pluginHeaders[k] = v;
    }
    const reqHeaders = Object.assign(mergeDefaultHeaders(defaultHeaders, pluginHeaders), extraHeaders);
    const initialOrigin = new URL(currentUrl).origin;
    let bodyPayload = BODY_METHODS.has(method) && input.body !== undefined
      ? (bodyEncoding === 'base64' ? Buffer.from(input.body, 'base64') : input.body)
      : undefined;

    for (let hop = 0; hop < 6; hop++) {
      if (unrestricted) {
        if (!unrestrictedUrlMatches(currentUrl)) {
          throw baseHost.error('PERMISSION_DENIED', '拒绝访问非法地址：' + currentUrl);
        }
      } else if (!originMatches(effectiveManifest.permissions.network.origins, currentUrl)) {
        throw baseHost.error('PERMISSION_DENIED', '域名未在 manifest.permissions.network.origins 中授权：' + currentUrl);
      }
      const origin = new URL(currentUrl).origin;
      let hdrs;
      if (origin === initialOrigin) {
        hdrs = {...reqHeaders};
      } else if (unrestricted) {
        hdrs = Object.fromEntries(Object.entries(reqHeaders).filter(([k]) => {
          const lower = k.toLowerCase();
          if (cookieMode === 'shared') return lower !== 'authorization';
          return lower !== 'authorization' && lower !== 'cookie';
        }));
      } else {
        hdrs = {};
      }
      if (!Object.keys(hdrs).some(k => k.toLowerCase() === 'connection')) {
        hdrs['Connection'] = 'close';
      }
      if (cookieMode !== 'manual') {
        const hasCookie = Object.keys(hdrs).some(k => k.toLowerCase() === 'cookie');
        const combined = combineCookieStrings(defaultCookie, cookieStore.readForRequest(currentUrl, cookieMode));
        if (combined && !hasCookie) {
          hdrs['Cookie'] = combined;
        }
      }

      let res;
      try {
        res = await doFetch(currentUrl, {
          method,
          headers: hdrs,
          body: BODY_METHODS.has(method) ? bodyPayload : undefined,
          redirect: 'manual',
        });
      } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
          throw baseHost.error('TIMEOUT', `请求超时（>${timeoutMs}ms）：${currentUrl}`);
        }
        throw baseHost.error('HTTP_ERROR', `网络连接失败（${err?.cause?.code || err?.message || 'unknown'}）：${currentUrl}`);
      }

      const setCookies = extractSetCookies(res);
      if (cookieMode !== 'manual') {
        cookieStore.ingestResponse(currentUrl, cookieMode, setCookies);
      }

      if ([301, 302, 303, 307, 308].includes(res.status) && followRedirects) {
        if (hop === 5) break;
        if (!unrestricted && method !== 'GET') {
          throw baseHost.error('ACCESS_DENIED', 'POST 请求重定向未被重放');
        }
        const location = res.headers.get('location');
        if (!location) throw baseHost.error('HTTP_ERROR', '重定向响应缺少 Location');
        const nextUrl = new URL(location, currentUrl);
        if (!unrestricted && nextUrl.protocol !== 'https:') {
          throw baseHost.error('PERMISSION_DENIED', '拒绝跳转到非 HTTPS 地址：' + nextUrl.href);
        }
        if (unrestricted && !unrestrictedUrlMatches(nextUrl.href)) {
          throw baseHost.error('PERMISSION_DENIED', '拒绝跳转到非法地址：' + nextUrl.href);
        }
        if (unrestricted && (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST'))) {
          method = 'GET';
          bodyPayload = undefined;
        }
        currentUrl = nextUrl.href;
        continue;
      }

      const buf = method === 'HEAD'
        ? new Uint8Array(0)
        : await readResponseBytes(res, {sampleBytes, maxBytes});
      const headers = {};
      res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
      return {status: res.status, headers, setCookies, body: buf, url: currentUrl, finalUrl: currentUrl, protocol: 'http/1.1'};
    }
    throw baseHost.error('HTTP_ERROR', '重定向次数超过 5 次限制');
  }

  const baseHost = createTestHost({
    manifest: effectiveManifest,
    unrestricted,
    manageCookies: false,
    cookieStore,
    cacheStore,
    runtime: {platform: 'node', userAgent: 'Orbis-Connector-Host/0.1'},
    getSignal: () => stageController?.signal,
    async request(input) {
      return performHttp(input);
    },
  });

  // Expose full Orbis Host API (http, cache, storage, crypto, cookies, runtime, sleep, html, charset) plus frozen settings.
  const host = {
    ...baseHost,
    settings: Object.freeze({...settings}),
  };

  async function probeResource(resource, {mediaKind = 'image', hls = false} = {}) {
    validateResource(resource, effectiveManifest, {stream: mediaKind === 'stream', unrestricted});
    const ebook = mediaKind === 'epub' || mediaKind === 'txt';
    const extraHeaders = ebook || (mediaKind === 'stream' && !hls) ? {Range: 'bytes=0-16383'} : {};
    const t0 = Date.now();
    const res = await performHttp(
      {url: resource.url, method: 'GET', headers: resource.headers ?? {}},
      {sampleBytes: ebook ? 16384 : 0, extraHeaders}
    );
    const latencyMs = Date.now() - t0;
    const bytes = res.body;
    const ct = res.headers['content-type'] || '';
    if (res.status !== 200 && res.status !== 206) {
      throw baseHost.error('HTTP_ERROR', `资源响应异常（HTTP ${res.status}）`);
    }
    if (!bytes.length) {
      throw baseHost.error('OUTPUT_INVALID', '资源返回空数据');
    }
    if (mediaKind === 'image' && !looksLikeImage(bytes, ct)) {
      throw baseHost.error('PARSE_ERROR', `资源不是有效图片（Content-Type: ${ct || '未知'}）`);
    }
    if (ebook) {
      if (/text\/html|application\/json/i.test(ct) ||
          (mediaKind === 'epub' && !(bytes[0] === 0x50 && bytes[1] === 0x4b))) {
        throw baseHost.error('PARSE_ERROR', '电子书地址未返回预期文件，请检查格式和登录状态');
      }
      return {status: res.status, contentType: ct, bytes: bytes.length, latencyMs};
    }
    if (mediaKind === 'stream') {
      if (hls) {
        const text = new TextDecoder('utf-8').decode(bytes.subarray(0, 4096));
        if (!text.includes('#EXTM3U')) {
          throw baseHost.error('PARSE_ERROR', 'HLS 播放列表缺少 #EXTM3U 头');
        }
      } else if (ct.toLowerCase().includes('text/html') || ct.toLowerCase().includes('application/json')) {
        throw baseHost.error('PARSE_ERROR', `媒体地址返回了非音视频内容（${ct}）`);
      }
    }
    return {status: res.status, contentType: ct, bytes: bytes.length, latencyMs, url: res.finalUrl};
  }

  async function probeProxy(plugin, {path = '/stream', params = {}, range, hls = false, methodInput}) {
    if (typeof plugin.proxy !== 'function') {
      throw baseHost.error('UNSUPPORTED_METHOD', '插件未导出 proxy(input, host) 方法');
    }
    const normalized = String(path || '/stream').startsWith('/') ? String(path || '/stream') : '/' + String(path);
    const parsedUrl = new URL(normalized, 'http://127.0.0.1');
    const cleanPath = parsedUrl.pathname;
    const subPath = cleanPath.replace(/^\/+/, '');
    const query = Object.fromEntries(parsedUrl.searchParams.entries());
    const t0 = Date.now();

    requestCount = 0;
    const headReq = methodInput({method: 'HEAD', path: cleanPath, subPath, headers: {}, query, params});
    const headRes = validateProxyResponse(
      await plugin.proxy(headReq, host),
      effectiveManifest,
      {unrestricted}
    );
    const headStatus = headRes.status ?? 200;
    if (headStatus < 200 || headStatus >= 400) {
      throw baseHost.error('HTTP_ERROR', `proxy HEAD 响应异常（HTTP ${headStatus}）`);
    }

    requestCount = 0;
    const rangeHeader = range ?? (hls ? undefined : 'bytes=0-16383');
    const getReq = methodInput({
      method: 'GET',
      path: cleanPath,
      subPath,
      ...(rangeHeader ? {range: rangeHeader} : {}),
      headers: rangeHeader ? {range: rangeHeader} : {},
      query,
      params,
    });
    const getRes = validateProxyResponse(
      await plugin.proxy(getReq, host),
      effectiveManifest,
      {unrestricted}
    );
    const status = getRes.status ?? 200;
    if (status !== 200 && status !== 206) {
      throw baseHost.error('HTTP_ERROR', `proxy GET 响应异常（HTTP ${status}）`);
    }

    const resHeaders = Object.fromEntries(
      Object.entries(getRes.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
    );
    const contentType = getRes.contentType || resHeaders['content-type'] || '';
    let bytes;
    let mode;
    let released = false;

    if (getRes.bodyCacheKey !== undefined) {
      mode = 'cache';
      const locked = cacheStore.acquire(getRes.bodyCacheKey);
      if (!locked) {
        throw baseHost.error('OUTPUT_INVALID', `proxy 返回的 bodyCacheKey 不存在或已过期：${getRes.bodyCacheKey}`);
      }
      try {
        const offset = getRes.offset ?? 0;
        if (offset > locked.length) {
          throw baseHost.error('OUTPUT_INVALID', 'proxy offset 超出缓存字节长度');
        }
        const end = getRes.length === undefined ? locked.length : Math.min(locked.length, offset + getRes.length);
        bytes = Buffer.from(locked.subarray(offset, end));
      } finally {
        cacheStore.release(getRes.bodyCacheKey, {removeAfter: Boolean(getRes.releaseAfterSend)});
      }
      if (getRes.releaseAfterSend) {
        released = !(await host.cache.has(getRes.bodyCacheKey));
        if (!released) {
          throw baseHost.error('OUTPUT_INVALID', 'releaseAfterSend: true 发送完成后缓存键未被释放');
        }
      }
    } else if (getRes.bodyBase64 !== undefined) {
      mode = 'base64';
      bytes = Buffer.from(getRes.bodyBase64, 'base64');
    } else if (getRes.body !== undefined) {
      mode = 'text';
      bytes = Buffer.from(getRes.body, 'utf8');
    } else if (getRes.upstream !== undefined) {
      mode = 'upstream';
      const upstream = await probeResource(getRes.upstream, {mediaKind: 'stream', hls});
      return {
        path: cleanPath,
        headStatus,
        status,
        upstreamStatus: upstream.status,
        contentType: contentType || upstream.contentType,
        bytes: upstream.bytes,
        mode,
        releaseAfterSend: false,
        released: false,
        latencyMs: Date.now() - t0,
      };
    } else {
      throw baseHost.error('OUTPUT_INVALID', 'proxy GET 响应必须提供 body、bodyBase64、bodyCacheKey 或 upstream');
    }

    if (!bytes.length) {
      throw baseHost.error('OUTPUT_INVALID', 'proxy 返回空数据');
    }
    if (hls) {
      const text = new TextDecoder('utf-8').decode(bytes.subarray(0, 4096));
      if (!text.includes('#EXTM3U')) {
        throw baseHost.error('PARSE_ERROR', 'proxy 返回的 HLS 播放列表缺少 #EXTM3U 头');
      }
    }

    return {
      path: cleanPath,
      headStatus,
      status,
      contentType,
      bytes: bytes.length,
      mode,
      contentRange: resHeaders['content-range'] ?? null,
      releaseAfterSend: Boolean(getRes.releaseAfterSend),
      released,
      latencyMs: Date.now() - t0,
    };
  }

  return {
    host,
    cacheStore,
    effectiveManifest,
    resetCounter() { requestCount = 0; },
    beginStage(externalSignal) {
      stageController?.abort();
      stageController = new AbortController();
      if (externalSignal) {
        if (externalSignal.aborted) stageController.abort();
        else externalSignal.addEventListener('abort', () => stageController?.abort(), {once: true});
      }
    },
    endStage() {
      stageController?.abort();
      stageController = null;
    },
    probeResource,
    probeProxy,
  };
}

export async function smokePlugin(pluginDir, options = {}) {
  const dir = resolve(pluginDir);
  const query = typeof options.query === 'string' ? options.query.trim() : '';
  const searchFilter = options.searchFilter && typeof options.searchFilter === 'object' && !Array.isArray(options.searchFilter)
    ? options.searchFilter
    : null;
  const searchField = typeof options.searchField === 'string' ? options.searchField.trim() : '';
  const authorId = typeof options.authorId === 'string' ? options.authorId.trim() : '';
  const tagId = typeof options.tagId === 'string' ? options.tagId.trim() : '';
  if (searchField && !VALID_SEARCH_FIELDS.has(searchField)) {
    throw new Error('--search-field 仅支持 author | tag | title | all');
  }
  const subSourceId = typeof options.subSourceId === 'string' && options.subSourceId.trim()
    ? validateOpaqueAccountId(options.subSourceId.trim(), '--sub-source 必须为 1..128 个无控制字符', 128)
    : undefined;
  const ratingTitle = typeof options.ratingTitle === 'string' ? options.ratingTitle.trim() : '';
  const ratingYear = typeof options.ratingYear === 'string' ? options.ratingYear.trim() : '';
  const ratingMedia = typeof options.ratingMedia === 'string' ? options.ratingMedia.trim() : '';
  const proxyPath = typeof options.proxyPath === 'string' ? options.proxyPath.trim() : '';
  const proxyParams = options.proxyParams && typeof options.proxyParams === 'object' ? options.proxyParams : {};
  const proxyRange = typeof options.proxyRange === 'string' && options.proxyRange.trim() ? options.proxyRange.trim() : undefined;
  const probeLoginUi = Boolean(options.probeLoginUi);
  const probeAccountCollections = Boolean(options.probeAccountCollections);
  const mutateCollectionSpec = options.mutateCollection && typeof options.mutateCollection === 'object' && !Array.isArray(options.mutateCollection)
    ? options.mutateCollection
    : null;
  const syncEvent = typeof options.syncEvent === 'string' ? options.syncEvent.trim() : '';
  const syncActive = typeof options.syncActive === 'boolean' ? options.syncActive : undefined;
  const syncProgress = typeof options.syncProgress === 'number' && Number.isFinite(options.syncProgress) ? options.syncProgress : undefined;
  if (syncProgress !== undefined && (syncProgress < 0 || syncProgress > 1)) {
    throw new Error('--sync-progress 必须在 0 到 1 之间');
  }
  const probeItemActions = Boolean(options.probeItemActions);
  const actionPlacement = typeof options.actionPlacement === 'string' && options.actionPlacement.trim()
    ? options.actionPlacement.trim()
    : 'detail';
  if (!VALID_ACTION_PLACEMENTS.has(actionPlacement)) {
    throw new Error('--action-placement 仅支持 contextMenu | detail | player');
  }
  const runItemActionId = typeof options.runItemAction === 'string' && options.runItemAction.trim()
    ? validateOpaqueAccountId(options.runItemAction.trim(), '--run-item-action 必须为 1..128 个无控制字符', 128)
    : '';
  const actionOptionIds = Array.isArray(options.actionOptions)
    ? options.actionOptions.map(v => validateOpaqueAccountId(String(v).trim(), '--action-options 含无效选项 ID', 128))
    : [];
  const probeComments = Boolean(options.probeComments);
  const paraId = typeof options.paraId === 'string' && options.paraId.trim()
    ? validateOpaqueAccountId(options.paraId.trim(), '--para-id 必须为 1..128 个无控制字符', 128)
    : undefined;
  const paraIndex = options.paraIndex !== undefined && options.paraIndex !== null
    ? options.paraIndex
    : undefined;
  if (paraIndex !== undefined && (!Number.isSafeInteger(paraIndex) || paraIndex < 0)) {
    throw new Error('--para-index 必须为非负整数');
  }
  const pageIndex = options.pageIndex !== undefined && options.pageIndex !== null
    ? options.pageIndex
    : undefined;
  if (pageIndex !== undefined && (!Number.isSafeInteger(pageIndex) || pageIndex < 0)) {
    throw new Error('--page-index 必须为非负整数');
  }
  if (ratingMedia && !VALID_RATING_MEDIA.has(ratingMedia)) {
    throw new Error('--rating-media 仅支持 video | novel | manga | audio');
  }
  const userSettings = options.settings && typeof options.settings === 'object' ? options.settings : {};
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 15000;
  const skipMedia = Boolean(options.skipMedia);
  const unrestricted = Boolean(options.unrestricted);
  const mode = unrestricted ? 'unrestricted' : 'sandbox';
  const defaultHeaders = options.headers && typeof options.headers === 'object' ? options.headers : {};
  const defaultCookie = typeof options.cookie === 'string' ? options.cookie.trim() : '';
  const fetchImpl = options.fetchImpl ?? fetch;
  const validateOpts = {unrestricted};

  const stages = [];
  const totalStart = Date.now();
  let manifest = null;
  let plugin = null;
  let runtime = null;
  let effectiveSettings = {...userSettings};

  function methodInput(fields = {}) {
    const input = {...fields, settings: effectiveSettings};
    if (manifest.baseUrl) {
      input.baseUrl = manifest.baseUrl;
      input.activeOrigin = new URL(manifest.baseUrl).origin;
    }
    return input;
  }

  async function runStage(id, title, fn) {
    const t0 = Date.now();
    runtime?.beginStage(options.signal);
    try {
      const detail = await fn();
      const stage = {id, title, status: 'passed', latencyMs: Date.now() - t0, ...detail};
      stages.push(stage);
      return stage;
    } catch (err) {
      const stage = {
        id,
        title,
        status: 'failed',
        latencyMs: Date.now() - t0,
        code: err?.code || 'ERROR',
        message: err?.message || String(err),
      };
      stages.push(stage);
      return stage;
    } finally {
      runtime?.endStage();
    }
  }

  // Stage 1: manifest, syntax, sandbox instantiation, methods, settings & filters schema
  const s1 = await runStage(1, 'manifest & check', async () => {
    const [manifestBytes, sourceBytes] = await Promise.all([
      readFile(join(dir, 'manifest.json')),
      readFile(join(dir, 'index.js')),
    ]);
    manifest = validatePackageFiles(manifestBytes, sourceBytes, validateOpts);
    const sourceText = sourceBytes.toString('utf8');

    const extraOrigins = extractOriginsFromSettings(userSettings);
    runtime = createLiveHost({
      manifest, extraOrigins, settings: userSettings, timeoutMs, fetchImpl,
      unrestricted, defaultHeaders, defaultCookie,
    });
    runtime.beginStage(options.signal);
    plugin = validateMethods(await instantiateInSandbox(sourceText, join(dir, 'index.js'), runtime.host), manifest);

    let settingsCount = 0;
    let lineSettings = [];
    if (typeof plugin.settings === 'function') {
      runtime.resetCounter();
      const input = methodInput();
      const settingsRes = validateResult('settings', await plugin.settings(input), runtime.effectiveManifest, input, validateOpts);
      settingsCount = settingsRes.items.length;
      lineSettings = settingsRes.items.filter(item => item.role === 'line').map(item => item.key);
      const defaults = {};
      for (const field of settingsRes.items) {
        if (field.defaultValue !== undefined) defaults[field.key] = String(field.defaultValue);
      }
      effectiveSettings = {...defaults, ...userSettings};
      // Rebuild host if default/user settings introduced any HTTPS origin
      const mergedOrigins = extractOriginsFromSettings(effectiveSettings);
      if (mergedOrigins.length > extraOrigins.length) {
        runtime.endStage();
        runtime = createLiveHost({
          manifest, extraOrigins: mergedOrigins, settings: effectiveSettings, timeoutMs, fetchImpl,
          unrestricted, defaultHeaders, defaultCookie,
        });
        runtime.beginStage(options.signal);
        plugin = validateMethods(await instantiateInSandbox(sourceText, join(dir, 'index.js'), runtime.host), manifest);
      }
    }

    let filterGroups = [];
    if (manifest.features?.includes('filters')) {
      runtime.resetCounter();
      const input = methodInput({filter: {}});
      const fRes = validateResult('filters', await plugin.filters(input), runtime.effectiveManifest, input, validateOpts);
      filterGroups = Object.keys(fRes.items);
    }

    let loginUiInfo = null;
    if (probeLoginUi && typeof plugin.loginUi === 'function') {
      runtime.resetCounter();
      const input = methodInput(subSourceId ? {subSourceId} : {});
      const uiRes = validateResult('loginUi', await plugin.loginUi(input), runtime.effectiveManifest, input, validateOpts);
      const rawSubs = uiRes.subSources ?? uiRes.accounts ?? uiRes.sites ?? uiRes.providers ?? uiRes.sources;
      const subCount = Array.isArray(rawSubs) ? rawSubs.length : (rawSubs && typeof rawSubs === 'object' ? Object.keys(rawSubs).length : 0);
      loginUiInfo = {
        qrLogin: Boolean(uiRes.qrLogin),
        captureWebCookies: Boolean(uiRes.captureWebCookies),
        fieldCount: Array.isArray(uiRes.fields) ? uiRes.fields.length : 0,
        subSourceCount: subCount,
        scopeKey: uiRes.scopeKey ?? uiRes.subSourceKey ?? uiRes.siteKey ?? uiRes.sourceKey ?? uiRes.providerKey ?? null,
      };
    }

    return {
      summary: `${manifest.id} v${manifest.version} (${manifest.mediaType}) · mode=${mode} · ${manifest.permissions.network.origins.length} origins · ${settingsCount} settings` +
        (lineSettings.length ? ` · line=[${lineSettings.join(',')}]` : '') +
        (filterGroups.length ? ` · filters=[${filterGroups.join(',')}]` : '') +
        (loginUiInfo ? ` · loginUi(subSources=${loginUiInfo.subSourceCount},fields=${loginUiInfo.fieldCount})` : ''),
      mode,
      plugin: {
        id: manifest.id,
        name: manifest.name,
        version: manifest.version,
        mediaType: manifest.mediaType,
        features: manifest.features ?? [],
        origins: manifest.permissions.network.origins.length,
        settingsCount,
        lineSettings,
        filterGroups,
        ...(loginUiInfo ? {loginUi: loginUiInfo} : {}),
      },
    };
  });

  if (s1.status !== 'passed') {
    return {passed: false, mode, expectedStages: 4, totalLatencyMs: Date.now() - totalStart, manifest, stages};
  }

  const hasRatings = Boolean(manifest.features?.includes('ratings'));
  const isBook = manifest.mediaType === 'novel' || manifest.mediaType === 'manga';
  const contentMethod = isBook ? 'read' : 'resolve';
  const hasCatalog = typeof plugin.search === 'function' &&
    typeof plugin.detail === 'function' &&
    typeof plugin.chapters === 'function' &&
    typeof plugin[contentMethod] === 'function';
  const hasExplicitProxy = Boolean(proxyPath);
  const extraAccountStages =
    (probeAccountCollections ? 1 : 0) +
    (mutateCollectionSpec ? 1 : 0) +
    (syncEvent ? 1 : 0) +
    (probeItemActions ? 1 : 0) +
    (runItemActionId ? 1 : 0);
  const expectedStages = (hasCatalog ? 4 : 1) + (hasRatings ? 1 : 0) + (hasExplicitProxy ? 1 : 0) +
    (probeComments ? 1 : 0) + extraAccountStages;

  let sampleItem = null;
  let detectedSubSourceId = subSourceId;
  let lastReadContent = null;

  async function runRatingStage(stageId) {
    return runStage(stageId, 'lookupRating', async () => {
      runtime.resetCounter();
      const title = ratingTitle || sampleItem?.title || query || DEFAULT_RATING_TITLE;
      const mediaType = ratingMedia || manifest.mediaType;
      const input = methodInput({
        title,
        mediaType,
        ...(ratingYear ? {year: ratingYear} : {}),
        ...(options.ratingAuthor ? {author: options.ratingAuthor} : {}),
        ...(options.ratingExternalIds ? {externalIds: options.ratingExternalIds} : {}),
        maxReviews: Number.isSafeInteger(options.maxReviews) && options.maxReviews >= 0 ? options.maxReviews : 5,
      });
      const rating = validateRatingResult(
        await plugin.lookupRating(input),
        runtime.effectiveManifest,
        validateOpts
      );
      if (rating === null) {
        return {
          summary: `「${title}」(${mediaType}${ratingYear ? `, ${ratingYear}` : ''}) · 未匹配到评分条目（null）`,
          query: {title, year: ratingYear || null, mediaType},
          matched: false,
          provider: null,
          providerWorkId: null,
          url: null,
          score: null,
          scale: null,
          votes: null,
          rank: null,
          distribution: null,
          tags: [],
          reviewCount: 0,
        };
      }
      const scale = rating.scale ?? 10;
      const score = rating.score ?? null;
      const votes = rating.votes ?? null;
      const rank = rating.rank ?? null;
      const reviewCount = Array.isArray(rating.reviews) ? rating.reviews.length : 0;
      const parts = [
        `「${title}」(${mediaType}${ratingYear ? `, ${ratingYear}` : ''})`,
        ...(rating.provider ? [rating.provider] : []),
        score !== null ? `评分 ${score}/${scale}` : `刻度 ${scale}（无评分）`,
        votes !== null ? `${votes} 人评价` : '评价人数未知',
        ...(rank !== null ? [`排名 #${rank}`] : []),
        ...(Array.isArray(rating.distribution) ? [`${rating.distribution.length} 档分布`] : []),
        `短评 ${reviewCount} 条`,
      ];
      return {
        summary: parts.join(' · '),
        query: {title, year: ratingYear || null, mediaType},
        matched: true,
        provider: rating.provider ?? null,
        providerWorkId: rating.providerWorkId ?? null,
        url: rating.url ?? null,
        score,
        scale,
        votes,
        rank,
        distribution: rating.distribution ?? null,
        tags: rating.tags ?? [],
        reviewCount,
      };
    });
  }

  async function runProxyStage(stageId) {
    return runStage(stageId, 'proxy', async () => {
      const hls = /\.m3u8(?:$|[?#])/i.test(proxyPath);
      const result = await runtime.probeProxy(plugin, {
        path: proxyPath,
        params: proxyParams,
        range: proxyRange,
        hls,
        methodInput,
      });
      const {status: httpStatus, ...rest} = result;
      return {
        summary: `回环代理 ${result.path} · HEAD ${result.headStatus} / GET ${httpStatus} (${result.mode}, ${formatBytes(result.bytes)}${result.releaseAfterSend ? ', releaseAfterSend=ok' : ''})`,
        httpStatus,
        ...rest,
      };
    });
  }

  async function runCommentsProbeStage(stageId, {itemId: activeItemId, chapterId: activeChapterId}) {
    return runStage(stageId, 'readerComments', async () => {
      const features = manifest.features ?? [];
      let summary = null;
      if (typeof plugin.commentSummary === 'function') {
        runtime.resetCounter();
        const sumInput = methodInput({itemId: activeItemId, chapterId: activeChapterId});
        summary = validateCommentSummary(await plugin.commentSummary(sumInput));
      }

      const inlineParaCounts = lastReadContent?.kind === 'novel'
        ? resolveParagraphIds(lastReadContent.blocks).inlineCounts
        : {};
      const paraMap = {...inlineParaCounts, ...(summary?.paragraphs ?? {})};
      const pageMap = {...(summary?.pages ?? {})};

      let chapterReviewCount = null;
      let scopedReviewCount = null;
      let probedScope = null;

      if (features.includes('chapterReviews') && typeof plugin.reviews === 'function') {
        runtime.resetCounter();
        const revInput = methodInput({itemId: activeItemId, chapterId: activeChapterId, page: 1});
        const chapterPage = validateResult('reviews', await plugin.reviews(revInput), runtime.effectiveManifest, revInput, validateOpts);
        chapterReviewCount = chapterPage.items.length;
      }

      if (features.includes('paragraphComments') && typeof plugin.reviews === 'function') {
        const resolved = lastReadContent?.kind === 'novel' ? resolveParagraphIds(lastReadContent.blocks) : null;
        const firstNonZeroKey = Object.entries(paraMap).find(([, c]) => c > 0)?.[0];
        const targetParaId = paraId ?? (paraIndex !== undefined ? (resolved?.idByIndex.get(paraIndex) ?? String(paraIndex)) : (firstNonZeroKey ?? resolved?.idByIndex.get(0) ?? '0'));
        const targetParaIndex = paraIndex ?? resolved?.indexById.get(targetParaId) ?? (/^\d+$/.test(targetParaId) ? Number(targetParaId) : 0);
        runtime.resetCounter();
        const pInput = methodInput({
          itemId: activeItemId,
          chapterId: activeChapterId,
          paraId: targetParaId,
          paraIndex: targetParaIndex,
          page: 1,
        });
        const pPage = validateResult('reviews', await plugin.reviews(pInput), runtime.effectiveManifest, pInput, validateOpts);
        scopedReviewCount = pPage.items.length;
        probedScope = `paraId=${targetParaId}`;
      } else if (features.includes('pageComments') && typeof plugin.reviews === 'function') {
        const firstNonZeroKey = Object.entries(pageMap).find(([, c]) => c > 0)?.[0];
        const targetPageIndex = pageIndex ?? (/^\d+$/.test(String(firstNonZeroKey ?? '')) ? Number(firstNonZeroKey) : 0);
        const targetPageId = lastReadContent?.kind === 'manga'
          ? lastReadContent.pages?.[targetPageIndex]?.pageId
          : undefined;
        runtime.resetCounter();
        const pgInput = methodInput({
          itemId: activeItemId,
          chapterId: activeChapterId,
          pageIndex: targetPageIndex,
          ...(targetPageId ? {pageId: targetPageId} : {}),
          page: 1,
        });
        const pgPage = validateResult('reviews', await plugin.reviews(pgInput), runtime.effectiveManifest, pgInput, validateOpts);
        scopedReviewCount = pgPage.items.length;
        probedScope = `pageIndex=${targetPageIndex}`;
      }

      const parts = [];
      if (summary) {
        parts.push(`summary(chapter=${summary.chapterCount ?? '-'}, paragraphs=${Object.keys(summary.paragraphs ?? {}).length}, pages=${Object.keys(summary.pages ?? {}).length})`);
      }
      if (chapterReviewCount !== null) parts.push(`chapterReviews=${chapterReviewCount}条`);
      if (scopedReviewCount !== null && probedScope) parts.push(`${probedScope}→${scopedReviewCount}条`);
      if (!parts.length) {
        throw runtime.host.error('UNSUPPORTED_METHOD', '插件未导出 commentSummary 或 chapterReviews/paragraphComments/pageComments');
      }
      return {
        summary: parts.join(' · '),
        commentSummary: summary,
        chapterReviewCount,
        scopedReviewCount,
        probedScope,
      };
    });
  }

  async function runAccountProbeStages(startStageId, {itemId: activeItemId, chapterId: activeChapterId} = {}) {
    let stageId = startStageId;
    const effectiveSub = detectedSubSourceId;
    if (probeAccountCollections && stages.at(-1)?.status === 'passed') {
      await runStage(stageId++, 'accountCollections', async () => {
        if (typeof plugin.accountCollections !== 'function') {
          throw runtime.host.error('UNSUPPORTED_METHOD', '插件未导出 accountCollections() 方法');
        }
        runtime.resetCounter();
        const input = methodInput({
          media: manifest.mediaType,
          ...(activeItemId ? {itemId: activeItemId} : {}),
          ...(effectiveSub ? {subSourceId: effectiveSub} : {}),
        });
        const res = validateResult('accountCollections', await plugin.accountCollections(input), runtime.effectiveManifest, input, validateOpts);
        const list = res.collections ?? res.items ?? [];
        return {
          summary: `${list.length} 个远端集合 · canCreate=${Boolean(res.canCreate)}` + (effectiveSub ? ` · subSourceId=${effectiveSub}` : ''),
          count: list.length,
          canCreate: Boolean(res.canCreate),
          subSourceId: effectiveSub ?? null,
          collectionIds: list.map(c => c.id),
        };
      });
    }
    if (mutateCollectionSpec && stages.at(-1)?.status === 'passed') {
      await runStage(stageId++, 'mutateCollection', async () => {
        if (typeof plugin.mutateCollection !== 'function') {
          throw runtime.host.error('UNSUPPORTED_METHOD', '插件未导出 mutateCollection() 方法');
        }
        runtime.resetCounter();
        const input = methodInput({
          media: manifest.mediaType,
          collectionId: '',
          ...(activeItemId ? {itemId: activeItemId} : {}),
          ...(effectiveSub ? {subSourceId: effectiveSub} : {}),
          ...mutateCollectionSpec,
        });
        const res = validateResult('mutateCollection', await plugin.mutateCollection(input), runtime.effectiveManifest, input, validateOpts);
        return {
          summary: `action=${input.action} · ok=${res.ok !== false}` + (res.collectionId ? ` · collectionId=${res.collectionId}` : '') + (res.message ? ` · ${res.message}` : ''),
          action: input.action,
          ok: res.ok !== false,
          collectionId: res.collectionId ?? null,
          message: res.message ?? null,
        };
      });
    }
    if (syncEvent && stages.at(-1)?.status === 'passed') {
      await runStage(stageId++, 'syncAccountState', async () => {
        if (typeof plugin.syncAccountState !== 'function') {
          throw runtime.host.error('UNSUPPORTED_METHOD', '插件未导出 syncAccountState() 方法');
        }
        runtime.resetCounter();
        const input = methodInput({
          event: syncEvent,
          media: manifest.mediaType,
          itemId: activeItemId || options.itemId || 'sample-item',
          ...(activeChapterId ? {chapterId: activeChapterId} : {}),
          ...(syncActive !== undefined ? {active: syncActive} : {}),
          ...(syncProgress !== undefined ? {progress: syncProgress} : {}),
          ...(effectiveSub ? {subSourceId: effectiveSub} : {}),
        });
        const res = validateResult('syncAccountState', await plugin.syncAccountState(input), runtime.effectiveManifest, input, validateOpts);
        return {
          summary: `event=${syncEvent} · ok=${res.ok !== false}` + (res.message ? ` · ${res.message}` : ''),
          event: syncEvent,
          ok: res.ok !== false,
          synced: res.synced ?? null,
          message: res.message ?? null,
        };
      });
    }
    if (probeItemActions && stages.at(-1)?.status === 'passed') {
      await runStage(stageId++, 'itemActions', async () => {
        if (typeof plugin.itemActions !== 'function') {
          throw runtime.host.error('UNSUPPORTED_METHOD', '插件未导出 itemActions() 方法');
        }
        runtime.resetCounter();
        const input = methodInput({
          media: manifest.mediaType,
          placement: actionPlacement,
          itemId: activeItemId || options.itemId || 'sample-item',
          ...(activeChapterId ? {chapterId: activeChapterId} : {}),
          ...(effectiveSub ? {subSourceId: effectiveSub} : {}),
        });
        const res = validateResult('itemActions', await plugin.itemActions(input), runtime.effectiveManifest, input, validateOpts);
        const list = res.actions ?? res.items ?? [];
        return {
          summary: `${list.length} 个条目动作 (${actionPlacement})` + (effectiveSub ? ` · subSourceId=${effectiveSub}` : ''),
          placement: actionPlacement,
          count: list.length,
          actionIds: list.map(a => a.id),
        };
      });
    }
    if (runItemActionId && stages.at(-1)?.status === 'passed') {
      await runStage(stageId++, 'runItemAction', async () => {
        if (typeof plugin.runItemAction !== 'function') {
          throw runtime.host.error('UNSUPPORTED_METHOD', '插件未导出 runItemAction() 方法');
        }
        runtime.resetCounter();
        const input = methodInput({
          actionId: runItemActionId,
          media: manifest.mediaType,
          itemId: activeItemId || options.itemId || 'sample-item',
          ...(activeChapterId ? {chapterId: activeChapterId} : {}),
          ...(actionOptionIds.length ? {selectedOptionIds: actionOptionIds} : {}),
          ...(effectiveSub ? {subSourceId: effectiveSub} : {}),
        });
        const res = validateResult('runItemAction', await plugin.runItemAction(input), runtime.effectiveManifest, input, validateOpts);
        return {
          summary: `action=${runItemActionId} · ok=${res.ok !== false}` + (res.active !== undefined ? ` · active=${res.active}` : '') + (res.message ? ` · ${res.message}` : ''),
          actionId: runItemActionId,
          ok: res.ok !== false,
          active: res.active ?? null,
          message: res.message ?? null,
        };
      });
    }
    return stageId;
  }

  // Pure rating-provider plugins run Stage 1 (manifest & check) + Stage 2 (lookupRating).
  if (hasRatings && !hasCatalog) {
    let nextStageId = 2;
    const rs = await runRatingStage(nextStageId++);
    if (hasExplicitProxy && rs.status === 'passed') await runProxyStage(nextStageId++);
    if (extraAccountStages > 0) await runAccountProbeStages(nextStageId);
    const passed = stages.length === expectedStages && stages.every(s => s.status === 'passed');
    return {passed, mode, expectedStages, totalLatencyMs: Date.now() - totalStart, manifest, stages};
  }

  // Stage 2: browse (latest) &/or search
  const s2 = await runStage(2, 'browse & search', async () => {
    const canBrowse = Boolean(manifest.features?.includes('browse'));
    const hasSearchTrigger = Boolean(query || searchFilter || searchField || authorId || tagId);
    if (!canBrowse && !hasSearchTrigger) {
      throw runtime.host.error('QUERY_REQUIRED', '此扩展不支持 browse，请传入 --query=关键词 或 --search-filter 进行搜索检测');
    }
    const notes = [];
    let browseResult = null;
    let searchResult = null;

    if (canBrowse) {
      runtime.resetCounter();
      const input = methodInput({page: 1});
      browseResult = validateResult('latest', await plugin.latest(input), runtime.effectiveManifest, input, validateOpts);
      notes.push(`latest=${browseResult.items.length}项`);
    }
    if (hasSearchTrigger) {
      runtime.resetCounter();
      const input = methodInput({
        query,
        page: 1,
        ...(searchFilter ? {filter: searchFilter} : {}),
        ...(searchField ? {field: searchField} : {}),
        ...(authorId ? {authorId} : {}),
        ...(tagId ? {tagId} : {}),
      });
      searchResult = validateResult('search', await plugin.search(input), runtime.effectiveManifest, input, validateOpts);
      notes.push(`search("${query}"${searchField ? `,field=${searchField}` : ''}${searchFilter ? ',filtered' : ''})=${searchResult.items.length}项`);
    }

    const picked = (hasSearchTrigger ? searchResult?.items?.[0] : null) ?? browseResult?.items?.[0] ?? searchResult?.items?.[0];
    if (!picked) {
      throw runtime.host.error('EMPTY_RESULT', '列表与搜索均未返回可供抽查的作品，请换 --query 关键词重试');
    }
    sampleItem = picked;
    const pickedSub = picked.subSourceId ?? picked.metadata?.subSourceId ?? null;
    if (!detectedSubSourceId && typeof pickedSub === 'string' && pickedSub.trim()) {
      detectedSubSourceId = pickedSub.trim();
    }
    return {
      summary: `${notes.join(' | ')} · 首项「${picked.title}」(id=${picked.id}${pickedSub ? `,subSource=${pickedSub}` : ''})`,
      browseCount: browseResult?.items.length ?? null,
      searchCount: searchResult?.items.length ?? null,
      firstItem: {
        id: picked.id,
        title: picked.title,
        coverUrl: picked.cover?.url ?? null,
        subSourceId: pickedSub,
        sourceName: picked.sourceName ?? picked.metadata?.sourceName ?? null,
        latestChapter: picked.latestChapter ?? picked.metadata?.latestChapter ?? null,
      },
    };
  });

  if (s2.status !== 'passed') {
    return {passed: false, mode, expectedStages, totalLatencyMs: Date.now() - totalStart, manifest, stages};
  }

  // Stage 3: detail, cover verification & chapters
  const targetItemId = options.itemId || sampleItem.id;
  let sampleChapter = null;
  const s3 = await runStage(3, 'detail & chapters', async () => {
    runtime.resetCounter();
    const detailInput = methodInput({itemId: targetItemId});
    const detailRes = validateResult('detail', await plugin.detail(detailInput), runtime.effectiveManifest, detailInput, validateOpts);

    runtime.resetCounter();
    const chapInput = methodInput({itemId: targetItemId, page: 1});
    const chapRes = validateResult('chapters', await plugin.chapters(chapInput), runtime.effectiveManifest, chapInput, validateOpts);
    if (!chapRes.items.length) {
      throw runtime.host.error('EMPTY_RESULT', '详情可读，但章节/曲目列表为空');
    }
    sampleChapter = chapRes.items[0];

    let coverCheck = null;
    const coverResource = detailRes.cover ?? sampleItem.cover;
    if (coverResource && !skipMedia) {
      runtime.resetCounter();
      coverCheck = await runtime.probeResource(coverResource, {mediaKind: 'image'});
    }

    const coverLabel = coverCheck
      ? `封面 HTTP ${coverCheck.status} (${coverCheck.contentType || 'image'}, ${formatBytes(coverCheck.bytes)})`
      : coverResource ? '封面已跳过探测' : '无封面';
    const detailSub = detailRes.subSourceId ?? detailRes.metadata?.subSourceId ?? null;
    if (!detectedSubSourceId && typeof detailSub === 'string' && detailSub.trim()) {
      detectedSubSourceId = detailSub.trim();
    }
    return {
      summary: `详情「${detailRes.title}」· ${coverLabel} · 目录 ${chapRes.items.length} 章${chapRes.nextPage ? '+' : ''} · 首章「${sampleChapter.title}」`,
      detail: {
        id: detailRes.id,
        title: detailRes.title,
        authors: detailRes.authors ?? (detailRes.artist ? [detailRes.artist] : []),
        tags: detailRes.tags ?? [],
        subSourceId: detailSub,
      },
      cover: coverCheck,
      chapterCount: chapRes.items.length,
      hasMoreChapters: chapRes.nextPage !== null,
      firstChapter: {
        id: sampleChapter.id,
        title: sampleChapter.title,
        group: sampleChapter.group ?? null,
      },
    };
  });

  if (s3.status !== 'passed') {
    return {passed: false, mode, expectedStages, totalLatencyMs: Date.now() - totalStart, manifest, stages};
  }

  // Stage 4: read (novel / manga) or resolve (video / audio)
  const targetChapterId = options.chapterId || sampleChapter.id;
  const s4 = await runStage(4, isBook ? 'read' : 'resolve', async () => {
    runtime.resetCounter();
    if (isBook) {
      const readInput = methodInput({itemId: targetItemId, chapterId: targetChapterId});
      const content = validateResult('read', await plugin.read(readInput), runtime.effectiveManifest, readInput, validateOpts);
      lastReadContent = content;
      if (content.kind === 'ebook') {
        runtime.resetCounter();
        const file = skipMedia ? null : await runtime.probeResource(content.resource, {mediaKind: content.format});
        return {
          summary: '整本 ' + content.format.toUpperCase() + (file ? ' · 文件 HTTP ' + file.status : ' · 文件已跳过探测'),
          kind: content.kind, format: content.format, filename: content.filename, file,
        };
      }
      if (manifest.mediaType === 'novel') {
        const paragraphs = content.blocks.filter(b => b.type === 'paragraph');
        const images = content.blocks.filter(b => b.type === 'image');
        const charCount = paragraphs.reduce((acc, b) => acc + b.text.length, 0);
        let firstImageCheck = null;
        if (images[0] && !skipMedia) {
          runtime.resetCounter();
          firstImageCheck = await runtime.probeResource(images[0].resource, {mediaKind: 'image'});
        }
        return {
          summary: `正文 ${paragraphs.length} 段（${charCount} 字）· 插图 ${images.length} 张` +
            (firstImageCheck ? ` · 首图 HTTP ${firstImageCheck.status} (${formatBytes(firstImageCheck.bytes)})` : ''),
          paragraphCount: paragraphs.length,
          imageCount: images.length,
          charCount,
          preview: paragraphs[0]?.text?.slice(0, 60) ?? null,
          firstImage: firstImageCheck,
        };
      }
      // manga
      let firstPageCheck = null;
      if (!skipMedia) {
        runtime.resetCounter();
        firstPageCheck = await runtime.probeResource(content.pages[0], {mediaKind: 'image'});
      }
      return {
        summary: `漫画 ${content.pages.length} 页` +
          (firstPageCheck
            ? ` · 首图 HTTP ${firstPageCheck.status} (${firstPageCheck.contentType || 'image'}, ${formatBytes(firstPageCheck.bytes)}, ${firstPageCheck.latencyMs}ms)`
            : ' · 首图已跳过探测'),
        pageCount: content.pages.length,
        firstPageUrl: content.pages[0].url,
        firstPage: firstPageCheck,
      };
    }

    // video / audio
    const resolveInput = methodInput({itemId: targetItemId, chapterId: targetChapterId});
    const resolved = validateResult('resolve', await plugin.resolve(resolveInput), runtime.effectiveManifest, resolveInput, validateOpts);
    if (manifest.mediaType === 'audio' && resolved.sources.length === 0) {
      return {
        summary: `目录/元信息模式（sources=0，fallbackQuery=${resolved.fallbackQuery ?? '无'}）`,
        sourceCount: 0,
        previewOnly: Boolean(resolved.previewOnly),
        fallbackQuery: resolved.fallbackQuery ?? null,
      };
    }
    const primary = resolved.sources.find(s => !s.trial) ?? resolved.sources[0];
    const hls = primary.mimeType.includes('mpegurl');
    if (resolved.sources.some(s => s.proxy !== undefined) && typeof plugin.proxy !== 'function') {
      throw runtime.host.error('UNSUPPORTED_METHOD', '视频线路声明了 proxy，但插件未导出 proxy(input, host) 方法');
    }
    let streamCheck = null;
    let proxyCheck = null;
    if (!skipMedia) {
      if (primary.proxy) {
        proxyCheck = await runtime.probeProxy(plugin, {
          path: primary.proxy.path ?? '/stream',
          params: primary.proxy.params ?? {},
          range: proxyRange,
          hls,
          methodInput,
        });
      } else {
        runtime.resetCounter();
        streamCheck = await runtime.probeResource(primary, {mediaKind: 'stream', hls});
      }
    }
    const probeSummary = proxyCheck
      ? ` · 回环代理 HEAD ${proxyCheck.headStatus} / GET ${proxyCheck.status} (${proxyCheck.mode}, ${formatBytes(proxyCheck.bytes)}${proxyCheck.releaseAfterSend ? ', releaseAfterSend=ok' : ''}, ${proxyCheck.latencyMs}ms)`
      : streamCheck
        ? ` · 流探测 HTTP ${streamCheck.status} (${formatBytes(streamCheck.bytes)}, ${streamCheck.latencyMs}ms)`
        : ' · 流探测已跳过';
    return {
      summary: `${resolved.sources.length} 条线路 · 首选「${primary.label}」(${primary.mimeType})` + probeSummary,
      sourceCount: resolved.sources.length,
      primarySource: {
        id: primary.id,
        label: primary.label,
        mimeType: primary.mimeType,
        url: primary.url ?? null,
        ...(primary.proxy ? {proxy: primary.proxy} : {}),
      },
      stream: streamCheck,
      ...(proxyCheck ? {proxy: proxyCheck} : {}),
    };
  });

  // Optional Stage 5 for hybrid catalog + ratings plugins
  let nextStageId = 5;
  if (hasRatings && s4.status === 'passed') {
    await runRatingStage(nextStageId++);
  }

  // Optional explicit proxy() stage when --proxy-path is supplied
  if (hasExplicitProxy && stages.at(-1)?.status === 'passed') {
    await runProxyStage(nextStageId++);
  }

  // Optional reader-comments probe stage (commentSummary + chapter/paragraph/page reviews)
  if (probeComments && stages.at(-1)?.status === 'passed') {
    await runCommentsProbeStage(nextStageId++, {itemId: targetItemId, chapterId: targetChapterId});
  }

  // Optional v0.1.3 account / itemAction stages when explicitly enabled
  if (extraAccountStages > 0 && stages.at(-1)?.status === 'passed') {
    nextStageId = await runAccountProbeStages(nextStageId, {itemId: targetItemId, chapterId: targetChapterId});
  }

  const passed = stages.length === expectedStages && stages.every(s => s.status === 'passed');
  return {passed, mode, expectedStages, totalLatencyMs: Date.now() - totalStart, manifest, stages};
}

function printReport(report) {
  const title = report.manifest
    ? `${report.manifest.name} (${report.manifest.id} v${report.manifest.version})`
    : 'Orbis 连接器冒烟测试';
  const mode = report.mode || 'sandbox';
  const total = report.expectedStages ?? report.stages.length;
  console.log(`\n=== Orbis Smoke Test [${mode}]: ${title} ===`);
  for (const stage of report.stages) {
    const icon = stage.status === 'passed' ? 'PASS' : 'FAIL';
    const body = stage.status === 'passed'
      ? stage.summary
      : `[${stage.code}] ${stage.message}`;
    console.log(`  [${stage.id}/${total}] ${icon} ${stage.title} (${stage.latencyMs}ms) — ${body}`);
    if (stage.status === 'passed' && stage.firstItem?.coverUrl) {
      console.log(`        cover: ${stage.firstItem.coverUrl}`);
    }
    if (stage.status === 'passed' && stage.firstPageUrl) {
      console.log(`        page[0]: ${stage.firstPageUrl}`);
    }
    if (stage.status === 'passed' && stage.primarySource?.url) {
      console.log(`        stream: ${stage.primarySource.url}`);
    } else if (stage.status === 'passed' && stage.primarySource?.proxy) {
      console.log(`        proxy: ${stage.primarySource.proxy.path || '/stream'}`);
    }
    if (stage.status === 'passed' && stage.title === 'lookupRating' && stage.url) {
      console.log(`        rating: ${stage.url}`);
    }
  }
  console.log(`\n结果: ${report.passed ? `ALL PASSED (${total}/${total})` : 'FAILED'} · 模式 ${mode} · 总耗时 ${report.totalLatencyMs}ms\n`);
}

async function main(argv) {
  const {values, positionals} = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      query: {type: 'string', short: 'q'},
      'search-filter': {type: 'string'},
      'search-field': {type: 'string'},
      'author-id': {type: 'string'},
      'tag-id': {type: 'string'},
      settings: {type: 'string', short: 's'},
      'sub-source': {type: 'string'},
      item: {type: 'string'},
      chapter: {type: 'string'},
      'rating-title': {type: 'string'},
      'rating-year': {type: 'string'},
      'rating-media': {type: 'string'},
      'proxy-path': {type: 'string'},
      'proxy-params': {type: 'string'},
      'proxy-range': {type: 'string'},
      'probe-login-ui': {type: 'boolean'},
      'probe-account-collections': {type: 'boolean'},
      'mutate-collection': {type: 'string'},
      'sync-event': {type: 'string'},
      'sync-active': {type: 'string'},
      'sync-progress': {type: 'string'},
      'probe-item-actions': {type: 'boolean'},
      'action-placement': {type: 'string'},
      'run-item-action': {type: 'string'},
      'action-options': {type: 'string'},
      'probe-comments': {type: 'boolean'},
      'para-id': {type: 'string'},
      'para-index': {type: 'string'},
      'page-index': {type: 'string'},
      timeout: {type: 'string'},
      unrestricted: {type: 'boolean'},
      'no-sandbox': {type: 'boolean'},
      header: {type: 'string', short: 'H', multiple: true},
      cookie: {type: 'string'},
      'skip-media': {type: 'boolean'},
      json: {type: 'boolean'},
      help: {type: 'boolean', short: 'h'},
    },
  });
  if (values.help) return console.log(USAGE);
  if (positionals.length !== 1) {
    throw new Error('请指定要测试的插件目录。\n\n' + USAGE);
  }
  let settings = {};
  if (values.settings !== undefined) {
    try {
      const parsed = JSON.parse(values.settings);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      settings = Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, String(v)]));
    } catch {
      throw new Error('--settings 必须是有效的 JSON 对象，例如 --settings=\'{"region":"0"}\'');
    }
  }
  let searchFilter;
  if (values['search-filter'] !== undefined) {
    try {
      const parsed = JSON.parse(values['search-filter']);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      searchFilter = parsed;
    } catch {
      throw new Error('--search-filter 必须是有效的 JSON 对象，例如 --search-filter=\'{"genre":["scifi"]}\'');
    }
  }
  let mutateCollection;
  if (values['mutate-collection'] !== undefined) {
    try {
      const parsed = JSON.parse(values['mutate-collection']);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      mutateCollection = parsed;
    } catch {
      throw new Error('--mutate-collection 必须是有效的 JSON 对象，例如 --mutate-collection=\'{"collectionId":"fav","action":"add"}\'');
    }
  }
  let syncActive;
  if (values['sync-active'] !== undefined) {
    if (values['sync-active'] === 'true') syncActive = true;
    else if (values['sync-active'] === 'false') syncActive = false;
    else throw new Error('--sync-active 必须是 true 或 false');
  }
  let syncProgress;
  if (values['sync-progress'] !== undefined) {
    syncProgress = Number(values['sync-progress']);
    if (!Number.isFinite(syncProgress) || syncProgress < 0 || syncProgress > 1) {
      throw new Error('--sync-progress 必须是 0 到 1 之间的数字');
    }
  }
  const actionOptions = values['action-options'] !== undefined
    ? values['action-options'].split(',').map(s => s.trim()).filter(Boolean)
    : [];
  let paraIndex;
  if (values['para-index'] !== undefined) {
    paraIndex = Number(values['para-index']);
    if (!Number.isSafeInteger(paraIndex) || paraIndex < 0) {
      throw new Error('--para-index 必须为非负整数');
    }
  }
  let pageIndex;
  if (values['page-index'] !== undefined) {
    pageIndex = Number(values['page-index']);
    if (!Number.isSafeInteger(pageIndex) || pageIndex < 0) {
      throw new Error('--page-index 必须为非负整数');
    }
  }
  const timeoutMs = values.timeout !== undefined ? Number(values.timeout) : 15000;
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1000) {
    throw new Error('--timeout 必须是 >= 1000 的毫秒数');
  }
  const ratingMedia = values['rating-media'] ?? '';
  if (ratingMedia && !VALID_RATING_MEDIA.has(ratingMedia)) {
    throw new Error('--rating-media 仅支持 video | novel | manga | audio');
  }
  const headers = parseHeaderEntries(values.header ?? []);
  const cookie = values.cookie ?? '';
  if (/[\r\n]/.test(cookie)) {
    throw new Error('--cookie 不能包含换行符');
  }
  const unrestricted = Boolean(values.unrestricted || values['no-sandbox']);

  let proxyParams = {};
  if (values['proxy-params'] !== undefined) {
    try {
      const parsed = JSON.parse(values['proxy-params']);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      proxyParams = parsed;
    } catch {
      throw new Error('--proxy-params 必须是有效的 JSON 对象');
    }
  }
  const report = await smokePlugin(positionals[0], {
    query: values.query ?? '',
    searchFilter,
    searchField: values['search-field'] ?? '',
    authorId: values['author-id'] ?? '',
    tagId: values['tag-id'] ?? '',
    subSourceId: values['sub-source'],
    ratingTitle: values['rating-title'] ?? '',
    ratingYear: values['rating-year'] ?? '',
    ratingMedia,
    proxyPath: values['proxy-path'] ?? '',
    proxyParams,
    proxyRange: values['proxy-range'],
    probeLoginUi: Boolean(values['probe-login-ui']),
    probeAccountCollections: Boolean(values['probe-account-collections']),
    mutateCollection,
    syncEvent: values['sync-event'] ?? '',
    syncActive,
    syncProgress,
    probeItemActions: Boolean(values['probe-item-actions']),
    actionPlacement: values['action-placement'] ?? 'detail',
    runItemAction: values['run-item-action'] ?? '',
    actionOptions,
    probeComments: Boolean(values['probe-comments']),
    paraId: values['para-id'],
    paraIndex,
    pageIndex,
    settings,
    itemId: values.item,
    chapterId: values.chapter,
    timeoutMs,
    unrestricted,
    headers,
    cookie,
    skipMedia: Boolean(values['skip-media']),
  });

  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printReport(report);
  }
  if (!report.passed) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(err => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
