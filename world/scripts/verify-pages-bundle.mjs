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

import { PLAYER_IDENTITIES, CAST_CLIP_LIBRARY_META } from '../src/world/game/identity-library.js';
import { censusReport, countExtensions, walkFiles } from './lib/asset-census.mjs';
import { assertNoPrivateBuildAssets, isPrivateBuildAsset } from './public-build-assets.mjs';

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

// Fail before inventorying or stamping a stale build.
assertNoPrivateBuildAssets(DIST);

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

const mobileIdentity = identity.split('export const PLAYER_IDENTITY_MOBILE = ')[1]?.split('});')[0] || '';
const mobilePin = mobileIdentity.match(/sha256:\s*'([a-f0-9]{64})'/)?.[1];
const mobileBytes = Number(mobileIdentity.match(/bytes:\s*(\d+)/)?.[1]);
const mobileAvatars = readdirSync(assetsDir).filter((name) => /^casual-man-mobile-.*\.glb$/.test(name));
if (mobileAvatars.length !== 1) {
  fail(`expected exactly one built mobile avatar, found ${mobileAvatars.length}`);
} else {
  const mobile = readFileSync(join(assetsDir, mobileAvatars[0]));
  if (mobile.length !== mobileBytes || createHash('sha256').update(mobile).digest('hex') !== mobilePin) {
    fail('mobile avatar does not match the source pin');
  }
}

// The Vite 6 migration must preserve each nested cast outfit and shared clip
// library, not merely the total number of GLBs. Compare the actual shipped
// bytes against the existing identity pins.
const castPins = [
  ...PLAYER_IDENTITIES.filter(identity => identity.kind === 'authored')
    .flatMap(identity => identity.outfits.map(outfit => ({ file: 'cast/' + outfit.id + '.glb', bytes: outfit.bytes, sha256: outfit.sha256 }))),
  CAST_CLIP_LIBRARY_META,
];
for (const pin of castPins) {
  const stem = pin.file.split('/').pop().replace(/\.glb$/, '');
  const matches = readdirSync(assetsDir).filter(name => name.startsWith(stem + '-') && name.endsWith('.glb'));
  if (matches.length !== 1) { fail(`expected exactly one built cast asset: ${stem}, found ${matches.length}`); continue; }
  const buffer = readFileSync(join(assetsDir, matches[0]));
  if (buffer.length !== pin.bytes || createHash('sha256').update(buffer).digest('hex') !== pin.sha256) fail(`cast asset ${stem} does not match the source pin`);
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

// 4. Census: a build that silently drops the heavy assets still passes 1-3.
const currencyOf = (files) => countExtensions(files);
const sources = currencyOf([...walkFiles('src'), ...walkFiles('public', { exclude: isPrivateBuildAsset })]);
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
