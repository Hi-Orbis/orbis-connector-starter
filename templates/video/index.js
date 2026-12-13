// Replace the origin and field mappings with your own authorized service.
// This file is self-contained: no Node, DOM, fetch or remote imports.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const BASE = 'https://catalog.example.invalid';
  const KIND = 'video';
  function id(value) {
    if (typeof value !== 'string' || !value.trim()) {
      throw host.error('BAD_INPUT', '缺少作品或章节标识');
    }
    return encodeURIComponent(value);
  }
  function page(value) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw host.error('BAD_INPUT', '页码必须从 1 开始');
    }
    return value;
  }
  async function json(path) {
    const response = await host.request({url: BASE + path, method: 'GET'});
    if (response.status === 401) throw host.error('AUTH_REQUIRED', '请先连接来源账号');
    if (response.status === 403) throw host.error('ACCESS_DENIED', '来源拒绝访问');
    if (response.status === 404) throw host.error('NOT_FOUND', '来源内容不存在');
    if (response.status === 429) {
      // Numeric Retry-After is seconds. HTTP-date handling belongs to host scheduling.
      const raw = response.headers['retry-after'];
      const seconds = raw && /^\d+$/.test(raw) ? Number(raw) : NaN;
      throw host.error('RATE_LIMITED', '来源请求过于频繁', {
        retryAfterMs: Number.isSafeInteger(seconds * 1000) ? seconds * 1000 : undefined,
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw host.error('HTTP_ERROR', '来源暂时不可用');
    }
    try {
      return JSON.parse(response.body);
    } catch {
      throw host.error('PARSE_ERROR', '来源没有返回有效 JSON');
    }
  }
  function item(row) {
    return {
      id: row.id, title: row.title,
      url: BASE + '/' + KIND + '/items/' + id(row.id),
      ...(row.cover ? {cover: {url: row.cover}} : {}),
    };
  }
  return {
    async search({query, page: pageNumber}) {
      if (typeof query !== 'string') throw host.error('BAD_INPUT', '搜索词必须是文字');
      const data = await json('/' + KIND + '/search?q=' +
        encodeURIComponent(query) + '&page=' + page(pageNumber));
      return {items: data.items.map(item), nextPage: data.nextPage};
    },
    async detail({itemId}) {
      const data = await json('/' + KIND + '/items/' + id(itemId));
      return {...item(data), description: data.description, authors: data.authors};
    },
    async chapters({itemId, page: pageNumber}) {
      const data = await json('/' + KIND + '/items/' + id(itemId) +
        '/chapters?page=' + page(pageNumber));
      return {
        items: data.items.map((row) => ({id: row.id, title: row.title,
          ...(row.group == null ? {} : {group: row.group})})),
        nextPage: data.nextPage,
      };
    },
    async resolve({itemId, chapterId}) {
      const data = await json('/' + KIND + '/items/' + id(itemId) +
        '/chapters/' + id(chapterId));
      return {
        kind: 'video',
        sources: data.streams.map((stream) => ({
          id: stream.id, label: stream.label, url: stream.url,
          mimeType: stream.mimeType, expiresAt: stream.expiresAt,
          headers: {'Referer': BASE + '/'},
        })),
        subtitles: data.subtitles.map((subtitle) => ({
          url: subtitle.url, language: subtitle.language,
          label: subtitle.label, mimeType: subtitle.mimeType ?? 'text/vtt',
        })),
      };
    },
  };
}
