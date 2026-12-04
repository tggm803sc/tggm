#!/usr/bin/env node
/**
 * Prove the Pages bundle before it is uploaded.
 *
 * Every claim here is about the built `dist/`, checked against the repository
 * itself: the avatar is compared to the pin in `player-identity.js` (bytes and
 * SHA-256), every `src`/`href` a page carries must resolve to a real file, the
 * heavy-asset census must be intact, no asset path may be absolute (the site
 * lives under `/tggm-living-city/`), and no source map may ship.
 *
 * Also writes `dist/deploy-manifest.json`, the list of files the live smoke
 * test fetches back, so both halves agree on what was built.
 *
 * Run after `npm run build`: `node scripts/verify-pages-bundle.mjs`
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { censusReport, countExtensions, walkFiles } from './lib/asset-census.mjs';

const DIST = 'dist';
const PAGES = ['index', 'world', 'play', 'forge', 'graphics', 'identity', 'engineering', 'builder', 'workbench', 'specialists', 'projectforge', 'cloud'];
// The census used to be `{ '.glb': 40 }`, measured on a machine whose ignored
// `public/assets/world/` held generated delivery packs. See asset-census.mjs:
// the expectation now comes from the committed inventory and the source tree.
const FLOORS = JSON.parse(readFileSync('scripts/lib/asset-floors.json', 'utf8'));

const failures = [];
const fail = (message) => failures.push(message);
const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;

const assetsDir = join(DIST, 'assets');
if (!existsSync(DIST) || !existsSync(assetsDir)) {
  console.error('dist/ is missing — run `npm run build` first.');
  process.exit(1);
}

// 1. Every page entry, non-empty.
PAGES.forEach((page) => {
  const path = join(DIST, `${page}.html`);
  if (!existsSync(path) || statSync(path).size === 0) fail(`missing or empty dist/${page}.html`);
});

// 2. The canonical avatar, byte-identical to its pin.
const identity = readFileSync('src/world/game/player-identity.js', 'utf8');
const pinnedBytes = Number((identity.match(/bytes:\s*(\d+)/) || [])[1]);
const pinnedSha = (identity.match(/sha256:\s*'([a-f0-9]{64})'/) || [])[1];
const avatars = readdirSync(assetsDir).filter((name) => /^casual-man-rigged-.*\.glb$/.test(name));
let avatar = null;
if (avatars.length !== 1) {
  fail(`expected exactly one built avatar, found ${avatars.length}`);
} else {
  avatar = avatars[0];
  const path = join(assetsDir, avatar);
  const bytes = statSync(path).size;
  const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
  if (!pinnedBytes || bytes !== pinnedBytes) fail(`avatar is ${bytes} bytes, the pin says ${pinnedBytes}`);
  if (!pinnedSha || sha !== pinnedSha) fail(`avatar SHA-256 ${sha} does not match the pin ${pinnedSha}`);
}

// 3. Every reference a page carries resolves, and none is absolute.
const htmlFiles = readdirSync(DIST).filter((name) => name.endsWith('.html'));
htmlFiles.forEach((file) => {
  const html = readFileSync(join(DIST, file), 'utf8');
  if (/(?:src|href)="\/assets\//.test(html)) fail(`${file} uses an absolute /assets path, which breaks the Pages base path`);
  for (const match of html.matchAll(/(?:src|href)="(\.?\/?assets\/[A-Za-z0-9._/-]+)"/g)) {
    const ref = match[1].replace(/^\.?\//, '');
    if (!existsSync(join(DIST, ref))) fail(`${file} references missing ${ref}`);
  }
});

// The whole bundle, once: model packs live in subdirectories, so every count
// below walks the tree rather than the top of dist/assets.
const listFiles = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
  const path = join(dir, entry.name);
  return entry.isDirectory() ? listFiles(path, relative) : [{ path: relative, size: statSync(path).size }];
});
const bundle = listFiles(DIST);
const totalBytes = bundle.reduce((sum, file) => sum + file.size, 0);

// The selectable premade outfits are separate GLB files. Prove each one made
// it through Vite's production URL rewrite instead of checking source files only.
const PREMADE_AVATARS = ['male-suit', 'female-suit', 'male-hoodie', 'female-punk'];
const premadeAvatars = PREMADE_AVATARS.map((id) => {
  const matches = bundle.filter((file) => file.path.startsWith('assets/') && new RegExp(`(?:^|/)${id}-[A-Za-z0-9_-]+\\\\.glb#!/usr/bin/env node
/**
 * Prove the Pages bundle before it is uploaded.
 *
 * Every claim here is about the built `dist/`, checked against the repository
 * itself: the avatar is compared to the pin in `player-identity.js` (bytes and
 * SHA-256), every `src`/`href` a page carries must resolve to a real file, the
 * heavy-asset census must be intact, no asset path may be absolute (the site
 * lives under `/tggm-living-city/`), and no source map may ship.
 *
 * Also writes `dist/deploy-manifest.json`, the list of files the live smoke
 * test fetches back, so both halves agree on what was built.
 *
 * Run after `npm run build`: `node scripts/verify-pages-bundle.mjs`
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { censusReport, countExtensions, walkFiles } from './lib/asset-census.mjs';

const DIST = 'dist';
const PAGES = ['index', 'world', 'play', 'forge', 'graphics', 'identity', 'engineering', 'builder', 'workbench', 'specialists', 'projectforge', 'cloud'];
// The census used to be `{ '.glb': 40 }`, measured on a machine whose ignored
// `public/assets/world/` held generated delivery packs. See asset-census.mjs:
// the expectation now comes from the committed inventory and the source tree.
const FLOORS = JSON.parse(readFileSync('scripts/lib/asset-floors.json', 'utf8'));

const failures = [];
const fail = (message) => failures.push(message);
const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;

const assetsDir = join(DIST, 'assets');
if (!existsSync(DIST) || !existsSync(assetsDir)) {
  console.error('dist/ is missing — run `npm run build` first.');
  process.exit(1);
}

// 1. Every page entry, non-empty.
PAGES.forEach((page) => {
  const path = join(DIST, `${page}.html`);
  if (!existsSync(path) || statSync(path).size === 0) fail(`missing or empty dist/${page}.html`);
});

// 2. The canonical avatar, byte-identical to its pin.
const identity = readFileSync('src/world/game/player-identity.js', 'utf8');
const pinnedBytes = Number((identity.match(/bytes:\s*(\d+)/) || [])[1]);
const pinnedSha = (identity.match(/sha256:\s*'([a-f0-9]{64})'/) || [])[1];
const avatars = readdirSync(assetsDir).filter((name) => /^casual-man-rigged-.*\.glb$/.test(name));
let avatar = null;
if (avatars.length !== 1) {
  fail(`expected exactly one built avatar, found ${avatars.length}`);
} else {
  avatar = avatars[0];
  const path = join(assetsDir, avatar);
  const bytes = statSync(path).size;
  const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
  if (!pinnedBytes || bytes !== pinnedBytes) fail(`avatar is ${bytes} bytes, the pin says ${pinnedBytes}`);
  if (!pinnedSha || sha !== pinnedSha) fail(`avatar SHA-256 ${sha} does not match the pin ${pinnedSha}`);
}

// 3. Every reference a page carries resolves, and none is absolute.
const htmlFiles = readdirSync(DIST).filter((name) => name.endsWith('.html'));
htmlFiles.forEach((file) => {
  const html = readFileSync(join(DIST, file), 'utf8');
  if (/(?:src|href)="\/assets\//.test(html)) fail(`${file} uses an absolute /assets path, which breaks the Pages base path`);
  for (const match of html.matchAll(/(?:src|href)="(\.?\/?assets\/[A-Za-z0-9._/-]+)"/g)) {
    const ref = match[1].replace(/^\.?\//, '');
    if (!existsSync(join(DIST, ref))) fail(`${file} references missing ${ref}`);
  }
});

// The whole bundle, once: model packs live in subdirectories, so every count
// below walks the tree rather than the top of dist/assets.
const listFiles = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
  const path = join(dir, entry.name);
  return entry.isDirectory() ? listFiles(path, relative) : [{ path: relative, size: statSync(path).size }];
});
).test(file.path));
  if (matches.length !== 1) {
    fail(`expected exactly one built GLB for ${id}, found ${matches.length}`);
    return null;
  }
  if (matches[0].size < 100_000) fail(`${id} GLB is unexpectedly small (${matches[0].size} bytes)`);
  return { id, path: matches[0].path, bytes: matches[0].size };
}).filter(Boolean);

// 4. Census: a build that silently drops the heavy assets still passes 1-3.
const currencyOf = (files) => countExtensions(files);
const sources = currencyOf([...walkFiles('src'), ...walkFiles('public')]);
const census = censusReport({
  floors: FLOORS,
  sources,
  bundle: currencyOf(bundle.map((file) => file.path)),
});
census.problems.forEach(fail);
const censusLabel = census.rows.map((row) => `${row.shipped} ${row.ext.slice(1).toUpperCase()}`);

// 5. No source maps anywhere in the bundle.
const maps = bundle.filter((file) => file.path.endsWith('.map'));
if (maps.length) fail(`${maps.length} source map(s) in the bundle, e.g. ${maps[0].path}`);

// 6. The manifest the live smoke test reads back. The largest script world.html
// loads is its entry chunk; the first one is the modulepreload polyfill.
const worldHtml = readFileSync(join(DIST, 'world.html'), 'utf8');
const worldScripts = [...new Set([...worldHtml.matchAll(/assets\/[A-Za-z0-9._-]+\.js/g)].map((match) => match[0]))]
  .map((path) => ({ path, size: statSync(join(DIST, path)).size }))
  .sort((a, b) => b.size - a.size);
const manifest = {
  avatar: avatar ? `assets/${avatar}` : null,
  avatarBytes: avatar ? statSync(join(assetsDir, avatar)).size : null,
  premadeAvatars,
  worldChunk: worldScripts[0]?.path || null,
  worldChunkBytes: worldScripts[0]?.size || null,
  worldCss: (worldHtml.match(/assets\/[A-Za-z0-9._-]+\.css/) || [null])[0],
  files: bundle.length,
  bytes: totalBytes,
  builtAt: new Date().toISOString(),
};
if (!manifest.worldChunk) fail('world.html references no script chunk');
writeFileSync(join(DIST, 'deploy-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`bundle: ${bundle.length} files, ${mb(totalBytes)} (${censusLabel.join(', ')})`);
if (manifest.avatar) console.log(`avatar: ${manifest.avatar} ${mb(manifest.avatarBytes)} — matches the pin`);
if (failures.length) {
  console.error(`\nFAIL (${failures.length})`);
  failures.forEach((message) => console.error(`  - ${message}`));
  process.exit(1);
}
console.log('PASS: the bundle is complete and every page reference resolves');
