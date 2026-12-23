import {createFixtureHtml} from './fixture-html.mjs';
import {
  browserUrlMatches, isReservedAccountKey, originMatches,
  unrestrictedUrlMatches, validateCommentSummary, validateOpaqueAccountId, validateResult,
} from './validate.mjs';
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
const PLUGIN_ERROR = Symbol('orbis.pluginError');
const error = (code, message, extra = {}) => Object.assign(new Error(message), {code, [PLUGIN_ERROR]: true}, extra);

const cryptoInputLimit = 1024 * 1024;
const MAX_CACHE_BYTES = 16 * 1024 * 1024;
const MAX_CACHE_KEY_BYTES = 256;
const MIN_CACHE_TTL_MS = 1000;
const MAX_CACHE_TTL_MS = 3600000;
const DEFAULT_CACHE_TTL_MS = 600000;
const inflateOptions = {maxOutputLength: 2 * 1024 * 1024};
const krcKey = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
const SM3_IV = Uint32Array.of(
  0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600,
  0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e,
);
const cryptoText = (value, max = cryptoInputLimit) => {
  if (typeof value !== 'string' || value.length > max) throw Error();
  return value;
};
function decodeEncodedBytes(value, encoding, maxDecodedBytes = cryptoInputLimit) {
  if (typeof value !== 'string') throw Error();
  if (encoding === 'base64') {
    const maxChars = Math.ceil(maxDecodedBytes * 4 / 3) + 4;
    if (value.length > maxChars) throw Error();
    const normalized = value.replace(/%([a-fA-F0-9]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    const body = normalized.replace(/=+$/, '');
    if (!/^[\w+/-]*={0,2}$/.test(normalized) || body.length % 4 === 1 ||
        (body !== normalized && (normalized.length % 4 !== 0 || body.length % 4 === 0))) throw Error();
    const out = Buffer.from(normalized, 'base64');
    if (out.length > maxDecodedBytes) throw Error();
    return out;
  }
  if (encoding === 'hex') {
    if (value.length > maxDecodedBytes * 2 || value.length % 2 !== 0 || !/^[a-fA-F0-9]*$/.test(value)) throw Error();
    return Buffer.from(value, 'hex');
  }
  if (encoding === 'utf8') {
    const out = Buffer.from(value, 'utf8');
    if (out.length > maxDecodedBytes) throw Error();
    return out;
  }
  throw Error();
}
function cryptoBytes(value, encoding) {
  return decodeEncodedBytes(cryptoText(value), encoding, cryptoInputLimit);
}
const cryptoUtf8 = bytes => new TextDecoder('utf-8', {fatal: true}).decode(bytes);
function digestEncoding(encoding) {
  if (!['hex', 'base64', 'base64url'].includes(encoding)) throw Error();
  return encoding;
}
function encodeBytes(bytes, encoding) {
  if (encoding === 'utf8') return cryptoUtf8(bytes);
  if (encoding === 'base64' || encoding === 'hex') return Buffer.from(bytes).toString(encoding);
  throw Error();
}
function encodeDigest(bytes, encoding) {
  const enc = digestEncoding(encoding);
  return Buffer.from(bytes).toString(enc);
}
function rotl32(x, n) {
  const k = n & 31;
  return k === 0 ? (x >>> 0) : (((x << k) | (x >>> (32 - k))) >>> 0);
}
/** Pure-JS SM3 cryptographic hash (GB/T 32905-2016 / ISO/IEC 10118-3:2018). */
function sm3Digest(bytes) {
  const len = bytes.length;
  const padLen = ((56 - ((len + 1) % 64)) + 64) % 64;
  const total = len + 1 + padLen + 8;
  const msg = Buffer.alloc(total);
  msg.set(bytes, 0);
  msg[len] = 0x80;
  msg.writeBigUInt64BE(BigInt(len) * 8n, total - 8);

  const v = new Uint32Array(SM3_IV);
  const w = new Uint32Array(68);
  const wp = new Uint32Array(64);

  for (let off = 0; off < total; off += 64) {
    for (let j = 0; j < 16; j++) w[j] = msg.readUInt32BE(off + j * 4);
    for (let j = 16; j < 68; j++) {
      const x = w[j - 16] ^ w[j - 9] ^ rotl32(w[j - 3], 15);
      const p1 = (x ^ rotl32(x, 15) ^ rotl32(x, 23)) >>> 0;
      w[j] = (p1 ^ rotl32(w[j - 13], 7) ^ w[j - 6]) >>> 0;
    }
    for (let j = 0; j < 64; j++) wp[j] = (w[j] ^ w[j + 4]) >>> 0;

    let a = v[0], b = v[1], c = v[2], d = v[3];
    let e = v[4], f = v[5], g = v[6], h = v[7];
    for (let j = 0; j < 64; j++) {
      const tj = j < 16 ? 0x79cc4519 : 0x7a879d8a;
      const a12 = rotl32(a, 12);
      const ss1 = rotl32((a12 + e + rotl32(tj, j)) >>> 0, 7);
      const ss2 = (ss1 ^ a12) >>> 0;
      const ff = j < 16 ? ((a ^ b ^ c) >>> 0) : (((a & b) | (a & c) | (b & c)) >>> 0);
      const gg = j < 16 ? ((e ^ f ^ g) >>> 0) : (((e & f) | ((~e) & g)) >>> 0);
      const tt1 = (ff + d + ss2 + wp[j]) >>> 0;
      const tt2 = (gg + h + ss1 + w[j]) >>> 0;
      d = c;
      c = rotl32(b, 9);
      b = a;
      a = tt1;
      h = g;
      g = rotl32(f, 19);
      f = e;
      e = (tt2 ^ rotl32(tt2, 9) ^ rotl32(tt2, 17)) >>> 0;
    }
    v[0] = (v[0] ^ a) >>> 0;
    v[1] = (v[1] ^ b) >>> 0;
    v[2] = (v[2] ^ c) >>> 0;
    v[3] = (v[3] ^ d) >>> 0;
    v[4] = (v[4] ^ e) >>> 0;
    v[5] = (v[5] ^ f) >>> 0;
    v[6] = (v[6] ^ g) >>> 0;
    v[7] = (v[7] ^ h) >>> 0;
  }

  const out = Buffer.alloc(32);
  for (let i = 0; i < 8; i++) out.writeUInt32BE(v[i], i * 4);
  return out;
}
function addCounter128(iv16, blocks) {
  const out = Buffer.from(iv16);
  let carry = BigInt(blocks);
  for (let i = 15; i >= 0 && carry > 0n; i--) {
    const sum = BigInt(out[i]) + (carry & 0xffn);
    out[i] = Number(sum & 0xffn);
    carry = (carry >> 8n) + (sum >> 8n);
  }
  return out;
}
function aes(input, encrypt) {
  if (!input || typeof input !== 'object') throw Error();
  const {mode, keyEncoding = 'utf8', ivEncoding = 'utf8',
    padding = 'pkcs7',
    dataEncoding = encrypt ? 'utf8' : 'base64',
    outputEncoding = encrypt ? 'base64' : 'utf8'} = input;
  if (!['cbc', 'ecb'].includes(mode) ||
      !['pkcs7', 'none'].includes(padding) ||
      !(encrypt ? ['utf8', 'hex', 'base64'] : ['hex', 'base64']).includes(dataEncoding) ||
      !(encrypt ? ['base64', 'hex'] : ['utf8', 'base64', 'hex']).includes(outputEncoding)) throw Error();
  const key = cryptoBytes(input.key, keyEncoding);
  const iv = mode === 'cbc' ? cryptoBytes(input.iv, ivEncoding) : null;
  if (![16, 24, 32].includes(key.length) || (iv && iv.length !== 16)) throw Error();
  const data = cryptoBytes(input.data, dataEncoding);
  if (padding === 'none' && (data.length === 0 || data.length % 16 !== 0)) throw Error();
  const cipher = (encrypt ? createCipheriv : createDecipheriv)('aes-' + key.length * 8 + '-' + mode, key, iv);
  if (padding === 'none') cipher.setAutoPadding(false);
  const out = Buffer.concat([cipher.update(data), cipher.final()]);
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
function aesCtrBatch(input, encrypt, cacheStore) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error();
  const {keyEncoding = 'utf8', dataEncoding = 'base64', outputEncoding = 'base64'} = input;
  if (!Array.isArray(input.segments)) throw Error();
  const key = cryptoBytes(input.key, keyEncoding);
  if (![16, 24, 32].includes(key.length)) throw Error();
  const hasCache = input.cacheKey !== undefined;
  const hasData = input.data !== undefined;
  if (hasCache === hasData) throw Error();
  let src;
  if (hasCache) {
    src = cacheStore.readBytes(input.cacheKey);
  } else {
    if (!['base64', 'hex'].includes(dataEncoding)) throw Error();
    src = decodeEncodedBytes(input.data, dataEncoding, MAX_CACHE_BYTES);
  }
  const out = Buffer.from(src);
  const alg = 'aes-' + key.length * 8 + '-ctr';
  for (const seg of input.segments) {
    if (!seg || typeof seg !== 'object' || Array.isArray(seg)) throw Error();
    const {offset, length, iv, ivEncoding = 'hex', skipBytes = 0} = seg;
    if (!Number.isSafeInteger(offset) || offset < 0 ||
        !Number.isSafeInteger(length) || length < 0 ||
        !Number.isSafeInteger(skipBytes) || skipBytes < 0 ||
        offset + length > out.length) throw Error();
    if (!['hex', 'base64', 'utf8'].includes(ivEncoding)) throw Error();
    const ivRaw = cryptoBytes(iv, ivEncoding);
    if (ivRaw.length !== 8 && ivRaw.length !== 16) throw Error();
    if (length === 0) continue;
    const iv16 = ivRaw.length === 8 ? Buffer.concat([ivRaw, Buffer.alloc(8)]) : Buffer.from(ivRaw);
    const blockOffset = Math.floor(skipBytes / 16);
    const byteRemainder = skipBytes % 16;
    const counter = addCounter128(iv16, BigInt(blockOffset));
    const cipher = (encrypt ? createCipheriv : createDecipheriv)(alg, key, counter);
    if (byteRemainder > 0) cipher.update(Buffer.alloc(byteRemainder));
    const transformed = Buffer.concat([cipher.update(out.subarray(offset, offset + length)), cipher.final()]);
    transformed.copy(out, offset);
  }
  if (input.outputCacheKey !== undefined) {
    cacheStore.writeBytes(input.outputCacheKey, out, input.ttlMs);
    return {cacheKey: input.outputCacheKey, byteLength: out.length};
  }
  if (!['base64', 'hex'].includes(outputEncoding)) throw Error();
  return encodeBytes(out, outputEncoding);
}
function resolveHashArgs(input, options, allowStringOptions, cacheStore) {
  let opts = {};
  if (options !== undefined) {
    if (typeof options === 'string') {
      if (!allowStringOptions) throw Error();
      opts = {outputEncoding: digestEncoding(options)};
    } else if (options && typeof options === 'object' && !Array.isArray(options)) {
      opts = options;
    } else {
      throw Error();
    }
  }
  if (typeof input === 'string') {
    const inputEncoding = opts.inputEncoding ?? 'utf8';
    const outputEncoding = digestEncoding(opts.outputEncoding ?? opts.encoding ?? 'hex');
    const bytes = decodeEncodedBytes(input, inputEncoding, MAX_CACHE_BYTES);
    return {bytes, outputEncoding};
  }
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const outputEncoding = digestEncoding(input.outputEncoding ?? input.encoding ?? opts.outputEncoding ?? 'hex');
    const hasCache = input.cacheKey !== undefined;
    const hasData = input.data !== undefined;
    const hasText = input.text !== undefined;
    if ((hasCache && (hasData || hasText)) || (hasData && hasText) || (!hasCache && !hasData && !hasText)) {
      throw Error();
    }
    if (hasCache) {
      const bytes = cacheStore.readBytes(input.cacheKey, input.offset, input.length);
      return {bytes, outputEncoding};
    }
    const raw = hasData ? input.data : input.text;
    const inputEncoding = input.inputEncoding ?? opts.inputEncoding ?? 'utf8';
    const bytes = decodeEncodedBytes(raw, inputEncoding, MAX_CACHE_BYTES);
    return {bytes, outputEncoding};
  }
  throw Error();
}
function createCryptoMethods(cacheStore) {
  const hashWith = (alg, allowStringOptions) => (input, options) => {
    const {bytes, outputEncoding} = resolveHashArgs(input, options, allowStringOptions, cacheStore);
    if (alg === 'sm3') return encodeDigest(sm3Digest(bytes), outputEncoding);
    return createHash(alg).update(bytes).digest(outputEncoding);
  };
  return {
    md5: hashWith('md5', false),
    sha1: hashWith('sha1', false),
    sha256: hashWith('sha256', true),
    sha512: hashWith('sha512', true),
    sm3: hashWith('sm3', false),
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
    aesCtrEncryptBatch: input => aesCtrBatch(input, true, cacheStore),
    aesCtrDecryptBatch: input => aesCtrBatch(input, false, cacheStore),
    rsaModPow: modPow,
    gzipCompress: (data, inputEncoding = 'utf8') => gzipSync(cryptoBytes(data, inputEncoding)).toString('base64'),
    gzipDecompress: (text, outputEncoding = 'utf8') => encodeBytes(gunzipSync(cryptoBytes(text, 'base64'), inflateOptions), outputEncoding),
    zlibDeflate: (data, inputEncoding = 'utf8') => deflateSync(cryptoBytes(data, inputEncoding)).toString('base64'),
    zlibInflate: (text, outputEncoding = 'utf8') => inflate(text, false, outputEncoding),
    krcDecode: text => inflate(text, true, 'utf8'),
  };
}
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

export function createCacheStore({now = Date.now, maxBytes = MAX_CACHE_BYTES} = {}) {
  const entries = new Map(); // key -> {bytes: Buffer, expiresAt: number, pins: number, pendingRemove: boolean}
  let totalBytes = 0;

  function checkKey(key) {
    if (typeof key !== 'string' || key.length === 0 || Buffer.byteLength(key, 'utf8') > MAX_CACHE_KEY_BYTES) {
      throw error('BAD_INPUT', '缓存键名必须为 1–256 字节的非空字符串');
    }
  }

  function resolveTtl(ttlMs) {
    if (ttlMs === undefined) return DEFAULT_CACHE_TTL_MS;
    if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < MIN_CACHE_TTL_MS || ttlMs > MAX_CACHE_TTL_MS) {
      throw error('BAD_INPUT', '缓存 ttlMs 必须在 1000 到 3600000 毫秒之间');
    }
    return Math.trunc(ttlMs);
  }

  function checkOptions(options) {
    if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options))) {
      throw error('BAD_INPUT', '缓存选项必须是对象');
    }
    return options ?? {};
  }

  function prune() {
    const t = now();
    for (const [k, entry] of entries) {
      if (entry.pins === 0 && t >= entry.expiresAt) {
        entries.delete(k);
        totalBytes -= entry.bytes.length;
      }
    }
  }

  function touch(key, entry) {
    entries.delete(key);
    entries.set(key, entry);
  }

  function writeBytes(key, rawBytes, ttlMs) {
    checkKey(key);
    const effectiveTtl = resolveTtl(ttlMs);
    const buf = Buffer.from(rawBytes);
    if (buf.length > maxBytes) {
      throw error('BAD_INPUT', '单条缓存数据超出 16 MiB 上限');
    }
    prune();
    const prev = entries.get(key);
    if (prev && prev.pins > 0) {
      throw error('BAD_INPUT', '目标缓存键正在发送中且已锁定：' + key);
    }
    const prevLen = prev ? prev.bytes.length : 0;
    let projected = totalBytes - prevLen + buf.length;
    if (projected > maxBytes) {
      for (const [k, entry] of [...entries.entries()]) {
        if (k === key || entry.pins > 0) continue;
        entries.delete(k);
        totalBytes -= entry.bytes.length;
        projected = totalBytes - prevLen + buf.length;
        if (projected <= maxBytes) break;
      }
    }
    if (projected > maxBytes) {
      throw error('BAD_INPUT', '内存缓存容量不足（16 MiB 上限）');
    }
    if (prev) {
      entries.delete(key);
      totalBytes -= prevLen;
    }
    entries.set(key, {bytes: buf, expiresAt: now() + effectiveTtl, pins: 0, pendingRemove: false});
    totalBytes += buf.length;
    return buf.length;
  }

  function readBytes(key, offset = 0, length) {
    checkKey(key);
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw error('BAD_INPUT', 'offset 必须是非负整数');
    }
    if (length !== undefined && (!Number.isSafeInteger(length) || length < 0)) {
      throw error('BAD_INPUT', 'length 必须是非负整数');
    }
    prune();
    const entry = entries.get(key);
    if (!entry) throw error('NOT_FOUND', '缓存键不存在或已过期：' + key);
    touch(key, entry);
    if (offset > entry.bytes.length) {
      throw error('BAD_INPUT', '缓存切片偏移超出数据长度');
    }
    const end = length === undefined ? entry.bytes.length : Math.min(entry.bytes.length, offset + length);
    return entry.bytes.subarray(offset, end);
  }

  function resolveSliceSource(source) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      throw error('BAD_INPUT', '切片源必须是对象');
    }
    const hasKey = source.cacheKey !== undefined;
    const hasData = source.data !== undefined;
    if (hasKey === hasData) {
      throw error('BAD_INPUT', '切片源必须且只能指定 cacheKey 或 data 之一');
    }
    if (hasKey) {
      return Buffer.from(readBytes(source.cacheKey, source.offset ?? 0, source.length));
    }
    const enc = source.encoding ?? 'base64';
    try {
      return decodeEncodedBytes(source.data, enc, maxBytes);
    } catch {
      throw error('BAD_INPUT', '切片数据或编码无效');
    }
  }

  function composeImpl(destKey, parts, options) {
    checkKey(destKey);
    const opts = checkOptions(options);
    const ttlMs = resolveTtl(opts.ttlMs);
    if (!Array.isArray(parts)) throw error('BAD_INPUT', 'parts 必须是数组');
    const chunks = [];
    let total = 0;
    for (const part of parts) {
      const chunk = resolveSliceSource(part);
      total += chunk.length;
      if (total > maxBytes) throw error('BAD_INPUT', '拼接结果超出 16 MiB 缓存上限');
      chunks.push(chunk);
    }
    return writeBytes(destKey, Buffer.concat(chunks, total), ttlMs);
  }

  return {
    api: {
      async get(key, options) {
        checkKey(key);
        const opts = checkOptions(options);
        const encoding = opts.encoding ?? 'utf8';
        if (!['utf8', 'base64', 'hex'].includes(encoding)) {
          throw error('BAD_INPUT', '无效的缓存编码：' + encoding);
        }
        const offset = opts.offset ?? 0;
        const length = opts.length;
        if (!Number.isSafeInteger(offset) || offset < 0) throw error('BAD_INPUT', 'offset 必须是非负整数');
        if (length !== undefined && (!Number.isSafeInteger(length) || length < 0)) {
          throw error('BAD_INPUT', 'length 必须是非负整数');
        }
        prune();
        const entry = entries.get(key);
        if (!entry) return null;
        touch(key, entry);
        if (offset > entry.bytes.length) throw error('BAD_INPUT', '缓存切片偏移超出数据长度');
        const end = length === undefined ? entry.bytes.length : Math.min(entry.bytes.length, offset + length);
        try {
          return encodeBytes(entry.bytes.subarray(offset, end), encoding);
        } catch {
          throw error('BAD_INPUT', '缓存字节无法按 ' + encoding + ' 解码');
        }
      },
      async readSlice(key, offset, length, encoding = 'base64') {
        checkKey(key);
        if (!Number.isSafeInteger(offset) || offset < 0) throw error('BAD_INPUT', 'offset 必须是非负整数');
        if (!Number.isSafeInteger(length) || length < 0) throw error('BAD_INPUT', 'length 必须是非负整数');
        if (!['base64', 'hex', 'utf8'].includes(encoding)) {
          throw error('BAD_INPUT', '无效的缓存编码：' + encoding);
        }
        prune();
        const entry = entries.get(key);
        if (!entry) return null;
        touch(key, entry);
        if (offset > entry.bytes.length) throw error('BAD_INPUT', '缓存切片偏移超出数据长度');
        const end = Math.min(entry.bytes.length, offset + length);
        try {
          return encodeBytes(entry.bytes.subarray(offset, end), encoding);
        } catch {
          throw error('BAD_INPUT', '缓存字节无法按 ' + encoding + ' 解码');
        }
      },
      async set(key, value, options) {
        checkKey(key);
        const opts = checkOptions(options);
        const encoding = opts.encoding ?? 'utf8';
        if (typeof value !== 'string') throw error('BAD_INPUT', '缓存值必须是字符串');
        if (!['utf8', 'base64', 'hex'].includes(encoding)) {
          throw error('BAD_INPUT', '无效的缓存编码：' + encoding);
        }
        let raw;
        try {
          raw = decodeEncodedBytes(value, encoding, maxBytes);
        } catch {
          throw error('BAD_INPUT', '缓存值编码无效或超出 16 MiB 上限');
        }
        return writeBytes(key, raw, opts.ttlMs);
      },
      async copySlice(srcKey, offset, length, destKey, options) {
        checkKey(srcKey);
        checkKey(destKey);
        const opts = checkOptions(options);
        const ttlMs = resolveTtl(opts.ttlMs);
        const slice = Buffer.from(readBytes(srcKey, offset, length));
        return writeBytes(destKey, slice, ttlMs);
      },
      async writeSlice(destKey, offset, source, options) {
        checkKey(destKey);
        if (!Number.isSafeInteger(offset) || offset < 0) throw error('BAD_INPUT', 'offset 必须是非负整数');
        const opts = checkOptions(options);
        const ttlMs = resolveTtl(opts.ttlMs);
        const patch = resolveSliceSource(source);
        prune();
        const existing = entries.get(destKey)?.bytes ?? Buffer.alloc(0);
        const nextLen = Math.max(existing.length, offset + patch.length);
        if (nextLen > maxBytes) throw error('BAD_INPUT', '写入后缓存超出 16 MiB 上限');
        const next = Buffer.alloc(nextLen);
        existing.copy(next, 0);
        patch.copy(next, offset);
        return writeBytes(destKey, next, ttlMs);
      },
      async compose(destKey, parts, options) {
        return composeImpl(destKey, parts, options);
      },
      async concat(destKey, parts, options) {
        return composeImpl(destKey, parts, options);
      },
      async has(key) {
        checkKey(key);
        prune();
        return entries.has(key);
      },
      async size(key) {
        checkKey(key);
        prune();
        const entry = entries.get(key);
        if (!entry) return null;
        touch(key, entry);
        return entry.bytes.length;
      },
      async remove(key) {
        checkKey(key);
        prune();
        const entry = entries.get(key);
        if (!entry) return false;
        if (entry.pins > 0) {
          entry.pendingRemove = true;
          return true;
        }
        entries.delete(key);
        totalBytes -= entry.bytes.length;
        return true;
      },
      async keys() {
        prune();
        return [...entries.keys()];
      },
      async clear() {
        for (const [k, entry] of [...entries.entries()]) {
          if (entry.pins > 0) {
            entry.pendingRemove = true;
          } else {
            entries.delete(k);
            totalBytes -= entry.bytes.length;
          }
        }
      },
    },
    readBytes,
    writeBytes,
    totalBytes() {
      prune();
      return totalBytes;
    },
    isPinned(key) {
      const entry = entries.get(key);
      return Boolean(entry && entry.pins > 0);
    },
    acquire(key) {
      checkKey(key);
      prune();
      const entry = entries.get(key);
      if (!entry) return null;
      touch(key, entry);
      entry.pins += 1;
      return entry.bytes;
    },
    release(key, {removeAfter = false} = {}) {
      const entry = entries.get(key);
      if (!entry) return;
      if (entry.pins > 0) entry.pins -= 1;
      if (removeAfter) entry.pendingRemove = true;
      if (entry.pins === 0 && (entry.pendingRemove || now() >= entry.expiresAt)) {
        entries.delete(key);
        totalBytes -= entry.bytes.length;
      }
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
  cacheStore: externalCacheStore,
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
  const cacheStore = externalCacheStore ?? createCacheStore({now});
  const cryptoMethods = createCryptoMethods(cacheStore);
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

    const responseCacheKey = input.responseCacheKey;
    const responseCacheTtlMs = input.responseCacheTtlMs;
    if (responseCacheKey !== undefined) {
      if (typeof responseCacheKey !== 'string' || responseCacheKey.length === 0 ||
          Buffer.byteLength(responseCacheKey, 'utf8') > MAX_CACHE_KEY_BYTES) {
        throw error('BAD_INPUT', 'responseCacheKey 必须为 1–256 字节的非空字符串');
      }
    }
    if (responseCacheTtlMs !== undefined) {
      if (typeof responseCacheTtlMs !== 'number' || !Number.isFinite(responseCacheTtlMs) ||
          responseCacheTtlMs < MIN_CACHE_TTL_MS || responseCacheTtlMs > MAX_CACHE_TTL_MS) {
        throw error('BAD_INPUT', 'responseCacheTtlMs 必须在 1000 到 3600000 毫秒之间');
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

      if (responseCacheKey !== undefined) {
        const rawBytes = body instanceof Uint8Array
          ? Buffer.from(body)
          : typeof body === 'string'
            ? Buffer.from(body, 'utf8')
            : Buffer.alloc(0);
        cacheStore.writeBytes(responseCacheKey, rawBytes, responseCacheTtlMs ?? DEFAULT_CACHE_TTL_MS);
        const metaHeaders = unrestricted
          ? rawHeaders
          : Object.fromEntries(Object.entries(rawHeaders)
            .filter(([k]) => [
              'content-type', 'content-range', 'content-length', 'accept-ranges',
              'retry-after', 'etag', 'last-modified',
            ].includes(k)));
        return {
          status: response.status,
          url: response.url ?? response.finalUrl ?? currentUrl,
          headers: metaHeaders,
          setCookies: unrestricted ? setCookies : [],
          protocol: response.protocol ?? 'http/1.1',
          body: '',
          bodyCacheKey: responseCacheKey,
          byteLength: rawBytes.length,
          bodyLength: rawBytes.length,
        };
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
        .filter(([k]) => [
          'content-type', 'content-range', 'content-length', 'accept-ranges',
          'retry-after', 'etag', 'last-modified',
        ].includes(k)));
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
      catch (err) {
        if (err?.[PLUGIN_ERROR]) throw err;
        throw error('BAD_INPUT', '加密或解码参数无效');
      }
    }])),
    charset: {
      async encodeComponent(text, charset) { return component(text, charset); },
      async encodeForm(fields, charset) {
        if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw error('BAD_INPUT', '表单必须是对象');
        return Object.entries(fields).map(([k, v]) => component(k, charset, true) + '=' + component(v, charset, true)).join('&');
      },
    },
    cache: cacheStore.api,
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
  const cacheCall = (operation, fields) => local('fanfan_cache', operation, fields);
  const storageCall = (operation, fields) => local('fanfan_storage', operation, fields);
  const cookieCall = (operation, fields) => local('fanfan_cookies', operation, fields);
  const hashCall = (operation, input, options, legacyEncoding) => {
    if (typeof input === 'string') {
      if (options === undefined) return crypt(operation, legacyEncoding ? {text: input, encoding: undefined} : {text: input});
      if (typeof options === 'string') return crypt(operation, {text: input, encoding: options});
      return crypt(operation, {text: input, ...options});
    }
    return crypt(operation, options && typeof options === 'object' ? {...input, ...options} : input);
  };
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
    cache: {
      get: (key, options) => cacheCall('get', options ? {key, options} : {key}),
      readSlice: (key, offset, length, encoding) => cacheCall('readSlice',
        encoding === undefined ? {key, offset, length} : {key, offset, length, encoding}),
      set: (key, value, options) => cacheCall('set', options ? {key, value, options} : {key, value}),
      copySlice: (srcKey, offset, length, destKey, options) => cacheCall('copySlice',
        options ? {srcKey, offset, length, destKey, options} : {srcKey, offset, length, destKey}),
      writeSlice: (destKey, offset, source, options) => cacheCall('writeSlice',
        options ? {destKey, offset, source, options} : {destKey, offset, source}),
      compose: (destKey, parts, options) => cacheCall('compose',
        options ? {destKey, parts, options} : {destKey, parts}),
      concat: (destKey, parts, options) => cacheCall('concat',
        options ? {destKey, parts, options} : {destKey, parts}),
      has: key => cacheCall('has', {key}),
      size: key => cacheCall('size', {key}),
      remove: key => cacheCall('remove', {key}),
      keys: () => cacheCall('keys', {}),
      clear: async () => { await cacheCall('clear', {}); },
    },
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
      md5: (input, options) => hashCall('md5', input, options, false),
      sha1: (input, options) => hashCall('sha1', input, options, false),
      sha256: (input, options) => hashCall('sha256', input, options, true),
      sha512: (input, options) => hashCall('sha512', input, options, true),
      sm3: (input, options) => hashCall('sm3', input, options, false),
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
      aesCtrEncryptBatch: input => crypt('aesCtrEncryptBatch', input),
      aesCtrDecryptBatch: input => crypt('aesCtrDecryptBatch', input),
      rsaModPow: input => crypt('rsaModPow', input),
      gzipCompress: (text, inputEncoding) => crypt('gzipCompress', inputEncoding === undefined ? {text} : {text, inputEncoding}),
      gzipDecompress: (text, outputEncoding) => crypt('gzipDecompress', outputEncoding === undefined ? {text} : {text, outputEncoding}),
      zlibDeflate: (text, inputEncoding) => crypt('zlibDeflate', inputEncoding === undefined ? {text} : {text, inputEncoding}),
      zlibInflate: (text, outputEncoding) => crypt('zlibInflate', outputEncoding === undefined ? {text} : {text, outputEncoding}),
      krcDecode: text => crypt('krcDecode', {text}),
    },
  };
}

