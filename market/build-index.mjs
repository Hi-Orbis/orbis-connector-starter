#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {copyFile, mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {buildPackage} from './package.mjs';
import {entryFromManifest, validateIndex, SCHEMA_VERSION} from './schema.mjs';

const {values: args} = parseArgs({options: {
  root: {type: 'string', default: '.'}, 'base-url': {type: 'string'},
  'site-dir': {type: 'string'},
}});
const root = resolve(args.root);
const output = name => join(root, name);
const json = async file => JSON.parse(await readFile(output(file), 'utf8'));
const previous = await json('index.json').catch(error => { if (error.code !== 'ENOENT') throw error; });
const meta = await json('market/repo-meta.json');
const location = args['base-url'] ?? process.env.MARKET_BASE_URL ?? process.env.CF_PAGES_URL ?? meta.baseUrl;
const base = location ? new URL(location) : null;
if (base && (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash)) {
  throw new Error('订阅站根地址必须为 HTTPS，不含账号、查询字符串或片段');
}
if (base) base.pathname = base.pathname.replace(/\/*$/, '/');
const sources = output('plugins');
const dirs = (await readdir(sources, {withFileTypes: true})).filter(dir => dir.isDirectory()).map(dir => dir.name).sort();
const outputs = new Map();
const plugins = [];
const now = new Date().toISOString();
for (const dir of dirs) {
  const {manifest, zip} = await buildPackage(join(sources, dir));
  const entry = entryFromManifest(manifest);
  const file = `dist/${entry.id}.zip`;
  if (outputs.has(file)) throw new Error('重复插件 ID：' + entry.id);
  outputs.set(file, zip);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  const old = previous?.plugins?.find(row => row.id === entry.id);
  plugins.push({...entry, download: {url: base ? new URL(file, base).href : file, sha256, size: zip.length},
    updatedAt: old?.download?.sha256 === sha256 && old.updatedAt ? old.updatedAt : now});
}
const index = validateIndex({
  schemaVersion: SCHEMA_VERSION,
  name: meta.name,
  ...(meta.description ? {description: meta.description} : {}),
  plugins,
});
const {updatedAt: oldDate, ...oldIndex} = previous ?? {};
index.updatedAt = oldDate && JSON.stringify(index) === JSON.stringify(oldIndex) ? oldDate : now;
const body = JSON.stringify(index, null, 2) + '\n';
await mkdir(output('dist'), {recursive: true});
for (const [file, zip] of outputs) await writeFile(output(file), zip);
await writeFile(output('index.json'), body);
if (args['site-dir']) {
  // Require a fresh directory so a removed connector cannot remain exposed.
  const site = resolve(args['site-dir']);
  await mkdir(site);
  await mkdir(join(site, 'dist'));
  await writeFile(join(site, 'index.json'), body);
  for (const file of outputs.keys()) await copyFile(output(file), join(site, file));
}
console.log('index.json: ' + plugins.length + ' connectors; ' + (base ? 'downloads at ' + base.href : 'relative downloads'));
