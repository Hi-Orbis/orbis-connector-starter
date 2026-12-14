// Gutendex supplies metadata; Project Gutenberg supplies the book.
// Public-domain selection is based on the edition, not just the author.
/** @param {import('../../sdk/fanfan.d.ts').Host} host */
export default function createPlugin(host) {
  const api = 'https://gutendex.com/books';
  const gutenberg = 'https://www.gutenberg.org';
  const languages = {en: '英语', zh: '中文', fr: '法语', de: '德语', ja: '日语', es: '西班牙语'};
  const topics = {
    fiction: '小说', 'science fiction': '科幻', philosophy: '哲学',
    mystery: '悬疑', history: '历史', poetry: '诗歌',
  };
  const sorts = {popular: '热门', ascending: '编号升序', descending: '编号降序'};
  const idPattern = /^[1-9]\d{0,9}$/;
  const sectionSize = 10000, chapterPageSize = 100;
  const rows = value => Array.isArray(value) ? value : [];
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const licensed = row => row?.copyright === false && (!row.media_type || row.media_type === 'Text');
  function idOf(id) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw host.error('BAD_INPUT', '电子书编号无效');
    return id;
  }
  function pageOf(input) {
    const page = input?.page ?? 1;
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw host.error('BAD_INPUT', '页码无效');
    return page;
  }
  function queryUrl(params) {
    return api + '?' + Object.entries({copyright: false, ...params})
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
  }
  function allowedUrl(url) {
    if (typeof url !== 'string') return '';
    const https = url.replace(/^http:\/\//i, 'https://').replace(/^https:\/\/gutenberg\.org(?=\/)/i, gutenberg);
    return /^https:\/\/(?:[a-z0-9-]+\.)+gutenberg\.org\/[^\s\\]+$/i.test(https) ? https : '';
  }
  async function request(url, charset) {
    const response = await host.request({url, ...(charset ? {charset} : {})});
    if (response.status === 403) throw host.error('ACCESS_DENIED', '上游拒绝访问这部作品');
    if (response.status === 429) throw host.error('RATE_LIMITED', '请求过于频繁，请稍后重试');
    if (response.status === 404) throw host.error('NOT_FOUND', '上游没有找到这部作品或该格式');
    if (response.status < 200 || response.status >= 300) throw host.error('HTTP_ERROR', '上游暂不可用，请稍后重试');
    return response;
  }
  async function json(url) {
    const response = await request(url);
    try { return JSON.parse(response.body); }
    catch { throw host.error('PARSE_ERROR', 'Gutendex 没有返回有效 JSON'); }
  }
  function formats(row, kind) {
    return Array.from(new Set(Object.entries(row.formats ?? {}).filter(([type]) => kind.test(type))
      .map(([, url]) => allowedUrl(url)).filter(Boolean)));
  }
  function item(row) {
    const id = String(row?.id);
    const title = clean(row?.title).slice(0, 1024);
    if (!licensed(row) || !idPattern.test(id) || !title) return null;
    const [cover] = formats(row, /^image\/(?:jpeg|png|webp)(?:;|$)/i);
    const authors = rows(row.authors).map(person => clean(person?.name).slice(0, 1024)).filter(Boolean).slice(0, 100);
    return {id, title, url: gutenberg + '/ebooks/' + id, ...(cover ? {cover: {url: cover}} : {}),
      authors, description: rows(row.summaries).map(clean).filter(Boolean).join('\n\n').slice(0, 65536),
      tags: rows(row.subjects).map(subject => clean(subject).slice(0, 64)).filter(Boolean).slice(0, 16)};
  }
  async function book(id) {
    idOf(id);
    const row = await json(api + '/' + id);
    if (String(row?.id) !== id) throw host.error('NOT_FOUND', '没有找到该版本');
    if (!licensed(row)) throw host.error('ACCESS_DENIED', '该版本未被标记为公有领域');
    if (!item(row)) throw host.error('PARSE_ERROR', '上游记录缺少书名');
    return row;
  }
  async function catalogue(input) {
    const page = pageOf(input), filter = input?.filter ?? {};
    const langs = rows(filter.language).filter(lang => Object.hasOwn(languages, lang)).join(',');
    const topic = filter.topic?.[0], sort = filter.sort?.[0];
    const data = await json(queryUrl({page, languages: langs, topic: Object.hasOwn(topics, topic) ? topic : undefined,
      sort: Object.hasOwn(sorts, sort) ? sort : 'popular', search: clean(input?.query).slice(0, 200)}));
    if (!Array.isArray(data?.results)) throw host.error('PARSE_ERROR', 'Gutendex 搜索结果缺少条目');
    const items = Array.from(new Map(data.results.map(item).filter(Boolean).map(row => [row.id, row])).values());
    return {items, nextPage: data.next && page < 1000000 ? page + 1 : null};
  }
  function boilerplate(text) {
    const start = /\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]{0,600}?\*{3}/i.exec(text);
    if (start) text = text.slice(start.index + start[0].length);
    const end = /\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]{0,600}?\*{3}/i.exec(text);
    return (end ? text.slice(0, end.index) : text).trim();
  }
  const isHeading = line => /^(?:(?:chapter|book|part|act)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s|[.：:—–-]|$)|第[\d〇零一二三四五六七八九十百千萬万兩两]+[章回卷部])/i.test(line) && line.length <= 150;
  const headingKey = name => name.replace(/[.：:—–-]+$/, '').toLowerCase().replace(/\s+/g, ' ');
  function blocks(text, preserveLines) {
    return text.split(/\n[\t ]*\n+/).map(part =>
      preserveLines ? part.trim() : part.replace(/[\t ]*\n[\t ]*/g, ' ').trim()).filter(Boolean);
  }
  function textEvents(text, preserveLines) {
    const lines = text.split('\n');
    const events = [];
    let block = [];
    const flush = () => {
      for (const text of blocks(block.join('\n'), preserveLines)) events.push({text});
      block = [];
    };
    for (const raw of lines) {
      const line = raw.trim();
      if (isHeading(line)) { flush(); events.push({heading: line}); }
      else block.push(raw);
    }
    flush();
    return events;
  }
  async function htmlEvents(raw) {
    // Strip boilerplate as text after HTML parsing, so markup around a marker
    // does not leak into the reader. The host never evaluates HTML scripts.
    const chunks = await host.html.blocks(raw, 'body', {
      removeSelectors: ['.pg-boilerplate', '#pg-header', '#pg-footer', '#toc', '.toc', 'nav'],
    });
    const body = boilerplate(chunks.filter(b => b.type === 'paragraph').map(b => b.text).join('\n\n'));
    return body.split(/\n[\t ]*\n+/).map(part => part.trim()).filter(Boolean)
      .map(text => isHeading(text) ? {heading: text} : {text});
  }
  async function events(row) {
    const urls = [
      ...formats(row, /^text\/plain\s*;.*charset\s*=\s*["']?utf-?8/i),
      ...formats(row, /^text\/plain\s*$/i).filter(url => /(?:utf-?8|pg\d+\.txt)/i.test(url)),
    ];
    const html = formats(row, /^text\/html(?:;|$)/i);
    const poetry = [...rows(row.subjects), ...rows(row.bookshelves)].some(value => /\bpoetry\b/i.test(value));
    if (!urls.length && !html.length) throw host.error('NOT_FOUND', '该版本没有可读的 UTF-8 或 HTML 格式');
    for (const [url, isHtml] of [...new Set(urls)].map(url => [url, false]).concat(html.map(url => [url, true]))) {
      let reply;
      try { reply = await request(url, 'utf-8'); }
      catch (error) {
        if (error.code === 'NOT_FOUND') continue;
        throw error;
      }
      const raw = reply.body.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
      const isMarkup = /^\s*<(?:!doctype\s+html|html\b)/i.test(raw);
      // Do not present an upstream HTML error page as plain-text prose.
      if (!isHtml && isMarkup) continue;
      const parsed = isHtml ? await htmlEvents(raw) : textEvents(boilerplate(raw), poetry);
      if (parsed.some(event => event.text)) return parsed;
    }
    throw host.error('PARSE_ERROR', '电子书没有可显示的正文，请尝试其他版本');
  }
  function fingerprint(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(36);
  }
  function split(events) {
    const sections = [];
    let heading = '', content = [], length = 0;
    function emit() {
      if (!content.length) return;
      sections.push({heading, content});
      content = [];
      length = 0;
    }
    // Tables of contents often repeat heading-only lines. Empty headings
    // never become chapters. Remove a leading printed TOC only if its headings
    // recur in the work, otherwise preserve the edition's front matter.
    const firstHeading = events.findIndex(event => event.heading);
    if (firstHeading > 0 && events.slice(0, firstHeading).some(event => /^(?:table of contents|contents|目录|目次)\s*$/i.test(event.text ?? ''))) {
      const duplicate = events.findIndex((event, i) => i > firstHeading &&
        event.heading && headingKey(event.heading) === headingKey(events[firstHeading].heading));
      if (duplicate > firstHeading) events = events.slice(duplicate);
    }
    for (const event of events) {
      if (event.heading) {
        emit();
        heading = event.heading;
        continue;
      }
      let text = event.text?.replaceAll('<!--image-->', '');
      if (!text) continue;
      if (length && length + text.length > sectionSize) emit();
      while (text.length > sectionSize) {
        let cut = text.lastIndexOf(' ', sectionSize);
        if (cut < sectionSize / 2) cut = sectionSize;
        // Do not split a Unicode surrogate pair in CJK/emoji fallback sections.
        if (/[\ud800-\udbff]/.test(text[cut - 1])) cut--;
        content.push(text.slice(0, cut)); emit();
        text = text.slice(cut).trimStart();
      }
      if (text) { content.push(text); length += text.length + 1; }
    }
    emit();
    const seen = new Map(), parts = new Map();
    return sections.map(({heading, content}, index) => {
      const stem = fingerprint(heading + '\n' + content[0].slice(0, 240) + '\n' + content.at(-1).slice(-120));
      const occurrence = (seen.get(stem) ?? 0) + 1;
      seen.set(stem, occurrence);
      const last = index > 0 ? sections[index - 1].heading : null;
      const part = heading && last === heading ? (parts.get(heading) ?? 1) + 1 : 1;
      parts.set(heading, part);
      const title = heading ? heading + (part === 1 ? '' : '（续 ' + part + '）') : '第 ' + (index + 1) + ' 节';
      return {id: 's-' + stem + (occurrence > 1 ? '-' + occurrence : ''), title, content};
    });
  }
  function epubUrl(row) {
    return formats(row, /^application\/epub\+zip(?:;|$)/i)[0];
  }
  return {
    async filters() {
      return {items: {
        language: {title: '语言', default: '', min: 0, max: 6, options: languages},
        topic: {title: '主题', default: '', options: topics},
        sort: {title: '排序', default: 'popular', options: sorts},
      }};
    },
    latest: catalogue,
    search: catalogue,
    async recommend({itemId}) {
      const row = await book(itemId);
      const author = clean(rows(row.authors)[0]?.name);
      const subject = clean(rows(row.subjects)[0]);
      const candidates = [];
      if (author) {
        const data = await json(queryUrl({search: author}));
        candidates.push(...rows(data.results).filter(result => rows(result.authors).some(person => clean(person?.name) === author)));
      }
      if (candidates.filter(result => licensed(result) && String(result.id) !== itemId).length < 3 && subject) {
        const data = await json(queryUrl({topic: subject}));
        candidates.push(...rows(data.results));
      }
      const picks = Array.from(new Map(candidates.map(item).filter(result => result && result.id !== itemId)
        .map(result => [result.id, result])).values()).slice(0, 3);
      return {ok: true, message: picks.length ? '可在来源中搜索：' +
        picks.map(result => '《' + result.title.slice(0, 70) + '》').join('、') : '暂未找到同作者或同主题的公版作品'};
    },
    async detail({itemId}) { return item(await book(itemId)); },
    async chapters(input) {
      const page = pageOf(input);
      const row = await book(input.itemId);
      const all = epubUrl(row) ? [{id: 'epub', title: '全本 EPUB（原生排版与插图）'}] : [];
      try {
        const sections = split(await events(row));
        all.push(...sections.slice(0, 10000 - all.length));
      } catch (error) {
        // A missing or unreadable text edition does not invalidate a separate EPUB.
        if (!all.length || !['NOT_FOUND', 'PARSE_ERROR'].includes(error.code)) throw error;
      }
      const offset = (page - 1) * chapterPageSize;
      return {items: all.slice(offset, offset + chapterPageSize).map(({id, title}) => ({id, title})),
        nextPage: all.length > offset + chapterPageSize ? page + 1 : null};
    },
    async read({itemId, chapterId}) {
      const row = await book(itemId);
      if (chapterId === 'epub') {
        const url = epubUrl(row);
        if (!url) throw host.error('NOT_FOUND', '该版本没有 EPUB 文件');
        return {kind: 'ebook', format: 'epub', resource: {url}, filename: 'pg' + itemId + '.epub'};
      }
      const section = split(await events(row)).find(value => value.id === chapterId);
      if (!section) throw host.error('NOT_FOUND', '该版本没有这一个章节');
      return {kind: 'novel', blocks: section.content.map(text => ({type: 'paragraph', text}))};
    },
  };
}
