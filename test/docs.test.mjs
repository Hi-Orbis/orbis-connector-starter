import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('handbook and AI context coexist with a published subscription', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const out = await mkdtemp(join(root,'.test-docs-'));
  t.after(() => rm(out,{recursive:true,force:true}));
  const read = file => readFile(join(out,file),'utf8');
  await mkdir(join(out,'dist'));
  await writeFile(join(out,'index.json'),'{"items":[]}');
  await writeFile(join(out,'dist/demo.zip'),'untouched');
  execFileSync('npm',['run','docs:build','--','--site-dir',out],{cwd:root});
  assert.equal(await read('index.json'),'{"items":[]}');
  assert.equal(await read('dist/demo.zip'),'untouched');
  const [html,index,full] = await Promise.all(['index.html','llms.txt','llms-full.txt'].map(read));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.match(html, /<h1 id="overview">/);
  for (const file of ['SECURITY.md','CONTRIBUTING.md']) {
    assert.ok(html.includes('href="./'+file+'.txt"'));
    assert.equal(await read(file+'.txt'), await readFile(join(root,file),'utf8'));
  }
  assert.equal(new Set(ids).size,ids.length);
  const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/s)[1];
  for (const id of ['start','features','data','lines','login','lyrics','test','publish','compat','ai','types'])
    assert.ok(nav.includes('href="#'+id+'"'),id);
  for (const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id),id);
  assert.match(html,/<pre><code>&lt;script id=&quot;book-state&quot;[^<]+&lt;\/script&gt;<\/code>/);
  assert.doesNotMatch(html,/<script id="book-state"/);
  assert.equal(html.match(/<pre>/g).length,html.match(/<button data-copy>/g).length);
  assert.match(index,/^# Orbis.*\n\n> /);
  for (const path of ['./','./llms-full.txt','./index.json']) assert.ok(index.includes('('+path+')'));
  assert.ok(full.includes(await readFile(join(root,'sdk/fanfan.d.ts'),'utf8')));
  const prompt = html.match(/<code id="prompt">([^<]+)<\/code>/)[1];
  for (const ban of ['fetch','new URL()']) assert.ok(full.includes(ban) && prompt.includes(ban));
  for (const file of ['favicon.svg','icon-192.png','apple-touch-icon.png']) {
    assert.ok(html.includes('href="./'+file+'"'));
    assert.deepEqual(await readFile(join(out,file)), await readFile(join(root,'assets',file)));
  }
  assert.match(html, /class="brand"[^>]*><img src=".\/icon-192.png"/);
  assert.match(prompt, /kind:'ebook'/);
  assert.ok(index.includes('./templates-novel-ebook-index.js.txt'));
  assert.equal(await read('templates-novel-ebook-index.js.txt'), await readFile(join(root,'templates/novel-ebook/index.js'),'utf8'));
  for (const template of ['novel-html','novel-ebook','novel','manga','video','audio'])
    assert.ok(full.includes(await readFile(join(root,'templates',template,'index.js'),'utf8').then(s => s.trim())));
});
