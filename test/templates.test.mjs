import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCommentSummary, validateManifest, validateMethods, validateProxyResponse, validateRatingResult, validateResource, validateResult} from '../sdk/validate.mjs';
import {kinds, loadFixture, query, ratingQuery, itemId, chapterId, secondChapterId, api, ratingApi, media, expiry, ebookRoutes, customProtocolStreamPlaintext} from './fixtures.mjs';

test('novel read accepts EPUB/TXT resources only with declared origins and safe optional basenames', async () => {
  const {manifest} = await loadFixture('novel');
  const read = fields => validateResult('read', {kind: 'ebook', format: 'epub', resource: {url: api + '/book'}, ...fields}, manifest);
  assert.equal(read({}).format, 'epub');
  assert.equal(read({format: 'txt', filename: '海岛.txt'}).filename, '海岛.txt');
  for (const format of ['pdf', 'mobi', 'azw3', 'EPUB', undefined]) assert.throws(() => read({format}), /ebook format/);
  assert.throws(() => read({resource: null}), /resource required/);
  assert.throws(() => read({resource: {url: 'https://unknown.example.com/file'}}), /undeclared resource/);
  assert.throws(() => read({resource: {url: api, headers: {Referer: 'https://unknown.example.com/'}}}), /undeclared referer/);
  for (const filename of ['../a', '/a', '..\\a', 'dir/a', '.', '..', 'a\x00b', 'a\nb', 'a\x7f', ' ', 'a'.repeat(256), null]) {
    assert.throws(() => read({filename}), /ebook filename/);
  }
});

test('whole-book starter uses the selected site for login, search, details and fresh edition links', async () => {
  const mirror = 'https://mirror.example.invalid', routes = ebookRoutes(mirror);
  const f = await loadFixture('novel-ebook', {routes});
  assert.equal((await f.invoke('settings')).items[0].role, 'baseUrl');
  const input = {baseUrl: mirror, itemId: '42', page: 1};
  assert.deepEqual(await f.invoke('loginUi', input), {webLoginUrl: mirror + '/login', captureWebCookies: true});
  assert.equal((await f.invoke('loginUi', {...input, settings: {baseUrl: api + '/'}})).webLoginUrl, api + '/login');
  assert.equal((await f.invoke('search', {...input, query})).items[0].id, '42');
  assert.deepEqual((await f.invoke('detail', input)).authors, ['林舟']);
  const page = await f.invoke('chapters', input);
  assert.deepEqual(page.items.map(item => item.id), ['art:epub', 'txt']);
  assert.equal(page.nextPage, null);
  assert.deepEqual((await f.invoke('chapters', {...input, page: 2})).items, []);
  const detail = mirror + '/book/42';
  routes.set(detail, routes.get(detail).replace('rev=2', 'rev=3'));
  assert.deepEqual(await f.invoke('read', {...input, chapterId: 'art:epub'}), {
    kind: 'ebook', format: 'epub', filename: '42.epub',
    resource: {url: mirror + '/files/42.EPUB?rev=3', headers: {Referer: detail}},
  });
  assert.equal((await f.invoke('read', {...input, chapterId: 'txt'})).filename, '42.txt');
  await assert.rejects(f.invoke('read', {...input, chapterId: 'pdf'}), {code: 'NOT_FOUND'});
  const locked = await loadFixture('novel-ebook', {response: {status: 401, body: ''}});
  await assert.rejects(locked.invoke('detail', input), {code: 'AUTH_REQUIRED'});
});

test('QR challenge and confirmation validate size, origins and status', async () => {
  const {manifest} = await loadFixture('video');
  const start = value => validateResult('qrLoginStart', value, manifest);
  const poll = value => validateResult('qrLoginPoll', value, manifest);
  start({qrText: 'challenge', expiresIn: 15, context: {step: 1}});
  for (const [seconds, expected] of [[5, 5], [0.25, 0.25], [0, 0], [-1, 0], [1200, 900]]) {
    assert.equal(start({qrText: 'challenge', expiresIn: seconds}).expiresIn, expected);
  }
  assert.throws(() => start({qrText: 'challenge', expiresIn: NaN}), /expiresIn/);
  start({imageBase64: 'data:image/png;base64,AQ=='});
  start({imageUrl: media + '/challenge.png', launchUrl: 'example-app://authorize'});
  for (const value of [{}, {qrText: 'x'.repeat(4097)}, {qrText: 'x', context: {x: '界'.repeat(5500)}},
    {imageUrl: 'https://outside.example.com/qr'}, {imageBase64: Buffer.alloc(512 * 1024 + 1).toString('base64')}]) {
    assert.throws(() => start(value));
  }
  for (const url of ['javascript:void(0)', 'data:text/plain,q', 'file:///tmp/q', 'https://example.com/ x']) {
    assert.throws(() => start({qrText: 'challenge', launchUrl: url}));
  }
  poll({status: 'confirmed', cookiesByOrigin: {[media]: {ticket: 'fixture'}}, user: {name: '读者'}});
  assert.throws(() => poll({status: 'unknown'}));
  assert.throws(() => poll({status: 'confirmed', cookiesByOrigin: {'https://outside.example.com': 'ticket=x'}}));
});

test('audio starter exposes discovery, account, word-timed lyrics and comments', async () => {
  const f = await loadFixture('audio');
  assert.equal((await f.invoke('latest', {page: 1})).items[0].id, itemId);
  assert.equal((await f.invoke('filters', {})).items.type.options.song, '单曲');
  assert.equal((await f.invoke('loginUi', {})).captureWebCookies, true);
  assert.equal((await f.invoke('profile', {})).nickname, '示例听众');
  assert.equal((await f.invoke('lyrics', {itemId, chapterId})).format, 'qrc');
  assert.equal((await f.invoke('comments', {itemId, chapterId})).items[0].content, '海风。');
});

test('audio contract validates catalogue-only matches, word timing and vault credentials', async () => {
  const {manifest} = await loadFixture('audio');
  const resolve = (data, input = manifest) => validateResult('resolve', {kind: 'audio', sources: [], ...data}, input);
  resolve({fallbackQuery: '海风 林舟'});
  resolve({previewOnly: true});
  assert.throws(() => resolve({previewOnly: false}), /sources required/);
  assert.throws(() => resolve({fallbackQuery: ' '}), /fallbackQuery/);
  const stream = {id: 'one', label: '原声', url: media + '/track.m4a', mimeType: 'audio/mp4', expiresAt: null,
    headers: {Authorization: 'Bearer fixture'}};
  resolve({sources: [stream]});
  assert.throws(() => resolve({sources: [stream]}, {...manifest, features: []}), /header/);
  assert.throws(() => validateResource(stream, manifest), /header/);
  for (const format of ['krc', 'qrc']) validateResult('lyrics', {format, text: 'word timing'}, manifest);
  validateResult('lyrics', {format: 'lrc', text: '', plainText: 'untimed'}, manifest);
  const ui = value => validateResult('loginUi', value, manifest);
  ui({webLoginUrl: api + '/login', webLoginDesktopUrl: api + '/pc', captureWebCookies: true, requireAnyCookie: true,
    cookieProbeUrls: [api + '/', media + '/'], requiredCookies: ['MUSIC_U', 'sp_dc'], webUserAgent: 'Example'});
  assert.throws(() => ui({captureWebCookies: 'yes'}), /boolean/);
  assert.throws(() => ui({requiredCookies: ['session=secret']}), /cookie name/);
  assert.throws(() => ui({cookieProbeUrls: ['https://outside.invalid/']}), /declared/);
  assert.throws(() => ui({webLoginDesktopUrl: 'https://outside.invalid/'}), /declared/);
});

