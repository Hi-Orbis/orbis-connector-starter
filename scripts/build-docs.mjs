import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';

const {values} = parseArgs({options: {'site-dir': {type: 'string', default: '_docs'}}});
const out = resolve(values['site-dir']);
const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const [overview, tutorial, rules, types, style, client] = await Promise.all([
  'README.md', 'docs/TUTORIAL.md', 'AGENTS.md', 'sdk/fanfan.d.ts', 'scripts/docs.css', 'scripts/docs.js'
].map(read));

const prompt = `# One-Shot Orbis Connector Prompt
系统：你是 Orbis 0.1 连接器开发者。遵循下方契约，生成可直接打包的原生插件。
任务：根据我提供的脱敏 HTML 或 JSON 实现搜索 → 详情 → 目录 → 阅读或播放。
来源名称、反向域名 ID、授权 HTTPS origin、媒体类型：[填写]
样本：附每一步请求的路径、方法、参数、响应，以及末页和错误响应。
缺少关键数据时只列出缺失样本，不臆造地址、字段、授权、测试结果或内容。

${rules.trim()}

## manifest.json 示例（严格 JSON，按实际情况替换）
{
  "id": "org.example.books",
  "name": "我的书库",
  "version": "1.0.0",
  "apiVersion": "0.1",
  "mediaType": "novel",
  "entry": "index.js",
  "languages": ["zh-CN"],
  "author": "Example",
  "license": "UNLICENSED",
  "features": [],
  "permissions": {"network":{"origins":["https://books.example.com"]}}
}
id 至少三段，每段以小写字母开头；版本为三段非负整数，无多余前导零。
mediaType 只能是 novel、manga、video 或 audio。novel-html 和 novel-ebook 都使用 novel。
languages 非空。permissions 仅 network；baseUrl 及 mirrors 如有也要匹配白名单。

## Host 签名（仅供参考，输出普通 JS）
${types.match(/export type Charset = (.*);/)[0].slice(7)}
type NovelBlock = {type:'paragraph'; text:string} | {type:'image'; resource:{url:string}};
${types.slice(types.indexOf('export interface Request'), types.indexOf('export type MetadataScalar'))
  .replace(/\/\*\*.*?\*\/\s*/gs, '').replaceAll('export ', '')
  .replace(/interface (?!Host\b|HostCrypto\b|HostHtml\b)[^{]+\{[^{}]+\}/g, s => s.replace(/\s+/g,' ')).trim()}

## 常见错误自查
- export default function createPlugin(host) 同步返回对象，方法均为 async；不依赖跨调用状态。
- await host.request({url}) 后检查 status，读取 body 字符串；没有 response.json()。
- JSON.parse 失败抛 host.error('PARSE_ERROR', '说明')；不执行网页脚本。
- await host.html.select(html, css) 返回快照数组；first 可能为 null。
- 从 node.attrs.href 取链接，不用 getAttribute。xpath 返回 texts、attrs 等字段。
- 正文用 await host.html.blocks(html, selector, {baseUrl: pageUrl})，保留图文顺序。
- 路径示例：仅接受站内根路径 /^\\/(?!\\/)[a-zA-Z0-9_/-]+$/，通过后拼接固定 origin。
- 简单相对文件名可用已知目录前缀拼接；拒绝 ..、反斜线、协议相对地址和未知域名。
- 中文查询 await host.charset.encodeComponent(query, 'gbk')，勿二次编码；
  表单用 await host.charset.encodeForm(fields, 'gbk')，另设请求 charset 和 Content-Type。
- search({query,page}) → {items:[{id,title,url}],nextPage}，cover 如有则为 {url}。
- detail({itemId}) → 同一 Item 加 description 和 authors 字符串数组。
- chapters({itemId,page}) → {items:[{id,title}],nextPage}，有下一页才返回递增页码。
- read({itemId,chapterId}) → {kind:'novel',blocks:[{type:'paragraph',text}]}，
  或 {kind:'manga',pages:[{url}]}；不得以空数组伪装成功。
- 整本文件按 novel-ebook 模板交付：chapters 列可用版本，read 返回
  {kind:'ebook',format:'epub',resource:{url,headers:{Referer:detailUrl}},filename:'42.epub'}。
  仅支持 epub、txt，过滤 PDF、MOBI、AZW3。不要在 JS 中下载或解压全书。
- 切换镜像时以当前 baseUrl 解析详情、登录和下载地址。需要登录时声明 account，
  用 loginUi 返回 webLoginUrl 和 captureWebCookies:true，由宿主为同源下载携带会话。
- resolve({itemId,chapterId}) → {kind:'video',sources,subtitles:[]} 或 {kind:'audio',sources}。
- 每条流含 id、label、url、mimeType、expiresAt（Unix 毫秒或 null）。
- 视频示例 video/mp4，音频 audio/mpeg，HLS application/vnd.apple.mpegurl；试听标 trial:true。
- 401 → AUTH_REQUIRED，403 → ACCESS_DENIED，404 → NOT_FOUND，429 → RATE_LIMITED。

输出：依次给出 manifest.json 和 index.js 两个完整代码块，不要省略实现或输出 TypeScript。`;