/**
 * Isolated per-sub-source credential vault mirroring Orbis's `__sub:<subSourceId>:<field>`
 * namespace isolation (strict subSourceId equality, no cross-sub-source leakage or reserved key collisions).
 */
export function createSubSourceVault() {
  const buckets = new Map(); // subSourceId -> Map<fieldKey, string>
  const origins = new Map(); // subSourceId -> string

  function checkSubId(subSourceId) {
    try {
      return validateOpaqueAccountId(subSourceId, 'subSourceId 必须为 1..128 个非空无控制字符', 128).trim();
    } catch (err) {
      throw error('BAD_INPUT', err.message);
    }
  }
  function checkFieldKey(fieldKey) {
    if (isReservedAccountKey(fieldKey)) {
      throw error('BAD_INPUT', '凭据字段名使用了保留前缀或包含无效字符：' + String(fieldKey));
    }
    return fieldKey;
  }

  return {
    set(subSourceId, fieldKey, value, {origin} = {}) {
      const subId = checkSubId(subSourceId);
      const key = checkFieldKey(fieldKey);
      if (typeof value !== 'string') throw error('BAD_INPUT', '凭据值必须是字符串');
      let bucket = buckets.get(subId);
      if (!bucket) {
        bucket = new Map();
        buckets.set(subId, bucket);
      }
      bucket.set(key, value);
      if (origin !== undefined) {
        if (typeof origin !== 'string' || !unrestrictedUrlMatches(origin)) {
          throw error('BAD_INPUT', '子源 origin 必须是合法的 http(s) 地址');
        }
        origins.set(subId, new URL(origin).origin);
      }
    },
    get(subSourceId, fieldKey) {
      const subId = checkSubId(subSourceId);
      const key = checkFieldKey(fieldKey);
      return buckets.get(subId)?.get(key) ?? null;
    },
    origin(subSourceId) {
      const subId = checkSubId(subSourceId);
      return origins.get(subId) ?? null;
    },
    entries(subSourceId) {
      const subId = checkSubId(subSourceId);
      const bucket = buckets.get(subId);
      return bucket ? Object.fromEntries(bucket.entries()) : {};
    },
    has(subSourceId) {
      const subId = checkSubId(subSourceId);
      return (buckets.get(subId)?.size ?? 0) > 0 || origins.has(subId);
    },
    subSourceIds() {
      return [...new Set([...buckets.keys(), ...origins.keys()])];
    },
    clear(subSourceId) {
      if (subSourceId === undefined) {
        buckets.clear();
        origins.clear();
        return;
      }
      const subId = checkSubId(subSourceId);
      buckets.delete(subId);
      origins.delete(subId);
    },
  };
}

