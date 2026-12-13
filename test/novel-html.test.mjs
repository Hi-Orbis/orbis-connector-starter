import test from 'node:test';
import assert from 'node:assert/strict';
import {api, htmlRoutes, loadFixture, query, webChapter, webItem} from './fixtures.mjs';

test('novel-html: rankings, filtered browsing and search share stable work identities', async () => {
  const f = await loadFixture('novel-html');
  const {items: {rank}} = await f.invoke('filters', {});
  assert.equal(rank.options[rank.default], '最近更新');
  assert.equal(rank.options.popular, '人气排行');
  const latest = await f.invoke('latest', {page: 1});
  assert.equal(latest.nextPage, 2);
  assert.equal((await f.invoke('latest', {page: 2})).nextPage, null);
  const filtered = await f.invoke('search', {query: '', filter: {rank: ['popular']}, page: 1});
  assert.equal(f.calls.at(-1).url, api + '/top/popular/1.html');
  assert.equal(filtered.items[0].id, webItem);
  const result = await f.invoke('search', {query, page: 1});
  assert.equal(new URL(f.calls.at(-1).url).searchParams.get('q'), query);
  assert.deepEqual(result.items, latest.items);
  assert.deepEqual(result.items[0], {id: webItem, title: '星海来信', url: api + webItem, authors: ['林舟'],
    description: '海岛手记。', update: '第三章', cover: {url: api + '/img/cover.jpg', headers: {Referer: api + '/'}}});
  assert.deepEqual(await f.invoke('search', {query: 'empty', page: 1}), {items: [], nextPage: null});
});

test('novel-html: a single search hit redirected to detail uses its canonical work ID', async () => {
  const f = await loadFixture('novel-html');
  const search = await f.invoke('search', {query: 'one', page: 1});
  assert.equal(f.calls.length, 1);
  const detail = await f.invoke('detail', {itemId: webItem});
  assert.deepEqual(search, {items: [detail], nextPage: null});
  assert.deepEqual(detail.tags, ['冒险']);
  assert.equal(detail.isComplete, true);
  assert.equal(detail.lastUpdate, '2026-10-01');
  assert.equal(detail.cover.url, api + '/img/cover.jpg');
});

test('novel-html: 1,203 chapters span three non-overlapping pages without losing titles or volumes', async () => {
  const f = await loadFixture('novel-html', {routes: htmlRoutes(1203)});
  const rows = [];
  let page = 1;
  do {
    const result = await f.invoke('chapters', {itemId: webItem, page});
    assert.equal(result.items.length, page === 3 ? 203 : 500);
    rows.push(...result.items);
    page = result.nextPage;
  } while (page !== null);
  assert.equal(rows.length, 1203);
  assert.deepEqual(rows.map(r => r.id), Array.from({length: 1203}, (_, i) => webItem + (i + 1) + '.html'));
  assert.equal(rows[499].group, '出发');
  assert.equal(rows[500].group, '归途');
  assert.equal(rows[1].title, '插图');
});

test('novel-html: stitch only subpages of this chapter, keep mixed blocks and a pure illustration', async () => {
  const f = await loadFixture('novel-html');
  const image = name => ({type: 'image', resource: {url: api + '/img/' + name + '.jpg', headers: {Referer: api + '/'}}});
  const content = await f.invoke('read', {itemId: webItem, chapterId: webChapter});
  assert.deepEqual(content.blocks, [
    {type: 'paragraph', text: '海风'}, {type: 'paragraph', text: '翻过书页。'}, image('wave'), {type: 'paragraph', text: '灯塔亮了。'},
  ]);
  assert.deepEqual(f.calls.map(c => c.url.slice((api + webItem).length)), ['1.html', '1_2.html', '1_3.html']);
  assert.deepEqual((await f.invoke('read', {itemId: webItem, chapterId: webItem + '2.html'})).blocks, [image('plate')]);
});

test('novel-html: stop cyclic subpages and report a broken selector instead of partial success', async () => {
  const routes = htmlRoutes();
  routes.set(api + webItem + '1_2.html', '<p id="content">第二页</p><a class="next-page" href="1_2.html">下一页</a>');
  const f = await loadFixture('novel-html', {routes});
  await assert.rejects(f.invoke('read', {itemId: webItem, chapterId: webChapter}), {code: 'PARSE_ERROR'});
  assert.equal(f.calls.length, 2);
  const broken = await loadFixture('novel-html', {response: {status: 200, body: '<h1>页面已改版</h1>'}});
  await assert.rejects(broken.invoke('search', {query, page: 1}), {code: 'PARSE_ERROR'});
});

