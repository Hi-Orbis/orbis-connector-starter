import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {locales} from './docs-locales.mjs';
import {zipStore} from '../market/zip.mjs';

const {values} = parseArgs({options: {'site-dir': {type: 'string', default: '_docs'}}});
const out = resolve(values['site-dir']);
const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const readBytes = file => readFile(new URL('../' + file, import.meta.url));
const [rules, types, changelog, style, client, skillMd, skillCheatsheet, skillMdBytes, skillCheatsheetBytes] = await Promise.all([
  read('AGENTS.md'),
  read('sdk/fanfan.d.ts'),
  read('CHANGELOG.md'),
  read('scripts/docs.css'),
  read('scripts/docs.js'),
  read('skills/orbis-plugin-dev/SKILL.md'),
  read('skills/orbis-plugin-dev/references/api-cheatsheet.md'),
  readBytes('skills/orbis-plugin-dev/SKILL.md'),
  readBytes('skills/orbis-plugin-dev/references/api-cheatsheet.md'),
]);
const changelogBody = changelog.replace(/^# .*\r?\n+/, '').replace(/^## /gm, '### ');
const skillZip = zipStore([
  {name: 'orbis-plugin-dev/SKILL.md', data: skillMdBytes},
  {name: 'orbis-plugin-dev/references/api-cheatsheet.md', data: skillCheatsheetBytes},
]);

const host = `${types.match(/export type Charset = (.*);/)[0].slice(7)}
type NovelBlock = {type:'paragraph'; text:string; paraId?:string; commentCount?:number} | {type:'image'; resource:{url:string}};
${types.slice(types.indexOf('export interface Request'), types.indexOf('export type MetadataScalar'))
  .replace(/\/\*\*.*?\*\/\s*/gs, '').replaceAll('export ', '')
  .replace(/interface (?!Host\b|HostCache\b|HostCrypto\b|HostHtml\b|HostStorage\b|HostCookies\b|HostRuntime\b)[^{]+\{[^{}]+\}/g, s => s.replace(/\s+/g,' ')).trim()}`;

const fence = (lang, code) => '```' + lang + '\n' + code.trimEnd() + '\n```';
const examples = await Promise.all(['novel-html','novel-ebook','novel','manga','video','audio','custom-protocol','rating-provider'].map(async name => {
  const root = 'templates/' + name + '/';
  return '## ' + name + '\n\nmanifest.json\n' + fence('json', await read(root + 'manifest.json')) +
    '\n\nindex.js\n' + fence('js', await read(root + 'index.js'));
}));

const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sources = new Set();
const site = 'https://hi-orbis.github.io/orbis-connector-starter/';
const repoUrl = 'https://github.com/Hi-Orbis/orbis-connector-starter';
const skillInstallCmd = `curl -fsSL ${site}orbis-plugin-dev-skill.zip -o orbis-plugin-dev-skill.zip && unzip -o orbis-plugin-dev-skill.zip -d ~/.claude/skills/`;

function href(path) {
  path = path.replace(/^\.\.?\//, '');
  if (path.startsWith(site + '?lang=')) return new URL(path).hash || '#tutorial';
  if (path.startsWith(site)) return './' + path.slice(site.length);
  if (/^(#|https:\/\/)/.test(path)) return path;
  if (path.startsWith('docs/TUTORIAL.md')) return path.split('.md')[1] || '#tutorial';
  if (path === 'sdk/fanfan.d.ts') return '#types';
  if (path === 'AGENTS.md') return '#ai';
  if (path === 'CHANGELOG.md') return '#changelog';
  if (path === 'index.json' || path === 'dist/') return './index.json';
  if (/^skills\/orbis-plugin-dev\/(?:SKILL\.md|references\/api-cheatsheet\.md)$/.test(path)) return './' + path;
  if (/^plugins\/[\w-]+\/$/.test(path)) path += 'index.js';
  if (!/^(LICENSE|SECURITY\.md|CONTRIBUTING\.md|sdk\/host-helpers\.mjs|(?:plugins|templates)\/[\w-]+\/(?:index\.js|README\.md))$/.test(path))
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
    return `<a href="${esc(href(path))}">${inline(label)}</a>`;
  }).join('');
}
function renderer(ui) {
  const toc = [];
  function block(code, lang, id = '') {
    return `<div class="snippet"><div class="bar">${esc(lang)}<button data-copy>${esc(ui.copy)}</button></div><pre><code${id ? ' id="'+id+'"' : ''}>${esc(code)}</code></pre></div>`;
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
  return {toc, markdown, heading, block};
}

const languages = Object.keys(locales);
const suffix = lang => lang === 'zh-CN' ? '' : '-' + lang;
const options = languages.map(lang =>
  `<option lang="${lang}" value="${lang}">${locales[lang].short}</option>`).join('');
const alternatives = file => languages.map(lang =>
  `[${locales[lang].name}](./${file}${suffix(lang)}.txt)`).join(' · ');

async function render(lang) {
  const ui = locales[lang], cn = lang === 'zh-CN';
  const [overview, tutorial, template] = await Promise.all([
    cn ? 'README.md' : `docs/README.${lang}.md`,
    cn ? 'docs/TUTORIAL.md' : `docs/TUTORIAL.${lang}.md`,
    `scripts/docs-prompts/${lang}.txt`
  ].map(read));
  const manifest = {
    id:'org.example.books', name:ui.library, version:'1.0.0', apiVersion:'0.1', mediaType:'novel',
    entry:'index.js', languages:[lang], author:'Example', license:'UNLICENSED', features:[],
    permissions:{network:{origins:['https://books.example.com']}}
  };
  const prompt = template.trim().replace('{{rules}}', () => rules.trim())
    .replace('{{manifest}}', JSON.stringify(manifest,null,2)).replace('{{host}}', () => host);
  const indexFile = 'llms' + suffix(lang) + '.txt', fullFile = 'llms-full' + suffix(lang) + '.txt';
  const {toc, markdown, heading, block} = renderer(ui);
  const [resources, summary, ...intro] = overview
    .replace(/<!-- github-only -->[\s\S]*?<!-- \/github-only -->\s*/g, '')
    .trim()
    .split(/\r?\n\r?\n/);
  const buildQuickstartCard = () => {
    const bodyHtml = esc(ui.quickstartBody).replace(
      '{repo}',
      `<code id="quickstart-url">${esc(repoUrl)}</code>`,
    );
    return `<section class="quickstart-card" aria-label="${esc(ui.quickstartTitle)}">` +
      `<div class="quickstart-head">` +
        `<span class="quickstart-badge">${esc(ui.quickstartBadge)}</span>` +
        `<p class="quickstart-title">${esc(ui.quickstartTitle)}</p>` +
      `</div>` +
      `<p class="quickstart-body">${bodyHtml}</p>` +
      `<div class="quickstart-actions">` +
        `<button type="button" class="quickstart-btn primary" data-copy-id="quickstart-url">${esc(ui.quickstartCopyUrl)}</button>` +
        `<button type="button" class="quickstart-btn" data-copy-id="quickstart-wish" title="${esc(ui.quickstartWishText)}">${esc(ui.quickstartCopyWish)}</button>` +
      `</div>` +
      `<code id="quickstart-wish" hidden>${esc(ui.quickstartWishText)}</code>` +
    `</section>`;
  };
  const buildSkillSection = () => heading(2, ui.skill, 'skill') +
    `<div class="skill-card">` +
      `<p>${esc(ui.skillIntro)}</p>` +
      `<div class="skill-actions">` +
        `<button type="button" class="skill-btn primary" data-copy-id="skill-md">${esc(ui.skillCopy)}</button>` +
        `<a class="skill-btn" href="./orbis-plugin-dev-skill.zip" download>${esc(ui.skillZip)}</a>` +
        `<a class="skill-btn" href="./skills/orbis-plugin-dev/SKILL.md" download="SKILL.md">${esc(ui.skillMdDownload)}</a>` +
        `<a class="skill-btn" href="./skills/orbis-plugin-dev/references/api-cheatsheet.md">${esc(ui.skillCheatsheet)}</a>` +
      `</div>` +
      `<p class="skill-note">${esc(ui.skillInstallLabel)}</p>` +
      block(skillInstallCmd, 'sh') +
    `</div>` +
    block(skillMd.trimEnd(), 'SKILL.md', 'skill-md');
  const body = heading(1,'Orbis Open Connector SDK','overview') + buildQuickstartCard() + `<p>${inline(summary)}</p>` +
    `<div class="resources">${resources.split(' · ').map(inline).join('')}</div>` +
    markdown(intro.join('\n\n'),'overview') + markdown(tutorial,'tutorial') +
    buildSkillSection() +
    heading(2,ui.changelog + ' (v1.4.0)','changelog') + markdown(changelogBody,'changelog') +
    heading(2,ui.ai + ' (llms.txt)','ai') +
    `<p>${ui.instructions} <a href="./${indexFile}">${ui.index}</a> · <a href="./${fullFile}">${ui.full}</a></p>` +
    block(prompt,ui.prompt,'prompt') + heading(2,ui.types + ' (0.1 d.ts)','types') + block(types,'TypeScript');
  const links = toc.map(({id,title,level}) => {
    const group = ui.groups[['overview','tutorial','skill'].indexOf(id)];
    const label = id === 'overview' ? ui.overview : title.replaceAll('`','');
    return (group ? '<small>'+group+'</small>' : '') +
      `<a class="l${level}" href="#${id}">${esc(label)}</a>`;
  }).join('');
  const page = `<header>
  <button id="menu" aria-controls="toc" aria-expanded="false">${ui.menu}</button>
  <a class="brand" href="#overview" aria-label="Orbis ${ui.brand}"><img src="./icon-192.png" alt="Orbis" width="34" height="34"> Orbis <span>${ui.brand}</span></a>
  <div class="search"><input type="search" placeholder="${ui.search}" data-short="${ui.find}" aria-label="${ui.search}" aria-controls="results"><div id="results" data-empty="${ui.empty}" hidden></div></div>
  <select id="lang" aria-label="${ui.language}">${options}</select>
  <button id="theme" aria-label="${ui.theme}">◐</button>
  <a class="full" href="./${fullFile}" aria-label="${ui.full}" title="${fullFile}">llms<span>${fullFile.slice(4)}</span> ↗</a>
  <button id="copy">${ui.action}</button>
</header>
<div class="layout"><nav id="toc" aria-label="${ui.menu}">${links}</nav><main>${body}</main></div>
<div role="status" data-ready="${esc(ui.ready)}" data-copied="${esc(ui.copied)}" data-skill-copied="${esc(ui.skillCopied)}" data-quickstart-url-copied="${esc(ui.quickstartUrlCopied)}" data-quickstart-wish-copied="${esc(ui.quickstartWishCopied)}" data-manual="${esc(ui.manual)}" hidden></div>`;

  const guide = './?lang=' + lang;
  const index = `# Orbis Open Connector Starter

> ${ui.summary}

${alternatives('llms')}

## ${ui.links}
- [${ui.brand}](${guide})${cn ? ' · [Orbis](./)' : ''}
- [${ui.changelog} (v1.4.0)](./CHANGELOG.md)
- [${ui.skill}](./skills/orbis-plugin-dev/SKILL.md) · [orbis-plugin-dev-skill.zip](./orbis-plugin-dev-skill.zip) · [api-cheatsheet.md](./skills/orbis-plugin-dev/references/api-cheatsheet.md)
- [${ui.full}](./${fullFile})
- [${ui.ebook} · novel-ebook · read → kind: 'ebook'](./templates-novel-ebook-index.js.txt)
- [${ui.catalog}](./index.json)

## ${ui.chapters}
${toc.filter(x => x.level <= 2).map(x => `- [${x.title}](${guide}#${x.id})`).join('\n')}
`;
  const compat = tutorial.split('<a id="compat"></a>')[1].trim();
  const full = `# Orbis · ${ui.full}

${alternatives('llms-full')}

${ui.instructions}

${prompt}

## Orbis 0.1 · sdk/fanfan.d.ts
${fence('ts', types)}

${ui.examples}

${examples.join('\n\n')}

${compat}
`;
  await Promise.all([write(indexFile,index), write(fullFile,full)]);
  return [lang,{title:'Orbis · ' + ui.title, page}];
}

await mkdir(resolve(out, 'skills/orbis-plugin-dev/references'), {recursive:true});
const write = (file, data) => writeFile(resolve(out,file),data);
const {'zh-CN': first, ...translations} = Object.fromEntries(await Promise.all(languages.map(render)));
// Inert, escaped HTML keeps file:// builds self-contained, with just one active set of anchor IDs.
const payload = JSON.stringify(translations).replaceAll('<','\\u003c');
const html = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${first.title}</title>
<link rel="icon" type="image/png" sizes="192x192" href="./icon-192.png">
<link rel="icon" type="image/svg+xml" sizes="any" href="./favicon.svg">
<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
<style>${style}</style>
<body><div id="notebook">${first.page}</div>
<script type="application/json" id="translations">${payload}</script>
<script>${client}</script></body></html>`;
await Promise.all([
  write('index.html', html),
  write('CHANGELOG.md', changelog),
  write('skills/orbis-plugin-dev/SKILL.md', skillMd),
  write('skills/orbis-plugin-dev/references/api-cheatsheet.md', skillCheatsheet),
  write('orbis-plugin-dev-skill.zip', skillZip),
  ...['favicon.svg','apple-touch-icon.png','icon-192.png'].map(file =>
    copyFile(new URL('../assets/' + file, import.meta.url), resolve(out,file))),
  ...Array.from(sources, async path => write(href(path),await read(path))),
]);

// A standalone offline build needs its linked catalog. A published site's index always wins.
if (!existsSync(resolve(out,'index.json'))) {
  const catalog = await read('index.json');
  await mkdir(resolve(out,'dist'), {recursive:true});
  for (const {download:{url}} of JSON.parse(catalog).plugins) {
    if (/^dist\/[\w.-]+\.zip$/.test(url))
      await copyFile(new URL('../' + url, import.meta.url), resolve(out,url));
  }
  await write('index.json',catalog);
}
console.log('Built Orbis handbook:', languages.join(', '), '→', values['site-dir']);