function countDeclaredSubSources(raw) {
  if (Array.isArray(raw)) return raw.length;
  if (raw && typeof raw === 'object') return Object.keys(raw).length;
  return 0;
}

/**
 * Offline test harness mirroring Orbis v0.1.3 host guards for accountCollections,
 * mutateCollection, syncAccountState, itemActions, runItemAction and scoped search():
 * enforces privacy-mode fail-closed behavior, multi-sub-source scoping, input bounds,
 * and result contract validation.
 */
export function createAccountTestHarness(plugin, manifest, {
  unrestricted = false,
  privateMode = false,
  multiSubSource,
  settings = {},
} = {}) {
  let isPrivate = Boolean(privateMode);
  const features = Array.isArray(manifest?.features) ? manifest.features : [];
  const inferredMulti = countDeclaredSubSources(manifest?.subSources) > 1 ||
    manifest?.perSite === true ||
    typeof manifest?.subSourceSettingKey === 'string';
  const isMultiSubSource = multiSubSource ?? inferredMulti;
  const validateOpts = {unrestricted: Boolean(unrestricted)};

  function requireMedia(media) {
    const clean = typeof media === 'string' ? media.trim().toLowerCase() : '';
    if (!['novel', 'manga', 'video', 'audio'].includes(clean)) {
      throw error('BAD_INPUT', '媒体类型无效：' + String(media));
    }
    return clean;
  }

  function cleanOptionalSubSourceId(raw) {
    if (raw === undefined || raw === null) return undefined;
    try {
      return validateOpaqueAccountId(raw, 'subSourceId 必须为 1..128 个非空无控制字符', 128).trim();
    } catch (err) {
      throw error('BAD_INPUT', err.message);
    }
  }

  function supportsSyncEvent(event) {
    const specific = features.filter(f => typeof f === 'string' && f.startsWith('accountSync:'));
    if (specific.length > 0) return specific.includes('accountSync:' + event);
    if (features.includes('accountSync')) return event === 'favorite' || event === 'progress';
    return false;
  }

  function baseInput(extra, callSettings) {
    const merged = {...settings, ...(callSettings ?? {})};
    return {
      ...extra,
      settings: merged,
      ...(manifest?.baseUrl ? {baseUrl: manifest.baseUrl, activeOrigin: new URL(manifest.baseUrl).origin} : {}),
    };
  }

  return {
    setPrivateMode(next) { isPrivate = Boolean(next); },
    get privateMode() { return isPrivate; },
    get isMultiSubSource() { return isMultiSubSource; },

    async search({query = '', page = 1, filter, field, authorId, tagId, settings: callSettings} = {}) {
      if (field !== undefined && !['author', 'tag', 'title', 'all'].includes(field)) {
        throw error('BAD_INPUT', '搜索字段无效：' + String(field));
      }
      const input = baseInput({
        query, page,
        ...(filter !== undefined ? {filter} : {}),
        ...(field !== undefined ? {field} : {}),
        ...(authorId !== undefined ? {authorId} : {}),
        ...(tagId !== undefined ? {tagId} : {}),
      }, callSettings);
      return validateResult('search', await plugin.search(input), manifest, input, validateOpts);
    },

    async accountCollections({media, itemId, trackId, subSourceId, settings: callSettings} = {}) {
      const cleanMedia = requireMedia(media ?? manifest?.mediaType);
      if (isPrivate) return {collections: [], canCreate: false};
      if (!features.includes('accountCollections') || typeof plugin.accountCollections !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明或未导出 accountCollections');
      }
      const cleanSub = cleanOptionalSubSourceId(subSourceId);
      if (isMultiSubSource && !cleanSub) return {collections: [], canCreate: false};
      const input = baseInput({
        media: cleanMedia,
        ...(itemId !== undefined ? {itemId} : {}),
        ...(trackId !== undefined ? {trackId} : {}),
        ...(cleanSub !== undefined ? {subSourceId: cleanSub} : {}),
      }, callSettings);
      return validateResult('accountCollections', await plugin.accountCollections(input), manifest, input, validateOpts);
    },

    async mutateCollection({
      collectionId = '', action, media, itemId, itemIds, trackId, trackIds, title, metadata, subSourceId, settings: callSettings,
    } = {}) {
      const cleanMedia = requireMedia(media ?? manifest?.mediaType);
      if (isPrivate) throw error('PRIVACY_BLOCKED', '隐私模式下不会修改来源账号集合');
      if (!features.includes('accountCollections') || typeof plugin.mutateCollection !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明 accountCollections 或未导出 mutateCollection');
      }
      const cleanAction = typeof action === 'string' ? action.trim() : '';
      if (!['add', 'remove', 'create'].includes(cleanAction)) {
        throw error('BAD_INPUT', '集合操作仅支持 add、remove 或 create');
      }
      const cleanSub = cleanOptionalSubSourceId(subSourceId);
      if (isMultiSubSource && !cleanSub) {
        throw error('BAD_INPUT', '多子源扩展缺少 subSourceId，已阻止写入');
      }
      let cleanCollectionId = '';
      if (cleanAction === 'create') {
        if (collectionId !== '') {
          try { cleanCollectionId = validateOpaqueAccountId(collectionId, '集合 ID 无效', 128); }
          catch (err) { throw error('BAD_INPUT', err.message); }
        }
        if (typeof title !== 'string' || !title.trim() || title.length > 80) {
          throw error('BAD_INPUT', '新建集合时标题必须为 1..80 个字符');
        }
      } else {
        try { cleanCollectionId = validateOpaqueAccountId(collectionId, '集合 ID 无效', 128); }
        catch (err) { throw error('BAD_INPUT', err.message); }
      }
      const input = baseInput({
        collectionId: cleanCollectionId,
        action: cleanAction,
        media: cleanMedia,
        ...(itemId !== undefined ? {itemId} : {}),
        ...(Array.isArray(itemIds) && itemIds.length ? {itemIds} : {}),
        ...(trackId !== undefined ? {trackId} : {}),
        ...(Array.isArray(trackIds) && trackIds.length ? {trackIds} : {}),
        ...(title !== undefined ? {title} : {}),
        ...(metadata !== undefined ? {metadata} : {}),
        ...(cleanSub !== undefined ? {subSourceId: cleanSub} : {}),
      }, callSettings);
      return validateResult('mutateCollection', await plugin.mutateCollection(input), manifest, input, validateOpts);
    },

    async syncAccountState({
      event, media, itemId, active, chapterId, trackId, positionMs, durationMs, progress, title, subSourceId, settings: callSettings,
    } = {}) {
      const cleanMedia = requireMedia(media ?? manifest?.mediaType);
      if (isPrivate) return null;
      if (typeof event !== 'string' || !event.trim() || !supportsSyncEvent(event.trim()) || typeof plugin.syncAccountState !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展不支持此账号同步事件：' + String(event));
      }
      const cleanSub = cleanOptionalSubSourceId(subSourceId);
      if (isMultiSubSource && !cleanSub) return null;
      if (typeof itemId !== 'string' || !itemId.trim() || itemId.length > 2048) {
        throw error('BAD_INPUT', '作品 ID 无效');
      }
      if (positionMs !== undefined && (!Number.isSafeInteger(positionMs) || positionMs < 0)) {
        throw error('BAD_INPUT', 'positionMs 必须为非负整数');
      }
      if (durationMs !== undefined && (!Number.isSafeInteger(durationMs) || durationMs < 0)) {
        throw error('BAD_INPUT', 'durationMs 必须为非负整数');
      }
      if (progress !== undefined && (typeof progress !== 'number' || !Number.isFinite(progress) || progress < 0 || progress > 1)) {
        throw error('BAD_INPUT', 'progress 必须在 0 到 1 之间');
      }
      const input = baseInput({
        event: event.trim(),
        media: cleanMedia,
        itemId: itemId.trim(),
        ...(active !== undefined ? {active} : {}),
        ...(chapterId !== undefined ? {chapterId} : {}),
        ...(trackId !== undefined ? {trackId} : {}),
        ...(positionMs !== undefined ? {positionMs} : {}),
        ...(durationMs !== undefined ? {durationMs} : {}),
        ...(progress !== undefined ? {progress} : {}),
        ...(title !== undefined ? {title} : {}),
        ...(cleanSub !== undefined ? {subSourceId: cleanSub} : {}),
      }, callSettings);
      return validateResult('syncAccountState', await plugin.syncAccountState(input), manifest, input, validateOpts);
    },

    async itemActions({media, placement = 'detail', itemId, chapterId, trackId, subSourceId, settings: callSettings} = {}) {
      const cleanMedia = requireMedia(media ?? manifest?.mediaType);
      if (!['contextMenu', 'detail', 'player'].includes(placement)) {
        throw error('BAD_INPUT', 'placement 仅支持 contextMenu | detail | player');
      }
      if (isPrivate) return {actions: []};
      if (!features.includes('itemActions') || typeof plugin.itemActions !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明或未导出 itemActions');
      }
      const cleanSub = cleanOptionalSubSourceId(subSourceId);
      if (isMultiSubSource && !cleanSub) return {actions: []};
      if (typeof itemId !== 'string' || !itemId.trim() || itemId.length > 2048) {
        throw error('BAD_INPUT', '作品 ID 无效');
      }
      const input = baseInput({
        media: cleanMedia,
        placement,
        itemId: itemId.trim(),
        ...(chapterId !== undefined ? {chapterId} : {}),
        ...(trackId !== undefined ? {trackId} : {}),
        ...(cleanSub !== undefined ? {subSourceId: cleanSub} : {}),
      }, callSettings);
      return validateResult('itemActions', await plugin.itemActions(input), manifest, input, validateOpts);
    },

    async runItemAction({
      actionId, media, itemId, chapterId, trackId, selectedOptionIds = [], subSourceId, settings: callSettings,
    } = {}) {
      const cleanMedia = requireMedia(media ?? manifest?.mediaType);
      if (isPrivate) throw error('PRIVACY_BLOCKED', '隐私模式下不会执行来源账号动作');
      if (!features.includes('itemActions') || typeof plugin.runItemAction !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明 itemActions 或未导出 runItemAction');
      }
      const cleanSub = cleanOptionalSubSourceId(subSourceId);
      if (isMultiSubSource && !cleanSub) {
        throw error('BAD_INPUT', '多子源扩展缺少 subSourceId，已阻止执行动作');
      }
      try { validateOpaqueAccountId(actionId, '动作 ID 无效', 128); }
      catch (err) { throw error('BAD_INPUT', err.message); }
      if (typeof itemId !== 'string' || !itemId.trim() || itemId.length > 2048) {
        throw error('BAD_INPUT', '作品 ID 无效');
      }
      if (!Array.isArray(selectedOptionIds) || selectedOptionIds.length > 64) {
        throw error('BAD_INPUT', 'selectedOptionIds 必须为不超过 64 项的数组');
      }
      for (const optId of selectedOptionIds) {
        try { validateOpaqueAccountId(optId, '选项 ID 无效', 128); }
        catch (err) { throw error('BAD_INPUT', err.message); }
      }
      const input = baseInput({
        actionId,
        media: cleanMedia,
        itemId: itemId.trim(),
        ...(chapterId !== undefined ? {chapterId} : {}),
        ...(trackId !== undefined ? {trackId} : {}),
        ...(selectedOptionIds.length ? {selectedOptionIds} : {}),
        ...(cleanSub !== undefined ? {subSourceId: cleanSub} : {}),
      }, callSettings);
      return validateResult('runItemAction', await plugin.runItemAction(input), manifest, input, validateOpts);
    },
  };
}

