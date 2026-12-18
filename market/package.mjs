import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {validateManifest} from '../sdk/validate.mjs';
import {MAX_PACKAGE_BYTES} from './schema.mjs';
import {zipStore, readStoredZip} from './zip.mjs';

const decoder = new TextDecoder('utf-8', {fatal: true});

export function validatePackageFiles(manifestBytes, source, options = {}) {
  if (manifestBytes.length > 65536) throw new Error('manifest.json 超过 64 KiB');
  const manifest = validateManifest(JSON.parse(decoder.decode(manifestBytes)), options);
  if (source.length > 2 * 1024 * 1024 || !decoder.decode(source).trim()) {
    throw new Error('index.js 不能为空或超过 2 MiB');
  }
  // Syntax only: packaging never imports or executes connector code.
  execFileSync(process.execPath, ['--input-type=module', '--check'], {input: source, stdio: ['pipe', 'pipe', 'pipe']});
  return manifest;
}

export async function buildPackage(dir) {
  const [manifestBytes, source] = await Promise.all(['manifest.json', 'index.js'].map(name => readFile(join(dir, name))));
  const manifest = validatePackageFiles(manifestBytes, source);
  const zip = zipStore([{name: 'manifest.json', data: manifestBytes}, {name: 'index.js', data: source}]);
  if (zip.length > MAX_PACKAGE_BYTES) throw new Error('ZIP 超过 4 MiB');
  return {manifest, zip};
}

export function inspectPackage(zip) {
  if (zip.length > MAX_PACKAGE_BYTES) throw new Error('ZIP 超过 4 MiB');
  const files = readStoredZip(zip);
  if (files.size !== 2 || !files.has('manifest.json') || !files.has('index.js')) {
    throw new Error('ZIP 根目录必须且只能包含 manifest.json 与 index.js');
  }
  return validatePackageFiles(files.get('manifest.json'), files.get('index.js'));
}
