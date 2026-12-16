// The market index contract shared by build-index.mjs, validate-index.mjs and
// the app (lib/plugins/market/market_index.dart). Keep the three in step.
import {validateManifest, validateOrigin} from '../sdk/validate.mjs';

export const SCHEMA_VERSION = 1;
export const MAX_PLUGINS = 2000;
export const MAX_PACKAGE_BYTES = 4 * 1024 * 1024;
const kinds = ['novel', 'manga', 'video', 'audio', 'music'];
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function fail(path, message) {
  throw new Error(`${path}: ${message}`);
}
function https(value, path) {
  let url;
  try {
    if (typeof value !== 'string' || !/^https:\/\//.test(value) || /[\x00-\x20\\]/.test(value)) throw new Error();
    url = new URL(value);
  } catch {
    fail(path, 'URL required');
  }
  if (url.protocol !== 'https:' || url.username || url.password) fail(path, 'HTTPS URL without credentials required');
  return url;
}
function text(value, path, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail(path, `text up to ${max} chars required`);
}

export function validateEntry(entry, path = 'plugin') {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail(path, 'object required');
  text(entry.id, `${path}.id`, 160);
  if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*){2,}$/.test(entry.id)) fail(`${path}.id`, 'reverse-domain id required');
  text(entry.name, `${path}.name`, 100);
  text(entry.author, `${path}.author`, 100);
  if (!semver.test(entry.version ?? '')) fail(`${path}.version`, 'x.y.z required');
  if (entry.minAppVersion !== undefined && !semver.test(entry.minAppVersion)) fail(`${path}.minAppVersion`, 'x.y.z required');
  if (entry.apiVersion !== undefined && entry.apiVersion !== '0.1') fail(`${path}.apiVersion`, 'unsupported');
  const type = entry.mediaType ?? entry.type;
  if (!kinds.includes(type)) fail(`${path}.mediaType`, `one of ${kinds.join(', ')}`);
  if (entry.description !== undefined) text(entry.description, `${path}.description`, 1000);
  if (entry.icon !== undefined) https(entry.icon, `${path}.icon`);
  if (entry.homepage !== undefined) https(entry.homepage, `${path}.homepage`);
  const download = entry.download;
  if (!download || typeof download !== 'object') fail(`${path}.download`, 'object required');
  if (download.url !== `dist/${entry.id}.zip`) https(download.url, `${path}.download.url`);
  if (!/^[0-9a-f]{64}$/.test(download.sha256 ?? '')) fail(`${path}.download.sha256`, '64 lowercase hex chars required');
  if (download.size !== undefined && !(Number.isInteger(download.size) && download.size > 0 && download.size <= MAX_PACKAGE_BYTES)) {
    fail(`${path}.download.size`, `1..${MAX_PACKAGE_BYTES} bytes`);
  }
  for (const [i, mirror] of (download.mirrors ?? []).entries()) https(mirror, `${path}.download.mirrors[${i}]`);
  const origins = entry.permissions?.network?.origins;
  if (!Array.isArray(origins) || origins.length === 0) fail(`${path}.permissions.network.origins`, 'non-empty list required');
  for (const [i, origin] of origins.entries()) {
    try { validateOrigin(origin); } catch (error) { fail(path + '.permissions.network.origins[' + i + ']', error.message); }
  }
  if (new Set(origins).size !== origins.length) fail(`${path}.permissions.network.origins`, 'duplicates');
  return entry;
}

export function validateIndex(index) {
  if (!index || typeof index !== 'object') fail('index', 'object required');
  if (index.schemaVersion !== SCHEMA_VERSION) fail('index.schemaVersion', `must be ${SCHEMA_VERSION}`);
  text(index.name, 'index.name', 100);
  if (index.description !== undefined) text(index.description, 'index.description', 1000);
  if (!Array.isArray(index.plugins)) fail('index.plugins', 'list required');
  if (index.plugins.length > MAX_PLUGINS) fail('index.plugins', `at most ${MAX_PLUGINS}`);
  const seen = new Set();
  index.plugins.forEach((entry, i) => {
    validateEntry(entry, `plugins[${i}]`);
    if (seen.has(entry.id)) fail(`plugins[${i}].id`, `duplicate ${entry.id}`);
    seen.add(entry.id);
  });
  return index;
}

/** The record a manifest implies; build-index.mjs adds download and meta. */
export function entryFromManifest(manifest) {
  validateManifest(manifest);
  return {
    id: manifest.id,
    name: manifest.name,
    mediaType: manifest.mediaType,
    version: manifest.version,
    apiVersion: manifest.apiVersion,
    author: manifest.author,
    ...(manifest.description ? {description: manifest.description} : {}),
    license: manifest.license,
    languages: manifest.languages,
    permissions: {network: {origins: manifest.permissions.network.origins}},
  };
}