for (const kind of kinds) {
  test(kind + ': manifest and Unicode search pagination', async () => {
    const f = await loadFixture(kind);
    assert.equal(f.manifest.mediaType, kind);
    const first = await f.invoke('search', {query, page: 1});
    assert.equal(first.items[0].id, itemId);
    assert.equal(first.items[0].title, '星海来信');
    assert.equal(first.nextPage, 2);
    assert.equal(new URL(f.calls[0].url).searchParams.get('q'), query);
    const second = await f.invoke('search', {query, page: first.nextPage});
    assert.equal(second.items[0].id, 'work/二');
    assert.equal(second.nextPage, null);
    const empty = await f.invoke('search', {query: 'empty', page: 1});
    assert.deepEqual(empty, {items: [], nextPage: null});
  });
  test(kind + ': detail preserves stable ID and metadata', async () => {
    const f = await loadFixture(kind);
    const detail = await f.invoke('detail', {itemId});
    assert.equal(detail.id, itemId);
    assert.deepEqual(detail.authors, ['示例作者']);
    assert.equal(detail.description, '本地夹具中的原创演示内容。');
    assert.equal(detail.cover.url, media + '/cover.jpg');
    assert.ok(detail.url.endsWith(encodeURIComponent(itemId)));
  });
  test(kind + ': chapter pagination and content order', async () => {
    const f = await loadFixture(kind);
    const first = await f.invoke('chapters', {itemId, page: 1});
    const second = await f.invoke('chapters', {itemId, page: first.nextPage});
    assert.equal(first.items[0].id, chapterId);
    assert.equal(second.items[0].id, secondChapterId);
    assert.equal(second.nextPage, null);
    const method = (kind === 'video' || kind === 'audio') ? 'resolve' : 'read';
    const content = await f.invoke(method, {itemId, chapterId});
    if (kind === 'novel') {
      assert.deepEqual(content.blocks, [
        {type: 'paragraph', text: '海风翻开了第一页。'},
        {type: 'image', resource: {url: media + '/illustration.jpg'}},
        {type: 'paragraph', text: '远处，灯塔亮了。'},
      ]);
    } else if (kind === 'manga') {
      assert.deepEqual(content.pages.map((p) => p.url), [media + '/page-1.jpg', media + '/page-2.jpg']);
      assert.equal(content.pages[0].headers.Referer, api + '/');
    } else if (kind === 'audio') {
      assert.deepEqual(content.sources.map((s) => s.mimeType), ['application/vnd.apple.mpegurl', 'audio/mp4']);
      assert.equal(content.sources[0].expiresAt, expiry);
      assert.equal(content.sources[1].expiresAt, null);
      assert.equal(content.sources[0].headers.Referer, api + '/');
    } else {
      assert.deepEqual(content.sources.map((s) => s.mimeType), ['application/vnd.apple.mpegurl', 'video/mp4']);
      assert.equal(content.sources[0].expiresAt, expiry);
      assert.equal(content.sources[1].expiresAt, null);
      assert.equal(content.sources[0].headers.Referer, api + '/');
      assert.equal(content.subtitles[0].language, 'zh-CN');
      assert.equal(content.subtitles[0].url, media + '/zh.vtt');
    }
    assert.equal((await f.invoke(method, {itemId, chapterId: secondChapterId})).kind, kind);
  });
  for (const [status, code] of [[401, 'AUTH_REQUIRED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [429, 'RATE_LIMITED'], [500, 'HTTP_ERROR']]) {
    test(kind + ': HTTP ' + status + ' is visible without retry or fallback', async () => {
      const f = await loadFixture(kind, {response: {status, headers: {'retry-after': '30'}, body: 'not content'}});
      await assert.rejects(f.plugin.search({query, page: 1}), (error) => {
        assert.equal(error.code, code);
        if (status === 429) assert.equal(error.retryAfterMs, 30000);
        return true;
      });
      assert.equal(f.calls.length, 1);
    });
  }
  for (const code of ['CANCELLED', 'TIMEOUT']) {
    test(kind + ': host ' + code + ' propagates', async () => {
      const f = await loadFixture(kind, {errorCode: code});
      await assert.rejects(f.plugin.detail({itemId}), {code});
      assert.equal(f.calls.length, 1);
    });
  }
  test(kind + ': invalid JSON is not empty success', async () => {
    const f = await loadFixture(kind, {response: {status: 200, headers: {}, body: '<html>login</html>'}});
    await assert.rejects(f.plugin.detail({itemId}), {code: 'PARSE_ERROR'});
  });
  test(kind + ': long cooldown is preserved and HTTP-date is left to host', async () => {
    for (const [header, expected] of [['172800', 172800000], ['Wed, 21 Oct 2037 07:28:00 GMT', undefined]]) {
      const f = await loadFixture(kind, {response: {status: 429, headers: {'retry-after': header}, body: ''}});
      await assert.rejects(f.plugin.search({query, page: 1}), (error) => {
        assert.equal(error.code, 'RATE_LIMITED');
        assert.equal(error.retryAfterMs, expected);
        return true;
      });
      assert.equal(f.calls.length, 1);
    }
  });
  test(kind + ': invalid input fails before request', async () => {
    const f = await loadFixture(kind);
    await assert.rejects(f.plugin.search({query, page: 0}), {code: 'BAD_INPUT'});
    await assert.rejects(f.plugin.detail({itemId: ''}), {code: 'BAD_INPUT'});
    assert.equal(f.calls.length, 0);
  });
  test(kind + ': unlisted origins rejected by fixture host and result checks', async () => {
    const f = await loadFixture(kind);
    await assert.rejects(f.host.request({url: 'https://outside.example.invalid/x', method: 'GET'}), {code: 'PERMISSION_DENIED'});
    assert.throws(() => validateResource({url: 'https://outside.example.invalid/x'}, f.manifest), /undeclared/);
    assert.throws(() => validateResource({url: media + '/x', headers: {Cookie: 'private'}}, f.manifest), /header/);
    assert.equal(f.calls.length, 0);
  });
  test(kind + ': malformed upstream content fails validation', async () => {
    const data = kind === 'novel' ? {blocks: []} : kind === 'manga' ? {pages: []} : {streams: [], subtitles: []};
    const f = await loadFixture(kind, {response: {status: 200, headers: {}, body: JSON.stringify(data)}});
    await assert.rejects(f.invoke((kind === 'video' || kind === 'audio') ? 'resolve' : 'read', {itemId, chapterId}), /required/);
  });
}

test('validator rejects incompatible versions, paths, duplicate IDs and looping pagination', async () => {
  const f = await loadFixture('novel');
  assert.throws(() => validateManifest({...f.manifest, apiVersion: '99'}), /apiVersion/);
  assert.throws(() => validateManifest({...f.manifest, entry: '../../index.js'}), /entry/);
  assert.throws(() => validateManifest({...f.manifest, permissions: {network: {origins: ['http://example.invalid']}}}), /HTTPS/);
  const row = {id: 'chapter', title: 'Chapter'};
  assert.throws(() => validateResult('chapters', {items: [row, row], nextPage: null}, f.manifest, {page: 1}), /duplicate/);
  assert.throws(() => validateResult('chapters', {items: [row], nextPage: 1}, f.manifest, {page: 1}), /advance/);
  assert.throws(() => validateResult('read', {kind: 'novel', blocks: [{type: 'script', text: 'x'}]}, f.manifest), /unsupported/);
});

test('only standard names can opt in to optional controls', async () => {
  const {manifest} = await loadFixture('novel');
  const features = ['browse', 'filters', 'account', 'library', 'bookshelf', 'recommend', 'reviews',
    'chapterReviews', 'postReview', 'checkIn', 'lyrics', 'comments', 'danmaku', 'ratings'];
  validateManifest({...manifest, features});
  validateManifest({...manifest, features: []});
  for (const bad of ['review', '', 1]) assert.throws(() => validateManifest({...manifest, features: [bad]}), /feature/);
  await loadFixture('novel', {features: ['account']}); // built-in form needs no optional methods
  await assert.rejects(loadFixture('novel-html', {features: ['reviews']}), /Missing method: reviews/);
});

test('danmaku feature requires both catalogue search and comment loading', async () => {
  const fixture = await loadFixture('video');
  const manifest = validateManifest({...fixture.manifest, features: ['danmaku']});
  const plugin = {...fixture.plugin, searchDanmaku() {}, getDanmaku() {}};
  validateMethods(plugin, manifest);
  for (const name of ['searchDanmaku', 'getDanmaku']) {
    assert.throws(() => validateMethods({...plugin, [name]: undefined}, manifest), {message: 'Missing method: ' + name});
  }
});

test('danmaku result validation checks catalogue rows and comment objects', async () => {
  const {manifest} = await loadFixture('video');
  const search = animes => validateResult('searchDanmaku', {animes}, manifest);
  const comments = result => validateResult('getDanmaku', result, manifest);
  const episode = {episodeId: 'episode/13', episodeTitle: 'EP13', episodeNumber: 13};
  const anime = {animeId: 'series', animeTitle: '海岸', season: '2', episodes: [episode]};
  search([anime]);
  comments({comments: [{text: '潮声', timeMs: 0}, {text: '海风', p: '1,1,25,255'}]});
  comments({content: '<i/>', format: 'xml'});
  comments({url: media + '/comments.json'});
  assert.throws(() => search([null]), {name: 'Error', message: 'anime must be an object'});
  assert.throws(() => search([{...anime, episodes: [null]}]), {name: 'Error', message: 'episode must be an object'});
  assert.throws(() => comments({comments: [null]}), {name: 'Error', message: 'comment must be an object'});
  assert.throws(() => search([{...anime, episodes: [{...episode, episodeNumber: -1}]}]), /episodeNumber/);
  assert.throws(() => comments({comments: [{text: '潮声'}]}), /timeMs or p/);
});

test('review pages require identifiable text, valid optional metadata and advancing pagination', async () => {
  const {manifest} = await loadFixture('novel');
  const page = (items, nextPage) => validateResult('reviews', {items, nextPage}, manifest, {page: 2});
  const row = {id: 'r7', author: '读者', content: '前后呼应。'};
  page([row, {...row, id: 'r8', title: '', date: '今天', replyCount: 1, likeCount: 0, rating: 4.5}], 3);
  page([], null);
  for (const key of ['id', 'author', 'content']) assert.throws(() => page([{...row, [key]: ' '}], null), new RegExp(key));
  for (const [key, value] of [['replyCount', -1], ['likeCount', 1.5], ['rating', Infinity], ['date', 3], ['title', false]]) {
    assert.throws(() => page([{...row, [key]: value}], null), new RegExp(key));
  }
  assert.throws(() => page([{...row, content: '字'.repeat(65537)}], null), /content/);
  assert.throws(() => page([row, row], null), /duplicate/);
  for (const next of [undefined, 2, '3', -1]) assert.throws(() => page([row], next), /nextPage/);
});

test('login forms and web-only login share the declared HTTPS origins for pages and captcha images', async () => {
  const {manifest} = await loadFixture('novel');
  const ui = value => validateResult('loginUi', value, manifest);
  const field = {key: 'pass', label: '密码', type: 'password', secret: true};
  const captcha = {key: 'code', label: '验证码', type: 'captcha', imageUrl: api + '/checkcode.php'};
  ui({fields: [field, captcha]});
  ui({webLoginUrl: api + '/login', registerUrl: api + '/register', tips: '请用来源账号登录'});
  for (const key of ['webLoginUrl', 'registerUrl']) {
    for (const url of ['http://catalog.example.invalid', 'https://outside.invalid/', '/login', api + '/lo\ngin']) {
      assert.throws(() => ui({[key]: url}), new RegExp(key));
    }
  }
  assert.throws(() => ui({fields: [{...captcha, imageUrl: 'https://outside.invalid/image'}]}), /origin/);
  for (const fields of [{}, [field, field], [{...field, key: ''}], [{...field, type: 'script'}], [{...field, secret: 1}]]) {
    assert.throws(() => ui({fields}), /field|secret/);
  }
  assert.throws(() => ui({tips: 12}), /tips/);
  validateResult('login', {success: true}, manifest);
  validateResult('login', {success: false}, manifest);
  assert.throws(() => validateResult('login', {success: 'true'}, manifest), /success/);
  assert.throws(() => validateResult('login', {success: true, session: {cookie: 'a\nb'}}, manifest), /cookie/);
});

test('remote actions preserve a declined result and reject malformed acknowledgements', async () => {
  const {manifest} = await loadFixture('novel');
  for (const method of ['postReview', 'addToLibrary', 'removeFromLibrary', 'recommend', 'checkIn']) {
    const check = result => validateResult(method, result, manifest);
    check({}); check({ok: true});
    assert.equal(check({ok: false, message: '今日已签到'}).ok, false);
    assert.throws(() => check('ok'), /object/);
    assert.throws(() => check({ok: 'false'}), /ok/);
    assert.throws(() => check({message: []}), /message/);
  }
});

test('audio lyrics and track comments keep their own shapes, not the novel review contract', async () => {
  const {manifest} = await loadFixture('audio');
  validateResult('lyrics', {format: 'lrc', text: '', instrumental: true}, manifest);
  assert.throws(() => validateResult('lyrics', {format: 'html', text: ''}, manifest), /format/);
  const row = {id: 'c1', author: '听众', content: '这段前奏很轻。', likedCount: 1};
  validateResult('comments', {items: [row]}, manifest);
  assert.throws(() => validateResult('comments', {items: [{...row, content: ''}]}, manifest), /content/);
});

test('audio accepts only the host MIME set and keeps performer metadata', async () => {
  const f = await loadFixture('audio');
  for (const mimeType of ['audio/mpeg', 'audio/mp4', 'audio/aac', 'application/vnd.apple.mpegurl']) {
    validateResult('resolve', {kind: 'audio', sources: [{id: 's', label: '原声', url: media + '/track', mimeType, expiresAt: null}]}, f.manifest);
  }
  assert.throws(() => validateResult('resolve', {kind: 'audio', sources: [{id: 's', label: 'x', url: media + '/track', mimeType: 'video/mp4', expiresAt: null}]}, f.manifest), /unsupported/);
  const artist = await loadFixture('audio', {response: {status: 200, headers: {}, body: JSON.stringify({items: [{id: itemId, title: '原创专辑', artist: '原创演奏者'}], nextPage: null})}});
  const result = await artist.invoke('search', {query, page: 1});
  assert.deepEqual(result.items[0].authors, ['原创演奏者']);
  assert.equal(result.items[0].sourceName, '示例音乐源');
});

test('video capabilities validate independent account, catalog and discussion methods', async () => {
  const f = await loadFixture('video');
  const features = ['related', 'accountProfile', 'removeFromLibrary', 'likeReview', 'comments', 'postReview',
    'reviews', 'chapterReviews', 'spoiler', 'reviewSort', 'browse', 'filters', 'account', 'library', 'bookshelf',
    'recommend', 'tags', 'authorSearch', 'tagSearch', 'checkIn', 'danmaku'];
  const manifest = validateManifest({...f.manifest, features});
  for (const name of ['accountProfile', 'likeReview', 'related', 'removeFromLibrary']) {
    const one = {...manifest, features: [name]};
    assert.throws(() => validateMethods({...f.plugin, [name]: undefined}, one), new RegExp(name));
    validateMethods({...f.plugin, [name]() {}}, one);
  }
  const check = (method, value) => validateResult(method, value, manifest);
  const page = row => ({items: [row], nextPage: null});
  const url = media + '/preview';
  const metadata = {credits: {cast: [{name: '林', role: '主角'}]}, rating: {value: 8, scale: 10,
    voteCount: 39, distribution: [3, 36]}, trailer: {url}};
  const item = {id: itemId, title: '海岸', url, metadata};
  check('related', page(item));
  for (const bad of [{trailerUrl: 'http://other.invalid/x'}, {rating: {value: 5, scale: 0}},
    {crew: [{name: 1}]}, {deep: [[[[[[1]]]]]]}, {large: Array(129).fill(1)}]) {
    assert.throws(() => check('related', page({...item, metadata: bad})));
  }
  const chapter = {id: chapterId, title: '第三集', seasonId: 's1', seasonNumber: 1, episodeNumber: 3,
    editionId: 'full', lineId: 'east', markers: {introEndMs: 3200}, stillUrl: url, synopsis: '开场'};
  check('chapters', page(chapter));
  assert.throws(() => check('chapters', page({...chapter, seasonNumber: -1})), /seasonNumber/);
  check('resolve', {kind: 'video', sources: [{id: 'main', label: '高清', url, mimeType: 'application/dash+xml',
    expiresAt: null}], subtitles: [{url, label: '字幕', language: 'zh', format: 'vtt', mimeType: 'text/vtt'}]});
  const comment = {id: 'r', author: '周', content: '海风', spoiler: true, liked: false, likeCount: 2, chapterId};
  check('comments', page(comment));
  check('reviews', page(comment));
  assert.throws(() => check('reviews', page({...comment, spoiler: 'yes'})), /spoiler/);
  check('likeReview', {ok: true});
  check('accountProfile', {displayName: '林', signedIn: true, vipActive: true, avatarUrl: url});
  assert.throws(() => check('accountProfile', {signedIn: 1}), /signedIn/);
  check('settings', {items: [{type: 'secret', key: 'access', title: '访问凭证'}]});
});

test('video chapters retain optional seasons and reject invalid group labels', async () => {
  const row = {id: chapterId, title: '第一集', group: '第一季'};
  const f = await loadFixture('video', {response: {status: 200, headers: {},
    body: JSON.stringify({items: [row], nextPage: null})}});
  assert.equal((await f.invoke('chapters', {itemId, page: 1})).items[0].group, '第一季');
  for (const group of [9, '', 'x'.repeat(1025)]) {
    assert.throws(() => validateResult('chapters', {items: [{...row, group}], nextPage: null}, f.manifest, {page: 1}), /group/);
  }
});

test('exact and wildcard HTTPS origins protect requests, items, resources, Referer and Origin', async () => {
  const {manifest: base} = await loadFixture('novel');
  const origins = ['https://api.example.org:8443', 'https://*.example.com'];
  const manifest = validateManifest({...base, replacesMiruPackages: ['Example.Book'], permissions: {network: {origins}}});
  validateManifest({...manifest, baseUrl: origins[0] + '/api', mirrors: ['https://a.example.com', {label:'备用',url:origins[0]}]});
  for (const mirror of ['https://other.invalid', 'https://x.internal', 'https://127.1', 'http://a.example.com', 'https://@a.example.com']) {
    assert.throws(() => validateManifest({...manifest, mirrors: [mirror]}));
  }
  assert.throws(() => validateManifest({...manifest, baseUrl:'https://router.lan/api'}));
  const resource = {url: 'https://sub.cdn.example.com/a.jpg',
    headers: {Referer: 'https://library.example.com/book/42', Origin: origins[0], 'Accept-Language': 'zh-CN'}};
  validateResource(resource, manifest);
  const row = {id: '42', title: '星海', url: origins[0] + '/42', cover: resource, tags: ['冒险'], metadata: {edition: [1, '初版', null]}};
  validateResult('latest', {items: [row], nextPage: null}, manifest);
  for (const url of ['https://example.com', 'https://notexample.com', 'https://a.example.com.other.org',
    'https://a.example.com:8443', 'https://u@a.example.com', 'https://api.example.org', 'http://a.example.com']) {
    assert.throws(() => validateResult('search', {items: [{...row, url}], nextPage: null}, manifest), /origin/);
    for (const name of ['Referer', 'Origin']) assert.throws(() => validateResource({...resource, headers: {[name]: url}}, manifest), /origin/);
  }
  for (const invalid of ['https://*', 'https://*.com', 'https://pre*.example.com', 'https://*.example.com/path', 'https://*.example.com:8443']) {
    assert.throws(() => validateManifest({...manifest, permissions: {network: {origins: [invalid]}}}), /origin/);
  }
  assert.throws(() => validateResource({...resource, headers: {Accept: 'ok\ninvalid'}}, manifest), /header/);
});

test('latest, filters and catalog pages reject malformed contracts', async () => {
  const {manifest} = await loadFixture('novel');
  const group = {title: '榜单', default: 'new', options: {new: '最近更新'}};
  validateResult('filters', {items: {rank: group}}, manifest);
  assert.throws(() => validateResult('latest', {items: [{id: '1'}], nextPage: null}, manifest), /title/);
  assert.throws(() => validateResult('filters', {items: []}, manifest), /object/);
  assert.throws(() => validateResult('filters', {items: {rank: {...group, options: {new: 42}}}}, manifest), /label/);
  const items = Array.from({length: 1001}, (_, i) => ({id: String(i), title: '章'}));
  assert.throws(() => validateResult('chapters', {items, nextPage: null}, manifest), /1000/);
});

test('media templates preserve a declared subtitle format and normalize legacy audio HLS', async () => {
  const hls = {id: 'main', label: '主线路', url: media + '/main.m3u8', expiresAt: null};
  const offline = data => ({response: {status: 200, headers: {}, body: JSON.stringify(data)}});
  const audio = await loadFixture('audio', offline({streams: [{...hls, mimeType: 'application/x-mpegurl'}]}));
  assert.equal((await audio.invoke('resolve', {itemId, chapterId})).sources[0].mimeType, 'application/vnd.apple.mpegurl');
  const video = await loadFixture('video', offline({streams: [{...hls, mimeType: 'application/vnd.apple.mpegurl'}],
    subtitles: [{url: media + '/captions.srt', label: '字幕', mimeType: 'application/x-subrip'}]}));
  assert.equal((await video.invoke('resolve', {itemId, chapterId})).subtitles[0].mimeType, 'application/x-subrip');
});

test('discovery roles and QR opt-in accept only contract values', async () => {
  const {manifest} = await loadFixture('video');
  const setting = role => validateResult('settings', {items: [{key: 'site', title: '站点', role}]}, manifest);
  for (const role of ['mirror', 'line', 'domain', 'baseUrl']) setting(role);
  assert.throws(() => setting('url'), /role/);
  validateResult('loginUi', {qrLogin: true, webDesktopUserAgent: 'OrbisDesktop/1.0'}, manifest);
  assert.throws(() => validateResult('loginUi', {qrLogin: 'yes'}, manifest), /qrLogin/);
  assert.throws(() => validateResult('loginUi', {webDesktopUserAgent: 'bad\nua'}, manifest), /webDesktopUserAgent/);
});

test('live video, liveDanmaku, split audio tracks, QR defense cookies and optional methods follow the 0.1 contract', async () => {
  const f = await loadFixture('video');
  const manifest = validateManifest({...f.manifest, features: ['account', 'comments', 'danmaku']});
  const fullPlugin = {
    ...f.plugin,
    comments() {}, searchDanmaku() {}, getDanmaku() {},
    pollLiveDanmaku() {}, parseLiveDanmaku() {}, checkUpdate() {}, logout() {},
  };
  validateMethods(fullPlugin, manifest);
  assert.throws(() => validateMethods({...fullPlugin, pollLiveDanmaku: 'no'}, manifest), /pollLiveDanmaku/);

  validateResult('chapters', {items: [{id: chapterId, title: '直播间', live: true}], nextPage: null}, manifest, {page: 1});
  assert.throws(() => validateResult('chapters', {items: [{id: chapterId, title: '直播间', live: 'yes'}], nextPage: null}, manifest, {page: 1}), /live/);

  const wsUrl = media.replace(/^https:/, 'wss:') + '/danmaku';
  const baseSource = {id: 'flv-hd', label: '高清 1080P', url: media + '/live.flv', mimeType: 'video/x-flv', expiresAt: null};
  for (const mimeType of ['video/mp4', 'video/x-flv', 'video/x-matroska', 'video/webm', 'video/quicktime', 'video/mp2t',
    'application/vnd.apple.mpegurl', 'application/dash+xml']) {
    validateResult('resolve', {kind: 'video', sources: [{...baseSource, mimeType}], subtitles: []}, manifest);
  }
  validateResult('resolve', {
    kind: 'video',
    live: true,
    liveDanmaku: {
      mode: 'websocket',
      url: wsUrl,
      framing: 'length-prefixed-v1',
      initMessages: [{data: '00000010', encoding: 'hex'}],
      heartbeat: {data: 'aGk=', encoding: 'base64', intervalMs: 30000},
      usePluginParser: true,
    },
    sources: [{
      ...baseSource,
      live: true,
      trial: false,
      quality: '1080p',
      line: '主线',
      height: 720,
      bandwidth: 2400000,
      codecs: 'avc1.64001f',
      initRange: '0-740',
      indexRange: '741-1200',
      audio: {url: media + '/audio.m4s', initRange: '0-620', indexRange: '621-980', codecs: 'mp4a.40.2'},
      danmaku: [{url: media + '/dm.xml', label: '默认弹幕', mimeType: 'application/xml'}],
      liveDanmaku: {mode: 'poll', intervalMs: 4000, cursor: 'c1'},
    }],
    subtitles: [],
  }, manifest);

  assert.throws(() => validateResult('resolve', {kind: 'video', sources: [{...baseSource, id: 'x'.repeat(1025)}], subtitles: []}, manifest), /stream id/);
  assert.throws(() => validateResult('resolve', {kind: 'video', sources: [{...baseSource, label: 'x'.repeat(101)}], subtitles: []}, manifest), /stream label/);
  assert.throws(() => validateResult('resolve', {
    kind: 'video',
    sources: Array.from({length: 31}, (_, i) => ({...baseSource, id: 's' + i})),
    subtitles: [],
  }, manifest), /sources required/);
  assert.throws(() => validateResult('resolve', {
    kind: 'video', live: true, liveDanmaku: {mode: 'websocket', url: 'ws://media.example.invalid/dm'},
    sources: [baseSource], subtitles: [],
  }, manifest), /wss/);

  validateResult('pollLiveDanmaku', {comments: [{text: '欢迎来到直播间', mode: 1, color: '#FFFFFF'}], cursor: 'c2'}, manifest);
  validateResult('parseLiveDanmaku', {comments: [{text: '海风很轻'}]}, manifest);
  validateResult('checkUpdate', {update: '第 12 集'}, manifest);
  validateResult('logout', {ok: true}, manifest);
  validateResult('login', {loggedIn: true}, manifest);
  validateResult('login', {ok: false}, manifest);
  validateResult('login', {loggedIn: true, session: {cookie: 'sid=ok', cookies: {uid: '42'}, token: 'tok'}}, manifest);
  assert.throws(() => validateResult('login', {loggedIn: true, session: {cookie: 'cf_clearance=abc'}}, manifest), /defense cookie/);
  assert.throws(() => validateResult('login', {loggedIn: true, session: {cookie: 'sid=ok; _cfuvid=xyz'}}, manifest), /defense cookie/);
  assert.throws(() => validateResult('login', {loggedIn: true, session: {cookies: {__cf_bm: 'x'}}}, manifest), /defense cookie/);
  assert.throws(() => validateResult('login', {loggedIn: true, session: {cookies: {_cfuvid: 'x'}}}, manifest), /defense cookie/);

  validateResult('resolve', {
    kind: 'video', live: true,
    liveDanmaku: {mode: 'poll', intervalMs: 250},
    sources: [baseSource], subtitles: [],
  }, manifest);
  for (const intervalMs of [0, -100, 249]) {
    assert.throws(() => validateResult('resolve', {
      kind: 'video', live: true,
      liveDanmaku: {mode: 'poll', intervalMs},
      sources: [baseSource], subtitles: [],
    }, manifest), /intervalMs/);
    assert.throws(() => validateResult('resolve', {
      kind: 'video', live: true,
      liveDanmaku: {mode: 'websocket', url: wsUrl, heartbeat: {data: 'ping', intervalMs}},
      sources: [baseSource], subtitles: [],
    }, manifest), /heartbeat intervalMs/);
  }
  validateResult('resolve', {
    kind: 'video', live: true,
    liveDanmaku: {mode: 'websocket', url: wsUrl, heartbeat: {data: 'ping', intervalMs: 250}},
    sources: [baseSource], subtitles: [],
  }, manifest);

  validateResult('comments', {items: [{id: 'c1', content: '好听'}], nextPage: 2, hasMore: true}, manifest, {page: 1});
  assert.throws(() => validateResult('comments', {items: [{id: 'c1', content: '好听'}], nextPage: 1}, manifest, {page: 1}), /nextPage/);

  assert.throws(() => validateResult('qrLoginPoll', {status: 'confirmed', cookie: 'cf_clearance=abc'}, manifest), /defense cookie/);
  assert.throws(() => validateResult('qrLoginPoll', {status: 'confirmed', cookiesByOrigin: {[api]: {__cf_bm: 'x'}}}, manifest), /defense cookie/);
  assert.throws(() => validateResult('qrLoginPoll', {status: 'confirmed', headers: {Host: 'evil.example'}}, manifest), /reserved header/);
});

test('new capabilities validate live interaction, nested reviews, manga imageTransform, discovery optionGroups/keep and unrestricted resources', async () => {
  const f = await loadFixture('video');
  const manifest = validateManifest({...f.manifest, features: ['danmaku', 'sendDanmaku', 'liveEmotes', 'reviews', 'postReview', 'filters']});
  const plugin = {
    ...f.plugin,
    searchDanmaku() {}, getDanmaku() {}, sendDanmaku() {}, liveEmotes() {},
    reviews() {}, postReview() {}, filters() {}, imageTransform() {}, decodeImage() {},
  };
  validateMethods(plugin, manifest);
  assert.throws(() => validateMethods({...plugin, sendDanmaku: undefined}, manifest), /Missing method: sendDanmaku/);
  assert.throws(() => validateMethods({...plugin, liveEmotes: undefined}, manifest), /Missing method: liveEmotes/);

  // Live interaction: sendDanmaku, liveEmotes, liveDanmaku.emotes & extended DanmakuComment
  validateResult('sendDanmaku', {ok: true, message: '已发送'}, manifest);
  const emoteGroup = {
    id: 'basic',
    title: '常用表情',
    iconUrl: media + '/emotes/icon.png',
    emotes: [{id: 'wave', text: '[挥手]', label: '挥手', url: media + '/emotes/wave.png', width: 48, height: 48}],
  };
  validateResult('liveEmotes', {groups: [emoteGroup]}, manifest);
  validateResult('liveEmotes', {emotes: emoteGroup.emotes}, manifest);
  assert.throws(() => validateResult('liveEmotes', {}, manifest), /required/);
  assert.throws(() => validateResult('liveEmotes', {emotes: [{...emoteGroup.emotes[0], url: 'https://outside.invalid/e.png'}]}, manifest), /origin/);

  validateResult('resolve', {
    kind: 'video',
    live: true,
    liveDanmaku: {mode: 'poll', intervalMs: 2000, emotes: [emoteGroup]},
    sources: [{id: 's1', label: '标清', url: media + '/live.flv', mimeType: 'video/x-flv', expiresAt: null}],
    subtitles: [],
  }, manifest);
  validateResult('pollLiveDanmaku', {
    comments: [{
      text: '[挥手]',
      mode: 1,
      color: '#FFFFFF',
      sender: '海风听众',
      badge: '主播',
      emoteUrl: media + '/emotes/wave.png',
      emoteText: '[挥手]',
      emoteWidth: 48,
      emoteHeight: 48,
    }],
    cursor: 'c3',
  }, manifest);
  assert.throws(() => validateResult('pollLiveDanmaku', {
    comments: [{text: 'hi', emoteWidth: -1}],
  }, manifest), /emoteWidth/);

  // Nested reviews
  validateResult('reviews', {
    items: [{
      id: 'r1',
      author: '读者甲',
      content: '开篇很有氛围',
      replies: [{
        id: 'r1-1',
        parentId: 'r1',
        author: '读者乙',
        replyToAuthor: '读者甲',
        content: '同感',
      }],
    }],
    nextPage: null,
  }, manifest, {page: 1});
  assert.throws(() => validateResult('reviews', {
    items: [{id: 'r1', author: '甲', content: '好', replies: [{id: 'dup', author: '乙', content: '1'}, {id: 'dup', author: '丙', content: '2'}]}],
    nextPage: null,
  }, manifest, {page: 1}), /duplicate/);

  // Manga imageTransform on Resource & dynamic hooks
  const manga = await loadFixture('manga');
  for (const imageTransform of [
    {type: 'horizontalReverse', count: 8, remainder: 'even'},
    {type: 'verticalReverse', count: 10, remainder: 'last'},
    {type: 'grid', cols: 4, rows: 4, order: [3, 2, 1, 0], remainder: 'first'},
    {type: 'slices', direction: 'vertical', count: 5, order: [4, 3, 2, 1, 0], remainder: 'last'},
    {type: 'slices', slices: [{sx: 0, sy: 0, sw: 100, sh: 100, dx: 0, dy: 100}]},
  ]) {
    validateResult('read', {kind: 'manga', pages: [{url: media + '/p1.jpg', imageTransform}]}, manga.manifest);
    validateResult('imageTransform', imageTransform, manga.manifest);
  }
  assert.equal(validateResult('imageTransform', null, manga.manifest), null);
  validateResult('decodeImage', {dataBase64: 'AQID', mimeType: 'image/png'}, manga.manifest);
  validateResult('decodeImage', {imageTransform: {type: 'verticalReverse', count: 6, remainder: 'last'}}, manga.manifest);
  assert.equal(validateResult('decodeImage', null, manga.manifest), null);
  assert.throws(() => validateResult('imageTransform', {type: 'rotate90'}, manga.manifest), /type/);
  assert.throws(() => validateResult('imageTransform', {type: 'verticalReverse', remainder: 'middle'}, manga.manifest), /remainder/);
  assert.throws(() => validateResult('imageTransform', {type: 'grid', cols: 4}, manga.manifest), /cols and rows/);
  assert.throws(() => validateResult('imageTransform', {type: 'slices', order: [0, 0]}, manga.manifest), /duplicate/);

  // Discovery large-scale filtering: optionGroups & {keep: true}
  validateResult('filters', {
    items: {
      site: {keep: true},
      category: {
        title: '分类',
        default: 'scifi',
        optionGroups: [
          {title: '虚构', options: {scifi: '科幻', mystery: '推理'}},
          {title: '纪实', options: {history: '历史'}},
        ],
      },
    },
  }, manifest);
  assert.throws(() => validateResult('filters', {items: {site: {keep: 'yes'}}}, manifest), /keep/);
  assert.throws(() => validateResult('filters', {
    items: {category: {title: '分类', default: 'missing', optionGroups: [{title: '组', options: {a: '甲'}}]}},
  }, manifest), /default/);

  // Unrestricted resource / result validation permits http://, loopback, LAN, dynamic mirrors & custom headers while blocking file://, javascript: & CRLF
  const localPage = {
    url: 'http://127.0.0.1:8080/pages/1.png',
    headers: {'X-Proto-Token': 'abc', Authorization: 'Bearer dev', Referer: 'http://127.0.0.1:8080/read'},
    imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
  };
  assert.throws(() => validateResource(localPage, manga.manifest), /origin/);
  validateResource(localPage, manga.manifest, {unrestricted: true});
  validateResult('read', {kind: 'manga', pages: [localPage]}, manga.manifest, {}, {unrestricted: true});
  for (const dangerous of ['file:///etc/passwd', 'javascript:alert(1)', 'http://127.0.0.1:8080/a\nb']) {
    assert.throws(() => validateResource({url: dangerous}, manga.manifest, {unrestricted: true}), /http\(s\)/);
  }
  assert.throws(() => validateResource({url: 'http://127.0.0.1:8080/a.png', headers: {'X-Bad': 'v\r\nX-Inject: 1'}}, manga.manifest, {unrestricted: true}), /invalid header/);
});

test('custom-protocol template orchestrates all 6 host.* capabilities end-to-end (handshake, caching, signing, gzip, backoff, verifyUrl)', async () => {
  const slept = [];
  const f = await loadFixture('custom-protocol', {
    hostOptions: {
      runtime: {platform: 'ios', userAgent: 'Orbis-CustomProto/0.1'},
      onSleep: ms => { slept.push(ms); },
    },
  });

  // settings exposes configurable baseUrl
  const settings = await f.invoke('settings', {});
  assert.equal(settings.items[0].role, 'baseUrl');

  // latest triggers handshake (AES-GCM + HMAC-SHA512 + 302 redirect + Set-Cookie -> host.cookies + host.storage TTL)
  const latest = await f.invoke('latest', {page: 1});
  assert.equal(latest.items[0].id, itemId);
  assert.equal(await f.host.storage.get('proto:token'), 'tok-live-1');
  assert.equal(await f.host.storage.get('proto:route'), '/v2');
  assert.equal(await f.host.cookies.get('https://api.example.com'), 'proto_sid=sid-1');

  // search uses PUT and reuses cached token from host.storage (no second handshake)
  const beforeSearch = f.calls.length;
  const search = await f.invoke('search', {query, page: 1});
  assert.equal(search.items[0].id, itemId);
  assert.equal(search.nextPage, 2);
  assert.equal(f.calls.length, beforeSearch + 1);
  assert.equal(f.calls.at(-1).method, 'PUT');
  assert.equal(f.calls.at(-1).headers['X-Client-Platform'], 'ios');
  assert.equal(f.calls.at(-1).headers['X-Client-Api'], '0.1');
  assert.equal(f.calls.at(-1).headers['X-Client-Mode'], 'unrestricted');
  assert.equal(f.calls.at(-1).headers['User-Agent'], 'Orbis-CustomProto/0.1');

  // detail + chapters (chapters exercises transient 503 polite host.sleep backoff & retry)
  const detail = await f.invoke('detail', {itemId});
  assert.equal(detail.id, itemId);
  const chapters = await f.invoke('chapters', {itemId, page: 1});
  assert.equal(chapters.items[0].id, chapterId);
  assert.deepEqual(slept, [5]);

  // read sends base64 POST payload and decompresses gzip base64 response via host.crypto.gzipDecompress
  const content = await f.invoke('read', {itemId, chapterId});
  assert.equal(content.kind, 'novel');
  assert.equal(content.blocks[0].text, '海风翻开了第一页。');
  assert.equal(content.blocks[1].type, 'image');
  assert.equal(content.blocks[2].text, '远处，灯塔亮了。');

  // 403 with X-Verify-Path surfaces ACCESS_DENIED with visible WebView verifyUrl (never bypasses)
  const gated = await loadFixture('custom-protocol', {
    response: {status: 403, headers: {'X-Verify-Path': '/security/check'}, body: ''},
  });
  await assert.rejects(gated.plugin.latest({page: 1}), err => {
    assert.equal(err.code, 'ACCESS_DENIED');
    assert.equal(err.verifyUrl, 'https://api.example.com/security/check');
    return true;
  });

  // 401 clears cached session token and cookies, then throws AUTH_REQUIRED
  const expired = await loadFixture('custom-protocol', {
    response: {status: 401, headers: {}, body: ''},
  });
  await expired.host.storage.set('proto:token', 'stale-token');
  await expired.host.storage.set('proto:route', '/v2');
  await expired.host.cookies.set('https://api.example.com', 'proto_sid=old');
  await assert.rejects(expired.plugin.latest({page: 1}), {code: 'AUTH_REQUIRED'});
  assert.equal(await expired.host.storage.get('proto:token'), null);
  assert.equal(await expired.host.cookies.get('https://api.example.com'), '');

  // Long 429 cooldown is surfaced as RATE_LIMITED without sleeping
  const limitedSlept = [];
  const limited = await loadFixture('custom-protocol', {
    hostOptions: {onSleep: ms => { limitedSlept.push(ms); }},
    response: {status: 429, headers: {'Retry-After': '60'}, body: ''},
  });
  await limited.host.storage.set('proto:token', 'tok');
  await limited.host.storage.set('proto:route', '/v2');
  await assert.rejects(limited.plugin.latest({page: 1}), err => {
    assert.equal(err.code, 'RATE_LIMITED');
    assert.equal(err.retryAfterMs, 60000);
    return true;
  });
  assert.deepEqual(limitedSlept, []);
});

test('ratings feature contract validates pure rating providers, multi-scale scores, distributions, nested reviews and null misses', async () => {
  const {manifest} = await loadFixture('rating-provider');
  // Pure ratings provider only needs lookupRating (catalog methods optional)
  validateMethods({lookupRating() {}}, manifest);
  validateMethods({lookupRating() {}, settings() {}, search() {}}, manifest);
  assert.throws(() => validateMethods({}, manifest), {message: 'Missing method: lookupRating'});
  assert.throws(() => validateMethods({lookupRating() {}, search: 'not-fn'}, manifest), /search must be function/);

  // Null empty result is valid
  assert.equal(validateRatingResult(null, manifest), null);
  assert.equal(validateResult('lookupRating', null, manifest), null);

  // Valid multi-scale results: 5-point, 10-point (default), 100-point and custom positive scale
  const baseUrl = ratingApi + '/works/1';
  validateRatingResult({
    provider: '示例评分库',
    providerWorkId: 'w-1',
    url: baseUrl,
    score: 8.8,
    votes: 1200,
    rank: 5,
    distribution: [10, 20, 80, 390, 700],
    summary: '口碑良好',
    tags: ['科幻', '佳作'],
    reviews: [{
      id: 'r1',
      author: '读者甲',
      content: '结构紧凑',
      rating: 9,
      replies: [{id: 'r1-1', parentId: 'r1', author: '读者乙', replyToAuthor: '读者甲', content: '同感'}],
    }],
  }, manifest);
  validateRatingResult({score: 4.5, scale: 5, votes: 0, distribution: [0.05, 0.1, 0.15, 0.3, 0.4]}, manifest);
  validateRatingResult({score: 92, scale: 100, distribution: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}, manifest);
  validateRatingResult({score: 18, scale: 20}, manifest);

  // Unrestricted URL allowance vs sandbox origin enforcement
  assert.throws(() => validateRatingResult({score: 8, url: 'http://127.0.0.1:8080/works/1'}, manifest), /origin/);
  validateRatingResult({score: 8, url: 'http://127.0.0.1:8080/works/1'}, manifest, {unrestricted: true});
  assert.throws(() => validateRatingResult({score: 8, url: 'javascript:alert(1)'}, manifest, {unrestricted: true}), /http\(s\)/);

  // Invalid values fail validation
  assert.throws(() => validateRatingResult(undefined, manifest), /object or null/);
  assert.throws(() => validateRatingResult({score: 12}, manifest), /exceeds scale/);
  assert.throws(() => validateRatingResult({score: 5.5, scale: 5}, manifest), /exceeds scale/);
  assert.throws(() => validateRatingResult({score: -1}, manifest), /score/);
  assert.throws(() => validateRatingResult({score: 5, scale: 0}, manifest), /scale/);
  assert.throws(() => validateRatingResult({score: 5, scale: -10}, manifest), /scale/);
  assert.throws(() => validateRatingResult({votes: -1}, manifest), /votes/);
  assert.throws(() => validateRatingResult({votes: 1.5}, manifest), /votes/);
  assert.throws(() => validateRatingResult({rank: 0}, manifest), /rank/);
  assert.throws(() => validateRatingResult({rank: -3}, manifest), /rank/);
  assert.throws(() => validateRatingResult({distribution: []}, manifest), /distribution/);
  assert.throws(() => validateRatingResult({distribution: [1, -2, 3]}, manifest), /distribution/);
  assert.throws(() => validateRatingResult({tags: ['']}, manifest), /tags/);
  assert.throws(() => validateRatingResult({
    reviews: [{id: 'dup', author: '甲', content: '1'}, {id: 'dup', author: '乙', content: '2'}],
  }, manifest), /duplicate/);
  assert.throws(() => validateRatingResult({
    reviews: [{
      id: 'r1', author: '甲', content: '1',
      replies: [{id: 'c1', author: '乙', content: '2'}, {id: 'c1', author: '丙', content: '3'}],
    }],
  }, manifest), /duplicate/);
});

test('rating-provider template supports multi-signal matching, externalIds, multi-scale scores, storage cache and verifyUrl errors', async () => {
  const f = await loadFixture('rating-provider');

  // settings exposes apiKey, language, scoreScale and baseUrl
  const settings = await f.invoke('settings', {});
  assert.deepEqual(settings.items.map(item => item.key), ['apiKey', 'language', 'scoreScale', 'baseUrl']);
  assert.equal(settings.items[0].type, 'secret');
  assert.equal(settings.items[3].role, 'baseUrl');

  // 1. Multi-signal search picks exact video 2026 match over high-vote audio distractor and caches in host.storage
  const hit = await f.invoke('lookupRating', {
    ...ratingQuery,
    settings: {apiKey: 'demo-key', language: 'en-US'},
  });
  assert.equal(hit.provider, '示例评分库');
  assert.equal(hit.providerWorkId, 'work-2026');
  assert.equal(hit.url, ratingApi + '/works/work-2026');
  assert.equal(hit.score, 8.9);
  assert.equal(hit.scale, 10);
  assert.equal(hit.votes, 12480);
  assert.equal(hit.rank, 18);
  assert.deepEqual(hit.distribution, [120, 280, 960, 4120, 7000]);
  assert.equal(hit.reviews.length, 2);
  assert.equal(hit.reviews[0].replies[0].replyToAuthor, '观影笔记');
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls[0].url.includes('api_key=demo-key'));
  assert.equal(f.calls[0].headers['Accept-Language'], 'en-US');

  // Cached repeat lookup makes 0 additional network calls
  const cachedHit = await f.invoke('lookupRating', {
    ...ratingQuery,
    settings: {apiKey: 'demo-key', language: 'en-US'},
  });
  assert.deepEqual(cachedHit, hit);
  assert.equal(f.calls.length, 2);

  // 2. Score rescaling via settings.scoreScale (10 -> 5 and 10 -> 100)
  const scaled5 = await f.invoke('lookupRating', {...ratingQuery, settings: {scoreScale: '5'}});
  assert.equal(scaled5.scale, 5);
  assert.equal(scaled5.score, 4.5);
  const scaled100 = await f.invoke('lookupRating', {...ratingQuery, settings: {scoreScale: '100'}});
  assert.equal(scaled100.scale, 100);
  assert.equal(scaled100.score, 89);

  // 3. Direct externalIds match (5-point scale & 100-point scale with 10-bucket distribution)
  const byCatalog = await f.invoke('lookupRating', {
    title: '短剧示例',
    mediaType: 'video',
    externalIds: {catalogId: 'cat-2026'},
  });
  assert.equal(byCatalog.providerWorkId, 'work-cat-2026');
  assert.equal(byCatalog.score, 4.5);
  assert.equal(byCatalog.scale, 5);

  const byIsbn = await f.invoke('lookupRating', {
    title: '海岛手记',
    mediaType: 'novel',
    externalIds: {isbn: '978-0-00-000001-0'},
  });
  assert.equal(byIsbn.providerWorkId, 'book-101');
  assert.equal(byIsbn.score, 91);
  assert.equal(byIsbn.scale, 100);
  assert.equal(byIsbn.distribution.length, 10);

  // 4. Unmatched title returns null and caches the miss
  const beforeMiss = f.calls.length;
  assert.equal(await f.invoke('lookupRating', {title: '不存在的作品', mediaType: 'video'}), null);
  assert.equal(f.calls.length, beforeMiss + 1);
  assert.equal(await f.invoke('lookupRating', {title: '不存在的作品', mediaType: 'video'}), null);
  assert.equal(f.calls.length, beforeMiss + 1);

  // 5. Input & HTTP error paths (BAD_INPUT, AUTH_REQUIRED, ACCESS_DENIED+verifyUrl, CAPTCHA_REQUIRED+verifyUrl, RATE_LIMITED, PARSE_ERROR)
  await assert.rejects(f.plugin.lookupRating({title: '  '}), {code: 'BAD_INPUT'});

  const unauth = await loadFixture('rating-provider', {response: {status: 401, headers: {}, body: ''}});
  await assert.rejects(unauth.plugin.lookupRating(ratingQuery), {code: 'AUTH_REQUIRED'});

  const verify = await loadFixture('rating-provider', {
    response: {status: 403, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({verifyPath: '/verify/check'})},
  });
  await assert.rejects(verify.plugin.lookupRating(ratingQuery), err => {
    assert.equal(err.code, 'ACCESS_DENIED');
    assert.equal(err.verifyUrl, ratingApi + '/verify/check');
    return true;
  });

  const captcha = await loadFixture('rating-provider', {
    response: {status: 403, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({verifyPath: '/captcha/challenge', captcha: true})},
  });
  await assert.rejects(captcha.plugin.lookupRating(ratingQuery), err => {
    assert.equal(err.code, 'CAPTCHA_REQUIRED');
    assert.equal(err.verifyUrl, ratingApi + '/captcha/challenge');
    return true;
  });

  const limited = await loadFixture('rating-provider', {
    response: {status: 429, headers: {'Retry-After': '45'}, body: ''},
  });
  await assert.rejects(limited.plugin.lookupRating(ratingQuery), err => {
    assert.equal(err.code, 'RATE_LIMITED');
    assert.equal(err.retryAfterMs, 45000);
    return true;
  });

  const broken = await loadFixture('rating-provider', {
    response: {status: 200, headers: {}, body: '<html>blocked</html>'},
  });
  await assert.rejects(broken.plugin.lookupRating(ratingQuery), {code: 'PARSE_ERROR'});
});

test('loopback stream proxy contract validates VideoSource.proxy, omitted url, multi-line params and proxy responses', async () => {
  const f = await loadFixture('video');
  const manifest = f.manifest;
  validateMethods({...f.plugin, proxy() {}}, manifest);
  assert.throws(() => validateMethods({...f.plugin, proxy: 'bad'}, manifest), /proxy must be function/);

  // VideoSource with proxy allows omitting url and supports distinct params per line
  validateResult('resolve', {
    kind: 'video',
    sources: [
      {
        id: 'line-a', label: '1080P 代理', mimeType: 'video/mp4', expiresAt: null,
        proxy: {path: '/line-a/stream.mp4', params: {streamId: 'a', keySlot: 1}},
      },
      {
        id: 'line-b', label: 'HLS 改写', mimeType: 'application/vnd.apple.mpegurl', expiresAt: null,
        proxy: {path: '/line-b/index.m3u8', params: {streamId: 'b', rewrite: true}},
      },
    ],
    subtitles: [],
  }, manifest);

  // Without proxy, url stays mandatory
  assert.throws(() => validateResult('resolve', {
    kind: 'video',
    sources: [{id: 'no-url', label: '无地址', mimeType: 'video/mp4', expiresAt: null}],
    subtitles: [],
  }, manifest), /origin/);

  // Invalid proxy path or params
  assert.throws(() => validateResult('resolve', {
    kind: 'video',
    sources: [{id: 'bad', label: 'bad', mimeType: 'video/mp4', expiresAt: null, proxy: {path: '/../etc/passwd'}}],
    subtitles: [],
  }, manifest), /proxy path/);
  assert.throws(() => validateResult('resolve', {
    kind: 'video',
    sources: [{id: 'bad', label: 'bad', mimeType: 'video/mp4', expiresAt: null, proxy: {params: 'not-object'}}],
    subtitles: [],
  }, manifest), /proxy\.params/);

  // validateProxyResponse modes: HEAD, body, bodyBase64, bodyCacheKey + releaseAfterSend, upstream
  validateProxyResponse({status: 200, contentType: 'video/mp4', headers: {'Accept-Ranges': 'bytes', 'Content-Length': '128'}}, manifest);
  validateProxyResponse({status: 200, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-ENDLIST\n'}, manifest);
  validateProxyResponse({status: 206, contentType: 'video/mp4', headers: {'Content-Range': 'bytes 0-3/128'}, bodyBase64: 'AQIDBA=='}, manifest);
  validateProxyResponse({
    status: 206, contentType: 'video/mp4',
    headers: {'Content-Range': 'bytes 23-63/128', 'Content-Length': '41'},
    bodyCacheKey: 'proxy:plain:1', offset: 0, length: 41, releaseAfterSend: true,
  }, manifest);
  validateProxyResponse({status: 200, upstream: {url: media + '/signed.mp4', headers: {Referer: api + '/'}}}, manifest);

  // Reject conflicting payload modes, bad status, or unauthorized upstream
  assert.throws(() => validateProxyResponse({body: 'hi', bodyCacheKey: 'k1'}, manifest), /at most one/);
  assert.throws(() => validateProxyResponse({status: 999}, manifest), /status/);
  assert.throws(() => validateProxyResponse({upstream: {url: 'https://outside.invalid/x.mp4'}}, manifest), /origin/);
  validateProxyResponse({upstream: {url: 'http://127.0.0.1:8080/x.mp4'}}, manifest, {unrestricted: true});
});

test('custom-protocol proxy() serves HEAD and non-aligned Range seeks via responseCacheKey, host.cache, SM3 and aesCtrDecryptBatch', async () => {
  const f = await loadFixture('custom-protocol');

  // 1. HEAD probe reports stream length and Accept-Ranges
  const head = await f.invoke('proxy', {
    method: 'HEAD', path: '/stream.mp4', subPath: 'stream.mp4', headers: {}, query: {}, params: {},
  });
  assert.equal(head.status, 200);
  assert.equal(head.contentType, 'video/mp4');
  assert.equal(head.headers['accept-ranges'], 'bytes');
  assert.equal(head.headers['content-length'], String(customProtocolStreamPlaintext.length));

  // 2. GET spanning clear header [0..16) + encrypted body [16..32)
  const span = await f.invoke('proxy', {
    method: 'GET', path: '/stream.mp4', subPath: 'stream.mp4',
    range: 'bytes=0-31', headers: {range: 'bytes=0-31'}, query: {}, params: {},
  });
  assert.equal(span.status, 206);
  assert.equal(span.headers['content-range'], 'bytes 0-31/128');
  assert.equal(span.releaseAfterSend, true);
  assert.match(span.headers['x-raw-sm3'], /^[0-9a-f]{64}$/);
  assert.equal(
    await f.host.cache.get(span.bodyCacheKey, {encoding: 'hex', offset: span.offset, length: span.length}),
    customProtocolStreamPlaintext.subarray(0, 32).toString('hex')
  );

  // 3. GET non-16-byte-aligned random Seek (bytes=23-63 -> skipBytes=7; bytes=55-127 -> skipBytes=39)
  for (const [start, end] of [[23, 63], [55, 127], [0, 15]]) {
    const res = await f.invoke('proxy', {
      method: 'GET', path: '/stream.mp4', subPath: 'stream.mp4',
      range: `bytes=${start}-${end}`, headers: {range: `bytes=${start}-${end}`}, query: {}, params: {},
    });
    assert.equal(res.status, 206);
    assert.equal(res.releaseAfterSend, true);
    const decryptedHex = await f.host.cache.get(res.bodyCacheKey, {encoding: 'hex', offset: res.offset, length: res.length});
    assert.equal(decryptedHex, customProtocolStreamPlaintext.subarray(start, end + 1).toString('hex'));
    await f.host.cache.remove(res.bodyCacheKey);
  }
});

test('v1.3.0 accountCollections, mutateCollection, accountSync:<scope>, itemActions and runItemAction contracts enforce bounds and host limits', async () => {
  const f = await loadFixture('novel');
  const fullFeatures = [
    'account', 'accountCollections', 'accountSync', 'accountSync:favorite',
    'accountSync:progress', 'accountSync:history', 'accountSync:bookshelf', 'accountSync:watchLater',
    'itemActions',
  ];
  const manifest = validateManifest({...f.manifest, features: fullFeatures});
  const plugin = {
    ...f.plugin,
    accountCollections() {},
    mutateCollection() {},
    syncAccountState() {},
    itemActions() {},
    runItemAction() {},
  };
  validateMethods(plugin, manifest);

  // Feature -> required method checks
  assert.throws(() => validateMethods({...plugin, accountCollections: undefined}, {...manifest, features: ['accountCollections']}), /Missing method: accountCollections/);
  assert.throws(() => validateMethods({...plugin, syncAccountState: undefined}, {...manifest, features: ['accountSync']}), /Missing method: syncAccountState/);
  assert.throws(() => validateMethods({...plugin, syncAccountState: undefined}, {...manifest, features: ['accountSync:watchLater']}), /Missing method: syncAccountState/);
  assert.throws(() => validateMethods({...plugin, itemActions: undefined}, {...manifest, features: ['itemActions']}), /Missing method: itemActions/);
  assert.throws(() => validateMethods({...plugin, runItemAction: undefined}, {...manifest, features: ['itemActions']}), /Missing method: runItemAction/);
  assert.throws(() => validateMethods({...plugin, mutateCollection: 'bad'}, manifest), /mutateCollection must be function/);

  // Invalid accountSync:<scope> feature names rejected
  for (const bad of ['accountSync:', 'accountSync:123', 'accountSync:bad scope', 'accountSync:' + 'a'.repeat(29)]) {
    assert.throws(() => validateManifest({...f.manifest, features: [bad]}), /feature/);
  }

  // accountCollections positive & boundary cases (max 128 collections, id ≤ 128, title ≤ 80, subtitle ≤ 160)
  validateResult('accountCollections', {
    canCreate: true,
    collections: [
      {id: 'fav-1', title: '我的收藏', subtitle: '常用合集', count: 12, kind: 'favorite', writable: true, containsItem: true, canCreate: true},
      {id: 'shelf-2', title: '待读清单', count: 0, kind: 'shelf', writable: false, containsItem: false},
    ],
  }, manifest);
  validateResult('accountCollections', {items: [], canCreate: true}, manifest);
  assert.throws(() => validateResult('accountCollections', {
    collections: Array.from({length: 129}, (_, i) => ({id: 'c-' + i, title: '合集 ' + i})),
  }, manifest), /128/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'dup', title: '甲'}, {id: 'dup', title: '乙'}],
  }, manifest), /duplicate/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'bad\nid', title: '甲'}],
  }, manifest), /collection id/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'x'.repeat(129), title: '甲'}],
  }, manifest), /collection id/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'c1', title: '标'.repeat(81)}],
  }, manifest), /collection title/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'c1', title: '合集', subtitle: '副'.repeat(161)}],
  }, manifest), /subtitle/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'c1', title: '合集', kind: 'unknownKind'}],
  }, manifest), /kind/);
  assert.throws(() => validateResult('accountCollections', {
    collections: [{id: 'c1', title: '合集', count: -1}],
  }, manifest), /count/);
  assert.throws(() => validateResult('accountCollections', {collections: [], canCreate: 'yes'}, manifest), /canCreate/);

  // mutateCollection & syncAccountState
  validateResult('mutateCollection', {ok: true, collectionId: 'col-new-1', message: '已加入收藏夹'}, manifest);
  validateResult('mutateCollection', {ok: false, message: '收藏夹已满'}, manifest);
  assert.throws(() => validateResult('mutateCollection', {ok: true, collectionId: 'bad\x00id'}, manifest), /collectionId/);
  assert.throws(() => validateResult('mutateCollection', {ok: true, collectionId: 'x'.repeat(129)}, manifest), /collectionId/);

  validateResult('syncAccountState', {ok: true, synced: true, message: '进度已同步'}, manifest);
  validateResult('syncAccountState', {}, manifest);
  assert.throws(() => validateResult('syncAccountState', {synced: 'yes'}, manifest), /synced/);

  // itemActions & runItemAction positive & boundary cases (max 16 actions, 15 allowlisted icons, picker ≤ 64 options)
  validateResult('itemActions', {
    actions: [
      {
        id: 'act-fav', label: '加入精选', subtitle: '同步到来源账号', icon: 'heart',
        active: false, destructive: false, confirmText: '确认加入精选？',
      },
      {
        id: 'act-shelf', label: '移动到分组', icon: 'folder', confirm: true,
        picker: {
          title: '选择目标分组',
          multiSelect: true,
          options: [
            {id: 'opt-1', label: '科幻', subtitle: '12 项', selected: true},
            {id: 'opt-2', label: '悬疑', selected: false},
          ],
        },
      },
      {id: 'act-del', label: '移出历史', icon: 'trash', destructive: true, confirm: '确定移出远端历史？', requiresAuth: true, disabled: false},
    ],
  }, manifest);
  assert.throws(() => validateResult('itemActions', {
    actions: Array.from({length: 17}, (_, i) => ({id: 'a-' + i, label: '动作 ' + i})),
  }, manifest), /16/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'a1', label: '字'.repeat(65)}],
  }, manifest), /label/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'a1', label: '动作', subtitle: '字'.repeat(141)}],
  }, manifest), /subtitle/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'a1', label: '动作', icon: 'not-an-icon'}],
  }, manifest), /icon/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'a1', label: '动作', confirmText: '字'.repeat(241)}],
  }, manifest), /confirmText/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'a1', label: '动作', confirm: 123}],
  }, manifest), /confirm/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'a1', label: '动作', picker: {title: '空选择', options: []}}],
  }, manifest), /picker options/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{
      id: 'a1', label: '动作',
      picker: {title: '重复选项', options: [{id: 'o1', label: '甲'}, {id: 'o1', label: '乙'}]},
    }],
  }, manifest), /duplicate/);
  assert.throws(() => validateResult('itemActions', {
    actions: [{id: 'bad\x7f', label: '控制字符'}],
  }, manifest), /item action id/);

  validateResult('runItemAction', {ok: true, active: true, message: '操作成功'}, manifest);
  assert.throws(() => validateResult('runItemAction', {ok: true, message: '字'.repeat(241)}, manifest), /240/);
  assert.throws(() => validateResult('runItemAction', {ok: true, active: 'true'}, manifest), /active/);
});