const fence = (lang, code) => '```' + lang + '\n' + code.trimEnd() + '\n```';
const examples = await Promise.all(['novel-html','novel-ebook','novel','manga','video','audio'].map(async name => {
  const root = 'templates/' + name + '/';
  return '## ' + name + '\n\nmanifest.json\n' + fence('json', await read(root + 'manifest.json')) +
    '\n\nindex.js\n' + fence('js', await read(root + 'index.js'));
}));
const full = `把下面这段提示词连同目标站点的脱敏 HTML 或 JSON 样本一起发给 ChatGPT / Claude / DeepSeek / Gemini，生成 manifest.json 与 index.js。

${prompt}

## Orbis 0.1 · sdk/fanfan.d.ts
\`\`\`ts
${types}
\`\`\`

## 诊断
BAD_INPUT 检查输入；UNSUPPORTED_METHOD 核对能力；OUTPUT_INVALID 核对返回结构。
PERMISSION_DENIED 核对域名；NETWORK_ERROR 检查网络；HTTP_ERROR 检查状态码。
TIMEOUT 检查响应时间；CANCELLED 停止请求；RATE_LIMITED 遵守 retryAfterMs。
AUTH_REQUIRED 请登录；CAPTCHA_REQUIRED 交由用户验证；ACCESS_DENIED 停止访问。
NOT_FOUND 核对来源 ID；PARSE_ERROR 更新脱敏样本与字段映射。

以下为离线参考模板，示例域名没有线上服务。仅采用与你的媒体类型匹配的一组。

${examples.join('\n\n')}

## 既有单文件 JavaScript 扩展格式兼容
${tutorial.split('<a id="compat"></a>')[1].split('\n').slice(3).join('\n')}`;

