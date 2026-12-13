#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {isDeepStrictEqual, parseArgs} from 'node:util';
import {readFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {inspectPackage} from './package.mjs';
import {entryFromManifest, validateIndex} from './schema.mjs';

const {positionals: [path = 'index.json'], values} = parseArgs({
  allowPositionals: true, options: {'verify-dist': {type: 'boolean'}},
});
const index = validateIndex(JSON.parse(await readFile(path, 'utf8')));
if (values['verify-dist']) {
  for (const entry of index.plugins) {
    const file = `dist/${entry.id}.zip`;
    const url = new URL(entry.download.url, 'https://connectors.example.com/');
    if (!url.pathname.endsWith('/' + file) || url.search || url.hash) {
      throw new Error(`${entry.id}: download URL must end in /${file}`);
    }
    const bytes = await readFile(join(dirname(path), file));
    if (bytes.length !== entry.download.size) throw new Error(`${entry.id}: ZIP size mismatch`);
    if (createHash('sha256').update(bytes).digest('hex') !== entry.download.sha256) {
      throw new Error(`${entry.id}: ZIP sha256 mismatch`);
    }
    const manifest = entryFromManifest(inspectPackage(bytes));
    for (const key of new Set([...Object.keys(manifest), 'description'])) {
      if (!isDeepStrictEqual(entry[key], manifest[key])) throw new Error(`${entry.id}: ZIP manifest mismatch (${key})`);
    }
  }
}
console.log(`${path}: ${index.plugins.length} plugins OK`);
