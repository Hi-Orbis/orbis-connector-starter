// Small, non-executing HTML reader for offline fixtures. Unsupported selector
// syntax fails explicitly so tests never pass because a rule was ignored.
const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const blockTags = new Set('address article aside blockquote dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header li main ol p pre section table tr ul'.split(' '));
const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', emsp: '\u2003', ensp: '\u2002'};

function decode(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (raw, key) => {
    if (key[0] !== '#') return Object.hasOwn(entities, key) ? entities[key] : raw;
    const cp = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : '\ufffd';
  });
}

function parse(source) {
  const root = {children: []}, stack = [root], nodes = [];
  const tokens = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[a-z](?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</gi;
  function finish(innerEnd, end) {
    const node = stack.pop();
    node.innerEnd = innerEnd; node.end = end;
  }
  let token;
  while ((token = tokens.exec(source))) {
    const [raw] = token, start = token.index;
    if (raw.startsWith('<!')) continue;
    const head = /^<(\/?)([\w:-]+)/.exec(raw);
    if (!head) { stack.at(-1).children.push(decode(raw)); continue; }
    const tag = head[2].toLowerCase();
    if (head[1]) {
      const i = stack.findLastIndex(n => n.tag === tag);
      if (i > 0) {
        while (stack.length - 1 > i) finish(start, start);
        finish(start, tokens.lastIndex);
      }
      continue;
    }
    const prev = stack.at(-1).tag;
    if ((prev === 'p' && blockTags.has(tag)) || (prev === tag && ['li','dt','dd','tr','td','option'].includes(tag))) finish(start, start);
    const attrs = Object.create(null);
    for (const a of raw.slice(head[0].length, -1).matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const name = a[1].toLowerCase();
      if (!(name in attrs)) attrs[name] = decode(a[2] ?? a[3] ?? a[4] ?? '');
    }
    const parent = stack.at(-1);
    const node = {tag, attrs, parent, children: [], start, inner: tokens.lastIndex, innerEnd: tokens.lastIndex, end: tokens.lastIndex};
    parent.children.push(node); nodes.push(node);
    if (voidTags.has(tag) || raw.endsWith('/>')) continue;
    stack.push(node);
    if (tag === 'script' || tag === 'style' || tag === 'textarea' || tag === 'title') {
      const close = new RegExp('</' + tag + '\\s*>', 'ig');
      close.lastIndex = tokens.lastIndex;
      const found = close.exec(source);
      const content = source.slice(node.inner, found?.index ?? source.length);
      node.children.push(tag === 'script' || tag === 'style' ? content : decode(content));
      tokens.lastIndex = found ? close.lastIndex : source.length;
      finish(found?.index ?? source.length, tokens.lastIndex);
    }
  }
  while (stack.length > 1) finish(source.length, source.length);
  return nodes;
}

const cssWords = /[ \t\r\n\f]+/;
function matchAttribute(actual, op, value) {
  if (actual === undefined) return false;
  switch (op) {
    case undefined: return true;
    case '=': return actual === value;
    case '|=': return actual === value || actual.startsWith(value + '-');
    case '~=': return value !== '' && actual.split(cssWords).includes(value);
    case '^=': return value !== '' && actual.startsWith(value);
    case '$=': return value !== '' && actual.endsWith(value);
    case '*=': return value !== '' && actual.includes(value);
  }
}
function unescapeCss(value) {
  return value.replace(/\\(?:([\da-f]{1,6})(?:\r\n|[ \t\r\n\f])?|(\r\n|[\s\S]))/gi, (_, hex, char) => {
    if (!hex) return /[\r\n\f]/.test(char) ? '' : char;
    const cp = parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : '\ufffd';
  });
}

function matchesSelector(selector) {
  const source = selector.trim();
  let i = 0;
  function invalid() { throw new Error('Unsupported fixture CSS: ' + selector); }
  function take(regex) {
    regex.lastIndex = i;
    const m = regex.exec(source);
    if (m) i = regex.lastIndex;
    return m;
  }
  function attribute(name) {
    const op = take(/([~|^$*]?=)\s*/y)?.[1];
    let value;
    if (op) {
      const quoted = take(/"((?:\\[\s\S]|[^"\\\r\n\f])*)"|'((?:\\[\s\S]|[^'\\\r\n\f])*)'/y);
      const raw = quoted ? quoted[1] ?? quoted[2] : take(/(?:[\w\u0080-\uFFFF-]|\\(?:[\da-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?|[^\r\n\f]))+/y)?.[0];
      if (raw === undefined) invalid();
      value = unescapeCss(raw);
    }
    if (!take(/\s*\]/y)) invalid();
    return n => matchAttribute(n.attrs[name], op, value);
  }
  function compound() {
    const start = i, tests = [];
    const tag = take(/[\w-]+|\*/y)?.[0].toLowerCase();
    if (tag && tag !== '*') tests.push(n => n.tag === tag);
    while (i < source.length) {
      const short = take(/([.#])([\w-]+)/y);
      if (short) {
        tests.push(short[1] === '#' ? n => n.attrs.id === short[2] : n => matchAttribute(n.attrs.class, '~=', short[2]));
      } else if (source[i] === '[') {
        const name = take(/\[\s*([\w:-]+)\s*/y)?.[1];
        if (!name) invalid();
        tests.push(attribute(name.toLowerCase()));
      } else if (take(/:not\(/iy)) {
        const excluded = list();
        if (!take(/\)/y)) invalid();
        tests.push(n => !excluded(n));
      } else break;
    }
    if (i === start) invalid();
    return n => tests.every(test => test(n));
  }
  function matches(n, group, end) {
    if (!n?.tag || !group[end].matches(n)) return false;
    if (end === 0) return true;
    if (group[end].child) return matches(n.parent, group, end - 1);
    for (let p = n.parent; p?.tag; p = p.parent) if (matches(p, group, end - 1)) return true;
    return false;
  }
  // Each :not() compiles its own list. Quoted delimiters inside attributes
  // are already consumed when this parser sees a comma or closing parenthesis.
  function list() {
    const groups = [];
    do {
      take(/\s*/y);
      const chain = [{matches: compound()}];
      for (;;) {
        const spaced = take(/\s+/y);
        if (i === source.length || source[i] === ',' || source[i] === ')') break;
        const child = !!take(/>\s*/y);
        if (!child && !spaced) invalid();
        chain.push({matches: compound(), child});
      }
      groups.push(chain);
    } while (take(/,/y));
    return node => groups.some(group => matches(node, group, group.length - 1));
  }
  const predicate = list();
  if (i !== source.length) invalid();
  return predicate;
}

const textOf = n => typeof n === 'string' ? n : n.children.map(textOf).join('');
const snapshot = (source, n) => ({
  text: textOf(n), html: source.slice(n.inner, n.innerEnd), outerHtml: source.slice(n.start, n.end), attrs: {...n.attrs},
});

// XPath subset: //tag, /tag, attribute presence/equality, /@attribute, /text().
function xpath(source, expression, nodes) {
  const path = expression.trim();
  const terminal = /\/(?:@([\w:-]+)|(text\(\)))$/.exec(path);
  const steps = terminal ? path.slice(0, terminal.index) : path;
  const step = /(\/\/|\/)(\*|[\w-]+)(?:\[@([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'))?\])?/y;
  let i = 0, selected;
  while (i < steps.length) {
    step.lastIndex = i;
    const m = step.exec(steps);
    if (!m) throw new Error('Unsupported fixture XPath: ' + expression);
    i = step.lastIndex;
    const prev = selected && new Set(selected);
    const value = m[4] ?? m[5];
    selected = nodes.filter(n => {
      if (m[2] !== '*' && m[2] !== n.tag) return false;
      if (m[3] && (!Object.hasOwn(n.attrs, m[3]) || (value !== undefined && n.attrs[m[3]] !== value))) return false;
      if (!prev) return m[1] === '//' || !n.parent.tag;
      if (m[1] === '/') return prev.has(n.parent);
      for (let p = n.parent; p?.tag; p = p.parent) if (prev.has(p)) return true;
      return false;
    });
  }
  if (!selected) throw new Error('Unsupported fixture XPath: ' + expression);
  const texts = selected.map(textOf);
  const attrs = terminal?.[1] ? selected.flatMap(n => Object.hasOwn(n.attrs, terminal[1]) ? [n.attrs[terminal[1]]] : []) : terminal?.[2] ? texts : [];
  return {text: texts[0] ?? '', texts, attr: attrs[0] ?? '', attrs, htmls: selected.map(n => source.slice(n.start, n.end))};
}

function blocks(nodes, selector, opts, allowed, unrestricted = false) {
  const root = selector ? nodes.find(matchesSelector(selector)) : nodes.find(n => n.tag === 'body') ?? nodes[0]?.parent;
  if (!root) return [];
  const result = [], remove = (opts.removeSelectors ?? []).map(matchesSelector);
  const boundaries = new Set('br p div section li h1 h2 h3 h4 h5 h6 blockquote tr'.split(' '));
  const placeholders = ['sloading.svg', 'loading.gif', 'book-cover-no.svg', 'nocover.jpg'];
  let paragraph = '';
  function flush() {
    const text = paragraph.replaceAll('\u00a0', ' ').trim();
    if (text) result.push({type: 'paragraph', text});
    paragraph = '';
  }
  function visit(n) {
    if (typeof n === 'string') { paragraph += n; return; }
    if (['script', 'style', 'template', 'noscript', 'iframe'].includes(n.tag) || remove.some(matches => matches(n))) return;
    if (n.tag === 'img') {
      for (const attr of opts.imageAttrs ?? ['data-src', 'data-original', 'data-echo', '_src', 'src']) {
        if (!n.attrs[attr]?.trim() || !URL.canParse(n.attrs[attr], opts.baseUrl)) continue;
        const url = new URL(n.attrs[attr], opts.baseUrl);
        if (!unrestricted && url.protocol === 'http:') url.protocol = 'https:';
        if (!allowed(url.href) || placeholders.includes(url.pathname.split('/').at(-1).toLowerCase())) continue;
        const referer = opts.referer && !/[\r\n]/.test(opts.referer) && allowed(opts.referer);
        flush();
        result.push({type: 'image', resource: {url: url.href, ...(referer ? {headers: {Referer: opts.referer}} : {})}});
        break;
      }
      return;
    }
    const boundary = boundaries.has(n.tag);
    if (boundary) flush();
    for (const child of n.children) visit(child);
    if (boundary) flush();
  }
  for (const child of root.children) visit(child);
  flush();
  return result;
}

export function createFixtureHtml(error, allowed, unrestricted = false) {
  const wrap = fn => async (content, ...args) => {
    try { return fn(content, parse(content), ...args); }
    catch (cause) { throw error('PARSE_ERROR', cause.message); }
  };
  return {
    select: wrap((s, nodes, q) => nodes.filter(matchesSelector(q)).map(n => snapshot(s, n))),
    first: wrap((s, nodes, q) => { const n = nodes.find(matchesSelector(q)); return n ? snapshot(s, n) : null; }),
    xpath: wrap((s, nodes, q) => xpath(s, q, nodes)),
    blocks: wrap((_, nodes, q, opts = {}) => blocks(nodes, q, opts, allowed, unrestricted)),
  };
}