/**
 * Resolve deterministic paragraph IDs for a NovelContent block array matching Orbis's
 * 0-based plain-text paragraph fallback (skipping image blocks):
 * - Explicit `block.paraId` is preserved as-is when provided;
 * - Otherwise falls back to `String(paraIndex)` ("0", "1", ...).
 */
export function resolveParagraphIds(blocks = []) {
  if (!Array.isArray(blocks)) throw error('BAD_INPUT', 'blocks 必须是数组');
  const entries = [];
  const idByIndex = new Map();
  const indexById = new Map();
  const inlineCounts = {};
  let paraIndex = 0;
  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
    const block = blocks[blockIndex];
    if (!block || block.type !== 'paragraph') continue;
    const explicit = typeof block.paraId === 'string' && block.paraId.trim() ? block.paraId.trim() : null;
    const paraId = explicit ?? String(paraIndex);
    const hasCount = Number.isSafeInteger(block.commentCount) && block.commentCount >= 0;
    entries.push({
      blockIndex,
      paraIndex,
      paraId,
      explicit: explicit !== null,
      text: block.text,
      ...(hasCount ? {commentCount: block.commentCount} : {}),
    });
    idByIndex.set(paraIndex, paraId);
    if (!indexById.has(paraId)) indexById.set(paraId, paraIndex);
    if (hasCount && block.commentCount > 0) inlineCounts[paraId] = block.commentCount;
    paraIndex++;
  }
  return {entries, idByIndex, indexById, inlineCounts};
}

