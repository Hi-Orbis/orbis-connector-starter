import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateResult} from '../sdk/validate.mjs';
import {smokePlugin} from '../scripts/smoke.mjs';
import {templates, ebookRoutes, query} from './fixtures.mjs';

const origin = 'https://books.example.com', id = 'com.example.mybook', name = '岛屿“书架”';
async function temp(t) {
  const dir = await mkdtemp(fileURLToPath(new URL("../.test-cli-", import.meta.url)));
  t.after(() => rm(dir, {recursive: true, force: true}));
  return dir;
}
const run = (cmd, cwd, ...args) => execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/' + cmd + '.mjs', import.meta.url)), ...args],
  {cwd, encoding: 'utf8', stdio: 'pipe'});
const args = (template = 'novel-html', pluginId = id, url = origin) => ['--id', pluginId, '--name', name, '--origin', url, '--template', template];

test('create scaffolds each template with only the requested origin, ID and name; never overwrites', async t => {
  const cwd = await temp(t);
  for (const template of templates) {
    run('create', cwd, ...args(template), '--out', template);
    const dir = join(cwd, template);
    assert.deepEqual((await readdir(dir)).sort(), ['index.js', 'manifest.json']);
    const manifest = validateManifest(JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')));
    assert.equal(manifest.id, id); assert.equal(manifest.name, name);
    assert.equal(manifest.mediaType, template.startsWith('novel-') ? 'novel' : template);
    if (template === 'novel-ebook') {
      assert.equal(manifest.baseUrl, origin);
      assert.equal(manifest.mirrors, undefined);
    }
    assert.deepEqual(manifest.permissions.network.origins, [origin]);
    const source = await readFile(join(dir, 'index.js'), 'utf8');
    assert.ok(source.includes(origin) && !source.includes('.example.invalid'));
    assert.throws(() => run('create', cwd, ...args(template), '--out', template), /不覆盖/);
  }
  for (const bad of [args('other'), args('novel', 'not-an-id'), args('novel', id, 'http://example.com'), args('novel', id, 'https://*.example.com')]) {
    assert.throws(() => run('create', cwd, ...bad));
  }
  assert.deepEqual((await readdir(cwd)).sort(), templates.slice().sort());
});

test('ebook smoke samples the selected edition, respects skip-media and rejects a login page', async t => {
  const dir = await temp(t);
  run('create', dir, ...args('novel-ebook'), '--out', 'library');
  const routes = ebookRoutes(origin);
  const plugin = join(dir, 'library');
  let probes = 0, login = false;
  const fetchImpl = async (url, {headers}) => {
    if (routes.has(url)) {
      const body = routes.get(url);
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), {headers: {'Set-Cookie': 'session=fixture'}});
    }
    probes++;
    assert.equal(headers.Referer, origin + '/book/42');
    assert.equal(headers.Cookie, 'session=fixture');
    assert.ok(headers.Range);
    if (login) return new Response('<html>Sign in</html>', {headers: {'content-type': 'text/html'}});
    if (url.endsWith('.txt')) return new Response('正文');
    assert.equal(url, origin + '/files/42.EPUB?rev=2');
    return new Response('PK' + 'x'.repeat(20000), {headers: {'content-type': 'application/epub+zip'}});
  };
  const smoke = options => smokePlugin(plugin, {query, fetchImpl, ...options});
  const report = await smoke();
  assert.ok(report.passed, JSON.stringify(report.stages));
  assert.equal(report.stages[3].format, 'epub');
  assert.ok(report.stages[3].file.bytes < 20000);
  assert.ok((await smoke({skipMedia: true})).passed);
  assert.equal(probes, 1);
  assert.equal((await smoke({chapterId: 'txt'})).stages[3].format, 'txt');
  login = true;
  assert.equal((await smoke()).stages[3].code, 'PARSE_ERROR');
});

