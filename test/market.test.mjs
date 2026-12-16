import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectPackage} from '../market/package.mjs';
import {validateIndex} from '../market/schema.mjs';
import {readStoredZip, zipStore} from '../market/zip.mjs';

const starter = fileURLToPath(new URL('../', import.meta.url));
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const ids = ['archive-audio', 'gutendex', 'subsonic'].map(name => 'org.orbis.connector.' + name);
const call = (root, name, ...args) => execFileSync(process.execPath, [join(starter, 'market', name + '.mjs'), ...args],
  {cwd: root, encoding: 'utf8', env: {...process.env, MARKET_BASE_URL: '', CF_PAGES_URL: ''}});
const validate = (root, path = 'index.json') => call(root, 'validate-index', path, '--verify-dist');
async function setup(t, copyPlugins = true) {
  const dir = await mkdtemp(join(starter, '.test-market-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  if (copyPlugins) {
    await cp(join(starter, 'plugins'), join(dir, 'plugins'), {recursive: true});
    await mkdir(join(dir, 'market'));
    await cp(join(starter, 'market/repo-meta.json'), join(dir, 'market/repo-meta.json'));
  }
  return dir;
}

const demoDisclaimer = '示范/参考连接器，不保证更新与持续可用；公版范围以来源标注和您所在地区法律为准。';
test('delivered whitelist, ZIPs, digests and manifests agree with connector sources', async () => {
  assert.match(validate(starter), /plugins OK/);
  const index = validateIndex(await readJson(join(starter, 'index.json')));
  assert.ok(index.description?.includes(demoDisclaimer));
  assert.ok(ids.every(id => index.plugins.some(row => row.id === id)));
  for (const {id, name, description, download} of index.plugins.filter(row => ids.includes(row.id))) {
    assert.match(name, /示范/);
    assert.ok(description?.includes(demoDisclaimer));
    assert.ok(new URL(download.url, 'https://market.example.com/').pathname.endsWith('/dist/' + id + '.zip'));
    const files = readStoredZip(await readFile(join(starter, 'dist', id + '.zip')));
    const dir = id.split('.').at(-1);
    for (const [name, bytes] of files) assert.deepEqual(bytes, await readFile(join(starter, 'plugins', dir, name)));
  }
});

test('default build is host-independent; Pages build stages only static output with the actual base URL', async t => {
  const root = await setup(t);
  call(root, 'build-index');
  const index = await readJson(join(root, 'index.json'));
  assert.ok(index.plugins.every(row => row.download.url === 'dist/' + row.id + '.zip'));
  validate(root);
  call(root, 'build-index', '--base-url', 'https://market.example.com/my-project', '--site-dir', '_site');
  validate(root, '_site/index.json');
  const pagesIndex = await readJson(join(root, '_site/index.json'));
  assert.ok(pagesIndex.plugins.every(row => row.download.url === 'https://market.example.com/my-project/dist/' + row.id + '.zip'));
  assert.deepEqual((await readdir(join(root, '_site'))).sort(), ['dist', 'index.json']);
  assert.deepEqual(index.plugins.map(row => row.download.sha256), pagesIndex.plugins.map(row => row.download.sha256));
  assert.throws(() => call(root, 'build-index', '--base-url', 'http://market.example.com'), /HTTPS/);
  await cp(join(root, 'plugins/subsonic'), join(root, 'plugins/duplicate'), {recursive: true});
  assert.throws(() => call(root, 'build-index'), /重复插件 ID/);
});

test('index validation rejects unsafe paths and verifies size, digest, ZIP structure and manifest separately', async t => {
  const dir = await setup(t, false);
  const index = await readJson(join(starter, 'index.json'));
  index.plugins.splice(1);
  const item = index.plugins[0];
  const file = 'dist/' + item.id + '.zip';
  await mkdir(join(dir, 'dist'));
  const valid = await readFile(join(starter, file));
  const put = async (bytes, overrides = {}) => {
    Object.assign(item.download, {url: file, sha256: createHash('sha256').update(bytes).digest('hex'),
      size: bytes.length, ...overrides});
    await writeFile(join(dir, file), bytes);
    await writeFile(join(dir, 'index.json'), JSON.stringify(index));
  };
  for (const url of ['../' + file, '//other.example/' + file, 'dist/%2e%2e/other.zip', file + '?v=1']) {
    await put(valid, {url});
    assert.throws(() => validate(dir), /URL required/);
  }
  await put(valid, {size: valid.length + 1});
  assert.throws(() => validate(dir), /size mismatch/);
  await put(valid, {sha256: '0'.repeat(64)});
  assert.throws(() => validate(dir), /sha256 mismatch/);
  const corrupted = Buffer.from(valid);
  corrupted[corrupted.length - 1] ^= 1;
  await put(corrupted);
  assert.throws(() => validate(dir), /ZIP 目录/);
  const contents = [...readStoredZip(valid)].map(([name, data]) => ({name, data}));
  assert.throws(() => inspectPackage(zipStore([...contents, {name: 'extra.txt', data: Buffer.from('x')} ])), /只能包含/);
  assert.throws(() => inspectPackage(zipStore([{name: '../outside.js', data: Buffer.from('x')} ])), /越级路径/);
  await put(valid);
  item.name = 'Metadata replaced';
  await writeFile(join(dir, 'index.json'), JSON.stringify(index));
  assert.throws(() => validate(dir), /manifest mismatch \(name\)/);
});
