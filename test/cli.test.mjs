import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile, execFileSync} from 'node:child_process';
import {createCipheriv, createDecipheriv, createHash, createHmac} from 'node:crypto';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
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
const execFileAsync = promisify(execFile);
const run = (cmd, cwd, ...args) => execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/' + cmd + '.mjs', import.meta.url)), ...args],
  {cwd, encoding: 'utf8', stdio: 'pipe'});
const runAsync = async (cmd, cwd, ...args) => (await execFileAsync(
  process.execPath,
  [fileURLToPath(new URL('../scripts/' + cmd + '.mjs', import.meta.url)), ...args],
  {cwd, encoding: 'utf8'}
)).stdout;
const args = (template = 'novel-html', pluginId = id, url = origin) => ['--id', pluginId, '--name', name, '--origin', url, '--template', template];

test('create scaffolds each template with only the requested origin, ID and name; never overwrites', async t => {
  const cwd = await temp(t);
  for (const template of templates) {
    run('create', cwd, ...args(template), '--out', template);
    const dir = join(cwd, template);
    assert.deepEqual((await readdir(dir)).sort(), ['index.js', 'manifest.json']);
    const manifest = validateManifest(JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')));
    assert.equal(manifest.id, id); assert.equal(manifest.name, name);
    assert.equal(
      manifest.mediaType,
      (template.startsWith('novel-') || template === 'custom-protocol') ? 'novel' :
      template === 'rating-provider' ? 'video' : template
    );
    if (template === 'novel-ebook') {
      assert.equal(manifest.baseUrl, origin);
      assert.equal(manifest.mirrors, undefined);
    }
    assert.deepEqual(manifest.permissions.network.origins, [origin]);
    const source = await readFile(join(dir, 'index.js'), 'utf8');
    assert.ok(
      source.includes(origin) &&
      !source.includes('.example.invalid') &&
      !source.includes('https://api.example.com') &&
      !source.includes('https://ratings.example.com')
    );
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

  const helpText = run('smoke', cwd, '--help');
  assert.match(helpText, /用法/);
  assert.match(helpText, /--unrestricted/);
  assert.match(helpText, /--no-sandbox/);
  assert.match(helpText, /--header/);
  assert.match(helpText, /--cookie/);
  assert.match(helpText, /--rating-title/);
  assert.match(helpText, /--rating-year/);
  assert.match(helpText, /--rating-media/);
});

test('smoke --unrestricted and --no-sandbox verify custom HTTP protocol against local node:http server while sandbox blocks it', async t => {
  const cwd = await temp(t);
  const pluginDir = join(cwd, 'custom-proto');
  run('create', cwd, ...args('manga', 'org.example.customproto', 'https://api.example.com'), '--out', 'custom-proto');

  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const binRequestPayload = Buffer.from([0x00, 0xde, 0xad, 0xbe, 0xef, 0xff]);
  const binResponsePayload = Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0x00, 0x01]);
  const recorded = [];

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    recorded.push({method: req.method, url: req.url, headers: {...req.headers}, body});

    if (req.url === '/proto/redirect' && req.method === 'GET') {
      res.writeHead(302, {
        Location: '/proto/session',
        'Set-Cookie': ['proto_sid=s-100; Path=/; HttpOnly', 'proto_region=cn; Path=/'],
        'X-Redirect-Tag': 'manual-ok',
      });
      res.end();
      return;
    }
    if (req.url === '/proto/put' && req.method === 'PUT') {
      res.writeHead(200, {'Content-Type': 'application/json', 'X-Proto-Ack': 'put-ok'});
      res.end(JSON.stringify({echo: body.toString('utf8'), proto: req.headers['x-proto-ver'], cli: req.headers['x-cli-trace']}));
      return;
    }
    if (req.url === '/proto/patch' && req.method === 'PATCH') {
      res.writeHead(200, {'Content-Type': 'application/json', 'X-Proto-Ack': 'patch-ok'});
      res.end(JSON.stringify({patched: true, cookie: req.headers.cookie || ''}));
      return;
    }
    if (req.url === '/proto/delete' && req.method === 'DELETE') {
      res.writeHead(200, {'Content-Type': 'application/json', 'X-Proto-Ack': 'delete-ok'});
      res.end(JSON.stringify({deleted: true}));
      return;
    }
    if (req.url === '/proto/binary' && req.method === 'POST') {
      if (!body.equals(binRequestPayload)) {
        res.writeHead(400);
        res.end('binary mismatch');
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/octet-stream', 'X-Binary': '1'});
      res.end(binResponsePayload);
      return;
    }
    if (req.url === '/proto/head' && req.method === 'HEAD') {
      res.writeHead(200, {'X-Head-Ok': 'yes'});
      res.end();
      return;
    }
    if (req.url === '/img/cover.png' || req.url === '/img/page1.png') {
      res.writeHead(200, {'Content-Type': 'image/png'});
      res.end(pngBytes);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const {port} = server.address();
  const localBase = `http://127.0.0.1:${port}`;

  await writeFile(join(pluginDir, 'index.js'), `
    export default function createPlugin(host) {
      const base = ${JSON.stringify(localBase)};
      return {
        async search({query}) {
          // 1. followRedirects: false + cookieMode: 'manual'
          const r1 = await host.http.request({
            url: base + '/proto/redirect',
            method: 'GET',
            followRedirects: false,
            cookieMode: 'manual',
            headers: {'X-Proto-Ver': '2.0', Cookie: 'manual_tok=m1'},
          });
          if (r1.status !== 302 || r1.headers.location !== '/proto/session' || r1.headers['x-redirect-tag'] !== 'manual-ok') {
            throw host.error('PARSE_ERROR', 'unexpected redirect response: ' + JSON.stringify(r1));
          }
          if (!Array.isArray(r1.setCookies) || r1.setCookies.length !== 2) {
            throw host.error('PARSE_ERROR', 'expected 2 setCookies');
          }
          // 2. PUT with custom headers
          const r2 = await host.http.request({
            url: base + '/proto/put',
            method: 'PUT',
            headers: {'Content-Type': 'application/json', 'X-Proto-Ver': '2.0'},
            body: JSON.stringify({q: query}),
          });
          const putData = JSON.parse(r2.body);
          if (r2.headers['x-proto-ack'] !== 'put-ok' || putData.proto !== '2.0' || putData.cli !== 'trace-9') {
            throw host.error('PARSE_ERROR', 'PUT verification failed: ' + r2.body);
          }
          // 3. PATCH receives CLI --cookie in default isolated cookieMode
          const r3 = await host.http.request({
            url: base + '/proto/patch',
            method: 'PATCH',
            body: '{"op":"replace"}',
          });
          const patchData = JSON.parse(r3.body);
          if (!patchData.patched || !patchData.cookie.includes('dev_sess=42')) {
            throw host.error('PARSE_ERROR', 'PATCH/cookie verification failed: ' + r3.body);
          }
          // 4. DELETE + HEAD
          const r4 = await host.http.request({url: base + '/proto/delete', method: 'DELETE'});
          const r5 = await host.http.request({url: base + '/proto/head', method: 'HEAD'});
          if (r4.headers['x-proto-ack'] !== 'delete-ok' || r5.headers['x-head-ok'] !== 'yes') {
            throw host.error('PARSE_ERROR', 'DELETE/HEAD verification failed');
          }
          // 5. Binary base64 round-trip
          const r6 = await host.http.request({
            url: base + '/proto/binary',
            method: 'POST',
            body: ${JSON.stringify(binRequestPayload.toString('base64'))},
            bodyEncoding: 'base64',
            responseEncoding: 'base64',
            maxBytes: 1024,
          });
          if (r6.body !== ${JSON.stringify(binResponsePayload.toString('base64'))}) {
            throw host.error('PARSE_ERROR', 'binary round-trip mismatch: ' + r6.body);
          }
          return {
            items: [{
              id: 'item-1',
              title: '本地联调漫画',
              url: base + '/comic/item-1',
              cover: {url: base + '/img/cover.png', headers: {'X-Img-Key': 'k1'}},
            }],
            nextPage: null,
          };
        },
        async detail({itemId}) {
          return {
            id: itemId,
            title: '本地联调漫画',
            url: base + '/comic/' + itemId,
            cover: {url: base + '/img/cover.png'},
            description: '自定义协议栈联调',
            authors: ['示例作者'],
          };
        },
        async chapters() {
          return {items: [{id: 'ch-1', title: '第 1 话'}], nextPage: null};
        },
        async read() {
          return {
            kind: 'manga',
            pages: [{
              url: base + '/img/page1.png',
              headers: {'X-Page-Sig': 'p1', Referer: base + '/comic/item-1'},
              imageTransform: {type: 'verticalReverse', count: 10, remainder: 'last'},
            }],
          };
        },
      };
    }
  `);

  // Default sandbox mode MUST block local http://127.0.0.1 and custom methods
  const sandboxReport = await smokePlugin(pluginDir, {query: 'test', headers: {'X-Cli-Trace': 'trace-9'}, cookie: 'dev_sess=42'});
  assert.equal(sandboxReport.passed, false);
  assert.equal(sandboxReport.mode, 'sandbox');
  assert.equal(sandboxReport.stages[1].code, 'PERMISSION_DENIED');

  // Unrestricted API call passes all 4 stages
  const unrestrictedReport = await smokePlugin(pluginDir, {
    query: 'test',
    unrestricted: true,
    headers: {'X-Cli-Trace': 'trace-9'},
    cookie: 'dev_sess=42',
  });
  assert.equal(unrestrictedReport.passed, true, JSON.stringify(unrestrictedReport.stages));
  assert.equal(unrestrictedReport.mode, 'unrestricted');
  assert.equal(unrestrictedReport.stages[2].cover.status, 200);
  assert.equal(unrestrictedReport.stages[3].firstPage.status, 200);

  // CLI --no-sandbox + --header + --cookie + --json
  const cliJson = JSON.parse(await runAsync(
    'smoke', cwd, pluginDir,
    '--query', 'test',
    '--no-sandbox',
    '--header', 'X-Cli-Trace: trace-9',
    '--cookie', 'dev_sess=42',
    '--json'
  ));
  assert.equal(cliJson.passed, true);
  assert.equal(cliJson.mode, 'unrestricted');

  // CLI --unrestricted text output clearly prints mode
  const cliText = await runAsync(
    'smoke', cwd, pluginDir,
    '--query', 'test',
    '--unrestricted',
    '-H', 'X-Cli-Trace: trace-9',
    '--cookie', 'dev_sess=42'
  );
  assert.match(cliText, /\[unrestricted\]/);
  assert.match(cliText, /ALL PASSED \(4\/4\)/);
  assert.ok(recorded.some(r => r.method === 'PUT' && r.headers['x-cli-trace'] === 'trace-9'));
  assert.ok(recorded.some(r => r.method === 'PATCH'));
  assert.ok(recorded.some(r => r.method === 'DELETE'));
  assert.ok(recorded.some(r => r.method === 'HEAD'));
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

test('smoke --unrestricted runs templates/custom-protocol in VM exercising storage, crypto, cookies, runtime and sleep', async t => {
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const secret = 'orbis-example-hmac-secret';
  const cipherKey = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8');
  let chapterHits = 0;
  let localBase = '';

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks);
    const fullUrl = localBase + req.url;

    if (req.url === '/media/cover.png' || req.url === '/media/plate.png') {
      res.writeHead(200, {'Content-Type': 'image/png'});
      res.end(pngBytes);
      return;
    }

    const bodyForSig = req.headers['content-type'] === 'application/octet-stream'
      ? rawBody.toString('base64')
      : rawBody.toString('utf8');
    const expectedSig = createHmac('sha512', secret)
      .update(`${req.method}\n${fullUrl}\n${req.headers['x-timestamp'] || ''}\n${bodyForSig}`)
      .digest('hex');
    if (req.headers['x-signature'] !== expectedSig) {
      res.writeHead(403, {'X-Verify-Path': '/verify'});
      res.end('bad signature');
      return;
    }
    if (req.headers['x-client-mode'] !== 'unrestricted' || req.headers['x-client-api'] !== '0.1') {
      res.writeHead(400);
      res.end('missing runtime headers');
      return;
    }

    if (req.url === '/v2/handshake' && req.method === 'POST') {
      const env = JSON.parse(rawBody.toString('utf8'));
      const raw = Buffer.from(env.payload, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', cipherKey, Buffer.from(env.iv, 'hex'));
      decipher.setAAD(Buffer.from('orbis-proto-v2', 'utf8'));
      decipher.setAuthTag(raw.subarray(raw.length - 16));
      JSON.parse(Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString('utf8'));
      res.writeHead(302, {Location: '/v2/handshake/done', 'Set-Cookie': 'proto_sid=vm-1; Path=/; HttpOnly'});
      res.end();
      return;
    }
    if (req.url === '/v2/handshake/done' && req.method === 'GET') {
      if (!String(req.headers.cookie || '').includes('proto_sid=vm-1')) {
        res.writeHead(401);
        res.end();
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({token: 'vm-tok-1', route: '/v2', ttlMs: 600000}));
      return;
    }
    if (req.headers['x-session-token'] !== 'vm-tok-1') {
      res.writeHead(401);
      res.end();
      return;
    }
    const work = {id: 'bk-1', title: '海风协议集', cover: localBase + '/media/cover.png', authors: ['示例作者']};
    if (req.url === '/v2/latest?page=1' && req.method === 'GET') {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({items: [work], nextPage: null}));
      return;
    }
    if (req.url === '/v2/search' && req.method === 'PUT') {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({items: [work], nextPage: null}));
      return;
    }
    if (req.url === '/v2/items/bk-1' && req.method === 'GET') {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({...work, description: 'VM 实测自定义协议模板'}));
      return;
    }
    if (req.url === '/v2/items/bk-1/chapters?page=1' && req.method === 'GET') {
      chapterHits++;
      if (chapterHits === 1) {
        res.writeHead(503, {'X-Retry-After-Ms': '15'});
        res.end();
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({items: [{id: 'ch-1', title: '第一章'}], nextPage: null}));
      return;
    }
    if (req.url === '/v2/chapters/read' && req.method === 'POST') {
      const payload = JSON.parse(rawBody.toString('utf8'));
      const gz = gzipSync(Buffer.from(JSON.stringify({
        blocks: [
          {type: 'paragraph', text: '协议正文：' + payload.chapterId},
          {type: 'image', url: localBase + '/media/plate.png'},
        ],
      }), 'utf8'));
      res.writeHead(200, {'Content-Type': 'application/octet-stream'});
      res.end(gz);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  localBase = `http://127.0.0.1:${server.address().port}`;

  const report = await smokePlugin(fileURLToPath(new URL('../templates/custom-protocol', import.meta.url)), {
    query: '海风',
    unrestricted: true,
    settings: {baseUrl: localBase},
  });
  assert.equal(report.passed, true, JSON.stringify(report.stages));
  assert.equal(report.mode, 'unrestricted');
  assert.equal(chapterHits, 2);
  assert.equal(report.stages[2].cover.status, 200);
  assert.equal(report.stages[3].preview, '协议正文：ch-1');
  assert.equal(report.stages[3].firstImage.status, 200);
});

test('smoke --rating-title runs templates/rating-provider against local node:http server in VM (text + json + hybrid 5-stage)', async t => {
  const cwd = await temp(t);
  let searchHits = 0;

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/v1/search') {
      searchHits++;
      const q = u.searchParams.get('q') || '';
      if (q === '不存在的作品') {
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({items: []}));
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({
        items: [{
          id: 'wk-local-1',
          title: '星海来信',
          year: '2026',
          mediaType: u.searchParams.get('category') === 'book' ? 'novel' : 'video',
          votes: 12480,
        }],
      }));
      return;
    }
    if (u.pathname === '/v1/works/wk-local-1/rating') {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({
        provider: '本地示例评分库',
        path: '/works/wk-local-1',
        score: 8.9,
        scale: 10,
        votes: 12480,
        rank: 18,
        distribution: [120, 280, 960, 4120, 7000],
        summary: '本地离线端到端评分测试数据。',
        tags: ['科幻', '海岛'],
        reviews: [
          {
            id: 'lr-1',
            author: '评委甲',
            content: '完成度很高。',
            rating: 9,
            replies: [{id: 'lr-1-1', parentId: 'lr-1', author: '评委乙', replyToAuthor: '评委甲', content: '赞同。'}],
          },
          {id: 'lr-2', author: '评委丙', content: '配乐很稳。', rating: 8.5},
        ],
      }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const localBase = `http://127.0.0.1:${server.address().port}`;
  const templateDir = fileURLToPath(new URL('../templates/rating-provider', import.meta.url));

  // 1. CLI --rating-title / --rating-year / --rating-media --json
  const jsonOut = JSON.parse(await runAsync(
    'smoke', cwd, templateDir,
    '--rating-title', '星海来信',
    '--rating-year', '2026',
    '--rating-media', 'video',
    '--unrestricted',
    '--settings', JSON.stringify({baseUrl: localBase, apiKey: 'local-key'}),
    '--json'
  ));
  assert.equal(jsonOut.passed, true, JSON.stringify(jsonOut.stages));
  assert.equal(jsonOut.expectedStages, 2);
  assert.equal(jsonOut.stages.length, 2);
  assert.equal(jsonOut.stages[1].title, 'lookupRating');
  assert.equal(jsonOut.stages[1].matched, true);
  assert.equal(jsonOut.stages[1].score, 8.9);
  assert.equal(jsonOut.stages[1].scale, 10);
  assert.equal(jsonOut.stages[1].votes, 12480);
  assert.equal(jsonOut.stages[1].rank, 18);
  assert.equal(jsonOut.stages[1].reviewCount, 2);
  assert.equal(jsonOut.stages[1].url, localBase + '/works/wk-local-1');

  // 2. CLI text output displays score/scale, votes, review count and ALL PASSED (2/2)
  const textOut = await runAsync(
    'smoke', cwd, templateDir,
    '--rating-title', '星海来信',
    '--rating-year', '2026',
    '--rating-media', 'novel',
    '--unrestricted',
    '--settings', JSON.stringify({baseUrl: localBase})
  );
  assert.match(textOut, /\[2\/2\] PASS lookupRating/);
  assert.match(textOut, /8\.9\/10/);
  assert.match(textOut, /12480 人评价/);
  assert.match(textOut, /短评 2 条/);
  assert.match(textOut, /ALL PASSED \(2\/2\)/);
  assert.ok(searchHits >= 2);

  // 3. Unmatched query returning null still passes contract validation
  const missReport = await smokePlugin(templateDir, {
    ratingTitle: '不存在的作品',
    ratingMedia: 'video',
    unrestricted: true,
    settings: {baseUrl: localBase},
  });
  assert.equal(missReport.passed, true, JSON.stringify(missReport.stages));
  assert.equal(missReport.stages[1].matched, false);
  assert.equal(missReport.stages[1].score, null);
  assert.equal(missReport.stages[1].reviewCount, 0);

  // 4. Hybrid catalog + ratings plugin runs 5 stages (4 catalog + 1 lookupRating)
  const hybridDir = join(cwd, 'hybrid-rating');
  run('create', cwd, ...args('novel', 'org.example.hybridrating', 'https://hybrid.example.com'), '--out', 'hybrid-rating');
  const hybridManifest = JSON.parse(await readFile(join(hybridDir, 'manifest.json'), 'utf8'));
  hybridManifest.features = ['ratings'];
  await writeFile(join(hybridDir, 'manifest.json'), JSON.stringify(hybridManifest, null, 2));
  await writeFile(join(hybridDir, 'index.js'), `
    export default function createPlugin() {
      const origin = 'https://hybrid.example.com';
      const item = {id: 'b1', title: '海岛手记', url: origin + '/b1'};
      return {
        async search() { return {items: [item], nextPage: null}; },
        async detail() { return {...item, description: '简介', authors: ['林舟']}; },
        async chapters() { return {items: [{id: 'c1', title: '第一章'}], nextPage: null}; },
        async read() { return {kind: 'novel', blocks: [{type: 'paragraph', text: '正文'}]}; },
        async lookupRating({title}) {
          return {
            provider: '混合评分源',
            providerWorkId: 'h1',
            url: origin + '/ratings/h1',
            score: 4.6,
            scale: 5,
            votes: 520,
            reviews: [{id: 'hr1', author: '读者', content: title + ' 值得一读'}],
          };
        },
      };
    }
  `);
  const hybridReport = await smokePlugin(hybridDir, {query: '海岛', skipMedia: true});
  assert.equal(hybridReport.passed, true, JSON.stringify(hybridReport.stages));
  assert.equal(hybridReport.expectedStages, 5);
  assert.equal(hybridReport.stages.length, 5);
  assert.equal(hybridReport.stages[4].title, 'lookupRating');
  assert.equal(hybridReport.stages[4].score, 4.6);
  assert.equal(hybridReport.stages[4].scale, 5);
  assert.equal(hybridReport.stages[4].votes, 520);
  assert.equal(hybridReport.stages[4].reviewCount, 1);

  // 5. Invalid --rating-media fails early
  await assert.rejects(
    smokePlugin(templateDir, {ratingMedia: 'podcast', unrestricted: true}),
    /--rating-media/
  );
});

test('smoke probes VideoSource.proxy (HEAD, Range, bodyCacheKey + releaseAfterSend, upstream) and --proxy-path on custom-protocol in VM', async t => {
  const cwd = await temp(t);
  const videoDir = join(cwd, 'proxy-video');
  run('create', cwd, ...args('video', 'org.example.proxyvideo', 'https://stream.example.com'), '--out', 'proxy-video');

  const keyHex = '00112233445566778899aabbccddeeff';
  const iv8Hex = '0102030405060708';
  const clearHeader = Buffer.from('ORBIS-STREAM-V1\0', 'utf8');
  const plainBody = Buffer.from('Loopback gateway range-seek test payload for Orbis 0.1 video proxy verification!!', 'utf8');
  const fullPlain = Buffer.concat([clearHeader, plainBody]);
  const encBody = Buffer.concat([
    createCipheriv('aes-128-ctr', Buffer.from(keyHex, 'hex'), Buffer.concat([Buffer.from(iv8Hex, 'hex'), Buffer.alloc(8)])).update(plainBody),
  ]);
  const wireStream = Buffer.concat([clearHeader, encBody]);
  const seenRanges = [];

  const server = http.createServer((req, res) => {
    if (req.url === '/encrypted.bin' && req.method === 'HEAD') {
      res.writeHead(200, {'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(wireStream.length)});
      res.end();
      return;
    }
    if (req.url === '/encrypted.bin' && req.method === 'GET') {
      const range = req.headers.range;
      seenRanges.push(range || '');
      const m = /^bytes=(\d+)-(\d*)$/i.exec(String(range || ''));
      if (m) {
        const start = Number(m[1]);
        const end = m[2] ? Math.min(wireStream.length - 1, Number(m[2])) : wireStream.length - 1;
        const slice = wireStream.subarray(start, end + 1);
        res.writeHead(206, {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${wireStream.length}`,
          'Content-Length': String(slice.length),
        });
        res.end(slice);
        return;
      }
      res.writeHead(200, {'Content-Type': 'video/mp4', 'Content-Length': String(wireStream.length)});
      res.end(wireStream);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const localBase = `http://127.0.0.1:${server.address().port}`;

  await writeFile(join(videoDir, 'index.js'), `
    export default function createPlugin(host) {
      const base = ${JSON.stringify(localBase)};
      return {
        async search() {
          return {items: [{id: 'v1', title: '代理剧集', url: base + '/v/v1'}], nextPage: null};
        },
        async detail({itemId}) {
          return {id: itemId, title: '代理剧集', url: base + '/v/' + itemId, description: '回环流代理验证', authors: ['示例']};
        },
        async chapters() {
          return {items: [{id: 'ep1', title: '第 1 集'}], nextPage: null};
        },
        async resolve() {
          return {
            kind: 'video',
            sources: [{
              id: 'proxy-mp4', label: '回环解密 MP4', mimeType: 'video/mp4', expiresAt: null,
              proxy: {path: '/ep1/stream.mp4', params: {streamPath: '/encrypted.bin', headerBytes: 16}},
            }],
            subtitles: [],
          };
        },
        async proxy(req, h) {
          const activeHost = h ?? host;
          if (req.method === 'HEAD') {
            const head = await activeHost.http.request({url: base + req.params.streamPath, method: 'HEAD'});
            return {
              status: 200,
              contentType: 'video/mp4',
              headers: {'accept-ranges': 'bytes', 'content-length': head.headers['content-length']},
            };
          }
          const rawKey = 'raw:1';
          const outKey = 'plain:1';
          const res = await activeHost.http.request({
            url: base + req.params.streamPath,
            headers: req.range ? {Range: req.range} : {},
            responseCacheKey: rawKey,
          });
          const m = /^bytes\\s+(\\d+)-(\\d+)\\/(\\d+)$/i.exec(res.headers['content-range'] || '');
          const start = m ? Number(m[1]) : 0;
          const headerBytes = req.params.headerBytes ?? 16;
          const encStart = Math.max(start, headerBytes);
          const segOffset = encStart - start;
          const segLength = res.byteLength - segOffset;
          const batch = await activeHost.crypto.aesCtrDecryptBatch({
            key: ${JSON.stringify(keyHex)}, keyEncoding: 'hex',
            cacheKey: rawKey, outputCacheKey: outKey,
            segments: segLength > 0 ? [{offset: segOffset, length: segLength, iv: ${JSON.stringify(iv8Hex)}, ivEncoding: 'hex', skipBytes: encStart - headerBytes}] : [],
          });
          const sm3 = await activeHost.crypto.sm3({cacheKey: outKey});
          await activeHost.cache.remove(rawKey);
          return {
            status: res.status,
            contentType: 'video/mp4',
            headers: {
              'accept-ranges': 'bytes',
              'content-range': res.headers['content-range'],
              'content-length': String(batch.byteLength),
              'x-plain-sm3': sm3,
            },
            bodyCacheKey: outKey,
            offset: 0,
            length: batch.byteLength,
            releaseAfterSend: true,
          };
        },
      };
    }
  `);

  const report = await smokePlugin(videoDir, {query: '代理', unrestricted: true, proxyRange: 'bytes=23-63'});
  assert.equal(report.passed, true, JSON.stringify(report.stages));
  assert.equal(report.stages[3].proxy.headStatus, 200);
  assert.equal(report.stages[3].proxy.status, 206);
  assert.equal(report.stages[3].proxy.mode, 'cache');
  assert.equal(report.stages[3].proxy.bytes, 41);
  assert.equal(report.stages[3].proxy.releaseAfterSend, true);
  assert.equal(report.stages[3].proxy.released, true);
  assert.equal(seenRanges.at(-1), 'bytes=23-63');
  assert.equal(fullPlain.length, wireStream.length);

  // Also test upstream passthrough proxy mode & HLS M3U8 rewrite proxy mode
  const upDir = join(cwd, 'upstream-proxy-video');
  run('create', cwd, ...args('video', 'org.example.upproxy', 'https://stream.example.com'), '--out', 'upstream-proxy-video');
  await writeFile(join(upDir, 'index.js'), `
    export default function createPlugin() {
      const base = ${JSON.stringify(localBase)};
      return {
        async search() { return {items: [{id: 'v2', title: '直通代理', url: base + '/v2'}], nextPage: null}; },
        async detail({itemId}) { return {id: itemId, title: '直通代理', url: base + '/v2', description: '', authors: ['示例']}; },
        async chapters() { return {items: [{id: 'ep1', title: '第 1 集'}], nextPage: null}; },
        async resolve() {
          return {
            kind: 'video',
            sources: [{id: 'up', label: '直通续期', mimeType: 'video/mp4', expiresAt: null, proxy: {path: '/renew.mp4', params: {target: '/encrypted.bin'}}}],
            subtitles: [],
          };
        },
        async proxy(req) {
          if (req.method === 'HEAD') return {status: 200, contentType: 'video/mp4', headers: {'accept-ranges': 'bytes'}};
          return {status: 200, upstream: {url: base + req.params.target}};
        },
      };
    }
  `);
  const upReport = await smokePlugin(upDir, {query: '直通', unrestricted: true});
  assert.equal(upReport.passed, true, JSON.stringify(upReport.stages));
  assert.equal(upReport.stages[3].proxy.mode, 'upstream');
  assert.equal(upReport.stages[3].proxy.upstreamStatus, 206);

  // Explicit CLI --proxy-path + --proxy-range stage on a plugin exporting proxy()
  const cliProxyJson = JSON.parse(await runAsync(
    'smoke', cwd, videoDir,
    '--query', '代理',
    '--unrestricted',
    '--skip-media',
    '--proxy-path', '/ep1/stream.mp4',
    '--proxy-params', JSON.stringify({streamPath: '/encrypted.bin', headerBytes: 16}),
    '--proxy-range', 'bytes=23-63',
    '--json'
  ));
  assert.equal(cliProxyJson.passed, true, JSON.stringify(cliProxyJson.stages));
  assert.equal(cliProxyJson.expectedStages, 5);
  assert.equal(cliProxyJson.stages[4].title, 'proxy');
  assert.equal(cliProxyJson.stages[4].releaseAfterSend, true);
  assert.equal(cliProxyJson.stages[4].released, true);
  assert.equal(cliProxyJson.stages[4].bytes, 41);

  // Source declaring proxy without exporting proxy() must fail with UNSUPPORTED_METHOD
  const brokenDir = join(cwd, 'broken-proxy');
  run('create', cwd, ...args('video', 'org.example.brokenproxy', 'https://stream.example.com'), '--out', 'broken-proxy');
  await writeFile(join(brokenDir, 'index.js'), `
    export default function createPlugin() {
      const base = 'https://stream.example.com';
      return {
        async search() { return {items: [{id: 'v1', title: '缺代理', url: base + '/v1'}], nextPage: null}; },
        async detail({itemId}) { return {id: itemId, title: '缺代理', url: base + '/v1', description: '', authors: ['示例']}; },
        async chapters() { return {items: [{id: 'ep1', title: '第 1 集'}], nextPage: null}; },
        async resolve() {
          return {kind: 'video', sources: [{id: 'p', label: '代理', mimeType: 'video/mp4', expiresAt: null, proxy: {path: '/s.mp4'}}], subtitles: []};
        },
      };
    }
  `);
  const brokenReport = await smokePlugin(brokenDir, {query: '缺代理', skipMedia: true});
  assert.equal(brokenReport.passed, false);
  assert.equal(brokenReport.stages[3].code, 'UNSUPPORTED_METHOD');

  const helpText = run('smoke', cwd, '--help');
  assert.match(helpText, /--proxy-path/);
  assert.match(helpText, /--proxy-params/);
  assert.match(helpText, /--proxy-range/);
  assert.match(helpText, /--probe-account-collections/);
  assert.match(helpText, /--probe-item-actions/);
  assert.match(helpText, /--sync-event/);
  assert.match(helpText, /--sub-source/);
  assert.match(helpText, /--search-filter/);
});

test('smoke exercises v1.3.0 accountCollections, mutateCollection, syncAccountState, itemActions, runItemAction, loginUi subSources, line settings and filtered search in VM', async t => {
  const cwd = await temp(t);
  const dir = join(cwd, 'multi-account-novel');
  run('create', cwd, ...args('novel', 'org.example.multiaccount', 'https://alpha.example.com'), '--out', 'multi-account-novel');

  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  manifest.permissions.network.origins = ['https://alpha.example.com', 'https://beta.example.com'];
  manifest.features = [
    'account', 'filters', 'authorSearch', 'tagSearch',
    'accountCollections', 'accountSync:favorite', 'accountSync:bookshelf', 'itemActions',
  ];
  manifest.subSources = [
    {id: 'alpha', label: '书源甲', scopeKey: 'site', origin: 'https://alpha.example.com'},
    {id: 'beta', label: '书源乙', scopeKey: 'site', origin: 'https://beta.example.com'},
  ];
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await writeFile(join(dir, 'index.js'), `
    export default function createPlugin() {
      const origin = 'https://alpha.example.com';
      return {
        async settings() {
          return {
            items: [{
              key: 'line', title: '发现线路', type: 'radio', role: 'line',
              defaultValue: 'alpha', options: {alpha: '书源甲', beta: '书源乙'},
            }],
          };
        },
        async filters() {
          return {items: {genre: {title: '分类', options: {scifi: '科幻', essay: '散文'}}}};
        },
        async loginUi() {
          return {
            scopeKey: 'site',
            defaultSubSource: 'alpha',
            subSources: [
              {id: 'alpha', label: '书源甲', origin: 'https://alpha.example.com'},
              {id: 'beta', label: '书源乙', origin: 'https://beta.example.com'},
            ],
            fields: [
              {key: 'token', label: '访问令牌', type: 'password', secret: true, subSourceId: 'alpha'},
              {key: 'token', label: '访问令牌', type: 'password', secret: true, subSourceId: 'beta'},
            ],
          };
        },
        async search({query, filter, field, authorId}) {
          if (field !== 'author' || authorId !== 'auth-42' || filter?.genre?.[0] !== 'scifi') {
            throw new Error('unexpected search filter params');
          }
          return {
            items: [{
              id: 'b-1', title: '星海来信 · ' + query, url: origin + '/b/1',
              subSourceId: 'alpha', sourceName: '书源甲', subSource: '书源甲',
              latestChapter: '第 88 章 归途', chapterCount: 88, isComplete: false,
            }],
            nextPage: null,
          };
        },
        async detail({itemId}) {
          return {
            id: itemId, title: '星海来信', url: origin + '/b/1',
            description: '多子源与账号同步测试作品。', authors: ['林舟'],
            subSourceId: 'alpha', sourceName: '书源甲', latestChapter: '第 88 章 归途', chapterCount: 88,
          };
        },
        async chapters() {
          return {items: [{id: 'c-1', title: '第 1 章'}], nextPage: null};
        },
        async read() {
          return {kind: 'novel', blocks: [{type: 'paragraph', text: '海风拂过港湾。'}]};
        },
        async accountCollections({subSourceId}) {
          if (subSourceId !== 'alpha') throw new Error('expected subSourceId=alpha');
          return {
            canCreate: true,
            collections: [{id: 'fav-1', title: '常用收藏', kind: 'favorite', count: 5, writable: true, containsItem: false}],
          };
        },
        async mutateCollection({action, collectionId, title, subSourceId}) {
          if (subSourceId !== 'alpha') throw new Error('expected subSourceId=alpha');
          return {ok: true, collectionId: collectionId || 'col-new', message: action + ':' + (title || collectionId)};
        },
        async syncAccountState({event, active, progress, subSourceId}) {
          if (subSourceId !== 'alpha') throw new Error('expected subSourceId=alpha');
          return {ok: true, synced: true, message: event + ':' + String(active) + ':' + String(progress)};
        },
        async itemActions({placement, subSourceId}) {
          if (subSourceId !== 'alpha') throw new Error('expected subSourceId=alpha');
          return {
            actions: [{
              id: 'shelf-move', label: '移动到书单', icon: 'folder', confirmText: '确认移动？',
              picker: {title: '选择书单', options: [{id: 'g1', label: '精选'}, {id: 'g2', label: '待读'}]},
            }],
          };
        },
        async runItemAction({actionId, selectedOptionIds, subSourceId}) {
          if (subSourceId !== 'alpha') throw new Error('expected subSourceId=alpha');
          return {ok: true, active: true, message: actionId + ':' + (selectedOptionIds || []).join(',')};
        },
      };
    }
  `);

  const jsonOut = JSON.parse(await runAsync(
    'smoke', cwd, dir,
    '--query', '林舟',
    '--search-filter', JSON.stringify({genre: ['scifi']}),
    '--search-field', 'author',
    '--author-id', 'auth-42',
    '--probe-login-ui',
    '--probe-account-collections',
    '--mutate-collection', JSON.stringify({action: 'create', title: '年度书单'}),
    '--sync-event', 'favorite',
    '--sync-active', 'true',
    '--sync-progress', '0.75',
    '--probe-item-actions',
    '--action-placement', 'detail',
    '--run-item-action', 'shelf-move',
    '--action-options', 'g1,g2',
    '--skip-media',
    '--json'
  ));
  assert.equal(jsonOut.passed, true, JSON.stringify(jsonOut.stages));
  assert.equal(jsonOut.expectedStages, 9);
  assert.deepEqual(jsonOut.stages[0].plugin.lineSettings, ['line']);
  assert.equal(jsonOut.stages[0].plugin.loginUi.subSourceCount, 2);
  assert.equal(jsonOut.stages[0].plugin.loginUi.scopeKey, 'site');
  assert.equal(jsonOut.stages[1].firstItem.subSourceId, 'alpha');
  assert.equal(jsonOut.stages[1].firstItem.latestChapter, '第 88 章 归途');
  assert.equal(jsonOut.stages[2].detail.subSourceId, 'alpha');
  assert.equal(jsonOut.stages[4].title, 'accountCollections');
  assert.equal(jsonOut.stages[4].canCreate, true);
  assert.equal(jsonOut.stages[4].subSourceId, 'alpha');
  assert.equal(jsonOut.stages[5].title, 'mutateCollection');
  assert.equal(jsonOut.stages[5].collectionId, 'col-new');
  assert.equal(jsonOut.stages[6].title, 'syncAccountState');
  assert.equal(jsonOut.stages[6].synced, true);
  assert.equal(jsonOut.stages[7].title, 'itemActions');
  assert.deepEqual(jsonOut.stages[7].actionIds, ['shelf-move']);
  assert.equal(jsonOut.stages[8].title, 'runItemAction');
  assert.equal(jsonOut.stages[8].active, true);
  assert.equal(jsonOut.stages[8].message, 'shelf-move:g1,g2');
});

test('smoke --probe-comments exercises commentSummary, 0-based paraId fallback, chapterReviews and paragraphComments in VM', async t => {
  const cwd = await temp(t);
  const dir = join(cwd, 'comments-novel');
  run('create', cwd, ...args('novel', 'org.example.commentsnovel', 'https://books.example.com'), '--out', 'comments-novel');

  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  manifest.features = ['reviews', 'chapterReviews', 'paragraphComments', 'reviewSort', 'spoiler'];
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await writeFile(join(dir, 'index.js'), `
    export default function createPlugin() {
      const origin = 'https://books.example.com';
      return {
        async search() { return {items: [{id: 'b1', title: '海岛手记', url: origin + '/b/1'}], nextPage: null}; },
        async detail({itemId}) { return {id: itemId, title: '海岛手记', url: origin + '/b/1', description: '段评示例', authors: ['林舟']}; },
        async chapters() { return {items: [{id: 'ch1', title: '第一章', commentCount: 12}], nextPage: null}; },
        async read() {
          return {
            kind: 'novel',
            chapterCommentCount: 12,
            blocks: [
              {type: 'paragraph', text: '第一段正文', paraId: 'p_0', commentCount: 3},
              {type: 'image', resource: {url: origin + '/img/1.jpg'}},
              {type: 'paragraph', text: '第二段正文'},
            ],
          };
        },
        async commentSummary({itemId, chapterId}) {
          if (itemId !== 'b1' || chapterId !== 'ch1') throw new Error('unexpected summary ids');
          return {chapterCount: 12, paragraphs: {p_0: 3, '1': 5}};
        },
        async reviews({chapterId, paraId, paraIndex}) {
          if (paraId !== undefined) {
            return {
              items: [{id: 'pc-' + paraId, author: '读者甲', content: '段评内容', chapterId, paraId, paraIndex, spoiler: false}],
              nextPage: null,
            };
          }
          return {
            items: [{id: 'cc-1', author: '读者乙', content: '章评内容', chapterId}],
            nextPage: null,
          };
        },
      };
    }
  `);

  const jsonOut = JSON.parse(await runAsync(
    'smoke', cwd, dir,
    '--query', '海岛',
    '--probe-comments',
    '--para-index', '1',
    '--skip-media',
    '--json'
  ));
  assert.equal(jsonOut.passed, true, JSON.stringify(jsonOut.stages));
  assert.equal(jsonOut.expectedStages, 5);
  assert.equal(jsonOut.stages[4].title, 'readerComments');
  assert.equal(jsonOut.stages[4].commentSummary.chapterCount, 12);
  assert.equal(jsonOut.stages[4].chapterReviewCount, 1);
  assert.equal(jsonOut.stages[4].scopedReviewCount, 1);
  assert.equal(jsonOut.stages[4].probedScope, 'paraId=1');

  const helpText = run('smoke', cwd, '--help');
  assert.match(helpText, /--probe-comments/);
  assert.match(helpText, /--para-id/);
  assert.match(helpText, /--para-index/);
  assert.match(helpText, /--page-index/);
});