test('novel-html: HTTP errors, throttling and cancellation retain their cause', async () => {
  for (const [status, code] of [[401, 'AUTH_REQUIRED'], [404, 'NOT_FOUND'], [429, 'RATE_LIMITED'], [502, 'HTTP_ERROR']]) {
    const f = await loadFixture('novel-html', {response: {status, headers: {'Retry-After': '27'}, body: status === 429 ? '<title>人机验证</title>' : ''}});
    await assert.rejects(f.invoke('search', {query, page: 1}), status === 429 ? {code, retryAfterMs: 27000} : {code});
    assert.equal(f.calls.length, 1);
  }
  const f = await loadFixture('novel-html', {errorCode: 'CANCELLED'});
  await assert.rejects(f.invoke('latest', {page: 1}), {code: 'CANCELLED'});
  await assert.rejects(f.invoke('chapters', {itemId: webItem, page: 0}), {code: 'BAD_INPUT'});
  assert.equal(f.calls.length, 1);
});

test('novel-html: 403 and human challenges return the requested page for a manual visit without retrying', async () => {
  for (const [status, body] of [[403, 'Forbidden'], [503, '<form id="challenge-form"></form>'],
    [200, '<title>Just a moment...</title>'], [200, '<html><body>请输入验证码</body></html>']]) {
    const f = await loadFixture('novel-html', {response: {status, body}});
    await assert.rejects(f.invoke('read', {itemId: webItem, chapterId: webChapter}), {code: 'ACCESS_DENIED', verifyUrl: api + webChapter});
    assert.equal(f.calls.length, 1);
  }
  const f = await loadFixture('novel-html', {response: {status: 200, body: '<p id="content">验证码</p>'}});
  assert.equal((await f.invoke('read', {itemId: webItem, chapterId: webChapter})).blocks[0].text, '验证码');
});

test('novel-html: account and reviews are opt-in; profile reflects the site, and review pages keep their scope', async () => {
  const plain = await loadFixture('novel-html');
  for (const key of ['loginUi', 'profile', 'reviews', 'postReview']) assert.equal(plain.plugin[key], undefined);
  const routes = htmlRoutes();
  const f = await loadFixture('novel-html', {routes, features: [...plain.manifest.features, 'account', 'reviews', 'chapterReviews'], siteConfig: {
    account: {webLoginUrl: '/account/#/login', registerUrl: '/register', profilePath: '/user.php', nicknameSelector: '.username'},
    reviewSelectors: {path: '/reviews/{id}/{page}.html', chapterPath: '/chapters/{chapterId}/{page}', threadPath: '/threads/{threadId}/{page}',
      item: '.review-item', idAttr: 'data-id', title: 'h3', author: '.by', content: 'p', date: 'time', replyCount: '.replies', nextPage: 'a.next[href]'},
  }});
  assert.deepEqual(await f.invoke('loginUi'), {webLoginUrl: api + '/account/#/login', registerUrl: api + '/register'});
  assert.equal(f.calls.length, 0);
  routes.set(api + '/user.php', '<a href="/login">登录</a>');
  assert.deepEqual(await f.invoke('profile'), {loggedIn: false});
  routes.set(api + '/user.php', '<b class="username">灯塔</b>');
  assert.deepEqual(await f.invoke('profile'), {loggedIn: true, nickname: '灯塔'});
  const row = (id, content, extra = '') => '<article class="review-item" data-id="' + id + '"><b class="by">读者</b><p>' + content + '</p>' + extra + '</article>';
  routes.set(api + '/reviews/42/1.html', row('r1', '原来是伏笔。', '<h3>重读</h3><time>昨天</time><i class="replies">1</i>') + '<a class="next" href="2.html">下一页</a>');
  routes.set(api + '/reviews/42/2.html', '');
  routes.set(api + '/chapters/c7/1', row('c1', '这章真好。'));
  routes.set(api + '/threads/r1/1', row('r2', '第二次读才注意到。'));
  const input = {itemId: '42', page: 1};
  assert.deepEqual(await f.invoke('reviews', input), {items: [
    {id: 'r1', threadId: 'r1', author: '读者', content: '原来是伏笔。', title: '重读', date: '昨天', replyCount: 1},
  ], nextPage: 2});
  assert.deepEqual(await f.invoke('reviews', {...input, page: 2}), {items: [], nextPage: null});
  assert.equal((await f.invoke('reviews', {...input, chapterId: 'c7'})).items[0].id, 'c1');
  const threadPage = await f.invoke('reviews', {...input, threadId: 'r1'});
  assert.equal(threadPage.items[0].id, 'r2');
  assert.equal(threadPage.items[0].threadId, undefined);
  assert.equal(f.plugin.postReview, undefined);
});