/**
 * Offline test harness mirroring Orbis's reader-comments protocol (Way 1):
 * - Enforces pure-local / online-comments visibility gates;
 * - Merges optional inline counts from `read()` with `commentSummary()`;
 * - Validates feature gates (`reviews`, `chapterReviews`, `paragraphComments`, `pageComments`,
 *   `postReview`, `likeReview`, `spoiler`) and all Wire Schema responses.
 */
export function createReaderCommentsTestHarness(plugin, manifest, {
  unrestricted = false,
  showOnlineComments = true,
  pureLocalMode = false,
  settings = {},
} = {}) {
  let onlineEnabled = Boolean(showOnlineComments);
  let pureLocal = Boolean(pureLocalMode);
  const features = Array.isArray(manifest?.features) ? manifest.features : [];
  const validateOpts = {unrestricted: Boolean(unrestricted)};
  const effectiveEnabled = () => !pureLocal && onlineEnabled;

  function baseInput(extra, callSettings) {
    const merged = {...settings, ...(callSettings ?? {})};
    return {
      ...extra,
      settings: merged,
      ...(manifest?.baseUrl ? {baseUrl: manifest.baseUrl, activeOrigin: new URL(manifest.baseUrl).origin} : {}),
    };
  }

  return {
    setShowOnlineComments(next) { onlineEnabled = Boolean(next); },
    setPureLocalMode(next) { pureLocal = Boolean(next); },
    get effectiveShowOnlineComments() { return effectiveEnabled(); },

    async commentSummary({itemId, chapterId, readResult, settings: callSettings} = {}) {
      if (!effectiveEnabled()) return {chapterCount: 0, paragraphs: {}, pages: {}};
      const paragraphs = {};
      const pages = {};
      let chapterCount;

      if (readResult && typeof readResult === 'object') {
        if (Number.isSafeInteger(readResult.chapterCommentCount) && readResult.chapterCommentCount >= 0) {
          chapterCount = readResult.chapterCommentCount;
        }
        if (readResult.kind === 'novel' && Array.isArray(readResult.blocks)) {
          Object.assign(paragraphs, resolveParagraphIds(readResult.blocks).inlineCounts);
        } else if (readResult.kind === 'manga' && Array.isArray(readResult.pages)) {
          readResult.pages.forEach((p, idx) => {
            if (Number.isSafeInteger(p?.commentCount) && p.commentCount > 0) {
              const key = typeof p.pageId === 'string' && p.pageId.trim() ? p.pageId.trim() : String(idx);
              pages[key] = p.commentCount;
            }
          });
        }
      }

      const supportsSummary = features.includes('chapterReviews') ||
        features.includes('paragraphComments') ||
        features.includes('pageComments');
      if (supportsSummary && typeof plugin.commentSummary === 'function') {
        const input = baseInput({itemId, chapterId}, callSettings);
        const remote = validateCommentSummary(await plugin.commentSummary(input));
        if (remote.chapterCount !== undefined) chapterCount = remote.chapterCount;
        if (remote.paragraphs) Object.assign(paragraphs, remote.paragraphs);
        if (remote.pages) Object.assign(pages, remote.pages);
      }

      return validateCommentSummary({
        ...(chapterCount !== undefined ? {chapterCount} : {}),
        ...(Object.keys(paragraphs).length ? {paragraphs} : {}),
        ...(Object.keys(pages).length ? {pages} : {}),
      });
    },

    async reviews({
      itemId, chapterId, paraId, paraIndex, pageId, pageIndex, threadId, sort, page = 1, settings: callSettings,
    } = {}) {
      if (!effectiveEnabled()) return {items: [], nextPage: null};
      const isPara = paraId !== undefined || paraIndex !== undefined;
      const isPage = pageId !== undefined || pageIndex !== undefined;
      const requiredFeature = isPara
        ? 'paragraphComments'
        : isPage
          ? 'pageComments'
          : chapterId !== undefined
            ? 'chapterReviews'
            : 'reviews';
      if (!features.includes(requiredFeature) || typeof plugin.reviews !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明或未导出 ' + requiredFeature);
      }
      if (paraIndex !== undefined && (!Number.isSafeInteger(paraIndex) || paraIndex < 0)) {
        throw error('BAD_INPUT', 'paraIndex 必须为非负整数');
      }
      if (pageIndex !== undefined && (!Number.isSafeInteger(pageIndex) || pageIndex < 0)) {
        throw error('BAD_INPUT', 'pageIndex 必须为非负整数');
      }
      const resolvedParaId = paraId !== undefined
        ? paraId
        : (paraIndex !== undefined ? String(paraIndex) : undefined);
      const input = baseInput({
        itemId,
        page,
        ...(chapterId !== undefined ? {chapterId} : {}),
        ...(resolvedParaId !== undefined ? {paraId: resolvedParaId} : {}),
        ...(paraIndex !== undefined ? {paraIndex} : {}),
        ...(pageId !== undefined ? {pageId} : {}),
        ...(pageIndex !== undefined ? {pageIndex} : {}),
        ...(threadId !== undefined ? {threadId} : {}),
        ...(sort !== undefined ? {sort} : {}),
      }, callSettings);
      return validateResult('reviews', await plugin.reviews(input), manifest, input, validateOpts);
    },

    async postReview({
      itemId, chapterId, paraId, paraIndex, pageId, pageIndex, threadId,
      parentId, replyToId, replyToAuthor, title, content, spoiler, settings: callSettings,
    } = {}) {
      if (!effectiveEnabled()) throw error('UNSUPPORTED_METHOD', '在线评论已关闭');
      if (!features.includes('postReview') || typeof plugin.postReview !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明或未导出 postReview');
      }
      if (spoiler !== undefined && !features.includes('spoiler')) {
        throw error('UNSUPPORTED_METHOD', '扩展未声明 spoiler 能力');
      }
      const input = baseInput({
        itemId,
        content,
        ...(chapterId !== undefined ? {chapterId} : {}),
        ...(paraId !== undefined ? {paraId} : {}),
        ...(paraIndex !== undefined ? {paraIndex} : {}),
        ...(pageId !== undefined ? {pageId} : {}),
        ...(pageIndex !== undefined ? {pageIndex} : {}),
        ...(threadId !== undefined ? {threadId} : {}),
        ...(parentId !== undefined ? {parentId} : {}),
        ...(replyToId !== undefined ? {replyToId} : {}),
        ...(replyToAuthor !== undefined ? {replyToAuthor} : {}),
        ...(title !== undefined ? {title} : {}),
        ...(spoiler !== undefined ? {spoiler} : {}),
      }, callSettings);
      return validateResult('postReview', await plugin.postReview(input), manifest, input, validateOpts);
    },

    async likeReview({
      itemId, reviewId, chapterId, paraId, paraIndex, pageId, pageIndex, threadId, liked, settings: callSettings,
    } = {}) {
      if (!effectiveEnabled()) throw error('UNSUPPORTED_METHOD', '在线评论已关闭');
      if (!features.includes('likeReview') || typeof plugin.likeReview !== 'function') {
        throw error('UNSUPPORTED_METHOD', '扩展未声明或未导出 likeReview');
      }
      const input = baseInput({
        itemId,
        reviewId,
        liked: Boolean(liked),
        ...(chapterId !== undefined ? {chapterId} : {}),
        ...(paraId !== undefined ? {paraId} : {}),
        ...(paraIndex !== undefined ? {paraIndex} : {}),
        ...(pageId !== undefined ? {pageId} : {}),
        ...(pageIndex !== undefined ? {pageIndex} : {}),
        ...(threadId !== undefined ? {threadId} : {}),
      }, callSettings);
      return validateResult('likeReview', await plugin.likeReview(input), manifest, input, validateOpts);
    },
  };
}