test('v1.3.0 multi-sub-source declarations, loginUi scoping, item switching metadata and settings line role validate accurately', async () => {
  const {manifest: base} = await loadFixture('novel');
  const origins = ['https://alpha.example.com', 'https://beta.example.com'];
  const manifest = validateManifest({
    ...base,
    permissions: {network: {origins}},
    subSources: [
      {id: 'alpha', label: '书源甲', scopeKey: 'site', origin: 'https://alpha.example.com'},
      {id: 'beta', label: '书源乙', scopeKey: 'site', origin: 'https://beta.example.com'},
    ],
    defaultSubSource: 'alpha',
    subSourceKey: 'site',
  });

  // Reject undeclared subSource origin, duplicate IDs, reserved scopeKey, control characters
  assert.throws(() => validateManifest({
    ...base,
    permissions: {network: {origins}},
    subSources: [{id: 'ext', label: '越界', origin: 'https://outside.invalid'}],
  }), /origin/);
  assert.throws(() => validateManifest({
    ...base,
    permissions: {network: {origins}},
    subSources: [{id: 'dup', label: '甲'}, {id: 'dup', label: '乙'}],
  }), /duplicate/);
  assert.throws(() => validateManifest({
    ...base,
    permissions: {network: {origins}},
    subSourceKey: '__sub:bad',
  }), /reserved/);

  // loginUi multi-sub-source scoping (explicit subSources, scopeKey, origin & per-sub-source tagged fields)
  validateResult('loginUi', {
    scopeKey: 'site',
    defaultSubSource: 'alpha',
    subSources: [
      {id: 'alpha', label: '书源甲', origin: 'https://alpha.example.com', fields: [{key: 'token', label: '令牌', type: 'password', secret: true}]},
      {id: 'beta', label: '书源乙', origin: 'https://beta.example.com', fields: [{key: 'token', label: '令牌', type: 'password', secret: true}]},
    ],
    fields: [
      {key: 'site', label: '子源', type: 'radio', options: {alpha: '书源甲', beta: '书源乙'}, defaultValue: 'alpha'},
      {key: 'cookie', label: '甲 Cookie', type: 'password', secret: true, subSourceId: 'alpha', origin: 'https://alpha.example.com'},
      {key: 'cookie', label: '乙 Cookie', type: 'password', secret: true, subSourceId: 'beta', origin: 'https://beta.example.com'},
    ],
  }, manifest);
  assert.throws(() => validateResult('loginUi', {scopeKey: '@origin'}, manifest), /reserved/);
  assert.throws(() => validateResult('loginUi', {origin: 'https://outside.invalid'}, manifest), /origin/);

  // Item subSourceId + source-switching metadata (top-level & nested metadata)
  validateResult('search', {
    items: [{
      id: 'b-alpha-1',
      title: '星海来信',
      url: 'https://alpha.example.com/books/1',
      subSourceId: 'alpha',
      sourceName: '书源甲',
      subSource: '书源甲',
      siteName: '甲站',
      latestChapter: '第 120 章 归航',
      chapterCount: 120,
      isComplete: true,
      metadata: {
        subSourceId: 'alpha',
        sourceName: '书源甲',
        latestChapter: '第 120 章 归航',
        chapterCount: 120,
        isComplete: true,
      },
    }],
    nextPage: null,
  }, manifest, {page: 1});
  assert.throws(() => validateResult('search', {
    items: [{id: 'b1', title: '坏子源', url: 'https://alpha.example.com/1', subSourceId: 'bad\x00sub'}],
    nextPage: null,
  }, manifest, {page: 1}), /subSourceId/);
  assert.throws(() => validateResult('search', {
    items: [{id: 'b1', title: '坏嵌套子源', url: 'https://alpha.example.com/1', metadata: {subSourceId: 'x'.repeat(129)}}],
    nextPage: null,
  }, manifest, {page: 1}), /subSourceId/);
  assert.throws(() => validateResult('search', {
    items: [{id: 'b1', title: '负章节数', url: 'https://alpha.example.com/1', chapterCount: -5}],
    nextPage: null,
  }, manifest, {page: 1}), /chapterCount/);

  // settings() role: 'line' + optionGroups
  validateResult('settings', {
    items: [{
      key: 'line',
      title: '发现线路',
      type: 'radio',
      role: 'line',
      defaultValue: 'alpha',
      options: {alpha: '书源甲', beta: '书源乙'},
      optionGroups: {alpha: '主分组', beta: '备用分组'},
    }],
  }, manifest);
});

