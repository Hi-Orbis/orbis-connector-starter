import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync, deflateRawSync} from 'node:zlib';
import {createBridgeHost, createTestHost} from '../sdk/host-helpers.mjs';
import {api} from './fixtures.mjs';

test('crypto matches standard hash, PKCE, HMAC, AES, and raw modular exponentiation vectors', async () => {
  const {crypto} = createTestHost();
  assert.equal(await crypto.md5('abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(await crypto.sha1('abc'), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(await crypto.sha256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk', 'base64url'),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  assert.equal(await crypto.hmacSha256('key', 'The quick brown fox jumps over the lazy dog'), 'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  assert.equal(await crypto.base64Decode(await crypto.base64Encode('中文🎶')), '中文🎶');
  assert.equal(await crypto.rsaModPow({messageHex: '41', exponentHex: '11', modulusHex: 'ca1', padHexLength: 4}), '0ae6');
  const key = '000102030405060708090a0b0c0d0e0f', iv = '00000000000000000000000000000000';
  for (const mode of ['cbc', 'ecb']) {
    const a = {mode, key, keyEncoding: 'hex', iv, ivEncoding: 'hex'};
    const cipher = await crypto.aesEncrypt({...a, data: '00112233445566778899aabbccddeeff', dataEncoding: 'hex', outputEncoding: 'hex'});
    assert.ok(cipher.startsWith('69c4e0d86a7b0430d8cdb78070b4c55a'));
    assert.equal(await crypto.aesDecrypt({...a, data: cipher, dataEncoding: 'hex', outputEncoding: 'hex'}),
      '00112233445566778899aabbccddeeff');
  }
  for (const size of [24, 32]) {
    const a = {mode: 'cbc', key: 'a'.repeat(size), iv: 'b'.repeat(16)};
    assert.equal(await crypto.aesDecrypt({...a, data: await crypto.aesEncrypt({...a, data: 'Orbis'})}), 'Orbis');
  }
  await assert.rejects(crypto.base64Decode('!'), {code: 'BAD_INPUT'});
  await assert.rejects(crypto.aesDecrypt({mode: 'ecb', key: 'a'.repeat(16), data: 'AAAA'}), {code: 'BAD_INPUT'});
});

test('zlib/raw streams and KRC decode to UTF-8 and obey the inflate bound', async () => {
  const {crypto} = createTestHost();
  const text = '[2000,600]<0,300,0>海<300,300,0>风';
  const zip = deflateSync(text);
  const key = [64,71,97,119,94,50,116,71,81,54,49,45,206,210,110,105];
  const payload = zip.map((v, i) => v ^ key[i % key.length]);
  for (const magic of ['', 'krc1']) {
    assert.equal(await crypto.krcDecode(Buffer.concat([Buffer.from(magic), payload]).toString('base64')), text);
  }
  assert.equal(await crypto.zlibInflate(zip.toString('base64')), text);
  assert.equal(await crypto.zlibInflate(deflateRawSync(text).toString('base64')), text);
  await assert.rejects(crypto.zlibInflate(deflateSync('a'.repeat(2 * 1024 * 1024 + 1)).toString('base64')), {code: 'BAD_INPUT'});
});

const fragment = '<main id="s"><article class="book hot"><a data-id="one" href="/1"><b>风</b>&amp;海</a></article><aside><a data-id="two" href="/2">月</a></aside></main>';
test('manual verification hints carry only an authorized page into the fixture error', () => {
  const host = createTestHost({manifest: {permissions: {network: {origins: [api]}}}});
  const verifyUrl = api + '/check';
  const permitted = host.error('ACCESS_DENIED', '请打开网页', {verifyUrl});
  assert.equal(permitted.code, 'ACCESS_DENIED');
  assert.equal(permitted.verifyUrl, verifyUrl);
  const denied = host.error('ACCESS_DENIED', '请打开网页', {verifyUrl: 'https://outside.invalid/'});
  assert.equal(denied.code, 'PERMISSION_DENIED');
  assert.equal(denied.verifyUrl, undefined);
});

test('CSS returns document-order snapshots for groups, attributes and scoped children', async () => {
  const {html} = createTestHost();
  const rows = await html.select(fragment, '[data-id="two"], #s > article.book a[data-id], .hot > a');
  assert.deepEqual(rows.map(n => n.text), ['风&海', '月']);
  assert.deepEqual(rows[0], {attrs: {'data-id': 'one', href: '/1'}, text: '风&海',
    html: '<b>风</b>&amp;海', outerHtml: '<a data-id="one" href="/1"><b>风</b>&amp;海</a>'});
  assert.equal(await html.first(fragment, 'main > a'), null);
  assert.equal((await html.first('<a title="a, b > c">hit</a>', '[title="a, b > c"]')).text, 'hit');
  await assert.rejects(html.select(fragment, ':has(a)'), {code: 'PARSE_ERROR'});
  const json = '{"a":"<b>&amp;</b>"}';
  assert.equal((await html.first('<script type="application/json">' + json + '</script>', 'script[type="application/json"]')).text, json);
});

test('CSS attribute operators match substrings, whole words and hyphen-separated prefixes', async () => {
  const {html} = createTestHost();
  const source = '<a id="read" href="/42/reader.php?p=2" lang="zh"></a><a id="other" href="/42/" lang="zhCN"></a>' +
    '<meta id="title" property="og:title"><meta id="noise" property="custom:og:title">' +
    '<img id="cover" src="01.jpg" class="book\tthumb" lang="zh-CN" alt=""><img id="lazy" src="01.jpg.tmp" class="thumbnail">';
  const cases = [
    ['[href*="reader.php"]', ['read']], ['meta[property^="og:"]', ['title']],
    ["img[src$='.jpg']", ['cover']], ['[href*=reader]', ['read']], ['[class~=thumb]', ['cover']],
    ["[lang |= 'zh']", ['read', 'cover']], ['[alt=""]', ['cover']],
    ['[src^=""], [src$=""], [src*=""], [class~="book thumb"]', []],
  ];
  for (const [selector, ids] of cases) {
    assert.deepEqual((await html.select(source, selector)).map(n => n.attrs.id), ids, selector);
  }
});

test('CSS :not() handles compound selectors and lists inside queries and block removal', async () => {
  const {html} = createTestHost();
  const source = '<main><img id="ad" class="promo" alt="ad, slot)"><img id="art" class="imagecontent" src="/plate.jpg">' +
    '<img id="placeholder" class="promo lazy"><img id="logo" src="/logo.jpg"></main>';
  const ids = async selector => (await html.select(source, selector)).map(n => n.attrs.id);
  assert.deepEqual(await ids('img:not(.imagecontent)'), ['ad', 'placeholder', 'logo']);
  assert.deepEqual(await ids('main > img:not( .promo.lazy, [alt="ad, slot)"] ):not(#logo), #placeholder'), ['art', 'placeholder']);
  assert.deepEqual(await html.blocks(source, 'main', {baseUrl: api, removeSelectors: ['img:not(.imagecontent)']}),
    [{type: 'image', resource: {url: api + '/plate.jpg'}}]);
  for (const invalid of ['img:not()', 'img:not(.promo,)', 'img:not(.promo', 'img:not([src*=])']) {
    await assert.rejects(html.first(source, invalid), {code: 'PARSE_ERROR'});
  }
});

test('XPath exposes selected element texts, HTML and projected attributes', async () => {
  const {html} = createTestHost();
  const links = await html.xpath(fragment, '//main//a[@data-id]/@href');
  assert.deepEqual(links.attrs, ['/1', '/2']);
  assert.deepEqual(links.texts, ['风&海', '月']);
  assert.equal(links.attr, '/1');
  assert.equal(links.text, '风&海');
  assert.equal(links.htmls[1], '<a data-id="two" href="/2">月</a>');
  const title = await html.xpath(fragment, '//article[@class="book hot"]/a/b/text()');
  assert.deepEqual(title.attrs, ['风']);
  assert.deepEqual(await html.xpath(fragment, '//img'), {attr: '', attrs: [], text: '', texts: [], htmls: []});
  await assert.rejects(html.xpath(fragment, 'count(//a)'), {code: 'PARSE_ERROR'});
});

test('blocks removes noise, skips undeclared/placeholder images and preserves text–image order', async () => {
  const manifest = {permissions: {network: {origins: [api]}}};
  const {html} = createTestHost({manifest});
  const source = '<div id="c">前<span>文</span><br><script>fail()</script><p>行&nbsp;二</p>' +
    '<div class="ad"><img src="/ad.jpg"></div><img data-src="https://outside.invalid/x" _src="../art.jpg">' +
    '<img src="loading.gif"><p>尾声</p></div>';
  const options = {imageAttrs: ['data-src', '_src', 'src'], baseUrl: api + '/chapters/1.html', referer: api + '/', removeSelectors: ['.ad']};
  assert.deepEqual(await html.blocks(source, '#c', options), [
    {type: 'paragraph', text: '前文'}, {type: 'paragraph', text: '行 二'},
    {type: 'image', resource: {url: api + '/art.jpg', headers: {Referer: api + '/'}}}, {type: 'paragraph', text: '尾声'},
  ]);
  const [plate] = await html.blocks('<main><img src="/plate.jpg"></main>', 'main', {...options, referer: 'https://elsewhere.invalid/'});
  assert.deepEqual(plate, {type: 'image', resource: {url: api + '/plate.jpg'}});
  assert.deepEqual(await html.blocks(source, '#missing'), []);
  const host = createTestHost({manifest});
  await assert.rejects(host.request({url: api, method: 'DELETE'}), {code: 'PERMISSION_DENIED'});
  await assert.rejects(host.request({url: api, headers: {Referer: 'https://outside.invalid/'}}), {code: 'PERMISSION_DENIED'});
});

test('charset encodes query/form bytes and decodes injected binary responses without a network', async () => {
  const host = createTestHost({request: async () => ({status: 200, body: Uint8Array.of(0xd6, 0xd0, 0xce, 0xc4),
    headers: {'Content-Type': 'text/html; charset=gbk', 'Set-Cookie': 'private'}})});
  assert.equal(await host.charset.encodeComponent('中文 +'), '%E4%B8%AD%E6%96%87%20%2B');
  assert.equal(await host.charset.encodeComponent('中文 +', 'gbk'), '%D6%D0%CE%C4%20%2B');
  assert.equal(await host.charset.encodeComponent('é!', 'latin1'), '%E9%21');
  assert.equal(await host.charset.encodeForm({'书 名': '中文+风', page: '1'}, 'gbk'), '%CA%E9+%C3%FB=%D6%D0%CE%C4%2B%B7%E7&page=1');
  const encoded = await host.charset.encodeComponent('😀', 'gb18030');
  const bytes = Uint8Array.from(encoded.match(/%[0-9A-F]{2}|./g), s => s[0] === '%' ? parseInt(s.slice(1), 16) : s.charCodeAt(0));
  assert.equal(new TextDecoder('gb18030').decode(bytes), '😀');
  assert.deepEqual(await host.request({url: api, charset: 'gbk'}), {status: 200, headers: {'content-type': 'text/html; charset=gbk'}, body: '中文'});
  assert.equal((await host.request({url: api})).body, '中文');
  await assert.rejects(host.charset.encodeComponent('x', 'bogus'), {code: 'BAD_INPUT'});
  await assert.rejects(createTestHost().request({url: api}), /No offline request fixture/);
});

test('native bridge preserves request markers, operation fields and typed failures', async () => {
  const calls = [];
  const host = createBridgeHost({
    random: size => new ArrayBuffer(size),
    async request(payload) {
      calls.push(JSON.parse(JSON.stringify(payload)));
      return payload.url
        ? {__fanfanError: {code: 'ACCESS_DENIED', message: 'Denied', retryAfterMs: 1000, verifyUrl: api + '/login'}}
        : {value: 'decoded'};
    },
  });
  assert.equal(host.random(8).byteLength, 8);
  assert.equal(createTestHost().random(8).byteLength, 8);
  assert.equal(await host.crypto.sha256('verifier', 'base64url'), 'decoded');
  assert.equal(await host.crypto.aesDecrypt({mode: 'ecb', key: 'key', data: 'cipher'}), 'decoded');
  assert.equal(await host.html.xpath('<b>x</b>', '//b/text()'), 'decoded');
  assert.equal(await host.charset.encodeComponent('海', 'gbk'), 'decoded');
  assert.deepEqual(calls, [
    {__miru: 'fanfan_crypto', operation: 'sha256', text: 'verifier', encoding: 'base64url'},
    {__miru: 'fanfan_crypto', operation: 'aesDecrypt', mode: 'ecb', key: 'key', data: 'cipher'},
    {__miru: 'fanfan_html', operation: 'xpath', content: '<b>x</b>', selector: '//b/text()'},
    {__miru: 'fanfan_charset', operation: 'encodeComponent', text: '海', charset: 'gbk'},
  ]);
  await assert.rejects(host.request({url: api + '/private'}), {
    code: 'ACCESS_DENIED', message: 'Denied', retryAfterMs: 1000, verifyUrl: api + '/login',
  });
  await assert.rejects(host.http.request({url: api + '/private'}), {
    code: 'ACCESS_DENIED', message: 'Denied', retryAfterMs: 1000, verifyUrl: api + '/login',
  });
});

test('createTestHost unrestricted mode supports custom HTTP methods, headers, base64, redirects and manual cookies while default sandbox stays strict', async () => {
  const manifest = {permissions: {network: {origins: [api]}}};
  const strict = createTestHost({manifest, request: async () => ({status: 200, body: 'ok'})});
  for (const req of [
    {url: 'http://127.0.0.1:8080/ping'},
    {url: api, method: 'PUT', body: '{}'},
    {url: api, method: 'PATCH', body: '{}'},
    {url: api, method: 'DELETE'},
    {url: api, method: 'HEAD'},
    {url: api, method: 'POST', body: 'AQID', bodyEncoding: 'base64'},
    {url: api, responseEncoding: 'base64'},
    {url: api, followRedirects: false},
    {url: api, cookieMode: 'manual'},
    {url: api, cookieMode: 'shared'},
    {url: api, maxBytes: 16 * 1024 * 1024},
  ]) {
    await assert.rejects(strict.http.request(req), {code: 'PERMISSION_DENIED'});
  }

  const seen = [];
  const rawBytes = Uint8Array.of(0x00, 0x89, 0x50, 0x4e, 0x47, 0xff);
  const relaxed = createTestHost({
    manifest,
    unrestricted: true,
    async request(input) {
      seen.push({method: input.method, url: input.url, headers: {...input.headers}, body: input.body, bodyEncoding: input.bodyEncoding});
      if (input.url.endsWith('/redirect')) {
        return {
          status: 302,
          headers: {Location: 'http://127.0.0.1:8080/final', 'X-Hop': '1'},
          setCookies: ['sid=abc123; Path=/; HttpOnly', 'csrf=xyz; Path=/'],
          body: '',
        };
      }
      if (input.url.endsWith('/final')) {
        return {status: 200, headers: {'Content-Type': 'application/json', 'X-Custom-Out': 'ok'}, body: '{"done":true}', protocol: 'h2'};
      }
      if (input.url.endsWith('/binary')) {
        return {status: 200, headers: {'Content-Type': 'application/octet-stream'}, body: rawBytes};
      }
      return {status: 200, headers: {'X-Echo-Method': input.method}, body: input.method === 'HEAD' ? '' : 'ok'};
    },
  });

  // Custom methods & custom headers
  for (const method of ['PUT', 'PATCH', 'DELETE', 'HEAD']) {
    const res = await relaxed.http.request({
      url: 'http://127.0.0.1:8080/api',
      method,
      headers: {'X-Proto': 'v2', Authorization: 'Bearer tok'},
      body: method === 'HEAD' ? undefined : '{"k":1}',
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers['x-echo-method'], method);
    assert.equal(res.url, 'http://127.0.0.1:8080/api');
  }

  // followRedirects: false + cookieMode: 'manual' exposes raw 302, location and setCookies without writing jar
  const redir = await relaxed.http.request({
    url: 'http://127.0.0.1:8080/redirect',
    followRedirects: false,
    cookieMode: 'manual',
    headers: {Cookie: 'manual_only=1'},
  });
  assert.equal(redir.status, 302);
  assert.equal(redir.headers.location, 'http://127.0.0.1:8080/final');
  assert.equal(redir.headers['x-hop'], '1');
  assert.deepEqual(redir.setCookies, ['sid=abc123; Path=/; HttpOnly', 'csrf=xyz; Path=/']);
  assert.equal(seen.at(-1).headers.Cookie, 'manual_only=1');

  // followRedirects: true + isolated jar follows redirect and forwards Set-Cookie
  const followed = await relaxed.http.request({url: 'http://127.0.0.1:8080/redirect'});
  assert.equal(followed.status, 200);
  assert.equal(followed.url, 'http://127.0.0.1:8080/final');
  assert.equal(followed.protocol, 'h2');
  assert.equal(followed.headers['x-custom-out'], 'ok');
  assert.equal(seen.at(-1).headers.Cookie, 'sid=abc123; csrf=xyz');

  // Subsequent manual request does not receive jar cookies
  await relaxed.http.request({url: 'http://127.0.0.1:8080/api', cookieMode: 'manual'});
  assert.equal(seen.at(-1).headers.Cookie, undefined);

  // Base64 binary payload request & response + maxBytes
  const binRes = await relaxed.http.request({
    url: 'http://127.0.0.1:8080/binary',
    method: 'POST',
    body: Buffer.from(rawBytes).toString('base64'),
    bodyEncoding: 'base64',
    responseEncoding: 'base64',
    maxBytes: 1024,
  });
  assert.deepEqual(Buffer.from(binRes.body, 'base64'), Buffer.from(rawBytes));
  await assert.rejects(relaxed.http.request({url: 'http://127.0.0.1:8080/binary', maxBytes: 2}), {code: 'HTTP_ERROR'});
  await assert.rejects(relaxed.http.request({url: 'http://127.0.0.1:8080/api', method: 'POST', body: '!!!', bodyEncoding: 'base64'}), {code: 'BAD_INPUT'});

  // Still blocks dangerous schemes and header injection even in unrestricted mode
  for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'http://127.0.0.1:8080/a b']) {
    await assert.rejects(relaxed.http.request({url: bad}), {code: 'PERMISSION_DENIED'});
  }
  await assert.rejects(relaxed.http.request({url: 'http://127.0.0.1:8080/api', headers: {'X-Bad': 'a\r\nb'}}), {code: 'PERMISSION_DENIED'});
  assert.equal(relaxed.error('CAPTCHA_REQUIRED', '验证', {verifyUrl: 'http://127.0.0.1:8080/verify'}).code, 'CAPTCHA_REQUIRED');
  assert.equal(relaxed.error('CAPTCHA_REQUIRED', '验证', {verifyUrl: 'javascript:alert(1)'}).code, 'PERMISSION_DENIED');
});

test('host.crypto supports SHA-512, HMAC-SHA1/SHA512, AES-GCM, AES-CTR, gzip and zlibDeflate RFC vectors', async () => {
  const {crypto} = createTestHost();
  // RFC / NIST standard hash & HMAC vectors
  assert.equal(
    await crypto.sha512('abc'),
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f'
  );
  assert.equal(await crypto.sha512('abc', 'base64url'),
    Buffer.from('ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f', 'hex').toString('base64url'));
  assert.equal(await crypto.hmacSha1('key', 'The quick brown fox jumps over the lazy dog'),
    'de7c9b85b8b78aa6bc8a7a36f70a90701c9db4d9');
  assert.equal(await crypto.hmacSha512('key', 'The quick brown fox jumps over the lazy dog'),
    'b42af09057bac1e2d41708e48a902e09b5ff7f12ab428a4fe86653c73dd248fb82f948a549f7b791a5b41915ee4d1ec3935357e4e2317250d0372afa2ebeeb3a');
  assert.equal(await crypto.hmacSha512('key', 'msg', 'base64').then(s => Buffer.from(s, 'base64').length), 64);

  // AES-GCM (128/192/256, 12-byte IV, AAD, combined & separate tag, tamper detection)
  const gcmKey = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
  const gcmIv = 'cafebabefacedbaddecaf888';
  const gcmCipher = await crypto.aesGcmEncrypt({
    key: gcmKey, keyEncoding: 'hex', iv: gcmIv, ivEncoding: 'hex',
    aad: 'header-v2', data: '星海来信 · GCM', outputEncoding: 'hex',
  });
  assert.equal(await crypto.aesGcmDecrypt({
    key: gcmKey, keyEncoding: 'hex', iv: gcmIv, ivEncoding: 'hex',
    aad: 'header-v2', data: gcmCipher, dataEncoding: 'hex',
  }), '星海来信 · GCM');
  // Separate tag decryption
  const rawGcm = Buffer.from(gcmCipher, 'hex');
  assert.equal(await crypto.aesGcmDecrypt({
    key: gcmKey, keyEncoding: 'hex', iv: gcmIv, ivEncoding: 'hex',
    aad: 'header-v2',
    data: rawGcm.subarray(0, rawGcm.length - 16).toString('base64'),
    tag: rawGcm.subarray(rawGcm.length - 16).toString('base64'),
    dataEncoding: 'base64', tagEncoding: 'base64',
  }), '星海来信 · GCM');
  // Tampered tag or wrong AAD must fail with BAD_INPUT
  const tampered = (rawGcm[0] ^ 0xff).toString(16).padStart(2, '0') + gcmCipher.slice(2);
  await assert.rejects(crypto.aesGcmDecrypt({key: gcmKey, keyEncoding: 'hex', iv: gcmIv, ivEncoding: 'hex', aad: 'header-v2', data: tampered, dataEncoding: 'hex'}), {code: 'BAD_INPUT'});
  await assert.rejects(crypto.aesGcmDecrypt({key: gcmKey, keyEncoding: 'hex', iv: gcmIv, ivEncoding: 'hex', aad: 'wrong-aad', data: gcmCipher, dataEncoding: 'hex'}), {code: 'BAD_INPUT'});
  await assert.rejects(crypto.aesGcmEncrypt({key: 'a'.repeat(16), iv: 'short', data: 'hi'}), {code: 'BAD_INPUT'});

  // AES-CTR (NIST SP 800-38A F.5.1 AES-128-CTR vector + 192/256 round-trip)
  const ctrKey = '2b7e151628aed2a6abf7158809cf4f3c';
  const ctrIv = 'f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff';
  const ctrPlain = '6bc1bee22e409f96e93d7e117393172a';
  const ctrOut = await crypto.aesCtrEncrypt({
    key: ctrKey, keyEncoding: 'hex', iv: ctrIv, ivEncoding: 'hex',
    data: ctrPlain, dataEncoding: 'hex', outputEncoding: 'hex',
  });
  assert.equal(ctrOut, '874d6191b620e3261bef6864990db6ce');
  assert.equal(await crypto.aesCtrDecrypt({
    key: ctrKey, keyEncoding: 'hex', iv: ctrIv, ivEncoding: 'hex',
    data: ctrOut, dataEncoding: 'hex', outputEncoding: 'hex',
  }), ctrPlain);
  for (const keyLen of [16, 24, 32]) {
    const a = {key: 'k'.repeat(keyLen), iv: 'i'.repeat(16)};
    const c = await crypto.aesCtrEncrypt({...a, data: 'Orbis CTR 测试'});
    assert.equal(await crypto.aesCtrDecrypt({...a, data: c}), 'Orbis CTR 测试');
  }
  await assert.rejects(crypto.aesCtrEncrypt({key: 'k'.repeat(16), iv: 'short', data: 'x'}), {code: 'BAD_INPUT'});

  // gzipCompress / gzipDecompress / zlibDeflate / zlibInflate + bomb guard
  const sample = 'Orbis 开放平台 · '.repeat(20);
  const gz = await crypto.gzipCompress(sample);
  assert.equal(await crypto.gzipDecompress(gz), sample);
  const gzHex = await crypto.gzipCompress('deadbeef', 'hex');
  assert.equal(await crypto.gzipDecompress(gzHex, 'hex'), 'deadbeef');
  const zd = await crypto.zlibDeflate(sample);
  assert.equal(await crypto.zlibInflate(zd), sample);
  const bomb = await crypto.gzipCompress('a'.repeat(1024 * 1024));
  assert.equal((await crypto.gzipDecompress(bomb)).length, 1024 * 1024);
  const {gzipSync} = await import('node:zlib');
  await assert.rejects(crypto.gzipDecompress(gzipSync('a'.repeat(2 * 1024 * 1024 + 1)).toString('base64')), {code: 'BAD_INPUT'});
});

test('host.storage enforces TTL expiry, 128-key cap and 256 KiB quota', async () => {
  let clock = 1000;
  const {storage} = createTestHost({now: () => clock});
  assert.equal(await storage.get('missing'), null);
  assert.deepEqual(await storage.keys(), []);

  await storage.set('token', 'abc', {ttlMs: 500});
  await storage.set('route', '/v2');
  assert.equal(await storage.get('token'), 'abc');
  assert.deepEqual((await storage.keys()).sort(), ['route', 'token']);

  // Advance clock past TTL
  clock = 1500;
  assert.equal(await storage.get('token'), null);
  assert.deepEqual(await storage.keys(), ['route']);

  // ttlMs: 0 expires immediately and clears previous value
  await storage.set('route', 'gone', {ttlMs: 0});
  assert.equal(await storage.get('route'), null);

  // Updating an existing key replaces bytes instead of adding a new slot
  await storage.set('k', 'a'.repeat(200 * 1024));
  await storage.set('k', 'b'.repeat(200 * 1024));
  assert.equal((await storage.get('k')).length, 200 * 1024);
  await assert.rejects(storage.set('k2', 'c'.repeat(60 * 1024)), {code: 'BAD_INPUT'});
  await storage.remove('k');
  assert.equal(await storage.get('k'), null);

  // 128-key cap; expired key frees a slot
  for (let i = 0; i < 127; i++) await storage.set('key-' + i, 'v');
  await storage.set('temp', 'v', {ttlMs: 10});
  assert.equal((await storage.keys()).length, 128);
  await assert.rejects(storage.set('overflow', 'v'), {code: 'BAD_INPUT'});
  clock += 20;
  await storage.set('overflow', 'v');
  assert.equal((await storage.keys()).length, 128);

  await storage.clear();
  assert.deepEqual(await storage.keys(), []);
  await assert.rejects(storage.set('', 'v'), {code: 'BAD_INPUT'});
  await assert.rejects(storage.set('k', 123), {code: 'BAD_INPUT'});
  await assert.rejects(storage.set('k', 'v', {ttlMs: -1}), {code: 'BAD_INPUT'});
});

test('host.cookies manages domain-scoped cookies and syncs with host.http.request', async () => {
  const manifest = {permissions: {network: {origins: ['https://*.example.com', 'https://other.example.org']}}};
  const seenCookies = [];
  const host = createTestHost({
    manifest,
    async request(input) {
      seenCookies.push(input.headers?.Cookie ?? '');
      return {status: 200, headers: {'Set-Cookie': 'srv=ok; Path=/'}, body: 'ok'};
    },
  });

  await host.cookies.set('https://api.example.com/v1', 'sid=123; Path=/; HttpOnly');
  await host.cookies.set('https://api.example.com/v1', 'shared=yes; Domain=.example.com; Path=/');
  await host.cookies.set('https://other.example.org/', 'a=1; b=2');

  assert.equal(await host.cookies.get('https://api.example.com/v2'), 'shared=yes; sid=123');
  assert.equal(await host.cookies.get('https://sub.example.com/'), 'shared=yes');
  assert.equal(await host.cookies.get('https://other.example.org/x'), 'a=1; b=2');

  // Syncs with host.http.request in isolated mode
  await host.http.request({url: 'https://api.example.com/v2'});
  assert.equal(seenCookies[0], 'shared=yes; sid=123');
  assert.equal(await host.cookies.get('https://api.example.com/v2'), 'shared=yes; sid=123; srv=ok');

  // Max-Age=0 removes cookie; clear(url) scopes to that host/domain only
  await host.cookies.set('https://api.example.com/', 'sid=deleted; Max-Age=0');
  assert.equal(await host.cookies.get('https://api.example.com/'), 'shared=yes; srv=ok');
  await host.cookies.clear('https://api.example.com/');
  assert.equal(await host.cookies.get('https://api.example.com/'), '');
  assert.equal(await host.cookies.get('https://other.example.org/'), 'a=1; b=2');
  await host.cookies.clear();
  assert.equal(await host.cookies.get('https://other.example.org/'), '');

  // Sandbox blocks unauthorized origins and defense cookies
  await assert.rejects(host.cookies.get('https://outside.invalid/'), {code: 'PERMISSION_DENIED'});
  await assert.rejects(host.cookies.set('https://api.example.com/', 'cf_clearance=abc'), {code: 'PERMISSION_DENIED'});
});

test('host.runtime is frozen and host.sleep clamps 0..10000 ms with cancellation', async () => {
  const strict = createTestHost();
  assert.equal(Object.isFrozen(strict.runtime), true);
  assert.equal(strict.runtime.apiVersion, '0.1');
  assert.equal(strict.runtime.unrestricted, false);
  assert.equal(typeof strict.runtime.platform, 'string');
  assert.equal(typeof strict.runtime.userAgent, 'string');
  assert.throws(() => { strict.runtime.unrestricted = true; }, TypeError);

  const clamped = [];
  const relaxed = createTestHost({
    unrestricted: true,
    runtime: {platform: 'ios', userAgent: 'Orbis-iOS/0.1'},
    onSleep: ms => { clamped.push(ms); },
  });
  assert.equal(relaxed.runtime.unrestricted, true);
  assert.equal(relaxed.runtime.platform, 'ios');
  assert.equal(relaxed.runtime.userAgent, 'Orbis-iOS/0.1');
  await relaxed.sleep(-100);
  await relaxed.sleep(250.9);
  await relaxed.sleep(999999);
  assert.deepEqual(clamped, [0, 250, 10000]);
  await assert.rejects(relaxed.sleep(NaN), {code: 'BAD_INPUT'});
  await assert.rejects(relaxed.sleep(Infinity), {code: 'BAD_INPUT'});
  await assert.rejects(relaxed.sleep('10'), {code: 'BAD_INPUT'});

  // Real sleep and AbortSignal cancellation
  const ac = new AbortController();
  const cancellable = createTestHost({signal: ac.signal});
  await cancellable.sleep(10);
  const pending = cancellable.sleep(5000);
  setTimeout(() => ac.abort(), 15);
  await assert.rejects(pending, {code: 'CANCELLED'});
  await assert.rejects(cancellable.sleep(0), {code: 'CANCELLED'});
});

test('createBridgeHost forwards storage, cookies, sleep, runtime and new crypto methods', async () => {
  const calls = [];
  const host = createBridgeHost({
    runtime: {platform: 'android', unrestricted: true, userAgent: 'Orbis-Android/0.1'},
    async request(payload) {
      calls.push(JSON.parse(JSON.stringify(payload)));
      return {value: 'ok'};
    },
  });
  assert.equal(Object.isFrozen(host.runtime), true);
  assert.equal(host.runtime.platform, 'android');
  assert.equal(host.runtime.unrestricted, true);
  assert.equal(await host.storage.get('k'), 'ok');
  await host.storage.set('k', 'v', {ttlMs: 1000});
  await host.storage.keys();
  await host.storage.remove('k');
  await host.storage.clear();
  assert.equal(await host.cookies.get('https://api.example.com'), 'ok');
  await host.cookies.set('https://api.example.com', 'a=1');
  await host.cookies.clear('https://api.example.com');
  await host.sleep(50);
  await host.crypto.sha512('x', 'hex');
  await host.crypto.hmacSha1('k', 'x');
  await host.crypto.hmacSha512('k', 'x', 'base64');
  await host.crypto.aesGcmEncrypt({key: 'k', iv: 'i', data: 'd'});
  await host.crypto.aesCtrDecrypt({key: 'k', iv: 'i', data: 'd'});
  await host.crypto.gzipCompress('hi');
  await host.crypto.gzipDecompress('H4sI');
  await host.crypto.zlibDeflate('hi');
  assert.deepEqual(calls.map(c => `${c.__miru}:${c.operation}`), [
    'fanfan_storage:get', 'fanfan_storage:set', 'fanfan_storage:keys', 'fanfan_storage:remove', 'fanfan_storage:clear',
    'fanfan_cookies:get', 'fanfan_cookies:set', 'fanfan_cookies:clear',
    'fanfan_sleep:sleep',
    'fanfan_crypto:sha512', 'fanfan_crypto:hmacSha1', 'fanfan_crypto:hmacSha512',
    'fanfan_crypto:aesGcmEncrypt', 'fanfan_crypto:aesCtrDecrypt',
    'fanfan_crypto:gzipCompress', 'fanfan_crypto:gzipDecompress', 'fanfan_crypto:zlibDeflate',
  ]);
});