test('switching SITE_CONFIG to GBK POST exercises the generated plugin without changing engine code', async t => {
  const cwd = await temp(t);
  run('create', cwd, ...args());
  const dir = join(cwd, 'my-plugins', id);
  const source = (await readFile(join(dir, 'index.js'), 'utf8'))
    .replace("charset: 'utf-8'", "charset: 'gbk'")
    .replace("path: '/search?q={query}&page={page}', method: 'GET'", "path: '/lookup', method: 'POST', form: {keyword: '{query}', p: '{page}'}");
  const manifest = validateManifest(JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')));
  const {default: createPlugin} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  const host = createTestHost({manifest, request(input) {
    assert.equal(input.url, origin + '/lookup');
    assert.equal(input.charset, 'gbk'); assert.equal(input.method, 'POST');
    assert.equal(input.body, 'keyword=%D6%D0%CE%C4+%26&p=2');
    assert.equal(input.headers['Content-Type'], 'application/x-www-form-urlencoded');
    return {status: 200, body: '<div class="no-results"></div>'};
  }});
  const input = {query: '中文 &', page: 2};
  assert.deepEqual(validateResult('search', await createPlugin(host).search(input), manifest, input), {items: [], nextPage: null});
});

test('pack checks ES modules outside the SDK, packs just the two root files and prints reproducible bytes and SHA-256', async t => {
  const cwd = await temp(t);
  run('create', cwd, ...args(), '--out', 'src');
  const dir = join(cwd, 'src');
  await writeFile(join(dir, 'index.js'), "throw new Error('pack must not execute source'); export default function(host) {}");
  await writeFile(join(dir, 'private-notes.txt'), 'do not include');
  const report = run('pack', cwd, 'src', 'artifacts/local.zip');
  run('pack', cwd, 'src');
  const zip = await readFile(join(cwd, 'artifacts/local.zip'));
  assert.deepEqual(await readFile(join(cwd, id + '-0.1.0.zip')), zip);
  assert.ok(report.includes(zip.length + ' bytes') && report.includes(createHash('sha256').update(zip).digest('hex')));
  let off = 0;
  const files = [];
  while (zip.readUInt32LE(off) === 0x04034b50) {
    assert.equal(zip.readUInt16LE(off + 8), 0); // stored entry
    const length = zip.readUInt32LE(off + 18), nameLen = zip.readUInt16LE(off + 26);
    const file = zip.toString('utf8', off + 30, off + 30 + nameLen);
    const start = off + 30 + nameLen + zip.readUInt16LE(off + 28);
    files.push(file);
    assert.deepEqual(zip.subarray(start, start + length), await readFile(join(dir, file)));
    off = start + length;
  }
  assert.deepEqual(files, ['manifest.json', 'index.js']);
});

test('pack rejects invalid manifests, broken syntax and oversized scripts before writing output', async t => {
  const cwd = await temp(t);
  run('create', cwd, ...args(), '--out', 'src');
  const dir = join(cwd, 'src');
  await writeFile(join(dir, 'index.js'), 'export default function( {');
  assert.throws(() => run('pack', cwd, dir), /SyntaxError/);
  await writeFile(join(dir, 'index.js'), ' '.repeat(2 * 1024 * 1024) + 'x');
  assert.throws(() => run('pack', cwd, dir), /2 MiB/);
  await writeFile(join(dir, 'manifest.json'), '{}');
  assert.throws(() => run('pack', cwd, dir), /id required/);
  assert.deepEqual(await readdir(cwd), ['src']);
});

test('smoke runs 4-stage verification in an isolated VM sandbox and enforces Orbis header rules', async t => {
  const cwd = await temp(t);
  run('create', cwd, ...args('manga', 'com.example.comic', 'https://comic.example.com'), '--out', 'comic');
  const dir = join(cwd, 'comic');
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

  const fakeFetch = async (url) => {
    const u = new URL(url);
    const json = (obj) => new Response(JSON.stringify(obj), {status: 200, headers: {'content-type': 'application/json'}});
    if (u.pathname === '/manga/search') {
      return json({items: [{id: 'c1', title: '海风漫记', cover: 'https://comic.example.com/cover.png'}], nextPage: null});
    }
    if (u.pathname === '/manga/items/c1') {
      return json({id: 'c1', title: '海风漫记', cover: 'https://comic.example.com/cover.png', description: '简介', authors: ['作者A']});
    }
    if (u.pathname === '/manga/items/c1/chapters') {
      return json({items: [{id: 'ch1', title: '第1话'}], nextPage: null});
    }
    if (u.pathname === '/manga/items/c1/chapters/ch1') {
      return json({pages: [{url: 'https://comic.example.com/p1.png'}]});
    }
    if (u.pathname === '/cover.png' || u.pathname === '/p1.png') {
      return new Response(pngBytes, {status: 200, headers: {'content-type': 'image/png'}});
    }
    return new Response('not found', {status: 404});
  };

  const report = await smokePlugin(dir, {query: '海风', fetchImpl: fakeFetch});
  assert.equal(report.passed, true);
  assert.equal(report.stages.length, 4);
  assert.equal(report.stages[1].firstItem.id, 'c1');
  assert.equal(report.stages[2].cover.status, 200);
  assert.equal(report.stages[3].pageCount, 1);
  assert.equal(report.stages[3].firstPage.status, 200);

  // Verify header whitelist enforcement (custom header without account feature must fail)
  await writeFile(join(dir, 'index.js'), `
    export default function createPlugin(host) {
      return {
        async search() {
          await host.request({url: 'https://comic.example.com/manga/search', headers: {'x-custom-sig': '1'}});
          return {items: [], nextPage: null};
        },
        async detail() { return {}; },
        async chapters() { return {items: [], nextPage: null}; },
        async read() { return {kind: 'manga', pages: []}; },
      };
    }
  `);
  const blocked = await smokePlugin(dir, {query: '海风', fetchImpl: fakeFetch});
  assert.equal(blocked.passed, false);
  assert.equal(blocked.stages[1].code, 'PERMISSION_DENIED');

  // Verify VM sandbox isolation (referencing Node process must fail)
  await writeFile(join(dir, 'index.js'), `
    export default function createPlugin() {
      return {
        async search() { return {items: [{id: process.version}], nextPage: null}; },
        async detail() { return {}; },
        async chapters() { return {items: [], nextPage: null}; },
        async read() { return {kind: 'manga', pages: []}; },
      };
    }
  `);
  const sandboxed = await smokePlugin(dir, {query: '海风', fetchImpl: fakeFetch});
  assert.equal(sandboxed.passed, false);
  assert.match(sandboxed.stages[1].message, /process is not defined/);

  assert.match(run('smoke', cwd, '--help'), /用法/);
});

test('smoke passes the declared API prefix and exact origin throughout discovery and reading', async t => {
  const dir = await temp(t);
  run('create', dir, ...args('novel'), '--out', 'books');
  const books = join(dir, 'books');
  const file = join(books, 'manifest.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  manifest.baseUrl = origin + '/api/v1';
  manifest.features = ['browse', 'filters'];
  await writeFile(file, JSON.stringify(manifest));
  await writeFile(join(books, 'index.js'), `
    export default function createPlugin() {
      const item = {id:'one', title:'海', url:'https://books.example.com/one'};
      const page = {items:[item], nextPage:null};
      const results = {
        settings:{items:[]}, filters:{items:{}}, latest:page, search:page,
        detail:{...item, description:'海边', authors:['林']}, chapters:page,
        read:{kind:'novel', blocks:[{type:'paragraph', text:'海风'}]}
      };
      return Object.fromEntries(Object.entries(results).map(([name, result]) => [name, async input => {
        if (input.activeOrigin !== 'https://books.example.com' ||
            input.baseUrl !== 'https://books.example.com/api/v1' || input.settings.region !== 'west') {
          throw Error(name + ': missing context');
        }
        return result;
      }]));
    }`);
  const report = await smokePlugin(books, {query: '海', settings: {region: 'west'}});
  assert.equal(report.passed, true, JSON.stringify(report.stages));
  assert.equal(report.stages[3].preview, '海风');
});
