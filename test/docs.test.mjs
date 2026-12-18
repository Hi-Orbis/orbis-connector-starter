import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {access, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = file => readFile(join(root,file),'utf8');
const languages = {
  'zh-CN': ['简体中文','接入第一个 Orbis 连接器','复制 AI 开发提示词','系统：你是','没有匹配的章节'],
  'zh-TW': ['繁體中文','建立第一個 Orbis 連接器','複製 AI 開發提示詞','系統：你是','找不到符合的章節'],
  en: ['English','Connect your first source to Orbis','Copy AI prompt','System: You are','No matching chapters'],
  ja: ['日本語','初めての Orbis コネクター','AI プロンプトをコピー','システム：あなたは','該当する章はありません'],
  ko: ['한국어','첫 Orbis 커넥터 만들기','AI 프롬프트 복사','시스템: 당신은','일치하는 장이 없습니다']
};
const templates = ['novel-html','novel-ebook','novel','manga','video','audio','custom-protocol','rating-provider'];
const handbook = 'https://hi-orbis.github.io/orbis-connector-starter/';
const readme = lang => lang === 'zh-CN' ? 'README.md' : `docs/README.${lang}.md`;
const suffix = lang => lang === 'zh-CN' ? '' : '-' + lang;

function checkPublicText(text) {
  const privateTerms = /\/(?:Users|home)\/|tech[-_]?ox|miku[-_]?fox|mew[-_]?x|翻(?:翻|小墨)|z[- ]lib|[笔筆]趣[阁閣]/i;
  const services = /net\s?flix|spot\s?ify|disney\s*\+|you\s?tube|(?:bili){2}|i\s?qiyi|[爱愛]奇[艺藝]|[优優]酷|[腾騰][讯訊][视視][频頻]|[网網]易[云雲]|QQ\s?音[乐樂]/i;
  for (const re of [privateTerms,services]) assert.equal(text.match(re)?.[0],undefined);
  for (const [,color] of text.matchAll(/#([\da-f]{3,4}|[\da-f]{6}(?:[\da-f]{2})?)\b/ig)) {
    const rgb = color.length <= 4 ? color.replace(/./g,'$&$&') : color;
    const [r,g,b] = rgb.match(/../g).map(hex => parseInt(hex,16));
    assert.ok(!(g > r && b - r <= 1.6 * (g - r)), 'Unexpected palette color #' + color);
  }
}

async function checkLinks(base, links, ids) {
  for (let href of new Set(links)) {
    if (href.startsWith(handbook)) href = href.slice(handbook.length);
    if (href.startsWith('https://')) continue;
    const [path,hash] = href.split('#');
    if (hash) assert.ok(ids.has(hash),'Missing anchor ' + href);
    const file = path.split('?')[0];
    if (file && !href.startsWith('?')) await access(join(base,file));
  }
}

// Skip fenced and inline code: a timed lyric such as [5000,1000](5000,500,0) is not a link.
const markdownLinks = text => [...text.replace(/```[^]*?```|`[^`\n]+`/g,'').matchAll(/\[[^\]\n]+\]\(([^)]+)\)/g)].map(m => m[1]);
const decode = text => text.replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');

test('handbook and AI context coexist with a published subscription', async t => {
  const out = await mkdtemp(join(root,'.test-docs-'));
  t.after(() => rm(out,{recursive:true,force:true}));
  const read = file => readFile(join(out,file),'utf8');
  await mkdir(join(out,'dist'));
  await writeFile(join(out,'index.json'),'{"items":[]}');
  await writeFile(join(out,'dist/demo.zip'),'untouched');
  execFileSync('npm',['run','docs:build','--','--site-dir',out],{cwd:root});
  assert.equal(await read('index.json'),'{"items":[]}');
  assert.equal(await read('dist/demo.zip'),'untouched');
  const html = await read('index.html');
  checkPublicText(html);
  assert.match(html,/<html lang="zh-CN">/);
  assert.match(html,/orbis-lang/);
  assert.match(html,/navigator\.languages/);
  for (const file of ['favicon.svg','icon-192.png','apple-touch-icon.png']) {
    assert.ok(html.includes('href="./'+file+'"'));
    assert.deepEqual(await readFile(join(out,file)),await readFile(join(root,'assets',file)));
  }
  for (const file of ['hero-dark.svg','hero-light.svg','favicon.svg']) checkPublicText(await source('assets/'+file));
  for (const file of ['SECURITY.md','CONTRIBUTING.md','templates/novel-ebook/index.js']) {
    const link = file.replaceAll('/','-') + '.txt';
    assert.ok(html.includes('href="./'+link+'"'));
    assert.equal(await read(link),await source(file));
  }
  const pages = JSON.parse(html.match(/<script type="application\/json" id="translations">(.+?)<\/script>/s)[1]);
  pages['zh-CN'] = {page:html.match(/<div id="notebook">(.+?)<\/div>\n<script/s)[1]};
  assert.deepEqual(Object.keys(pages).sort(),Object.keys(languages).sort());
  const types = await source('sdk/fanfan.d.ts');
  const examplesIn = markdown => markdown.match(/^```[a-z]+$/gm);
  const tutorialExamples = examplesIn(await source('docs/TUTORIAL.md'));
  const examples = await Promise.all(templates.flatMap(name =>
    ['manifest.json','index.js'].map(file => source(`templates/${name}/${file}`))));
  const toc = page => [...page.match(/<nav[^>]*>(.*?)<\/nav>/s)[1].matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
  const canonical = toc(pages['zh-CN'].page);
  for (const id of ['start','features','data','lines','login','lyrics','test','publish','compat','cms-vod','unrestricted','ratings','ai','types'])
    assert.ok(canonical.includes(id),id);

  for (const [lang,[name,heading,action,system,empty]] of Object.entries(languages)) {
    await t.test(lang,async () => {
      const {page} = pages[lang], file = readme(lang);
      const [index,full,overview,tutorial] = await Promise.all([
        read(`llms${suffix(lang)}.txt`), read(`llms-full${suffix(lang)}.txt`),
        source(file),source(lang === 'zh-CN' ? 'docs/TUTORIAL.md' : `docs/TUTORIAL.${lang}.md`)
      ]);
      for (const text of [page,index,full,overview,tutorial]) checkPublicText(text);
      const ids = [...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
      assert.equal(new Set(ids).size,ids.length);
      assert.deepEqual(toc(page),canonical);
      assert.match(page,/<h1 id="overview">/);
      assert.match(page,/class="brand"[^>]*><img src=".\/icon-192.png"/);
      assert.match(page,/<pre><code>&lt;script id=&quot;book-state&quot;[^<]+&lt;\/script&gt;<\/code>/);
      assert.ok(!page.includes('<script id="book-state"'));
      assert.equal(page.match(/<pre>/g).length,page.match(/<button data-copy>/g).length);
      assert.deepEqual(examplesIn(tutorial),tutorialExamples);
      assert.ok(page.includes(`<button id="copy">${action}</button>`));
      assert.ok(page.includes(`data-empty="${empty}"`));
      assert.ok(page.includes(`class="full" href="./llms-full${suffix(lang)}.txt"`));
      assert.ok(page.includes(`<a class="l1" href="#tutorial">${heading}</a>`));
      assert.ok(page.includes(`<h1 id="tutorial"><a href="#tutorial">${heading}</a>`));
      assert.ok(overview.includes(`**${name}**`));
      assert.ok(overview.includes(`(${handbook}?lang=${lang})`));
      for (const id of Object.keys(languages)) {
        assert.ok(page.includes(`<option lang="${id}" value="${id}">`));
        if (lang !== id) assert.ok(overview.includes('('+ (lang === 'zh-CN' ? readme(id) :
          id === 'zh-CN' ? '../README.md' : `README.${id}.md`) + ')'));
        assert.ok(index.includes(`(./llms${suffix(id)}.txt)`));
        assert.ok(full.includes(`(./llms-full${suffix(id)}.txt)`));
      }
      assert.match(index,/^# Orbis.*\n\n> /);
      for (const path of ['./?lang='+lang,'./llms-full'+suffix(lang)+'.txt','./index.json','./templates-novel-ebook-index.js.txt'])
        assert.ok(index.includes('('+path+')'),path);
      if (lang === 'zh-CN') assert.ok(index.includes('(./)'));
      const prompt = decode(page.match(/<code id="prompt">([^<]+)<\/code>/)[1]);
      assert.ok(full.includes(prompt));
      assert.ok(full.includes(types) && full.includes('sdk/fanfan.d.ts'));
      for (const code of examples) assert.ok(full.includes(code.trim()));
      for (const key of [system,'fetch','new URL()', "kind:'ebook'",'novel-ebook','baseUrl','captureWebCookies','PERMISSION_DENIED','retryAfterMs'])
        assert.ok(prompt.includes(key),key);
      assert.ok(!/\{\{(host|manifest|rules)\}\}/.test(prompt));
      assert.ok(full.includes('class Coast extends Extension') && page.includes('class Coast extends Extension'));
      const anchors = new Set(ids);
      await checkLinks(out,[...page.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]),anchors);
      await checkLinks(out,[...markdownLinks(index),...markdownLinks(full)],anchors);
      const links = markdownLinks(overview);
      await checkLinks(out,links.filter(h => h.startsWith(handbook)),anchors);
      await checkLinks(join(root,dirname(file)),links.filter(h => !h.startsWith(handbook)),anchors);
      await checkLinks(join(root,'docs'),markdownLinks(tutorial),anchors);
    });
  }
});
