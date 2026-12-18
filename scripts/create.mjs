#!/usr/bin/env node
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {validateManifest, validateOrigin} from '../sdk/validate.mjs';

const usage = 'npm run create -- --template novel-html --id com.example.mybook --name "示例书源" --origin https://www.example.com [--out ./my-plugins/mybook]';
const templates = ['novel', 'novel-html', 'novel-ebook', 'manga', 'video', 'audio', 'custom-protocol', 'rating-provider'];
async function main() {
  const {values: {template, id, name, origin, out, help}} = parseArgs({options: {
    template: {type: 'string'}, id: {type: 'string'}, name: {type: 'string'}, origin: {type: 'string'},
    out: {type: 'string'}, help: {type: 'boolean'},
  }});
  if (help) return console.log(usage);
  if (!templates.includes(template)) throw new Error('模板可选：' + templates.join(' | '));
  validateOrigin(origin);
  if (origin.includes('*')) throw new Error('--origin 需要可请求的 HTTPS 站点，不是通配声明');
  const dir = new URL('../templates/' + template + '/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', dir), 'utf8'));
  const exampleName = manifest.name;
  Object.assign(manifest, {id, name, author: '请填写作者'});
  manifest.permissions.network.origins = [origin];
  if (template === 'novel-ebook') {
    manifest.baseUrl = origin;
    delete manifest.mirrors; // Only opt in to mirrors the author actually controls.
  }
  validateManifest(manifest);
  const target = resolve(out ?? join('my-plugins', id));
  // Replace complete JS literals, so quotes in the display name remain data.
  let source = (await readFile(new URL('index.js', dir), 'utf8'))
    .replaceAll("'https://catalog.example.invalid'", () => JSON.stringify(origin))
    .replaceAll("'https://catalog.example.invalid/'", () => JSON.stringify(origin + '/'))
    .replaceAll("'https://api.example.com'", () => JSON.stringify(origin))
    .replaceAll("'https://api.example.com/'", () => JSON.stringify(origin + '/'))
    .replaceAll("'https://ratings.example.com'", () => JSON.stringify(origin))
    .replaceAll("'https://ratings.example.com/'", () => JSON.stringify(origin + '/'))
    .replaceAll("'" + exampleName + "'", () => JSON.stringify(name));
  if (resolve(target, '../../sdk/fanfan.d.ts') !== fileURLToPath(new URL('../sdk/fanfan.d.ts', import.meta.url))) {
    source = source.replace("/** @param {import('../../sdk/fanfan.d.ts').Host} host */", '// Host 类型见Orbis SDK 的 sdk/fanfan.d.ts。');
  }
  await mkdir(dirname(target), {recursive: true});
  try { await mkdir(target); } catch (e) {
    if (e.code === 'EEXIST') throw new Error('目录已存在，不覆盖：' + target);
    throw e;
  }
  await writeFile(join(target, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await writeFile(join(target, 'index.js'), source);
  const hint = template === 'novel-html'
    ? '调整 index.js 顶部 SITE_CONFIG。'
    : template === 'custom-protocol'
      ? '调整 index.js 顶部协议参数与接口路径，联调时加 --unrestricted。'
      : template === 'rating-provider'
        ? '调整 index.js 中的评分检索、详情与短评映射，联调可用 npm run smoke -- <目录> --rating-title="标题"。'
        : '调整 index.js 中的接口与字段映射。';
  console.log('已创建：' + target + '\n1. ' + hint +
    '\n2. 在清单填写作者、许可与所需 CDN；按开发指南在 SDK 的 test/ 添加脱敏夹具测试，然后运行 npm test。' +
    '\n3. 在 SDK 目录打包：npm run pack -- ' + JSON.stringify(target));
}
main().catch(err => { console.error(err.message + '\n用法：' + usage); process.exitCode = 1; });
