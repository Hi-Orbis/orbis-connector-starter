#!/usr/bin/env node
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {buildPackage} from '../market/package.mjs';

const usage = 'npm run pack -- <plugin-dir> [output.zip]';
async function packOne(dir, output) {
  const {manifest, zip} = await buildPackage(dir);
  const path = resolve(output ?? (manifest.id + '-' + manifest.version + '.zip'));
  if (!path.toLowerCase().endsWith('.zip')) throw new Error('输出路径须以 .zip 结尾');
  await mkdir(dirname(path), {recursive: true});
  const tmp = join(dirname(path), '.' + basename(path) + '.' + randomUUID() + '.tmp');
  try {
    await writeFile(tmp, zip, {flag: 'wx'});
    await rename(tmp, path);
  } finally { await rm(tmp, {force: true}); }
  console.log(path + '\n' + zip.length + ' bytes\nsha256: ' + createHash('sha256').update(zip).digest('hex'));
}
async function main(args) {
  if (args[0] === '--help') return console.log(usage);
  if (args.length === 0) {
    const dirs = (await readdir('plugins', {withFileTypes: true})).filter(d => d.isDirectory()).map(d => d.name).sort();
    for (const name of dirs) {
      const {manifest} = await buildPackage(join('plugins', name));
      await packOne(join('plugins', name), join('dist', manifest.id + '.zip'));
    }
    return;
  }
  if (args.length > 2) throw new Error('用法：' + usage);
  await packOne(args[0], args[1]);
}
main(process.argv.slice(2)).catch(err => { console.error(err.message); process.exitCode = 1; });
