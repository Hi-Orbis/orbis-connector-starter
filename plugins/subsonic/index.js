// OpenSubsonic REST. A salt and token are sent only to the user-selected server.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const demo = 'https://demo.navidrome.org';
  const pageSize = 30;
  const albumTypes = {
    newest: '最新入库', recent: '最近播放', frequent: '常听专辑',
    alphabeticalByName: '按名称', starred: '已收藏',
  };
  const bitrates = {'0': '无损原盘', '320': '320 kbps', '192': '192 kbps'};
  const mime = {
    mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac',
    flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
    webm: 'audio/webm',
  };
  const authMessage = '请在扩展设置中填写 OpenSubsonic / Navidrome 服务器地址、用户名与密码';
  const encode = value => encodeURIComponent(String(value));
  const rows = value => Array.isArray(value) ? value : [];
  const title = value => typeof value === 'string' && value.trim() ? value.trim().slice(0, 1024) : '';
  const paged = page => Number.isSafeInteger(page) && page > 0 && page <= 1000000;
  const pagination = (items, page, more) => ({items, nextPage: more && page < 1000000 ? page + 1 : null});
  const pageOf = (input = {}) => {
    const page = input.page ?? 1;
    if (!paged(page)) throw host.error('BAD_INPUT', '页码无效');
    return page;
  };
  const idText = value => typeof value === 'string' && value.length > 0 && value.length <= 1000;
  function itemKey(value) {
    const match = typeof value === 'string' && /^(album|playlist|song):(.+)$/.exec(value);
    if (!match || !idText(match[2])) throw host.error('BAD_INPUT', '专辑、歌单或曲目标识无效');
    return [match[1], match[2]];
  }
  function unique(items) {
    return Array.from(new Map(items.filter(Boolean).map(item => [item.id, item])).values());
  }
  function randomSalt() {
    if (typeof host.random === 'function') {
      let bytes;
      try { bytes = new Uint8Array(host.random(8)); }
      catch { /* A salt is public; the fallback keeps it non-repeating in older hosts. */ }
      if (bytes?.length === 8) return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    }
    return (Date.now().toString(16) + Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0')).slice(-16);
  }
  async function session(input) {
    const settings = input?.settings ?? {};
    const username = typeof settings.username === 'string' ? settings.username.trim() : '';
    const password = typeof settings.password === 'string' ? settings.password : '';
    if (!username || !password) throw host.error('AUTH_REQUIRED', authMessage);
    const base = (settings.serverUrl?.trim() || demo).replace(/\/+$/, '');
    // QuickJS has no URL constructor. Limit the configured base to a hostname,
    // optional port and deployment path. The host enforces approved HTTPS origins.
    if (!/^https:\/\/[a-z\d-]+(?:\.[a-z\d-]+)+(?::\d{1,5})?(?:\/[\w~-][\w.~-]*)*$/i.test(base)) {
      throw host.error('BAD_INPUT', '请填写不含账号、查询字符串或片段的 HTTPS 服务器地址');
    }
    const bitrate = Object.hasOwn(bitrates, settings.maxBitRate) ? settings.maxBitRate : '0';
    const salt = randomSalt();
    const auth = {u: username, t: await host.crypto.md5(password + salt), s: salt, v: '1.16.1', c: 'Orbis', f: 'json'};
    return {
      bitrate,
      pageUrl: base + '/app/',
      url(name, params = {}) {
        const query = Object.entries({...auth, ...params}).map(([key, value]) => key + '=' + encode(value)).join('&');
        return base + '/rest/' + name + '.view?' + query;
      },
    };
  }
  async function rest(config, name, params, {optional = false} = {}) {
    const reply = await host.request({url: config.url(name, params)});
    if (reply.status === 401) throw host.error('AUTH_REQUIRED', '服务器未接受这些登录凭据');
    if (reply.status === 403) throw host.error('ACCESS_DENIED', '服务器拒绝访问');
    if (reply.status === 429) throw host.error('RATE_LIMITED', '服务器请求过于频繁，请稍后重试');
    if (optional && [404, 501].includes(reply.status)) return null;
    if (reply.status === 404) throw host.error('NOT_FOUND', '服务器上没有找到该内容');
    if (reply.status < 200 || reply.status >= 300) throw host.error('HTTP_ERROR', '服务器暂不可用');
    let data;
    try { data = JSON.parse(reply.body)['subsonic-response']; }
    catch { throw host.error('PARSE_ERROR', '服务器没有返回有效的 Subsonic JSON'); }
    if (data?.status === 'ok') return data;
    if (data?.status !== 'failed') throw host.error('PARSE_ERROR', 'Subsonic 响应缺少状态');
    const code = Number(data.error?.code);
    if ([40, 41].includes(code)) throw host.error('AUTH_REQUIRED', '服务器未接受这些登录凭据');
    if (code === 50) throw host.error('ACCESS_DENIED', '账号没有此操作权限');
    if (optional && [0, 70].includes(code)) return null;
    if (code === 70) throw host.error('NOT_FOUND', '服务器上没有找到该内容');
    throw host.error('HTTP_ERROR', '服务器未完成 Subsonic 请求');
  }
  function cover(config, coverId) {
    return idText(coverId) ? {cover: {url: config.url('getCoverArt', {id: coverId, size: 400})}} : {};
  }
  function item(config, kind, row) {
    const name = title(row?.title || row?.name);
    if (!name || !idText(row?.id)) return null;
    const artist = title(row.artist || row.owner);
    const count = row.songCount;
    return {
      id: kind + ':' + row.id, kind, title: name, url: config.pageUrl,
      authors: artist ? [artist] : [], ...(artist ? {artist} : {}),
      description: typeof row.comment === 'string' ? row.comment.slice(0, 65536) : '',
      trackCount: Number.isSafeInteger(count) && count >= 0 ? count : undefined,
      ...cover(config, row.coverArt),
    };
  }
  async function media(config, kind, id) {
    const method = {album: 'getAlbum', playlist: 'getPlaylist', song: 'getSong'}[kind];
    const row = (await rest(config, method, {id}))[kind];
    if (row?.id !== id) throw host.error('NOT_FOUND', '服务器上没有找到该作品');
    return row;
  }
  async function songFor(config, input) {
    const [kind, id] = itemKey(input.itemId);
    if (!idText(input.chapterId)) throw host.error('BAD_INPUT', '曲目标识无效');
    if (kind === 'song' && id !== input.chapterId) throw host.error('NOT_FOUND', '该曲目不属于此作品');
    return media(config, 'song', input.chapterId);
  }
  function chapter(config, row, parent) {
    const name = title(row?.title);
    if (!name || !idText(row?.id)) return null;
    const durationMs = Math.round(Number(row.duration) * 1000);
    return {
      id: row.id, title: name, artist: title(row.artist) || undefined,
      album: title(row.album) || title(parent.album || parent.name) || undefined,
      durationMs: Number.isSafeInteger(durationMs) && durationMs >= 0 ? durationMs : undefined,
      ...cover(config, row.coverArt || parent.coverArt),
    };
  }
  async function albums(config, type, offset) {
    const data = await rest(config, 'getAlbumList2', {type, size: pageSize, offset});
    return rows(data.albumList2?.album);
  }
  async function playlists(config) {
    const data = await rest(config, 'getPlaylists');
    return rows(data.playlists?.playlist);
  }
  function time(ms) {
    const centis = Math.floor(Math.max(0, ms) / 10);
    return '[' + String(Math.floor(centis / 6000)).padStart(2, '0') + ':' +
      String(Math.floor(centis / 100) % 60).padStart(2, '0') + '.' + String(centis % 100).padStart(2, '0') + ']';
  }
  function structuredLyrics(data) {
    const tracks = rows(data?.lyricsList?.structuredLyrics);
    const hasLines = track => rows(track?.line).some(line => title(line?.value));
    const track = tracks.find(row => row?.synced && hasLines(row)) ?? tracks.find(hasLines);
    if (!track) return '';
    const offset = Number(track.offset) || 0;
    return rows(track.line).filter(line => title(line?.value)).map(line => {
      const start = Number(line.start);
      const value = line.value.trim().replace(/\r?\n/g, ' ');
      return track.synced && line.start != null && Number.isFinite(start) ? time(start + offset) + value : value;
    }).join('\n');
  }
  function lyricsResult(text) {
    text = text.trim().slice(0, 262144);
    const plainText = text && !/^\[\d+:\d{2}/m.test(text) ? text : undefined;
    return {format: 'lrc', text, ...(plainText ? {plainText} : {}), instrumental: false};
  }
  return {
    async settings() {
      return {items: [
        {key: 'serverUrl', title: '服务器地址', description: '输入你的 HTTPS Subsonic / Navidrome 地址并确认访问域名。', type: 'text', defaultValue: demo},
        {key: 'username', title: '用户名', type: 'text'},
        {key: 'password', title: '密码', type: 'text'},
        {key: 'maxBitRate', title: '播放码率', type: 'radio', defaultValue: '0', options: bitrates},
      ]};
    },
    async filters() {
      return {items: {type: {title: '专辑排序', default: 'newest', options: albumTypes}}};
    },
    async latest(input) {
      const page = pageOf(input), config = await session(input), offset = (page - 1) * pageSize;
      const [a, p] = await Promise.all([albums(config, 'newest', offset), playlists(config)]);
      return pagination(unique([...a.map(row => item(config, 'album', row)),
        ...p.slice(offset, offset + pageSize).map(row => item(config, 'playlist', row))]), page,
      a.length >= pageSize || p.length > offset + pageSize);
    },
    async search(input) {
      const page = pageOf(input), config = await session(input), offset = (page - 1) * pageSize;
      const query = typeof input.query === 'string' ? input.query.trim() : '';
      if (!query) {
        const selected = input.filter?.type?.[0];
        const data = await albums(config, Object.hasOwn(albumTypes, selected) ? selected : 'newest', offset);
        return pagination(unique(data.map(row => item(config, 'album', row))), page, data.length >= pageSize);
      }
      const [data, p] = await Promise.all([rest(config, 'search3', {
        query, artistCount: 0, albumCount: pageSize, albumOffset: offset, songCount: pageSize, songOffset: offset,
      }), playlists(config)]);
      const result = data.searchResult3 ?? {};
      const a = rows(result.album), s = rows(result.song), matched = p.filter(row => title(row.name).toLowerCase().includes(query.toLowerCase()));
      return pagination(unique([
        ...a.map(row => item(config, 'album', row)), ...s.map(row => item(config, 'song', row)),
        ...rows(result.playlist).map(row => item(config, 'playlist', row)),
        ...matched.slice(offset, offset + pageSize).map(row => item(config, 'playlist', row)),
      ]), page, a.length >= pageSize || s.length >= pageSize || matched.length > offset + pageSize);
    },
    async detail(input) {
      const config = await session(input), [kind, id] = itemKey(input.itemId);
      const result = item(config, kind, await media(config, kind, id));
      if (!result) throw host.error('PARSE_ERROR', '服务器返回的作品缺少标题');
      return result;
    },
    async chapters(input) {
      const config = await session(input), [kind, id] = itemKey(input.itemId), page = pageOf(input);
      const row = await media(config, kind, id);
      const tracks = unique((kind === 'song' ? [row] : rows(kind === 'playlist' ? row.entry : row.song))
        .map(song => chapter(config, song, row))).slice(0, 10000);
      const offset = (page - 1) * pageSize;
      return pagination(tracks.slice(offset, offset + pageSize), page, tracks.length > offset + pageSize);
    },
    async resolve(input) {
      const config = await session(input), song = await songFor(config, input);
      const suffix = String(song.suffix ?? '').toLowerCase();
      const declared = Object.values(mime).includes(song.contentType) ? song.contentType : undefined;
      const known = declared || mime[suffix];
      const transcode = config.bitrate !== '0' || !known;
      return {kind: 'audio', sources: [{
        id: 'stream', label: transcode ? 'MP3' : '原始音轨',
        mimeType: transcode ? 'audio/mpeg' : known, expiresAt: null,
        url: config.url('stream', {id: song.id, format: transcode ? 'mp3' : 'raw',
          maxBitRate: config.bitrate, estimateContentLength: true}),
      }]};
    },
    async lyrics(input) {
      const config = await session(input);
      const [kind, id] = itemKey(input.itemId);
      if (!idText(input.chapterId) || (kind === 'song' && id !== input.chapterId)) throw host.error('BAD_INPUT', '曲目标识无效');
      const current = await rest(config, 'getLyricsBySongId', {id: input.chapterId}, {optional: true});
      const text = structuredLyrics(current);
      if (text) return lyricsResult(text);
      const song = await songFor(config, input);
      const previous = await rest(config, 'getLyrics', {artist: song.artist ?? '', title: song.title ?? ''}, {optional: true});
      return lyricsResult(typeof previous?.lyrics?.value === 'string' ? previous.lyrics.value : '');
    },
  };
}
