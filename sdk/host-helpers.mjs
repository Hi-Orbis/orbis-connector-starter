import {createFixtureHtml} from './fixture-html.mjs';
import {browserUrlMatches, originMatches, unrestrictedUrlMatches} from './validate.mjs';
import {createHash, createHmac, createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';
import {deflateSync, gunzipSync, gzipSync, inflateRawSync, inflateSync} from 'node:zlib';

// ICU exposes a decoder but not a GBK encoder. Invert its byte tables lazily:
// no vendored mapping file and no dependency on a system iconv executable.
const utf8 = new TextEncoder();
const reverse = new Map();
function fourBytes(n) {
  return [0x81 + Math.floor(n / 12600), 0x30 + Math.floor(n / 1260) % 10,
    0x81 + Math.floor(n / 10) % 126, 0x30 + n % 10];
}
function byteTable(four) {
  if (reverse.has(four)) return reverse.get(four);
  const count = four ? 39420 : 23940, width = four ? 4 : 2;
  const bytes = new Uint8Array(count * width);
  for (let i = 0; i < count; i++) {
    bytes.set(four ? fourBytes(i) : [0x81 + Math.floor(i / 190), (i % 190 < 63 ? 0x40 : 0x41) + i % 190], i * width);
  }
  const map = new Map();
  let offset = 0;
  for (const char of new TextDecoder('gb18030').decode(bytes)) {
    if (!map.has(char)) map.set(char, bytes.subarray(offset, offset + width));
    offset += width;
  }
  reverse.set(four, map);
  return map;
}
function encode(text, charset) {
  if (charset === 'utf-8') return utf8.encode(text);
  const bytes = [];
  for (const c of text) {
    const cp = c.codePointAt(0);
    if (cp < 128) bytes.push(cp);
    else if (charset === 'latin1') bytes.push(cp <= 255 ? cp : 63);
    else if (charset === 'gbk' && c === '€') bytes.push(0x80);
    else {
      let seq = byteTable(false).get(c);
      if (!seq && charset === 'gb18030') seq = cp >= 0x10000 ? fourBytes(189000 + cp - 0x10000) : byteTable(true).get(c);
      bytes.push(...(seq ?? [63]));
    }
  }
  return bytes;
}
const error = (code, message, extra = {}) => Object.assign(new Error(message), {code}, extra);

const cryptoInputLimit = 1024 * 1024;
const inflateOptions = {maxOutputLength: 2 * 1024 * 1024};
const krcKey = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
const cryptoText = (value, max = cryptoInputLimit) => {
  if (typeof value !== 'string' || value.length > max) throw Error();
  return value;
};
function cryptoBytes(value, encoding) {
  const text = cryptoText(value);
  if (encoding === 'base64') {
    const normalized = text.replace(/%([a-fA-F0-9]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    const body = normalized.replace(/=+$/, '');
    if (!/^[\w+/-]*={0,2}$/.test(normalized) || body.length % 4 === 1 ||
        (body !== normalized && (normalized.length % 4 !== 0 || body.length % 4 === 0))) throw Error();
    return Buffer.from(normalized, 'base64');
  }
  if (encoding === 'hex' && text.length % 2 === 0 && /^[a-fA-F0-9]*$/.test(text)) {
    return Buffer.from(text, 'hex');
  }
  if (encoding === 'utf8') return Buffer.from(text, 'utf8');
  throw Error();
}
const cryptoUtf8 = bytes => new TextDecoder('utf-8', {fatal: true}).decode(bytes);
function digestEncoding(encoding) {
  if (!['hex', 'base64', 'base64url'].includes(encoding)) throw Error();
  return encoding;
}
function encodeBytes(bytes, encoding) {
  if (encoding === 'utf8') return cryptoUtf8(bytes);
  if (encoding === 'base64' || encoding === 'hex') return bytes.toString(encoding);
  throw Error();
}
function aes(input, encrypt) {
  if (!input || typeof input !== 'object') throw Error();
  const {mode, keyEncoding = 'utf8', ivEncoding = 'utf8',
    dataEncoding = encrypt ? 'utf8' : 'base64',
    outputEncoding = encrypt ? 'base64' : 'utf8'} = input;
  if (!['cbc', 'ecb'].includes(mode) ||
      !(encrypt ? ['utf8', 'hex', 'base64'] : ['hex', 'base64']).includes(dataEncoding) ||
      !(encrypt ? ['base64', 'hex'] : ['utf8', 'base64', 'hex']).includes(outputEncoding)) throw Error();
  const key = cryptoBytes(input.key, keyEncoding);
  const iv = mode === 'cbc' ? cryptoBytes(input.iv, ivEncoding) : null;
  if (![16, 24, 32].includes(key.length) || (iv && iv.length !== 16)) throw Error();
  const cipher = (encrypt ? createCipheriv : createDecipheriv)('aes-' + key.length * 8 + '-' + mode, key, iv);
  const out = Buffer.concat([cipher.update(cryptoBytes(input.data, dataEncoding)), cipher.final()]);
  return encodeBytes(out, outputEncoding);
}
function aesGcm(input, encrypt) {
  if (!input || typeof input !== 'object') throw Error();
  const {keyEncoding = 'utf8', ivEncoding = input.nonceEncoding ?? 'utf8', aadEncoding = 'utf8',
    dataEncoding = encrypt ? 'utf8' : 'base64',
    outputEncoding = encrypt ? 'base64' : 'utf8'} = input;
  if (!(encrypt ? ['utf8', 'hex', 'base64'] : ['hex', 'base64']).includes(dataEncoding) ||
      !(encrypt ? ['base64', 'hex'] : ['utf8', 'base64', 'hex']).includes(outputEncoding)) throw Error();
  const key = cryptoBytes(input.key, keyEncoding);
  const iv = cryptoBytes(input.iv ?? input.nonce, ivEncoding);
  if (![16, 24, 32].includes(key.length) || iv.length < 12 || iv.length > 64) throw Error();
  const alg = 'aes-' + key.length * 8 + '-gcm';
  if (encrypt) {
    const cipher = createCipheriv(alg, key, iv, {authTagLength: 16});
    if (input.aad !== undefined) cipher.setAAD(cryptoBytes(input.aad, aadEncoding));
    const body = Buffer.concat([cipher.update(cryptoBytes(input.data, dataEncoding)), cipher.final()]);
    return encodeBytes(Buffer.concat([body, cipher.getAuthTag()]), outputEncoding);
  }
  const raw = cryptoBytes(input.data, dataEncoding);
  let ciphertext, tag;
  if (input.tag !== undefined) {
    const tagEncoding = input.tagEncoding ?? dataEncoding;
    if (!['hex', 'base64'].includes(tagEncoding)) throw Error();
    tag = cryptoBytes(input.tag, tagEncoding);
    if (tag.length < 12 || tag.length > 16) throw Error();
    ciphertext = raw;
  } else {
    if (raw.length < 16) throw Error();
    ciphertext = raw.subarray(0, raw.length - 16);
    tag = raw.subarray(raw.length - 16);
  }
  const decipher = createDecipheriv(alg, key, iv, {authTagLength: tag.length});
  if (input.aad !== undefined) decipher.setAAD(cryptoBytes(input.aad, aadEncoding));
  decipher.setAuthTag(tag);
  const out = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return encodeBytes(out, outputEncoding);
}
function aesCtr(input, encrypt) {
  if (!input || typeof input !== 'object') throw Error();
  const {keyEncoding = 'utf8', ivEncoding = 'utf8',
    dataEncoding = encrypt ? 'utf8' : 'base64',
    outputEncoding = encrypt ? 'base64' : 'utf8'} = input;
  if (!(encrypt ? ['utf8', 'hex', 'base64'] : ['hex', 'base64']).includes(dataEncoding) ||
      !(encrypt ? ['base64', 'hex'] : ['utf8', 'base64', 'hex']).includes(outputEncoding)) throw Error();
  const key = cryptoBytes(input.key, keyEncoding);
  const iv = cryptoBytes(input.iv, ivEncoding);
  if (![16, 24, 32].includes(key.length) || iv.length !== 16) throw Error();
  const cipher = (encrypt ? createCipheriv : createDecipheriv)('aes-' + key.length * 8 + '-ctr', key, iv);
  const out = Buffer.concat([cipher.update(cryptoBytes(input.data, dataEncoding)), cipher.final()]);
  return encodeBytes(out, outputEncoding);
}
function modPow({messageHex, exponentHex, modulusHex, padHexLength = 0}) {
  const read = hex => {
    if (!/^[a-fA-F0-9]+$/.test(cryptoText(hex, 2048))) throw Error();
    return BigInt('0x' + hex);
  };
  const mod = read(modulusHex);
  if (mod === 0n || !Number.isSafeInteger(padHexLength) || padHexLength < 0 || padHexLength > 2048) throw Error();
  let base = read(messageHex) % mod, exp = read(exponentHex), acc = 1n % mod;
  while (exp > 0n) {
    if (exp & 1n) acc = acc * base % mod;
    exp >>= 1n;
    base = base * base % mod;
  }
  return acc.toString(16).padStart(padHexLength, '0');
}
function inflate(text, krc = false, outputEncoding = 'utf8') {
  let data = cryptoBytes(text, 'base64');
  if (krc) {
    if (data.subarray(0, 4).toString('latin1') === 'krc1') data = data.subarray(4);
    data = data.map((b, i) => b ^ krcKey[i % krcKey.length]);
  }
  let output;
  try { output = inflateSync(data, inflateOptions); }
  catch (cause) {
    if (krc || cause.code !== 'Z_DATA_ERROR') throw cause;
    output = inflateRawSync(data, inflateOptions);
  }
  return encodeBytes(output, outputEncoding);
}
const cryptoMethods = {
  md5: text => createHash('md5').update(cryptoText(text)).digest('hex'),
  sha1: text => createHash('sha1').update(cryptoText(text)).digest('hex'),
  sha256: (text, encoding = 'hex') => createHash('sha256').update(cryptoText(text)).digest(digestEncoding(encoding)),
  sha512: (text, encoding = 'hex') => createHash('sha512').update(cryptoText(text)).digest(digestEncoding(encoding)),
  hmacSha1: (key, text, encoding = 'hex') => createHmac('sha1', cryptoText(key)).update(cryptoText(text)).digest(digestEncoding(encoding)),
  hmacSha256: (key, text, encoding = 'hex') => createHmac('sha256', cryptoText(key)).update(cryptoText(text)).digest(digestEncoding(encoding)),
  hmacSha512: (key, text, encoding = 'hex') => createHmac('sha512', cryptoText(key)).update(cryptoText(text)).digest(digestEncoding(encoding)),
  base64Encode: text => Buffer.from(cryptoText(text)).toString('base64'),
  base64Decode: text => cryptoUtf8(cryptoBytes(text, 'base64')),
  aesEncrypt: input => aes(input, true),
  aesDecrypt: input => aes(input, false),
  aesGcmEncrypt: input => aesGcm(input, true),
  aesGcmDecrypt: input => aesGcm(input, false),
  aesCtrEncrypt: input => aesCtr(input, true),
  aesCtrDecrypt: input => aesCtr(input, false),
  rsaModPow: modPow,
  gzipCompress: (data, inputEncoding = 'utf8') => gzipSync(cryptoBytes(data, inputEncoding)).toString('base64'),
  gzipDecompress: (text, outputEncoding = 'utf8') => encodeBytes(gunzipSync(cryptoBytes(text, 'base64'), inflateOptions), outputEncoding),
  zlibDeflate: (data, inputEncoding = 'utf8') => deflateSync(cryptoBytes(data, inputEncoding)).toString('base64'),
  zlibInflate: (text, outputEncoding = 'utf8') => inflate(text, false, outputEncoding),
  krcDecode: text => inflate(text, true, 'utf8'),
};
function checkCharset(charset) {
  if (!['utf-8', 'gbk', 'gb18030', 'latin1'].includes(charset)) throw error('BAD_INPUT', '未知字符集：' + charset);
}
function component(text, charset = 'utf-8', form = false) {
  checkCharset(charset);
  if (typeof text !== 'string') throw error('BAD_INPUT', '编码输入必须是文字');
  const safe = /[A-Za-z0-9*_.-]/;
  return Array.from(encode(text, charset), b => {
    const c = String.fromCharCode(b);
    return safe.test(c) ? c : form && c === ' ' ? '+' : '%' + b.toString(16).toUpperCase().padStart(2, '0');
  }).join('');
}

const UNRESTRICTED_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD']);
const HEADER_TOKEN = /^[a-z0-9!#$%&'*+.^_`|~-]+$/i;
const FORBIDDEN_UNRESTRICTED_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding']);
const MAX_UNRESTRICTED_BYTES = 32 * 1024 * 1024;
const MAX_STORAGE_KEYS = 128;
const MAX_STORAGE_BYTES = 256 * 1024;
const MAX_STORAGE_KEY_BYTES = 256;
const MAX_SLEEP_MS = 10000;
const COOKIE_ATTRS = new Set(['path', 'domain', 'expires', 'max-age', 'secure', 'httponly', 'samesite', 'priority', 'partitioned']);
const DEFENSE_COOKIE = /^(__cf|cf_|_cfuvid)/i;

function extractSetCookies(response) {
  if (Array.isArray(response?.setCookies)) return response.setCookies.map(String);
  for (const [k, v] of Object.entries(response?.headers ?? {})) {
    if (k.toLowerCase() !== 'set-cookie') continue;
    if (Array.isArray(v)) return v.map(String);
    if (typeof v === 'string' && v.length > 0) return [v];
  }
  return [];
}

function createStorage({now = Date.now} = {}) {
  const entries = new Map(); // key -> {value, bytes, expiresAt}
  let totalBytes = 0;

  function prune() {
    const t = now();
    for (const [k, entry] of entries) {
      if (entry.expiresAt !== null && t >= entry.expiresAt) {
        entries.delete(k);
        totalBytes -= entry.bytes;
      }
    }
  }

  function checkKey(key) {
    if (typeof key !== 'string' || key.length === 0 || Buffer.byteLength(key, 'utf8') > MAX_STORAGE_KEY_BYTES) {
      throw error('BAD_INPUT', '存储键名必须为 1–256 字节的非空字符串');
    }
  }

  return {
    async get(key) {
      checkKey(key);
      prune();
      return entries.get(key)?.value ?? null;
    },
    async set(key, value, options) {
      checkKey(key);
      if (typeof value !== 'string') throw error('BAD_INPUT', '存储值必须是字符串');
      let expiresAt = null;
      if (options !== undefined) {
        if (!options || typeof options !== 'object' || Array.isArray(options)) {
          throw error('BAD_INPUT', '存储选项必须是对象');
        }
        if (options.ttlMs !== undefined) {
          if (typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
            throw error('BAD_INPUT', 'ttlMs 必须是非负有限数字');
          }
          expiresAt = now() + options.ttlMs;
        }
      }
      prune();
      const prev = entries.get(key);
      if (expiresAt !== null && now() >= expiresAt) {
        if (prev) {
          entries.delete(key);
          totalBytes -= prev.bytes;
        }
        return;
      }
      const nextBytes = Buffer.byteLength(key, 'utf8') + Buffer.byteLength(value, 'utf8');
      const projectedKeys = prev ? entries.size : entries.size + 1;
      const projectedBytes = totalBytes - (prev?.bytes ?? 0) + nextBytes;
      if (projectedKeys > MAX_STORAGE_KEYS) {
        throw error('BAD_INPUT', '存储键数量超出 128 个上限');
      }
      if (projectedBytes > MAX_STORAGE_BYTES) {
        throw error('BAD_INPUT', '存储总大小超出 256 KB 上限');
      }
      entries.set(key, {value, bytes: nextBytes, expiresAt});
      totalBytes = projectedBytes;
    },
    async remove(key) {
      checkKey(key);
      prune();
      const prev = entries.get(key);
      if (prev) {
        entries.delete(key);
        totalBytes -= prev.bytes;
      }
    },
    async keys() {
      prune();
      return [...entries.keys()];
    },
    async clear() {
      entries.clear();
      totalBytes = 0;
    },
  };
}

export function createCookieStore({allowed, unrestricted = false, now = Date.now} = {}) {
  const entries = new Map(); // `${scope}|${domain}|${name}` -> {scope, domain, hostOnly, name, value, expiresAt}

  function prune() {
    const t = now();
    for (const [key, entry] of entries) {
      if (entry.expiresAt !== null && t >= entry.expiresAt) entries.delete(key);
    }
  }

  function domainMatches(host, entry) {
    if (entry.hostOnly) return host === entry.domain;
    return host === entry.domain || host.endsWith('.' + entry.domain);
  }

  function parseHost(url) {
    if (typeof url !== 'string' || !allowed(url)) {
      throw error('PERMISSION_DENIED', unrestricted ? '仅允许合法的 http(s) 地址' : '域名未获授权');
    }
    return new URL(url).hostname.toLowerCase();
  }

  function ingestHeader(host, cookieHeader, {scope = 'default', rejectDefense = false} = {}) {
    if (typeof cookieHeader !== 'string' || /[\r\n\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(cookieHeader)) {
      throw error('BAD_INPUT', 'Cookie 字符串无效');
    }
    const parts = cookieHeader.split(';').map(s => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const isSetCookie = parts.slice(1).some(part => {
      const eq = part.indexOf('=');
      const attr = (eq >= 0 ? part.slice(0, eq) : part).trim().toLowerCase();
      return COOKIE_ATTRS.has(attr);
    });
    if (isSetCookie || parts.length === 1) {
      const eq = parts[0].indexOf('=');
      if (eq <= 0) return;
      const name = parts[0].slice(0, eq).trim();
      const value = parts[0].slice(eq + 1).trim();
      if (!name) return;
      if (!unrestricted && DEFENSE_COOKIE.test(name)) {
        if (rejectDefense) throw error('PERMISSION_DENIED', '默认沙箱模式不允许写入防御 Cookie：' + name);
        return;
      }
      let targetDomain = host;
      let hostOnly = true;
      let expiresAt = null;
      let maxAgeSet = false;
      for (const attrPart of parts.slice(1)) {
        const idx = attrPart.indexOf('=');
        const attrName = (idx >= 0 ? attrPart.slice(0, idx) : attrPart).trim().toLowerCase();
        const attrVal = idx >= 0 ? attrPart.slice(idx + 1).trim() : '';
        if (attrName === 'domain' && attrVal) {
          const normalized = attrVal.replace(/^\.+/, '').toLowerCase();
          if (!normalized || (!normalized.includes('.') && normalized !== 'localhost')) return;
          if (host !== normalized && !host.endsWith('.' + normalized)) return;
          targetDomain = normalized;
          hostOnly = false;
        } else if (attrName === 'max-age' && attrVal) {
          const seconds = Number(attrVal);
          if (Number.isFinite(seconds)) {
            maxAgeSet = true;
            expiresAt = seconds <= 0 ? 0 : now() + seconds * 1000;
          }
        } else if (attrName === 'expires' && attrVal && !maxAgeSet) {
          const ts = Date.parse(attrVal);
          if (Number.isFinite(ts)) expiresAt = ts;
        }
      }
      const key = `${scope}|${targetDomain}|${name}`;
      if (!value || (expiresAt !== null && now() >= expiresAt)) {
        entries.delete(key);
      } else {
        entries.set(key, {scope, domain: targetDomain, hostOnly, name, value, expiresAt});
      }
      return;
    }

    for (const part of parts) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const name = part.slice(0, eq).trim();
      const value = part.slice(eq + 1).trim();
      if (!name) continue;
      if (!unrestricted && DEFENSE_COOKIE.test(name)) {
        if (rejectDefense) throw error('PERMISSION_DENIED', '默认沙箱模式不允许写入防御 Cookie：' + name);
        continue;
      }
      const key = `${scope}|${host}|${name}`;
      if (!value) entries.delete(key);
      else entries.set(key, {scope, domain: host, hostOnly: true, name, value, expiresAt: null});
    }
  }

  function readForHost(host, {scope = 'default', includeShared = false} = {}) {
    prune();
    const matched = new Map();
    const apply = filter => {
      for (const entry of entries.values()) {
        if (filter(entry)) matched.set(entry.name, entry.value);
      }
    };
    if (includeShared) {
      apply(entry => entry.scope === '__shared__');
    }
    // Domain cookies first, then exact host-only cookies take precedence.
    apply(entry => entry.scope === scope && !entry.hostOnly && domainMatches(host, entry));
    apply(entry => entry.scope === scope && entry.hostOnly && entry.domain === host);
    return [...matched.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  return {
    api: {
      async get(url) {
        return readForHost(parseHost(url));
      },
      async set(url, cookieHeader) {
        ingestHeader(parseHost(url), cookieHeader, {rejectDefense: true});
      },
      async clear(url) {
        if (url === undefined) {
          entries.clear();
          return;
        }
        const host = parseHost(url);
        for (const [key, entry] of entries) {
          if (entry.scope === 'default' && domainMatches(host, entry)) entries.delete(key);
        }
      },
    },
    readForRequest(url, cookieMode = 'isolated') {
      const host = new URL(url).hostname.toLowerCase();
      return readForHost(host, {scope: 'default', includeShared: cookieMode === 'shared'});
    },
    ingestResponse(url, cookieMode = 'isolated', setCookies = []) {
      if (!setCookies.length) return;
      const host = new URL(url).hostname.toLowerCase();
      const scope = cookieMode === 'shared' ? '__shared__' : 'default';
      for (const line of setCookies) {
        ingestHeader(host, String(line), {scope, rejectDefense: false});
      }
    },
  };
}

/**
 * Offline host for trusted developer tests. Supply a fixture function returning
 * {status, headers, body: string | Uint8Array}; it never defaults to fetch.
 * Pass the manifest to check request and manual verification URLs against its origins.
 * Set unrestricted: true to simulate Orbis's relaxed / non-sandbox network mode.
 */
export function createTestHost({
  request,
  manifest,
  unrestricted = false,
  manageCookies = true,
  cookieStore: externalCookieStore,
  runtime,
  signal,
  getSignal,
  onSleep,
  now = Date.now,
} = {}) {
  const allowed = (url, matches = originMatches) => {
    if (unrestricted) return unrestrictedUrlMatches(url);
    return typeof url === 'string' && URL.canParse(url) &&
      matches(manifest?.permissions.network.origins ?? [new URL(url).origin], url);
  };
  const cookieStore = externalCookieStore ?? createCookieStore({allowed, unrestricted, now});
  const storage = createStorage({now});
  const runtimeInfo = Object.freeze({
    platform: String(runtime?.platform ?? 'node'),
    apiVersion: '0.1',
    unrestricted: Boolean(unrestricted),
    userAgent: String(runtime?.userAgent ?? 'Orbis-Connector-Host/0.1'),
  });

  async function sleep(ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms)) {
      throw error('BAD_INPUT', '休眠毫秒数必须是有效数字');
    }
    const delay = Math.min(MAX_SLEEP_MS, Math.max(0, Math.trunc(ms)));
    const activeSignal = typeof getSignal === 'function' ? getSignal() : signal;
    if (activeSignal?.aborted) throw error('CANCELLED', '操作已取消');
    if (typeof onSleep === 'function') {
      await onSleep(delay, activeSignal);
      return;
    }
    if (delay === 0) return;
    await new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(error('CANCELLED', '操作已取消'));
      };
      const timer = setTimeout(() => {
        activeSignal?.removeEventListener('abort', onAbort);
        resolve();
      }, delay);
      activeSignal?.addEventListener('abort', onAbort, {once: true});
    });
  }

  async function hostRequest(input) {
    if (!input || typeof input !== 'object') throw error('BAD_INPUT', '请求参数必须是对象');
    if (!allowed(input.url)) {
      throw error('PERMISSION_DENIED', unrestricted ? '仅允许合法的 http(s) 地址' : '域名未获授权');
    }
    const rawMethod = input.method ?? 'GET';
    const method = unrestricted ? String(rawMethod).toUpperCase() : rawMethod;
    if (unrestricted) {
      if (!UNRESTRICTED_METHODS.has(method)) throw error('PERMISSION_DENIED', '不支持的 HTTP 方法：' + rawMethod);
    } else if (!['GET', 'POST'].includes(method)) {
      throw error('PERMISSION_DENIED', '仅支持 GET 或 POST');
    }

    const bodyEncoding = input.bodyEncoding ?? 'utf8';
    const responseEncoding = input.responseEncoding ?? 'utf8';
    const followRedirects = input.followRedirects ?? true;
    const cookieMode = input.cookieMode ?? 'isolated';

    if (!['utf8', 'base64'].includes(bodyEncoding)) throw error('BAD_INPUT', '无效的 bodyEncoding：' + bodyEncoding);
    if (!['utf8', 'base64'].includes(responseEncoding)) throw error('BAD_INPUT', '无效的 responseEncoding：' + responseEncoding);
    if (typeof followRedirects !== 'boolean') throw error('BAD_INPUT', 'followRedirects 必须是布尔值');
    if (!['isolated', 'manual', 'shared'].includes(cookieMode)) throw error('BAD_INPUT', '无效的 cookieMode：' + cookieMode);

    if (!unrestricted) {
      if (bodyEncoding !== 'utf8' || responseEncoding !== 'utf8') {
        throw error('PERMISSION_DENIED', '默认沙箱模式不支持二进制 base64 载荷，请在非沙箱模式使用');
      }
      if (followRedirects === false) {
        throw error('PERMISSION_DENIED', '默认沙箱模式不支持禁用自动重定向');
      }
      if (cookieMode !== 'isolated') {
        throw error('PERMISSION_DENIED', '默认沙箱模式仅支持 isolated Cookie 模式');
      }
    }

    if (input.maxBytes !== undefined) {
      if (!Number.isSafeInteger(input.maxBytes) || input.maxBytes <= 0 || input.maxBytes > MAX_UNRESTRICTED_BYTES) {
        throw error('BAD_INPUT', 'maxBytes 必须在 1 到 33554432 字节之间');
      }
      if (!unrestricted && input.maxBytes > 8 * 1024 * 1024) {
        throw error('PERMISSION_DENIED', '默认沙箱模式 maxBytes 不能超过 8 MiB');
      }
    }

    if (input.body !== undefined) {
      if (typeof input.body !== 'string') throw error('BAD_INPUT', '请求体必须是字符串');
      if (bodyEncoding === 'base64') {
        try { cryptoBytes(input.body, 'base64'); }
        catch { throw error('BAD_INPUT', '请求体不是有效的 base64 编码'); }
      }
    }

    const reqHeaders = {};
    for (const [key, value] of Object.entries(input.headers ?? {})) {
      const lower = key.toLowerCase();
      if (typeof value !== 'string' || /[\r\n]/.test(value)) throw error('PERMISSION_DENIED', '无效的请求头');
      if (unrestricted) {
        if (!HEADER_TOKEN.test(key) || FORBIDDEN_UNRESTRICTED_HEADERS.has(lower) || lower.startsWith('proxy-') || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) {
          throw error('PERMISSION_DENIED', '无效的请求头：' + key);
        }
        if (['referer', 'origin'].includes(lower) && !unrestrictedUrlMatches(value)) {
          throw error('PERMISSION_DENIED', '请求头中的地址无效');
        }
      } else if (['referer', 'origin'].includes(lower) && !allowed(value)) {
        throw error('PERMISSION_DENIED', '请求头中的域名未获授权');
      }
      reqHeaders[key] = value;
    }

    if (input.charset !== undefined) checkCharset(input.charset);
    if (!request) throw new Error('No offline request fixture for ' + input.url);

    let currentUrl = input.url;
    let currentMethod = method;
    let currentBody = input.body;
    let response;

    for (let hop = 0; hop < 6; hop++) {
      const effectiveHeaders = {...reqHeaders};
      let attachedCookie = false;
      if (manageCookies && cookieMode !== 'manual') {
        const hasCookie = Object.keys(effectiveHeaders).some(k => k.toLowerCase() === 'cookie');
        const stored = cookieStore.readForRequest(currentUrl, cookieMode);
        if (!hasCookie && stored) {
          effectiveHeaders.Cookie = stored;
          attachedCookie = true;
        }
      }

      const callInput = unrestricted
        ? {
          ...input,
          url: currentUrl,
          method: currentMethod,
          headers: effectiveHeaders,
          body: currentBody,
          bodyEncoding,
          responseEncoding,
          followRedirects,
          cookieMode,
        }
        : attachedCookie
          ? {...input, headers: effectiveHeaders}
          : input;

      response = await request(callInput);
      const setCookies = extractSetCookies(response);
      if (manageCookies && cookieMode !== 'manual') {
        cookieStore.ingestResponse(currentUrl, cookieMode, setCookies);
      }

      const rawHeaders = {};
      for (const [k, v] of Object.entries(response.headers ?? {})) {
        rawHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
      }

      if (unrestricted && manageCookies && followRedirects && [301, 302, 303, 307, 308].includes(response.status) && rawHeaders.location) {
        if (hop === 5) throw error('HTTP_ERROR', '重定向次数超过 5 次限制');
        const nextUrl = new URL(rawHeaders.location, currentUrl).href;
        if (!unrestrictedUrlMatches(nextUrl)) throw error('PERMISSION_DENIED', '拒绝跳转到非法地址：' + nextUrl);
        currentUrl = nextUrl;
        if (response.status === 303 || ((response.status === 301 || response.status === 302) && currentMethod === 'POST')) {
          currentMethod = 'GET';
          currentBody = undefined;
        }
        continue;
      }

      let body = response.body;
      if (input.maxBytes !== undefined) {
        const byteLen = body instanceof Uint8Array
          ? body.byteLength
          : typeof body === 'string'
            ? Buffer.byteLength(body, 'utf8')
            : 0;
        if (byteLen > input.maxBytes) throw error('HTTP_ERROR', `响应体超出 maxBytes (${input.maxBytes}) 限制`);
      }

      if (responseEncoding === 'base64') {
        if (body instanceof Uint8Array) {
          body = Buffer.from(body).toString('base64');
        } else if (typeof body === 'string') {
          body = Buffer.from(body, 'utf8').toString('base64');
        } else {
          body = '';
        }
      } else if (body instanceof Uint8Array) {
        const encoding = input.charset ?? /charset\s*=\s*["']?([\w-]+)/i.exec(rawHeaders['content-type'] ?? '')?.[1] ?? 'utf-8';
        body = encoding === 'latin1' ? Buffer.from(body).toString('latin1') : new TextDecoder(encoding).decode(body);
      } else if (body === undefined || body === null) {
        body = '';
      }

      if (unrestricted) {
        return {
          status: response.status,
          url: response.url ?? response.finalUrl ?? currentUrl,
          headers: rawHeaders,
          setCookies,
          protocol: response.protocol ?? 'http/1.1',
          body,
        };
      }

      const headers = Object.fromEntries(Object.entries(rawHeaders)
        .filter(([k]) => ['content-type', 'retry-after', 'etag', 'last-modified'].includes(k)));
      return {status: response.status, headers, body};
    }

    throw error('HTTP_ERROR', '重定向次数超过 5 次限制');
  }

  return {
    error(code, message, extra) {
      if (extra?.verifyUrl !== undefined && !allowed(extra.verifyUrl, browserUrlMatches)) {
        return error('PERMISSION_DENIED', unrestricted ? 'verifyUrl 必须是合法的 http(s) 页面' : 'verifyUrl 必须是已授权的 HTTPS 页面');
      }
      return error(code, message, extra);
    },
    random(size) {
      if (!Number.isInteger(size) || size < 0 || size > 65536) throw error('BAD_INPUT', '随机字节数无效');
      return Uint8Array.from(randomBytes(size)).buffer;
    },
    html: createFixtureHtml(error, allowed, unrestricted),
    crypto: Object.fromEntries(Object.entries(cryptoMethods).map(([name, fn]) => [name, async (...args) => {
      try { return fn(...args); }
      catch { throw error('BAD_INPUT', '加密或解码参数无效'); }
    }])),
    charset: {
      async encodeComponent(text, charset) { return component(text, charset); },
      async encodeForm(fields, charset) {
        if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw error('BAD_INPUT', '表单必须是对象');
        return Object.entries(fields).map(([k, v]) => component(k, charset, true) + '=' + component(v, charset, true)).join('&');
      },
    },
    storage,
    cookies: cookieStore.api,
    runtime: runtimeInfo,
    sleep,
    request: hostRequest,
    http: {request: hostRequest},
  };
}
/** Wrap a native-style request bridge; normal offline tests can use createTestHost.
 * The marker names and JSON payloads are Orbis 0.1 wire identifiers. */
export function createBridgeHost(native) {
  const request = async payload => {
    const reply = await native.request(payload);
    if (reply.__fanfanError) {
      const failure = reply.__fanfanError;
      throw error(failure.code, failure.message, {
        retryAfterMs: failure.retryAfterMs, verifyUrl: failure.verifyUrl,
      });
    }
    return reply;
  };
  const local = async (kind, operation, fields) => (await request({
    ...fields, __miru: kind, operation,
  })).value;
  const html = (operation, content, selector, options) =>
    local('fanfan_html', operation, {content, selector, options});
  const charset = (operation, fields) => local('fanfan_charset', operation, fields);
  const crypt = (operation, fields) => local('fanfan_crypto', operation, fields);
  const storageCall = (operation, fields) => local('fanfan_storage', operation, fields);
  const cookieCall = (operation, fields) => local('fanfan_cookies', operation, fields);
  const runtimeInfo = Object.freeze({
    platform: String(native.runtime?.platform ?? 'unknown'),
    apiVersion: '0.1',
    unrestricted: Boolean(native.runtime?.unrestricted),
    userAgent: String(native.runtime?.userAgent ?? 'Orbis/0.1'),
  });
  return {
    request, http: {request}, error,
    random: native.random?.bind(native),
    runtime: runtimeInfo,
    sleep: async ms => { await local('fanfan_sleep', 'sleep', {ms}); },
    storage: {
      get: key => storageCall('get', {key}),
      set: async (key, value, options) => {
        await storageCall('set', options ? {key, value, options} : {key, value});
      },
      remove: async key => { await storageCall('remove', {key}); },
      keys: () => storageCall('keys', {}),
      clear: async () => { await storageCall('clear', {}); },
    },
    cookies: {
      get: url => cookieCall('get', {url}),
      set: async (url, cookieHeader) => { await cookieCall('set', {url, cookieHeader}); },
      clear: async url => { await cookieCall('clear', url === undefined ? {} : {url}); },
    },
    html: {
      select: (content, selector) => html('select', content, selector),
      first: (content, selector) => html('first', content, selector),
      xpath: (content, expression) => html('xpath', content, expression),
      blocks: (content, selector, options = {}) => html('blocks', content, selector, options),
    },
    charset: {
      encodeComponent: (text, encoding = 'utf-8') => charset('encodeComponent', {text, charset: encoding}),
      encodeForm: (fields, encoding = 'utf-8') => charset('encodeForm', {fields, charset: encoding}),
    },
    crypto: {
      md5: text => crypt('md5', {text}),
      sha1: text => crypt('sha1', {text}),
      sha256: (text, encoding) => crypt('sha256', {text, encoding}),
      sha512: (text, encoding) => crypt('sha512', {text, encoding}),
      hmacSha1: (key, text, encoding) => crypt('hmacSha1', {key, text, encoding}),
      hmacSha256: (key, text, encoding) => crypt('hmacSha256', {key, text, encoding}),
      hmacSha512: (key, text, encoding) => crypt('hmacSha512', {key, text, encoding}),
      base64Encode: text => crypt('base64Encode', {text}),
      base64Decode: text => crypt('base64Decode', {text}),
      aesEncrypt: input => crypt('aesEncrypt', input),
      aesDecrypt: input => crypt('aesDecrypt', input),
      aesGcmEncrypt: input => crypt('aesGcmEncrypt', input),
      aesGcmDecrypt: input => crypt('aesGcmDecrypt', input),
      aesCtrEncrypt: input => crypt('aesCtrEncrypt', input),
      aesCtrDecrypt: input => crypt('aesCtrDecrypt', input),
      rsaModPow: input => crypt('rsaModPow', input),
      gzipCompress: (text, inputEncoding) => crypt('gzipCompress', inputEncoding === undefined ? {text} : {text, inputEncoding}),
      gzipDecompress: (text, outputEncoding) => crypt('gzipDecompress', outputEncoding === undefined ? {text} : {text, outputEncoding}),
      zlibDeflate: (text, inputEncoding) => crypt('zlibDeflate', inputEncoding === undefined ? {text} : {text, inputEncoding}),
      zlibInflate: (text, outputEncoding) => crypt('zlibInflate', outputEncoding === undefined ? {text} : {text, outputEncoding}),
      krcDecode: text => crypt('krcDecode', {text}),
    },
  };
}
