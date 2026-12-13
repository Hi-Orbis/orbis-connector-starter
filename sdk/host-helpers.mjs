import {createFixtureHtml} from './fixture-html.mjs';
import {browserUrlMatches, originMatches} from './validate.mjs';
import {createHash, createHmac, createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';
import {inflateSync, inflateRawSync} from 'node:zlib';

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
function aes(input, encrypt) {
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
  return outputEncoding === 'utf8' ? cryptoUtf8(out) : out.toString(outputEncoding);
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
function inflate(text, krc = false) {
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
  return cryptoUtf8(output);
}
const cryptoMethods = {
  md5: text => createHash('md5').update(cryptoText(text)).digest('hex'),
  sha1: text => createHash('sha1').update(cryptoText(text)).digest('hex'),
  sha256: (text, encoding = 'hex') => createHash('sha256').update(cryptoText(text)).digest(digestEncoding(encoding)),
  hmacSha256: (key, text, encoding = 'hex') => createHmac('sha256', cryptoText(key)).update(cryptoText(text)).digest(digestEncoding(encoding)),
  base64Encode: text => Buffer.from(cryptoText(text)).toString('base64'),
  base64Decode: text => cryptoUtf8(cryptoBytes(text, 'base64')),
  aesEncrypt: input => aes(input, true),
  aesDecrypt: input => aes(input, false),
  rsaModPow: modPow,
  zlibInflate: inflate,
  krcDecode: text => inflate(text, true),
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

/**
 * Offline host for trusted developer tests. Supply a fixture function returning
 * {status, headers, body: string | Uint8Array}; it never defaults to fetch.
 * Pass the manifest to check request and manual verification URLs against its origins.
 */
export function createTestHost({request, manifest} = {}) {
  const allowed = (url, matches = originMatches) => typeof url === 'string' && URL.canParse(url) &&
    matches(manifest?.permissions.network.origins ?? [new URL(url).origin], url);
  return {
    error(code, message, extra) {
      if (extra?.verifyUrl !== undefined && !allowed(extra.verifyUrl, browserUrlMatches)) {
        return error('PERMISSION_DENIED', 'verifyUrl 必须是已授权的 HTTPS 页面');
      }
      return error(code, message, extra);
    },
    random(size) {
      if (!Number.isInteger(size) || size < 0 || size > 65536) throw error('BAD_INPUT', '随机字节数无效');
      return Uint8Array.from(randomBytes(size)).buffer;
    },
    html: createFixtureHtml(error, allowed),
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
    async request(input) {
      if (!allowed(input.url)) throw error('PERMISSION_DENIED', '域名未获授权');
      if (!['GET', 'POST'].includes(input.method ?? 'GET')) throw error('PERMISSION_DENIED', '仅支持 GET 或 POST');
      for (const [key, value] of Object.entries(input.headers ?? {})) {
        if (typeof value !== 'string' || /[\r\n]/.test(value)) throw error('PERMISSION_DENIED', '无效的请求头');
        if (['referer', 'origin'].includes(key.toLowerCase()) && !allowed(value)) throw error('PERMISSION_DENIED', '请求头中的域名未获授权');
      }
      if (input.charset !== undefined) checkCharset(input.charset);
      if (!request) throw new Error('No offline request fixture for ' + input.url);
      const response = await request(input);
      const headers = Object.fromEntries(Object.entries(response.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
        .filter(([k]) => ['content-type', 'retry-after', 'etag', 'last-modified'].includes(k)));
      let body = response.body;
      if (body instanceof Uint8Array) {
        const encoding = input.charset ?? /charset\s*=\s*["']?([\w-]+)/i.exec(headers['content-type'])?.[1] ?? 'utf-8';
        body = encoding === 'latin1' ? Buffer.from(body).toString('latin1') : new TextDecoder(encoding).decode(body);
      }
      return {status: response.status, headers, body};
    },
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
  return {
    request, error,
    random: native.random?.bind(native),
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
      hmacSha256: (key, text, encoding) => crypt('hmacSha256', {key, text, encoding}),
      base64Encode: text => crypt('base64Encode', {text}),
      base64Decode: text => crypt('base64Decode', {text}),
      aesEncrypt: input => crypt('aesEncrypt', input),
      aesDecrypt: input => crypt('aesDecrypt', input),
      rsaModPow: input => crypt('rsaModPow', input),
      zlibInflate: text => crypt('zlibInflate', {text}),
      krcDecode: text => crypt('krcDecode', {text}),
    },
  };
}
