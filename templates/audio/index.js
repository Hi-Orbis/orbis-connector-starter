// Replace the origin and field mappings with your own authorized music service.
// Self-contained data plugin: no Node, DOM, fetch or remote imports.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const BASE = 'https://catalog.example.invalid';
  function id(value) {
    if (typeof value !== 'string' || !value.trim()) {
      throw host.error('BAD_INPUT', '缺少专辑或曲目标识');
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
      const raw = response.headers['retry-after'];
      const seconds = raw && /^\d+$/.test(raw) ? Number(raw) : NaN;
      throw host.error('RATE_LIMITED', '来源请求过于频繁', {
        retryAfterMs: Number.isSafeInteger(seconds * 1000) ? seconds * 1000 : undefined,
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw host.error('HTTP_ERROR', '来源暂时不可用');
    }
    try { return JSON.parse(response.body); }
    catch { throw host.error('PARSE_ERROR', '来源没有返回有效 JSON'); }
  }
  function item(row) {
    return {
      id: row.id, title: row.title,
      url: BASE + '/audio/items/' + id(row.id),
      ...(row.cover ? {cover: {url: row.cover}} : {}),
      authors: row.authors ?? (row.artist ? [row.artist] : []),
      ...(row.artist ? {artist: row.artist} : {}),
      description: row.description ?? '',
      sourceName: row.sourceName ?? '示例音乐源',
    };
  }
  const trackPath = (itemId, chapterId) => '/audio/items/' + id(itemId) + '/chapters/' + id(chapterId);
  return {
    async latest({page: number}) {
      const data = await json('/audio/latest?page=' + page(number));
      return {items: data.items.map(item), nextPage: data.nextPage};
    },
    async filters() {
      return {items: {type: {title: '内容', default: '', options: {album: '专辑', playlist: '歌单', song: '单曲'}}}};
    },
    async search({query, page: pageNumber, filter}) {
      if (typeof query !== 'string') throw host.error('BAD_INPUT', '搜索词必须是文字');
      const type = filter?.type?.[0];
      const data = await json('/audio/search?q=' + encodeURIComponent(query) + '&page=' + page(pageNumber) +
        (['album', 'playlist', 'song'].includes(type) ? '&type=' + type : ''));
      return {items: data.items.map(item), nextPage: data.nextPage};
    },
    async detail({itemId}) {
      return item(await json('/audio/items/' + id(itemId)));
    },
    async chapters({itemId, page: pageNumber}) {
      const data = await json('/audio/items/' + id(itemId) + '/chapters?page=' + page(pageNumber));
      return {
        items: data.items.map((row) => ({id: row.id, title: row.title,
          ...(row.group == null ? {} : {group: row.group}),
          ...(row.artist == null ? {} : {artist: row.artist}),
          ...(row.durationMs == null ? {} : {durationMs: row.durationMs}),
          ...(row.isrc == null ? {} : {isrc: row.isrc})})),
        nextPage: data.nextPage,
      };
    },
    async resolve({itemId, chapterId}) {
      const data = await json(trackPath(itemId, chapterId));
      return {
        kind: 'audio',
        ...(data.fallbackQuery ? {fallbackQuery: data.fallbackQuery} : {}),
        ...(data.previewOnly === true ? {previewOnly: true} : {}),
        sources: data.streams.map((stream) => ({
          id: stream.id, label: stream.label, url: stream.url,
          mimeType: stream.mimeType === 'application/x-mpegurl' ? 'application/vnd.apple.mpegurl' : stream.mimeType,
          expiresAt: stream.expiresAt,
          ...(stream.trial === true ? {trial: true} : {}),
          headers: {'Referer': BASE + '/'},
        })),
      };
    },
    async lyrics({itemId, chapterId}) {
      const data = await json(trackPath(itemId, chapterId) + '/lyrics');
      // This example service returns KRC as Base64-compressed bytes.
      if (data.krc) return {format: 'krc', text: await host.crypto.krcDecode(data.krc)};
      return {format: data.format ?? 'lrc', text: data.text ?? '',
        ...(data.translation ? {translation: data.translation} : {})};
    },
    async comments({itemId, chapterId, page: number = 1}) {
      const path = itemId == null ? '/audio/tracks/' + id(chapterId) : trackPath(itemId, chapterId);
      const data = await json(path + '/comments?page=' + page(number));
      return {items: data.items};
    },
    async loginUi() {
      return {webLoginUrl: BASE + '/login', captureWebCookies: true,
        requiredCookies: ['session'], cookieProbeUrls: [BASE + '/']};
    },
    async profile() {
      const data = await json('/audio/account');
      return {loggedIn: true, nickname: data.nickname};
    },
  };
}
