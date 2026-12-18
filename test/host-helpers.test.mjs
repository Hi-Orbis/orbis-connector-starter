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