const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const toc = [], sources = new Set();
function href(path) {
  path = path.replace(/^\.\.?\//, '');
  if (/^(#|https:\/\/)/.test(path)) return path;
  if (path.startsWith('docs/TUTORIAL.md')) return path.split('.md')[1] || '#tutorial';
  if (path === 'sdk/fanfan.d.ts') return '#types';
  if (path === 'AGENTS.md') return '#ai';
  if (path === 'index.json' || path === 'dist/') return './index.json';
  if (/^plugins\/[\w-]+\/$/.test(path)) path += 'index.js';
  if (!/^(LICENSE|SECURITY\.md|CONTRIBUTING\.md|sdk\/host-helpers\.mjs|(?:plugins|templates)\/[\w-]+\/index\.js)$/.test(path))
    throw Error('Unknown documentation link: ' + path);
  sources.add(path);
  return './' + path.replaceAll('/', '-') + '.txt';
}
function inline(s) {
  return s.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g).map((part,i) => {
    if (!(i % 2)) return esc(part);
    if (part.startsWith('`')) return '<code>' + esc(part.slice(1,-1)) + '</code>';
    if (part.startsWith('**')) return '<strong>' + inline(part.slice(2,-2)) + '</strong>';
    const [label,path] = part.slice(1,-1).split('](');
    return `<a href="${esc(href(path))}">${esc(label)}</a>`;
  }).join('');
}
function block(code, lang, id = '') {
  return `<div class="snippet"><div class="bar">${esc(lang)}<button data-copy>复制</button></div><pre><code${id ? ' id="'+id+'"' : ''}>${esc(code)}</code></pre></div>`;
}
function heading(level, title, id) {
  toc.push({level, title, id});
  return `<h${level} id="${id}"><a href="#${id}">${inline(title)}</a></h${level}>`;
}
// Render the Markdown subset used by the two handbooks. Raw HTML is always text.
function markdown(source, prefix) {
  const lines = source.split(/\r?\n/), html = [];
  let pending, parent = prefix, sub = 0, count = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const anchor = line.match(/^<a id="([\p{L}\w-]+)"><\/a>$/u);
    const h = line.match(/^(#{1,6}) (.+)$/);
    if (anchor) {
      if (pending) html.push(`<span id="${pending}"></span>`);
      pending = anchor[1];
    } else if (h) {
      const level = h[1].length;
      if (level === 2) { parent = pending || prefix + '-' + ++count; sub = 0; }
      html.push(heading(level,h[2],level === 1 ? prefix : level === 2 ? parent : parent + '-' + ++sub));
      pending = null;
    } else if (line.startsWith('```')) {
      const start = ++i;
      while (i < lines.length && lines[i].trim() !== '```') i++;
      if (i === lines.length) throw Error('Unclosed code fence');
      html.push(block(lines.slice(start,i).join('\n'),line.slice(3)));
    } else if (line.startsWith('|') && /^\|[\s:|-]+\|$/.test(lines[i+1])) {
      const row = (s, tag) => '<tr>' + s.trim().slice(1,-1).split(/(?<!\\)\|/).map(cell =>
        `<${tag}>${inline(cell.trim().replaceAll('\\|','|'))}</${tag}>`).join('') + '</tr>';
      html.push('<div class="table"><table><thead>',row(line,'th'),'</thead><tbody>');
      i++;
      while (lines[i+1]?.startsWith('|')) html.push(row(lines[++i],'td'));
      html.push('</tbody></table></div>');
    } else if (/^(- |\d+\. )/.test(line)) {
      const tag = line.startsWith('-') ? 'ul' : 'ol';
      html.push('<'+tag+'>');
      do html.push('<li>'+inline(lines[i].replace(/^(- |\d+\. )/,''))+'</li>');
      while (/^(- |\d+\. )/.test(lines[++i]));
      i--;
      html.push('</'+tag+'>');
    } else if (line.startsWith('>')) html.push('<blockquote>'+inline(line.slice(1))+'</blockquote>');
    else html.push('<p>'+inline(line)+'</p>');
  }
  return html.join('\n');
}

// Replace the GitHub banner and workflow badges with a searchable notebook heading.
const intro = overview.replace(/^<!-- github-only -->[\s\S]*?<!-- \/github-only -->/, '# Orbis Open Connector SDK');
const body = markdown(intro,'overview') + markdown(tutorial,'tutorial') +
  heading(2,'AI 辅助开发 (llms.txt)','ai') +
  '<p>复制提示词，填入来源信息并附上脱敏样本。也可下载 <a href="./llms.txt">文档索引</a> 或 <a href="./llms-full.txt">完整上下文与六种模板</a>。</p>' +
  block(prompt,'系统与任务提示词','prompt') + heading(2,'类型契约 (0.1 d.ts)','types') + block(types,'TypeScript');
const links = toc.map(({id,title,level}) => {
  const group = {overview:'入门',tutorial:'开发教程',ai:'参考资料'}[id];
  return (group ? '<small>'+group+'</small>' : '') +
    `<a class="l${level}" href="#${id}">${esc(id === 'overview' ? '概览 · README' : title.replaceAll('`',''))}</a>`;
}).join('');
const html = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Orbis · 连接器开发手册</title>
<link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png">
<link rel="icon" type="image/svg+xml" sizes="any" href="./favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
<style>${style}</style>
<header>
  <button id="menu" aria-controls="toc" aria-expanded="false">目录</button>
  <a class="brand" href="#overview" aria-label="Orbis 开发手册"><img src="./icon-192.png" alt="Orbis" width="34" height="34"> Orbis <span>开发手册</span></a>
  <div class="search"><input type="search" placeholder="搜索章节或关键词" aria-label="搜索文档"><div id="results" hidden></div></div>
  <button id="theme" aria-label="切换明暗主题">◐</button>
  <a class="full" href="./llms-full.txt">llms-full.txt ↗</a>
  <button id="copy">复制 AI 开发提示词</button>
</header>
<div class="layout"><nav id="toc">${links}</nav><main>${body}</main></div>
<div role="status" hidden></div><script>${client}</script></html>`;
const index = `# Orbis Open Connector Starter

> 用公开 HTTPS 来源和 Orbis 0.1 沙箱开发书籍、漫画、视频与音频连接器。

## 入口
- [开发手册](./)
- [提示词、完整契约与六种模板](./llms-full.txt)
- [整本 EPUB/TXT：novel-ebook 模板，read 返回 kind: 'ebook'](./templates-novel-ebook-index.js.txt)
- [订阅索引](./index.json)

## 章节
${toc.filter(x => x.level <= 2).map(x => '- ['+x.title+'](./#'+x.id+')').join('\n')}
`;
await mkdir(out, {recursive:true});
const write = (file, data) => writeFile(resolve(out,file),data);
await Promise.all([write('index.html',html),write('llms.txt',index),write('llms-full.txt',full),
  ...['favicon.svg','apple-touch-icon.png','icon-192.png'].map(file =>
    copyFile(new URL('../assets/' + file, import.meta.url), resolve(out,file))),
  ...Array.from(sources, async path => write(href(path),await read(path)))]);
console.log('Built Orbis handbook:', values['site-dir']);
