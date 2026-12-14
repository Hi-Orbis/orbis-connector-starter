// 示例：JSON 搜索结果 + HTML 详情页。按书库实际接口修改路径、字段和选择器。
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const primary = 'https://catalog.example.invalid';
  function base(input = {}) {
    const url = (input.settings?.baseUrl?.trim() || input.baseUrl || primary).replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?$/i.test(url)) {
      throw host.error('BAD_INPUT', '请填写书库的 HTTPS 域名，不含路径');
    }
    return url; // 宿主校验来源授权；不把主站登录信息转发给镜像。
  }
  function bookUrl(origin, id) {
    if (!/^[\w-]{1,100}$/.test(id)) throw host.error('BAD_INPUT', '书目编号无效');
    return origin + '/book/' + id;
  }
  async function get(url) {
    const {status, body} = await host.request({url});
    if (status === 401) throw host.error('AUTH_REQUIRED', '请先登录书库');
    if (status === 403) throw host.error('ACCESS_DENIED', '当前账号无权访问');
    if (status === 404) throw host.error('NOT_FOUND', '书目不存在');
    if (status === 429) throw host.error('RATE_LIMITED', '请稍后重试');
    if (status < 200 || status >= 300) throw host.error('HTTP_ERROR', '书库暂不可用');
    return body;
  }
  async function editions(input) {
    const origin = base(input);
    const detailUrl = bookUrl(origin, input.itemId);
    const links = await host.html.select(await get(detailUrl), 'a.download');
    const files = new Map();
    for (const {attrs, text} of links) {
      const href = attrs.href || '';
      const path = href.startsWith(origin + '/') ? href.slice(origin.length) : href;
      // 只接收同源文件；查询参数可以轮换，不参与版本 ID 或文件名。
      if (!/^\/(?!\/)/.test(path) || /[\\\s#]|\/\.\.?\//.test(path)) continue;
      const format = /\.(epub|txt)$/i.exec(path.split('?')[0])?.[1].toLowerCase();
      if (!format) continue;
      const edition = attrs['data-edition'];
      if (edition && !/^[\w-]{1,100}$/.test(edition)) continue;
      const id = edition ? edition + ':' + format : format;
      if (!files.has(id)) files.set(id, {
        id, title: (text.trim() || '全本') + ' · ' + format.toUpperCase(), format,
        resource: {url: origin + path, headers: {Referer: detailUrl}},
      });
    }
    return files;
  }
  return {
    async settings() {
      return {items: [{key: 'baseUrl', role: 'baseUrl', title: '自建书库地址', type: 'text',
        description: '填写获授权的 HTTPS 域名，留空使用当前站点或镜像。'}]};
    },
    async loginUi(input) {
      return {webLoginUrl: base(input) + '/login', captureWebCookies: true};
    },
    async search(input) {
      const origin = base(input), page = input.page ?? 1;
      const raw = await get(origin + '/api/search?q=' + encodeURIComponent(input.query) + '&page=' + page);
      let result;
      try { result = JSON.parse(raw); }
      catch { throw host.error('PARSE_ERROR', '书库未返回 JSON'); }
      if (!Array.isArray(result?.items)) throw host.error('PARSE_ERROR', '搜索结果缺少书目');
      const items = result.items.map(row => {
        const id = String(row.id);
        return {id, title: row.title, url: bookUrl(origin, id)};
      });
      return {items, nextPage: result.hasMore === true ? page + 1 : null};
    },
    async detail(input) {
      const url = bookUrl(base(input), input.itemId);
      const html = await get(url);
      const title = (await host.html.first(html, 'h1'))?.text.trim();
      if (!title) throw host.error('PARSE_ERROR', '详情页缺少书名');
      const authors = (await host.html.select(html, '.author')).map(node => node.text.trim()).filter(Boolean);
      const description = (await host.html.first(html, '.description'))?.text.trim() || '';
      return {id: input.itemId, title, url, authors, description};
    },
    async chapters(input) {
      if (input.page > 1) return {items: [], nextPage: null};
      const files = await editions(input);
      const items = Array.from(files.values(), ({id, title}) => ({id, title}));
      return {items, nextPage: null};
    },
    async read(input) {
      // 重新解析当前链接，避免依赖上次调用的状态或已过期的地址。
      const file = (await editions(input)).get(input.chapterId);
      if (!file) throw host.error('NOT_FOUND', '该版本没有可用的 EPUB 或 TXT 文件');
      return {kind: 'ebook', format: file.format, resource: file.resource,
        filename: input.itemId + '.' + file.format};
    },
  };
}
