import {readFile} from 'node:fs/promises';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';
import {createTestHost} from '../sdk/host-helpers.mjs';

export const kinds = ['novel', 'manga', 'video', 'audio'];
export const templates = ['novel', 'novel-html', 'novel-ebook', 'manga', 'video', 'audio'];
export const api = 'https://catalog.example.invalid';
export const media = 'https://media.example.invalid';
export const query = '星海 & 风';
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
  const routes = options.routes ?? (kind === 'novel-html' ? htmlRoutes() : fixtureRoutes(kind));
  const host = createTestHost({
    manifest,
    async request(request) {
      calls.push(request);
      if (options.errorCode) throw host.error(options.errorCode, '夹具请求失败');
      if (options.response) return options.response;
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
      return validateResult(method, await plugin[method](input), manifest, input);
    },
  };
}
