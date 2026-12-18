import {readFile} from 'node:fs/promises';
import {createCipheriv, createDecipheriv, createHmac} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';
import {createTestHost} from '../sdk/host-helpers.mjs';

export const kinds = ['novel', 'manga', 'video', 'audio'];
export const templates = ['novel', 'novel-html', 'novel-ebook', 'manga', 'video', 'audio', 'custom-protocol', 'rating-provider'];
export const api = 'https://catalog.example.invalid';
export const customApi = 'https://api.example.com';
export const ratingApi = 'https://ratings.example.com';
export const media = 'https://media.example.invalid';
export const query = '星海 & 风';
export const ratingQuery = {title: '星海来信', year: '2026', mediaType: 'video', author: '林舟', maxReviews: 5};
export const itemId = 'work/一';
export const chapterId = 'chapter/1';
export const secondChapterId = 'chapter/2';
export const expiry = 2000000000000;
const encodedItem = encodeURIComponent(itemId);
export function fixtureRoutes(kind) {
  if (kind === 'novel-ebook') return ebookRoutes();
  const root = api + '/' + kind;
  const work = {id: itemId, title: '星海来信', cover: media + '/cover.jpg'};
  const content = kind === 'novel'
    ? {blocks: [{type: 'paragraph', text: '海风翻开了第一页。'}, {type: 'image', url: media + '/illustration.jpg'}, {type: 'paragraph', text: '远处，灯塔亮了。'}]}
    : kind === 'manga'
      ? {pages: [{url: media + '/page-1.jpg'}, {url: media + '/page-2.jpg'}]}
      : kind === 'audio' ? {streams: [
          {id: 'hls', label: '自适应', url: media + '/music.m3u8', mimeType: 'application/vnd.apple.mpegurl', expiresAt: expiry},
          {id: 'aac', label: '原声', url: media + '/music.m4a', mimeType: 'audio/mp4', expiresAt: null},
        ]} : {streams: [
          {id: 'hls', label: '自适应', url: media + '/master.m3u8', mimeType: 'application/vnd.apple.mpegurl', expiresAt: expiry},
          {id: 'mp4', label: '720p', url: media + '/film.mp4', mimeType: 'video/mp4', expiresAt: null},
        ], subtitles: [{url: media + '/zh.vtt', language: 'zh-CN', label: '简体中文'}]};
  return new Map([
    [root + '/search?q=' + encodeURIComponent(query) + '&page=1', {items: [work], nextPage: 2}],
    [root + '/search?q=' + encodeURIComponent(query) + '&page=2', {items: [{...work, id: 'work/二', title: '灯塔守望'}], nextPage: null}],
    [root + '/search?q=empty&page=1', {items: [], nextPage: null}],
    [root + '/latest?page=1', {items: [work], nextPage: null}],
    [root + '/items/' + encodedItem, {...work, description: '本地夹具中的原创演示内容。', authors: ['示例作者']}],
    [root + '/items/' + encodedItem + '/chapters?page=1', {items: [{id: chapterId, title: '第一章'}], nextPage: 2}],
    [root + '/items/' + encodedItem + '/chapters?page=2', {items: [{id: secondChapterId, title: '第二章'}], nextPage: null}],
    [root + '/items/' + encodedItem + '/chapters/' + encodeURIComponent(chapterId), content],
    [root + '/items/' + encodedItem + '/chapters/' + encodeURIComponent(secondChapterId), content],
    [root + '/items/' + encodedItem + '/chapters/' + encodeURIComponent(chapterId) + '/lyrics',
      {format: 'qrc', text: '[1000,500]海(1000,250)风(1250,250)'}],
    [root + '/items/' + encodedItem + '/chapters/' + encodeURIComponent(chapterId) + '/comments?page=1',
      {items: [{id: 'comment-1', author: '示例听众', content: '海风。'}]}],
    [root + '/account', {nickname: '示例听众'}],
  ]);
}
export function ebookRoutes(origin = api) {
  return new Map([
    [origin + '/api/search?q=' + encodeURIComponent(query) + '&page=1', {items: [{id: 42, title: '星海来信'}], hasMore: false}],
    [origin + '/book/42', '<h1>星海来信</h1><span class="author">林舟</span><p class="description">海岛手记。</p>' +
      '<a class="download" data-edition="art" href="/files/42.EPUB?rev=2">插图版</a>' +
      '<a class="download" href="' + origin + '/files/42.txt">文字版</a>' +
      ['42.pdf?file=.epub', '42.mobi', '42.azw3', '/other.example.com/42.epub', '../42.txt']
        .map(file => '<a class="download" href="/' + file + '">其他</a>').join('')],
  ]);
}
export const webItem = '/book/42/';
export const webChapter = webItem + '1.html';
export function htmlRoutes(count = 3) {
  const row = '<article class="book"><a class="title" href="/book/42/">星海来信</a><img data-src="/img/cover.jpg" src="/placeholder.png"><span class="author">林舟</span><p class="intro">海岛手记。</p><span class="update">第三章</span></article>';
  const list = '<main class="book-list">' + row + '</main>';
  const links = Array.from({length: count}, (_, i) => '<li><a href="' + (i + 1) + '.html">' + (i === 1 ? '插图' : '第' + (i + 1) + '章') + '</a></li>');
  const volume = (title, links) => '<section class="volume"><h2 class="volume-title">' + title + '</h2><ol class="chapters">' + links.join('') + '</ol></section>';
  const detail = '<link rel="canonical" href="/book/42/"><h1 class="book-title">星海来信</h1><div class="cover"><img _src="/img/cover.jpg"></div><p class="author">林舟</p><p class="intro">海岛手记。</p><div class="tags"><a>冒险</a></div><span class="status">全书完结</span><time class="last-update">2026-10-01</time>' +
    volume('出发', links.slice(0, 500)) + (count > 500 ? volume('归途', links.slice(500)) : '');
  return new Map([
    [api + '/top/latest/1.html', list + '<a class="next" href="2.html">下一页</a>'],
    [api + '/top/latest/2.html', list],
    [api + '/top/popular/1.html', list],
    [api + '/search?q=' + encodeURIComponent(query) + '&page=1', list],
    [api + '/search?q=one&page=1', detail],
    [api + '/search?q=empty&page=1', '<p class="no-results">没有找到作品</p>'],
    [api + webItem, detail],
    [api + webChapter, '<div id="content">海风<br>翻过<span>书页</span><i class="ad">广告</i>。</div><a class="next-page" href="1_2.html">下一页</a>'],
    [api + webItem + '1_2.html', '<div id="content"><img data-src="../../img/wave.jpg" src="loading.gif"></div><a class="next-page" href="1_3.html">下一页</a>'],
    [api + webItem + '1_3.html', '<div id="content"><p>灯塔亮了。</p></div><a class="next-page" href="2.html">下一章</a>'],
    [api + webItem + '2.html', '<div id="content"><img _src="/img/plate.jpg"></div>'],
  ]);
}
const customStreamHeader = Buffer.from('ORBIS-STREAM-V1\0', 'utf8');
const customStreamPayload = Buffer.from(
  'Random-seek neutral encrypted stream fixture payload for Orbis 0.1 loopback proxy and batch CTR verification.\n\0\0',
  'utf8'
);
export const customProtocolStreamPlaintext = Buffer.concat([customStreamHeader, customStreamPayload]);
function buildEncryptedCustomStream() {
  const key = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
  const iv16 = Buffer.concat([Buffer.from('0102030405060708', 'hex'), Buffer.alloc(8)]);
  const cipher = createCipheriv('aes-128-ctr', key, iv16);
  const encryptedBody = Buffer.concat([cipher.update(customStreamPayload), cipher.final()]);
  return Buffer.concat([customStreamHeader, encryptedBody]);
}
export function customProtocolHandler(origin = customApi, {simulateBackoff = true} = {}) {
  const secret = 'orbis-example-hmac-secret';
  const cipherKey = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8');
  const encryptedStream = buildEncryptedCustomStream();
  let chapterAttempts = 0;
  let handshakes = 0;
  const work = {id: itemId, title: '星海来信', cover: origin + '/media/cover.jpg', authors: ['示例作者']};

  function verifySignature(req) {
    const ts = req.headers['X-Timestamp'];
    const sig = req.headers['X-Signature'];
    const expected = createHmac('sha512', secret)
      .update(`${req.method}\n${req.url}\n${ts}\n${req.body ?? ''}`)
      .digest('hex');
    if (sig !== expected) throw new Error('Invalid X-Signature on ' + req.url);
  }

  return function handle(req) {
    verifySignature(req);
    const u = new URL(req.url);
    if (u.pathname === '/v2/handshake' && req.method === 'POST') {
      handshakes++;
      if (req.bodyEncoding !== 'base64') throw new Error('Expected base64 handshake body');
      const envelope = JSON.parse(Buffer.from(req.body, 'base64').toString('utf8'));
      const raw = Buffer.from(envelope.payload, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', cipherKey, Buffer.from(envelope.iv, 'hex'));
      decipher.setAAD(Buffer.from('orbis-proto-v2', 'utf8'));
      decipher.setAuthTag(raw.subarray(raw.length - 16));
      const plain = JSON.parse(Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString('utf8'));
      if (plain.apiVersion !== '0.1') throw new Error('Unexpected handshake apiVersion');
      return {
        status: 302,
        headers: {Location: '/v2/handshake/complete'},
        setCookies: ['proto_sid=sid-' + handshakes + '; Path=/; HttpOnly'],
        body: '',
      };
    }
    if (u.pathname === '/v2/handshake/complete' && req.method === 'GET') {
      if (!String(req.headers.Cookie || '').includes('proto_sid=sid-')) {
        return {status: 401, headers: {}, body: ''};
      }
      return {
        status: 200,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({token: 'tok-live-' + handshakes, route: '/v2', ttlMs: 600000}),
      };
    }
    if (!String(req.headers['X-Session-Token'] || '').startsWith('tok-live-')) {
      return {status: 401, headers: {}, body: ''};
    }
    if (u.pathname === '/v2/latest' && req.method === 'GET') {
      return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items: [work], nextPage: null})};
    }
    if (u.pathname === '/v2/search' && req.method === 'PUT') {
      const payload = JSON.parse(req.body);
      if (payload.query === 'empty') {
        return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items: [], nextPage: null})};
      }
      const items = payload.page === 1 ? [work] : [{...work, id: 'work/二', title: '灯塔守望'}];
      return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items, nextPage: payload.page === 1 ? 2 : null})};
    }
    if (u.pathname === '/v2/items/' + encodedItem && req.method === 'GET') {
      return {
        status: 200,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...work, description: '自定义协议离线夹具中的原创演示内容。'}),
      };
    }
    if (u.pathname === '/v2/items/' + encodedItem + '/chapters' && req.method === 'GET') {
      chapterAttempts++;
      if (simulateBackoff && chapterAttempts === 1) {
        return {status: 503, headers: {'X-Retry-After-Ms': '5'}, body: ''};
      }
      const p = Number(u.searchParams.get('page') || '1');
      return {
        status: 200,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(p === 1
          ? {items: [{id: chapterId, title: '第一章'}], nextPage: 2}
          : {items: [{id: secondChapterId, title: '第二章'}], nextPage: null}),
      };
    }
    if (u.pathname === '/v2/chapters/read' && req.method === 'POST') {
      if (req.bodyEncoding !== 'base64' || req.responseEncoding !== 'base64') {
        throw new Error('Expected base64 request/response for /v2/chapters/read');
      }
      const payload = JSON.parse(Buffer.from(req.body, 'base64').toString('utf8'));
      if (!payload.itemId || !payload.chapterId) return {status: 404, headers: {}, body: ''};
      const compressed = gzipSync(Buffer.from(JSON.stringify({
        blocks: [
          {type: 'paragraph', text: '海风翻开了第一页。'},
          {type: 'image', url: origin + '/media/illustration.jpg'},
          {type: 'paragraph', text: '远处，灯塔亮了。'},
        ],
      }), 'utf8'));
      return {status: 200, headers: {'Content-Type': 'application/octet-stream'}, body: compressed};
    }
    if (u.pathname === '/v2/streams/demo.bin' && req.method === 'HEAD') {
      return {
        status: 200,
        headers: {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Content-Length': String(encryptedStream.length),
        },
        body: '',
      };
    }
    if (u.pathname === '/v2/streams/demo.bin' && req.method === 'GET') {
      const rangeHeader = req.headers.Range || req.headers.range;
      if (rangeHeader) {
        const match = /^bytes=(\d+)-(\d*)$/i.exec(String(rangeHeader).trim());
        if (!match) return {status: 416, headers: {}, body: ''};
        const start = Number(match[1]);
        const end = match[2] ? Math.min(encryptedStream.length - 1, Number(match[2])) : encryptedStream.length - 1;
        if (start > end || start >= encryptedStream.length) return {status: 416, headers: {}, body: ''};
        const slice = encryptedStream.subarray(start, end + 1);
        return {
          status: 206,
          headers: {
            'Content-Type': 'video/mp4',
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${encryptedStream.length}`,
            'Content-Length': String(slice.length),
          },
          body: new Uint8Array(slice),
        };
      }
      return {
        status: 200,
        headers: {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Content-Length': String(encryptedStream.length),
        },
        body: new Uint8Array(encryptedStream),
      };
    }
    throw new Error('Missing custom-protocol fixture: ' + req.method + ' ' + req.url);
  };
}
export function ratingProviderHandler(origin = ratingApi) {
  const catalog = {
    'work-2026': {
      provider: '示例评分库',
      path: '/works/work-2026',
      score: 8.9,
      scale: 10,
      votes: 12480,
      rank: 18,
      distribution: [120, 280, 960, 4120, 7000],
      summary: '叙事节奏克制，配乐与海岛镜头相得益彰。',
      tags: ['科幻', '海岛', '慢节奏'],
      reviews: [
        {
          id: 'rev-1',
          author: '观影笔记',
          title: '留白恰到好处',
          content: '前两集铺垫沉稳，第三集灯塔重逢很有力量。',
          date: '2026-08-12',
          rating: 9,
          likeCount: 64,
          replyCount: 1,
          replies: [
            {
              id: 'rev-1-1',
              parentId: 'rev-1',
              author: '潮汐听众',
              replyToAuthor: '观影笔记',
              content: '配乐响起那一刻确实起鸡皮疙瘩。',
              date: '2026-08-13',
              likeCount: 12,
            },
          ],
        },
        {
          id: 'rev-2',
          author: '远航读者',
          content: '结局有少量反转但收束完整。',
          date: '2026-08-15',
          rating: 8.5,
          spoiler: true,
          likeCount: 19,
        },
      ],
    },
    'work-cat-2026': {
      provider: '示例评分库',
      path: '/works/work-cat-2026',
      score: 4.5,
      scale: 5,
      votes: 3200,
      distribution: [50, 100, 350, 1100, 1600],
      summary: '五分制短评聚合演示条目。',
      tags: ['精选', '短剧'],
      reviews: [
        {id: 'cat-r1', author: '短评甲', content: '节奏明快。', rating: 4.5},
      ],
    },
    'book-101': {
      provider: '示例评分库',
      path: '/works/book-101',
      score: 91,
      scale: 100,
      votes: 840,
      rank: 42,
      distribution: [10, 12, 18, 25, 45, 70, 110, 180, 210, 160],
      summary: '百分制与十档星级分布演示书目。',
      tags: ['散文', '海岛'],
      reviews: [
        {id: 'bk-r1', author: '书评甲', content: '文字清澈，适合夜读。', rating: 92},
      ],
    },
  };

  return function handle(req) {
    const u = new URL(req.url);
    if (u.origin !== new URL(origin).origin) {
      throw new Error('Unexpected rating fixture origin: ' + req.url);
    }
    if (u.pathname === '/v1/works/by-id') {
      const type = u.searchParams.get('type');
      const id = u.searchParams.get('id');
      if (type === 'catalogId' && id === 'cat-2026') {
        return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id: 'work-cat-2026'})};
      }
      if (type === 'isbn' && id === '978-0-00-000001-0') {
        return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id: 'book-101'})};
      }
      return {status: 404, headers: {}, body: ''};
    }
    if (u.pathname === '/v1/search') {
      const q = (u.searchParams.get('q') || '').trim();
      if (q === '不存在的作品') {
        return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items: []})};
      }
      if (q.includes('星海来信')) {
        return {
          status: 200,
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            items: [
              {id: 'wrong-audio', title: '星海来信', year: '2019', mediaType: 'audio', author: '其他作者', votes: 99999},
              {id: 'work-2026', title: '星海来信', originalTitle: 'Letters from the Star Sea', year: '2026', mediaType: 'video', author: '林舟', votes: 12480},
            ],
          }),
        };
      }
      if (q.includes('海岛手记')) {
        return {
          status: 200,
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            items: [{id: 'book-101', title: '海岛手记', year: '2025', mediaType: 'novel', author: '林舟', votes: 840}],
          }),
        };
      }
      return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items: []})};
    }
    const match = /^\/v1\/works\/([^/]+)\/rating$/.exec(u.pathname);
    if (match) {
      const id = decodeURIComponent(match[1]);
      if (Object.hasOwn(catalog, id)) {
        return {status: 200, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(catalog[id])};
      }
      return {status: 404, headers: {}, body: ''};
    }
    throw new Error('Missing rating-provider fixture: ' + req.method + ' ' + req.url);
  };
}
// Import executes developer-owned JS with Node privileges. Never load an untrusted plugin here.
export async function loadFixture(kind, options = {}) {
  if (!templates.includes(kind)) throw new Error('Unknown template');
  const directory = new URL('../templates/' + kind + '/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', directory), 'utf8'));
  if (options.features) manifest.features = options.features;
  validateManifest(manifest);
  let entry = new URL('index.js', directory);
  if (options.siteConfig) {
    // Customize the real template in memory, just as an author edits SITE_CONFIG.
    const source = await readFile(entry, 'utf8') + '\nObject.assign(SITE_CONFIG,' + JSON.stringify(options.siteConfig) + ');';
    entry = new URL('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  }
  const {default: createPlugin} = await import(entry);
  const calls = [];
  const isCustom = kind === 'custom-protocol';
  const isRating = kind === 'rating-provider';
  const unrestricted = options.unrestricted ?? isCustom;
  const routes = options.routes ?? (kind === 'novel-html' ? htmlRoutes() : (isCustom || isRating) ? null : fixtureRoutes(kind));
  const customHandler = options.handler ?? (
    isCustom ? customProtocolHandler(options.origin ?? customApi, options) :
    isRating ? ratingProviderHandler(options.origin ?? ratingApi) :
    null
  );
  const host = createTestHost({
    manifest,
    unrestricted,
    ...(options.hostOptions ?? {}),
    async request(request) {
      calls.push(request);
      if (options.errorCode) throw host.error(options.errorCode, '夹具请求失败');
      if (options.response) return options.response;
      if (customHandler) return customHandler(request);
      if ((request.method ?? 'GET') !== 'GET') throw new Error('Fixture supports GET only');
      if (!routes.has(request.url)) throw new Error('Missing fixture: ' + request.url);
      const body = routes.get(request.url);
      return {status: 200, headers: {}, body: typeof body === 'string' ? body : JSON.stringify(body)};
    },
  });
  const plugin = validateMethods(createPlugin(host), manifest);
  return {
    manifest, plugin, calls, host,
    async invoke(method, input) {
      const res = method === 'proxy' ? await plugin.proxy(input, host) : await plugin[method](input);
      return validateResult(method, res, manifest, input, {unrestricted});
    },
  };
}
