// Restrict both discovery and direct item access. An old composition alone
// does not establish that a particular recording is in the public domain.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const base = 'https://archive.org';
  const size = 24, trackPageSize = 100;
  const collections = {all: '全部', librivoxaudio: 'LibriVox 有声书', musopen: 'Musopen 古典录音'};
  const composers = {
    all: '全部', Beethoven: '贝多芬', Bach: '巴赫', Mozart: '莫扎特',
    Chopin: '肖邦', Brahms: '勃拉姆斯', Handel: '亨德尔',
  };
  const sorts = {latest: '最近归档', popular: '下载量', title: '按标题'};
  const sortKeys = {latest: 'publicdate desc', popular: 'downloads desc', title: 'titleSorter asc'};
  const mime = {mp3: 'audio/mpeg', m4a: 'audio/mp4', flac: 'audio/flac'};
  const priority = {mp3: 0, m4a: 1, flac: 2};
  const list = value => Array.isArray(value) ? value : value == null ? [] : [value];
  const text = value => typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').trim() : '';
  const opt = (value, options, fallback) => Object.hasOwn(options, value) ? value : fallback;
  const pageOf = input => {
    const page = input?.page ?? 1;
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw host.error('BAD_INPUT', '页码无效');
    return page;
  };
  const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9_.-]{0,127}$/i.test(id);
  const truthy = value => value === true || value === 1 || /^(?:true|yes|1)$/i.test(String(value));
  function inCollection(row, value) {
    return list(row.collection).includes(value);
  }
  function publicDomain(row) {
    if (truthy(row['access-restricted-item']) || row.mediatype !== 'audio') return false;
    if (inCollection(row, 'librivoxaudio')) return true;
    return inCollection(row, 'musopen') && list(row.licenseurl).some(url =>
      /^https?:\/\/(?:www\.)?creativecommons\.org\/publicdomain\/(?:zero|mark)\/1\.0\/?$/i.test(url));
  }
  async function json(path) {
    const response = await host.request({url: base + path});
    if (response.status === 404) throw host.error('NOT_FOUND', 'Internet Archive 上没有该条目');
    if (response.status === 403) throw host.error('ACCESS_DENIED', 'Internet Archive 未开放此内容');
    if (response.status === 429) throw host.error('RATE_LIMITED', '请求过于频繁，请稍后重试');
    if (response.status < 200 || response.status >= 300) throw host.error('HTTP_ERROR', 'Internet Archive 暂不可用');
    try { return JSON.parse(response.body); }
    catch { throw host.error('PARSE_ERROR', 'Internet Archive 没有返回有效 JSON'); }
  }
  function item(row) {
    const id = row.identifier;
    const title = text(row.title).slice(0, 1024);
    if (!validId(id) || !title || !publicDomain(row)) return null;
    const authors = list(row.creator).map(text).filter(Boolean).slice(0, 100).map(s => s.slice(0, 1024));
    return {id, title, url: base + '/details/' + id, cover: {url: base + '/services/img/' + id},
      authors, ...(authors[0] ? {artist: authors[0]} : {}), kind: 'album',
      description: list(row.description).map(text).filter(Boolean).join('\n\n').slice(0, 65536)};
  }
  const quote = value => '"' + value.replace(/["\\]/g, '\\$&') + '"';
  async function search(input, defaultSort) {
    const page = pageOf(input), filter = input?.filter ?? {};
    const collection = opt(filter.collection?.[0], collections, 'all');
    const composer = opt(filter.composer?.[0], composers, 'all');
    const sort = opt(filter.sort?.[0], sorts, defaultSort);
    const terms = typeof input?.query === 'string' ? input.query.trim().slice(0, 200) : '';
    const librivox = 'collection:librivoxaudio';
    const musopen = '(collection:musopen AND licenseurl:*publicdomain*)';
    const scope = collection === 'musopen' ? musopen : collection === 'librivoxaudio' ? librivox : '(' + librivox + ' OR ' + musopen + ')';
    const playable = ['VBR MP3', '64Kbps MP3', '128Kbps MP3', 'MP3', 'Flac', 'AAC', 'Apple Lossless Audio', 'MPEG4'];
    const q = ['mediatype:audio', scope, '(' + playable.map(format => 'format:' + quote(format)).join(' OR ') + ')',
      ...(terms ? ['(title:' + quote(terms) + ' OR creator:' + quote(terms) + ' OR subject:' + quote(terms) + ')'] : []),
      ...(composer === 'all' ? [] : ['(title:' + quote(composer) + ' OR creator:' + quote(composer) +
        ' OR subject:' + quote(composer) + ')'])].join(' AND ');
    const fields = ['identifier', 'title', 'creator', 'description', 'mediatype', 'collection', 'licenseurl', 'access-restricted-item'];
    const path = '/advancedsearch.php?q=' + encodeURIComponent(q) +
      fields.map(field => '&fl%5B%5D=' + field).join('') + '&sort%5B%5D=' + encodeURIComponent(sortKeys[sort]) +
      '&rows=' + size + '&page=' + page + '&output=json';
    const {response} = await json(path);
    if (!Array.isArray(response?.docs)) throw host.error('PARSE_ERROR', 'Internet Archive 搜索结果缺少条目');
    const items = Array.from(new Map(response.docs.filter(row =>
      collection === 'all' || inCollection(row, collection)).map(item).filter(Boolean).map(row => [row.id, row])).values());
    return {items, nextPage: page < 1000000 && Number(response.numFound) > page * size ? page + 1 : null};
  }
  async function metadata(id) {
    if (!validId(id)) throw host.error('BAD_INPUT', 'Internet Archive 条目标识无效');
    const data = await json('/metadata/' + id);
    if (data.metadata?.identifier !== id) throw host.error('NOT_FOUND', 'Internet Archive 上没有该条目');
    if (!publicDomain(data.metadata)) throw host.error('ACCESS_DENIED', '条目不在开放的公版音频范围内');
    return data;
  }
  function validFile(name) {
    return typeof name === 'string' && name.length < 1500 &&
      name.split('/').every(piece => piece && piece !== '.' && piece !== '..' && !/[\\\x00-\x1f\x7f]/.test(piece));
  }
  function suffix(name) {
    return /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
  }
  function stem(name) {
    return name.replace(/\.[^.\/]+$/, '').replace(/(?:[ _.-]+(?:\d{2,3}\s*(?:kbps?|k)|vbr))+$/i, '');
  }
  function seconds(value) {
    if (typeof value === 'string' && /^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(value)) {
      return value.split(':').reduce((n, part) => 60 * n + Number(part), 0);
    }
    return value == null || value === '' ? NaN : Number(value);
  }
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const trackNumber = value => parseInt(value, 10) || Number.MAX_SAFE_INTEGER;
  function tracks(data) {
    const groups = new Map();
    const files = Array.isArray(data.files) ? data.files.filter(file => validFile(file?.name)) : [];
    const originals = new Map(files.map(file => [file.name, file]));
    for (const file of files) {
      const type = suffix(file.name);
      if (!Object.hasOwn(mime, type) || truthy(file.private) || file.source === 'metadata') continue;
      const parent = validFile(file.original) ? originals.get(file.original) : undefined;
      // Use the original stem for derivatives, then collapse bitrate suffixes
      // across multiple originals representing the same base track.
      const key = stem(parent?.name ?? (validFile(file.original) ? file.original : file.name));
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, {key, files: []});
      groups.get(key).files.push({...file, type});
    }
    return Array.from(groups.values()).map(group => {
      group.files.sort((a, b) => priority[a.type] - priority[b.type] ||
        (Number(b.bitrate) || parseInt(b.format, 10) || 0) - (Number(a.bitrate) || parseInt(a.format, 10) || 0) ||
        compare(a.name, b.name));
      const get = key => group.files.map(file => file[key]).find(value => value != null && value !== '');
      const durationMs = Math.round(seconds(get('length')) * 1000);
      group.chapter = {id: group.key, title: (text(get('title')) || group.key.split('/').at(-1)).slice(0, 1024),
        artist: text(get('artist') || get('creator') || list(data.metadata.creator)[0]) || undefined,
        album: text(get('album') || data.metadata.title) || undefined,
        durationMs: Number.isSafeInteger(durationMs) && durationMs >= 0 ? durationMs : undefined,
        cover: {url: base + '/services/img/' + data.metadata.identifier}};
      group.order = trackNumber(get('track'));
      return group;
    }).sort((a, b) => a.order - b.order || compare(a.key, b.key)).slice(0, 10000);
  }
  return {
    async filters() {
      return {items: {
        collection: {title: '馆藏', default: 'all', options: collections},
        composer: {title: '作曲家', default: 'all', options: composers},
        sort: {title: '排序', default: 'latest', options: sorts},
      }};
    },
    async latest(input) { return search(input, 'latest'); },
    async search(input) { return search(input, 'latest'); },
    async detail({itemId}) {
      const data = await metadata(itemId);
      const entry = item(data.metadata);
      if (!entry) throw host.error('PARSE_ERROR', '条目缺少标题');
      return {...entry, trackCount: tracks(data).length};
    },
    async chapters(input) {
      const page = pageOf(input);
      const groups = tracks(await metadata(input.itemId));
      const offset = (page - 1) * trackPageSize;
      return {items: groups.slice(offset, offset + trackPageSize).map(group => group.chapter),
        nextPage: groups.length > offset + trackPageSize ? page + 1 : null};
    },
    async resolve({itemId, chapterId}) {
      const group = tracks(await metadata(itemId)).find(row => row.key === chapterId);
      if (!group) throw host.error('NOT_FOUND', '条目中没有该音轨');
      const byType = new Map();
      for (const file of group.files) if (!byType.has(file.type)) byType.set(file.type, file);
      return {kind: 'audio', sources: Array.from(byType.values()).map(file => ({
        id: file.type, label: file.type.toUpperCase(), mimeType: mime[file.type], expiresAt: null,
        url: base + '/download/' + itemId + '/' + file.name.split('/').map(encodeURIComponent).join('/'),
      }))};
    },
  };
}
