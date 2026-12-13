// ① 站点配置：把 CSS 选择器换成自己站点的。所有相对链接按所在页面解析。
const SITE_CONFIG = {
  baseUrl: 'https://catalog.example.invalid',
  imageReferer: 'https://catalog.example.invalid/', // 无需 Referer 可留空
  charset: 'utf-8',
  headers: {Accept: 'text/html'},
  chaptersPerPage: 500,
  // 可选：把 null 换成配置以挂载方法，再在 manifest.features 中声明相应入口。
  // account → loginUi；配齐资料页与昵称选择器还会提供 profile。路径也可填完整 HTTPS URL。
  // {webLoginUrl: '/login.php', registerUrl: '/register.php', profilePath: '/user.php', nicknameSelector: '.username'}
  account: null,
  // reviews → reviews。下面用数字作品 ID；若 ID 是 /book/42/，路径可写 '{id}reviews/{page}.html'。
  // {path: '/reviews/{id}/{page}.html', item: '.review-item', idAttr: 'data-id', title: '.review-title',
  //  author: '.review-user', content: '.review-body', date: '.review-time', replyCount: '.reply-num', nextPage: 'a.next[href]'}
  // 有回复页可加 threadPath（用 {threadId}）；章评可加 chapterPath（用 {chapterId}）并声明 chapterReviews。
  reviewSelectors: null,
  rankings: {
    key: 'rank', title: '榜单', default: 'latest',
    options: {
      latest: {label: '最近更新', path: '/top/latest/{page}.html'},
      popular: {label: '人气排行', path: '/top/popular/{page}.html'},
    },
  },
  search: {
    path: '/search?q={query}&page={page}', method: 'GET',
    // POST 示例：path: '/search', method: 'POST', form: {keyword: '{query}', page: '{page}'}
  },
  listSelectors: {
    item: '.book-list .book', title: 'a.title', // title 选中带 href 的作品链接
    idFromHref: path => path, // 默认保留稳定路径（如 /book/42/），不含域名
    cover: 'img', coverAttrs: ['data-src', '_src', 'src'],
    author: '.author', description: '.intro', update: '.update',
    nextPage: 'a.next[href]', empty: '.no-results',
  },
  detailSelectors: {
    path: '{id}', title: 'h1.book-title', author: '.author', description: '.intro',
    cover: '.cover img', tags: '.tags a', status: '.status', completeKeyword: '完结',
    lastUpdate: '.last-update', catalogPath: '{id}',
    // 搜索仅命中一本时，站点可直接返回详情页；从 canonical 取真实作品地址。
    permalink: 'link[rel="canonical"], meta[property="og:url"]',
  },
  catalogSelectors: {
    volumeGroup: '.volume', volumeTitle: '.volume-title', chapterLink: '.chapters a[href]',
    chapterIdFromHref: path => path, reverseOrder: false,
  },
  chapterSelectors: {
    path: '{chapterId}', content: '#content', removeSelectors: ['.ad', '.navigation'],
    imageAttrs: ['data-src', '_src', 'src'], nextSubpageLink: 'a.next-page[href]',
    // 只拼 7.html → 7_2.html → 7_3.html；同名“下一页”跳到 8.html 时结束。
    isSameChapterSubpage(first, next) {
      const m = /^(.*)_(\d+)(\.html?)(\?[^#]*)?$/i.exec(next);
      return !!m && Number(m[2]) >= 2 && m[1] + m[3] + (m[4] ?? '') === first;
    },
  },
};

// ② 通用引擎：通过 host 访问页面，返回 Orbis 协议数据。无浏览器或 Node 全局依赖。
export default function createPlugin(host) {
  const {baseUrl, charset, imageReferer, rankings, search: searchConfig, listSelectors: list,
    detailSelectors: info, catalogSelectors: catalog, chapterSelectors: chapter, account, reviewSelectors} = SITE_CONFIG;
  const {html} = host;
  const fail = message => host.error('PARSE_ERROR', message);
  const words = node => (node?.text ?? '').trim();
  const first = (source, selector) => selector ? html.first(source, selector) : null;
  const select = (source, selector) => selector ? html.select(source, selector) : [];
  const field = async (source, selector) => words(await first(source, selector));
  // HTML document parsers drop orphan table cells/rows. Keep row selectors
  // such as "td.name a" usable after selecting a single search result.
  function fragment(node) {
    const s = node.outerHtml;
    if (/^<t[dh]\b/i.test(s)) return '<table><tbody><tr>' + s + '</tr></tbody></table>';
    if (/^<tr\b/i.test(s)) return '<table><tbody>' + s + '</tbody></table>';
    if (/^<(?:thead|tbody|tfoot)\b/i.test(s)) return '<table>' + s + '</table>';
    return s;
  }
  const fill = (pattern, fields) => pattern.replace(/\{(\w+)\}/g, (_, k) => {
    if (!Object.hasOwn(fields, k) || fields[k] == null) throw fail('缺少路径变量：' + k);
    return fields[k];
  });
  function checkPage(page) {
    if (!Number.isSafeInteger(page) || page < 1) throw host.error('BAD_INPUT', '页码必须从 1 开始');
  }
  // QuickJS 不提供浏览器 URL 类。保留查询参数，解析根路径、../ 与 //cdn…。
  function absolute(href, base = baseUrl + '/', keepFragment = false) {
    const raw = String(href ?? '').trim(), at = raw.indexOf('#');
    const ref = at < 0 ? raw : raw.slice(0, at);
    const hash = keepFragment && at >= 0 ? raw.slice(at) : '';
    if ((!ref && !hash) || /[\u0000-\u001f\\]/.test(raw)) throw fail('链接为空或无效');
    if (!ref) return base + hash;
    const split = /^(https:\/\/[^/?#@\s]+)(\/[^?#]*)?(\?[^#]*)?$/i;
    let target;
    if (/^[a-z][\w+.-]*:/i.test(ref) || ref.startsWith('//')) target = ref.startsWith('//') ? 'https:' + ref : ref;
    else {
      const parent = split.exec(base);
      if (!parent) throw fail('无法解析页面地址');
      const path = parent[2] ?? '/';
      target = parent[1] + (ref.startsWith('/') ? ref : ref.startsWith('?') ? path + ref : path.slice(0, path.lastIndexOf('/') + 1) + ref);
    }
    const parts = split.exec(target);
    if (!parts) throw fail('需要不含账号密码的 HTTPS 链接');
    const path = parts[2] || '/', segments = [];
    for (const segment of path.slice(1).split('/')) {
      if (segment === '..') segments.pop();
      else if (segment !== '.') segments.push(segment);
    }
    return parts[1] + '/' + segments.join('/') + (parts[3] ?? '') + hash;
  }
  function identity(url, extractor) {
    const origin = baseUrl.replace(/\/$/, '');
    if (!url.startsWith(origin + '/')) throw fail('作品或章节链接不属于站点');
    const id = extractor(url.slice(origin.length));
    if (typeof id !== 'string' || !id.trim()) throw fail('未能从链接提取稳定 ID');
    return id;
  }
  function itemUrl(id, pattern = info.path, fields = {}) {
    if (typeof id !== 'string' || !id.trim()) throw host.error('BAD_INPUT', '缺少作品 ID');
    return absolute(fill(pattern, {id, ...fields}));
  }
  function verificationPage(body) {
    if (/<(?:form|div|script)\b[^>]*\sid\s*=\s*["']?(?:challenge-form|cf-challenge-running)(?=["'\s>])/i.test(body)) return true;
    const prompt = /^(?:just a moment|(?:请(?:先)?(?:输入|完成|通过))?(?:图形验证码|验证码|人机验证|安全验证))[\s.!…！。:：]*$/i;
    const title = /<title\b[^>]*>([^<]*)/i.exec(body)?.[1].split(/\s*[-|｜]\s*/)[0];
    if (title && prompt.test(title.trim())) return true;
    // 也识别只有一句提示的验证页，不因正文或书评提到“验证码”而中断。
    return body.length < 512 && prompt.test(body
      .replace(/<!doctype[^>]*>|<\/?(?:html|head|body)\b[^>]*>|<\/?(?:p|div|h1)\s*>/gi, ' ').trim());
  }
  async function fetchPage(url, options = {}) {
    const response = await host.request({url, charset, ...options, headers: {...SITE_CONFIG.headers, ...options.headers}});
    const {status, body, headers} = response;
    if (status === 429) {
      const raw = headers['retry-after'], ms = /^\d+$/.test(raw ?? '') ? Number(raw) * 1000 : NaN;
      throw host.error('RATE_LIMITED', '请求过于频繁，请稍后再试', Number.isSafeInteger(ms) ? {retryAfterMs: ms} : {});
    }
    if (status === 403) throw host.error('ACCESS_DENIED', '站点拒绝访问，可打开网页查看', {verifyUrl: url});
    if (verificationPage(body)) throw host.error('ACCESS_DENIED', '请在站点页面完成验证', {verifyUrl: url});
    if (status === 401) throw host.error('AUTH_REQUIRED', '此页面需要登录');
    if (status === 404) throw host.error('NOT_FOUND', '站点没有此页面');
    if (status < 200 || status >= 300) throw host.error('HTTP_ERROR', '站点返回 HTTP ' + status);
    return body;
  }
  async function cover(source, selector, base) {
    const node = await first(source, selector);
    const value = list.coverAttrs.map(k => node?.attrs[k]).find(v => v?.trim());
    return value ? {url: absolute(value, base), ...(imageReferer ? {headers: {Referer: imageReferer}} : {})} : undefined;
  }
  async function detailData(source, id, url) {
    const title = await field(source, info.title);
    if (!title) throw fail('未找到作品标题，请检查 detailSelectors.title');
    const description = await field(source, info.description);
    const authors = (await select(source, info.author)).map(words).filter(Boolean);
    const tags = (await select(source, info.tags)).map(words).filter(Boolean);
    const lastUpdate = await field(source, info.lastUpdate), status = await field(source, info.status);
    return {id, title, url, authors, description, cover: await cover(source, info.cover, url),
      ...(tags.length ? {tags} : {}), ...(lastUpdate ? {lastUpdate} : {}),
      ...(status && info.completeKeyword ? {isComplete: status.includes(info.completeKeyword)} : {})};
  }
  async function nextPage(source, selector, url, page) {
    const href = (await first(source, selector))?.attrs.href;
    return href && !href.startsWith('#') && absolute(href, url) !== url ? page + 1 : null;
  }
  async function listing(source, url, page, allowDetail) {
    const rows = await select(source, list.item), items = [];
    if (!rows.length) {
      if (allowDetail && await field(source, info.title)) {
        const link = await first(source, info.permalink);
        const target = absolute(link?.attrs.href || link?.attrs.content, url);
        return {items: [await detailData(source, identity(target, list.idFromHref), target)], nextPage: null};
      }
      if (await first(source, list.empty)) return {items: [], nextPage: null};
      throw fail('没有找到作品列表或无结果标记，请检查 listSelectors');
    }
    for (const row of rows) {
      const section = fragment(row), link = await first(section, list.title);
      const title = words(link);
      if (!title || !link.attrs.href) throw fail('列表标题必须选中带 href 的作品链接');
      const target = absolute(link.attrs.href, url), author = await field(section, list.author);
      const description = await field(section, list.description), update = await field(section, list.update);
      items.push({id: identity(target, list.idFromHref), title, url: target,
        cover: await cover(section, list.cover, url), ...(author ? {authors: [author]} : {}),
        ...(description ? {description} : {}), ...(update ? {update} : {})});
    }
    return {items, nextPage: await nextPage(source, list.nextPage, url, page)};
  }
  async function ranked(page, key = rankings.default) {
    checkPage(page);
    if (!Object.hasOwn(rankings.options, key)) throw host.error('BAD_INPUT', '未知榜单');
    const url = absolute(fill(rankings.options[key].path, {page}));
    return listing(await fetchPage(url), url, page, false);
  }
  const plugin = {
    async filters() {
      const options = Object.fromEntries(Object.entries(rankings.options).map(([k, v]) => [k, v.label]));
      return {items: {[rankings.key]: {title: rankings.title, default: rankings.default, min: 1, max: 1, options}}};
    },
    async latest({page}) { return ranked(page); },
    async search({query, page, filter}) {
      checkPage(page);
      if (typeof query !== 'string') throw host.error('BAD_INPUT', '搜索词必须是文字');
      if (!query.trim()) return ranked(page, filter?.[rankings.key]?.[0]);
      const url = absolute(fill(searchConfig.path, {query: await host.charset.encodeComponent(query, charset), page}));
      const options = {method: searchConfig.method};
      if (options.method === 'POST') {
        const fields = Object.fromEntries(Object.entries(searchConfig.form ?? {q: '{query}', page: '{page}'})
          .map(([k, v]) => [k, fill(v, {query, page})]));
        options.headers = {'Content-Type': 'application/x-www-form-urlencoded'};
        options.body = await host.charset.encodeForm(fields, charset);
      }
      return listing(await fetchPage(url, options), url, page, true);
    },
    async detail({itemId}) {
      const url = itemUrl(itemId);
      return detailData(await fetchPage(url), itemId, url);
    },
    async chapters({itemId, page}) {
      checkPage(page);
      const size = SITE_CONFIG.chaptersPerPage;
      if (!Number.isInteger(size) || size < 1 || size > 1000) throw fail('chaptersPerPage 须为 1–1000');
      const url = itemUrl(itemId, info.catalogPath), source = await fetchPage(url);
      const groups = await select(source, catalog.volumeGroup), rows = new Map();
      async function collect(section, group) {
        for (const link of await select(section, catalog.chapterLink)) {
          const title = words(link);
          if (!title) throw fail('章节链接没有标题');
          const id = identity(absolute(link.attrs.href, url), catalog.chapterIdFromHref);
          if (!rows.has(id)) rows.set(id, {id, title, ...(group ? {group} : {})});
        }
      }
      if (groups.length) {
        for (const group of groups) {
          const section = fragment(group);
          await collect(section, await field(section, catalog.volumeTitle));
        }
      } else await collect(source, '');
      if (!rows.size) throw fail('未找到章节链接，请检查 catalogSelectors');
      if (rows.size > 10000) throw host.error('OUTPUT_INVALID', '目录超过宿主的 10000 章上限');
      const ordered = [...rows.values()];
      if (catalog.reverseOrder) ordered.reverse();
      return {items: ordered.slice((page - 1) * size, page * size), nextPage: page * size < ordered.length ? page + 1 : null};
    },
    async read({itemId, chapterId}) {
      if (typeof chapterId !== 'string' || !chapterId.trim()) throw host.error('BAD_INPUT', '缺少章节 ID');
      const initial = absolute(fill(chapter.path, {id: itemId, chapterId}), itemUrl(itemId));
      const seen = new Set(), blocks = [];
      let url = initial;
      for (;;) {
        if (seen.has(url)) throw fail('正文分页链接形成循环');
        if (seen.size >= 64) throw fail('单章分页超过请求上限');
        seen.add(url);
        const source = await fetchPage(url);
        const part = await html.blocks(source, chapter.content, {baseUrl: url, referer: imageReferer || undefined,
          imageAttrs: chapter.imageAttrs, removeSelectors: chapter.removeSelectors});
        if (!part.length) throw fail('正文未提取到段落或插图，请检查 chapterSelectors.content');
        for (const block of part) blocks.push(block);
        const href = (await first(source, chapter.nextSubpageLink))?.attrs.href;
        if (!href || href.startsWith('#')) break;
        const next = absolute(href, url);
        if (!chapter.isSameChapterSubpage(initial, next)) break;
        url = next;
      }
      return {kind: 'novel', blocks};
    },
  };
  if (account) {
    plugin.loginUi = async () => ({
      webLoginUrl: absolute(account.webLoginUrl, undefined, true),
      ...(account.registerUrl ? {registerUrl: absolute(account.registerUrl, undefined, true)} : {}),
      ...(account.tips ? {tips: account.tips} : {}),
    });
    if (account.profilePath && account.nicknameSelector) plugin.profile = async () => {
      const source = await fetchPage(absolute(account.profilePath));
      const nickname = await field(source, account.nicknameSelector);
      return nickname ? {loggedIn: true, nickname} : {loggedIn: false};
    };
  }
  if (reviewSelectors) {
    const r = reviewSelectors;
    plugin.reviews = async ({itemId, chapterId, threadId, page}) => {
      checkPage(page);
      if (!r.item || !r.idAttr || !r.author || !r.content) throw fail('请配置书评容器、ID 属性、作者和正文选择器');
      const path = threadId != null ? r.threadPath : chapterId != null ? r.chapterPath : r.path;
      if (!path) throw host.error('BAD_INPUT', '此来源未配置该类评论的页面');
      const url = itemUrl(itemId, path, {chapterId, threadId, page}), source = await fetchPage(url);
      const items = [];
      for (const row of await select(source, r.item)) {
        const section = fragment(row), id = row.attrs[r.idAttr]?.trim();
        const author = await field(section, r.author), content = await field(section, r.content);
        if (!id || !author || !content) throw fail('书评缺少稳定 ID、作者或正文，请检查 reviewSelectors');
        const entry = {id, author, content, ...(threadId == null && r.threadPath ? {threadId: id} : {})};
        for (const key of ['title', 'date', 'replyCount', 'likeCount', 'rating']) {
          if (!r[key]) continue;
          const raw = await field(section, r[key]);
          if (!raw) continue;
          if (key === 'title' || key === 'date') entry[key] = raw;
          else {
            const n = Number(raw);
            if (key === 'rating' ? !Number.isFinite(n) : !Number.isSafeInteger(n) || n < 0) throw fail('书评数值无效：' + key);
            entry[key] = n;
          }
        }
        items.push(entry);
      }
      return {items, nextPage: await nextPage(source, r.nextPage, url, page)};
    };
  }
  return plugin;
}