test('v1.4.0 reader comments protocol validates paragraphComments, pageComments, commentSummary, read() inline metadata and scoped reviews', async () => {
  const novel = await loadFixture('novel');
  const manga = await loadFixture('manga');

  // 1. Features & method requirements
  const novelManifest = validateManifest({
    ...novel.manifest,
    features: ['reviews', 'chapterReviews', 'paragraphComments', 'reviewSort', 'spoiler', 'postReview', 'likeReview'],
  });
  const mangaManifest = validateManifest({
    ...manga.manifest,
    features: ['chapterReviews', 'pageComments'],
  });
  const novelPlugin = {...novel.plugin, reviews() {}, commentSummary() {}, postReview() {}, likeReview() {}};
  validateMethods(novelPlugin, novelManifest);
  // commentSummary is optional (inline read() counts alone are valid), while reviews is required
  validateMethods({...novelPlugin, commentSummary: undefined}, novelManifest);
  assert.throws(() => validateMethods({...novelPlugin, reviews: undefined}, {...novelManifest, features: ['paragraphComments']}), /Missing method: reviews/);
  assert.throws(() => validateMethods({...manga.plugin, reviews: undefined}, mangaManifest), /Missing method: reviews/);
  assert.throws(() => validateMethods({...novelPlugin, commentSummary: 'bad'}, novelManifest), /commentSummary must be function/);

  // 2. commentSummary validation
  validateCommentSummary({
    chapterCount: 128,
    paragraphs: {p_0: 14, '3': 6},
    pages: {'0': 9, '4': 23},
    hotTeaser: {author: '热评读者', content: '这段反转绝了', likeCount: 88},
  });
  validateResult('commentSummary', {chapterCount: 0, paragraphs: {}}, novelManifest);
  assert.throws(() => validateCommentSummary({chapterCount: -1}), /chapterCount/);
  assert.throws(() => validateCommentSummary({paragraphs: {'bad\nid': 2}}), /paragraphs key/);
  assert.throws(() => validateCommentSummary({paragraphs: {p0: -1}}), /paragraphs count/);
  assert.throws(() => validateCommentSummary({paragraphs: {p0: 1.5}}), /paragraphs count/);
  assert.throws(() => validateCommentSummary({pages: {['p'.repeat(129)]: 1}}), /pages key/);
  assert.throws(() => validateCommentSummary({pages: {p0: '3'}}), /pages count/);
  assert.throws(() => validateCommentSummary({hotTeaser: {content: ''}}), /hotTeaser content/);
  assert.throws(() => validateCommentSummary({hotTeaser: {content: '好', likeCount: -1}}), /hotTeaser likeCount/);

  // 3. Novel read() optional chapterCommentCount, paraId & commentCount (image blocks remain plain)
  validateResult('read', {
    kind: 'novel',
    chapterCommentCount: 25,
    blocks: [
      {type: 'paragraph', text: '第一段正文。', paraId: 'p_0', commentCount: 14},
      {type: 'image', resource: {url: media + '/illustration.jpg'}},
      {type: 'paragraph', text: '第二段正文。'},
    ],
  }, novelManifest);
  assert.throws(() => validateResult('read', {
    kind: 'novel', chapterCommentCount: -1, blocks: [{type: 'paragraph', text: '正文'}],
  }, novelManifest), /chapterCommentCount/);
  assert.throws(() => validateResult('read', {
    kind: 'novel', blocks: [{type: 'paragraph', text: '正文', paraId: 'bad\x00id'}],
  }, novelManifest), /paraId/);
  assert.throws(() => validateResult('read', {
    kind: 'novel', blocks: [{type: 'paragraph', text: '正文', paraId: 'x'.repeat(129)}],
  }, novelManifest), /paraId/);
  assert.throws(() => validateResult('read', {
    kind: 'novel', blocks: [{type: 'paragraph', text: '正文', commentCount: -2}],
  }, novelManifest), /commentCount/);

  // 4. Manga read() optional chapterCommentCount, pageId & commentCount
  validateResult('read', {
    kind: 'manga',
    chapterCommentCount: 19,
    pages: [
      {url: media + '/page-1.jpg', pageId: 'pg_0', commentCount: 9},
      {url: media + '/page-2.jpg', commentCount: 0},
    ],
  }, mangaManifest);
  assert.throws(() => validateResult('read', {
    kind: 'manga', chapterCommentCount: -3, pages: [{url: media + '/page-1.jpg'}],
  }, mangaManifest), /chapterCommentCount/);
  assert.throws(() => validateResult('read', {
    kind: 'manga', pages: [{url: media + '/page-1.jpg', pageId: 'bad\npage'}],
  }, mangaManifest), /pageId/);
  assert.throws(() => validateResult('read', {
    kind: 'manga', pages: [{url: media + '/page-1.jpg', commentCount: 1.2}],
  }, mangaManifest), /commentCount/);

  // 5. Chapter commentCount & commentsWebUrl + scoped Review items
  validateResult('chapters', {
    items: [{id: chapterId, title: '第一章', commentCount: 42, commentsWebUrl: api + '/comments/1'}],
    nextPage: null,
  }, novelManifest, {page: 1});
  assert.throws(() => validateResult('chapters', {
    items: [{id: chapterId, title: '第一章', commentCount: -1}],
    nextPage: null,
  }, novelManifest, {page: 1}), /commentCount/);
  assert.throws(() => validateResult('chapters', {
    items: [{id: chapterId, title: '第一章', commentsWebUrl: 'https://outside.invalid/comments'}],
    nextPage: null,
  }, novelManifest, {page: 1}), /origin/);

  validateResult('reviews', {
    items: [{
      id: 'c1',
      author: '读者甲',
      avatar: media + '/avatar.jpg',
      content: '这一段伏笔绝了',
      quote: '第一段正文。',
      timeLabel: '2 小时前',
      chapterId,
      paraId: 'p_0',
      paraIndex: 0,
      spoiler: true,
      likeCount: 12,
      replyCount: 1,
      threadId: 't_1',
      replies: [{id: 'c1-1', parentId: 'c1', author: '读者乙', replyToAuthor: '读者甲', content: '同感'}],
    }],
    totalCount: 14,
    nextPage: 2,
  }, novelManifest, {page: 1});
  validateResult('reviews', {
    items: [{id: 'm1', author: '漫迷', content: '这一页分镜神了', chapterId, pageId: 'pg_0', pageIndex: 0}],
    nextPage: null,
  }, mangaManifest, {page: 1});
  assert.throws(() => validateResult('reviews', {
    items: [{id: 'c1', author: '读者', content: '坏总数'}],
    totalCount: -1,
    nextPage: null,
  }, novelManifest, {page: 1}), /totalCount/);
  assert.throws(() => validateResult('reviews', {
    items: [{id: 'c1', author: '读者', content: '坏段号', paraIndex: -1}],
    nextPage: null,
  }, novelManifest, {page: 1}), /paraIndex/);
  assert.throws(() => validateResult('reviews', {
    items: [{id: 'c1', author: '读者', content: '坏页号', pageId: 'bad\x07id'}],
    nextPage: null,
  }, mangaManifest, {page: 1}), /pageId/);

  // 4. Audio clip/trial lyric alignment ms fields (Orbis v1.0.2+)
  const audio = await loadFixture('audio');
  validateResult('resolve', {
    kind: 'audio',
    sources: [{
      id: 'preview-1',
      label: '试听',
      url: media + '/preview.mp3',
      mimeType: 'audio/mpeg',
      trial: true,
      trialStartMs: 30000,
      trialEndMs: 60000,
      lyricOffsetMs: 30000,
      expiresAt: null,
    }],
  }, audio.manifest);
  assert.throws(() => validateResult('resolve', {
    kind: 'audio',
    sources: [{
      id: 'preview-bad',
      label: '试听',
      url: media + '/preview.mp3',
      mimeType: 'audio/mpeg',
      trialStartMs: -1,
      expiresAt: null,
    }],
  }, audio.manifest), /trialStartMs/);
});
