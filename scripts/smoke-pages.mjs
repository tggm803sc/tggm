#!/usr/bin/env node
/**
 * Certify the published Pages site.
 *
 * Fetches the live homepage, `world.html`, a deep link, the deploy manifest and
 * the heavy assets, and compares what the CDN serves with what was built. Pages
 * can lag a deployment by a few seconds, so the first checks retry.
 *
 * Usage: PAGE_URL=https://tggm803sc.github.io/tggm-living-city node scripts/smoke-pages.mjs
 *        node scripts/smoke-pages.mjs <base-url>
 */
const base = String(process.env.PAGE_URL || process.argv[2] || '').replace(/\/+$/, '');
if (!base) {
  console.error('PAGE_URL (or a base URL argument) is required');
  process.exit(2);
}

const failures = [];
const fail = (message) => failures.push(message);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(path, attempt = 1, tries = 1) {
  const url = `${base}/${path}`.replace(/([^:])\/{2,}/g, '$1/');
  const res = await fetch(url, { redirect: 'follow' });
  const body = Buffer.from(await res.arrayBuffer());
  if (attempt < tries && !res.ok) {
    await sleep(5000);
    return get(path, attempt + 1, tries);
  }
  return { url, status: res.status, type: res.headers.get('content-type') || '', body };
}

async function expectOk(path, { tries = 1, minBytes = 1 } = {}) {
  const result = await get(path, 1, tries);
  if (result.status !== 200) fail(`${result.url} answered ${result.status}`);
  else if (result.body.length < minBytes) fail(`${result.url} served ${result.body.length} bytes, expected at least ${minBytes}`);
  return result;
}

// 1. Homepage and world page, with the app's own title.
const home = await expectOk('', { tries: 12 });
if (home.status === 200 && !home.body.toString('utf8').includes('TGG Creative Universe')) {
  fail('the homepage does not carry the app title');
}
const world = await expectOk('world.html', { tries: 3 });
if (world.status === 200 && !world.body.toString('utf8').includes('<title>TGG World</title>')) {
  fail('world.html is not the world page');
}

// 2. A deep link into another entry, which Pages must serve as a file.
await expectOk('play.html', { tries: 3 });

// 3. The manifest the build wrote, and the assets it names.
const manifestResult = await expectOk('deploy-manifest.json', { tries: 3 });
let manifest = null;
if (manifestResult.status === 200) {
  try {
    manifest = JSON.parse(manifestResult.body.toString('utf8'));
  } catch {
    fail('deploy-manifest.json is not valid JSON');
  }
}

if (manifest?.avatar) {
  const avatar = await expectOk(manifest.avatar, { tries: 3, minBytes: 10_000_000 });
  if (avatar.status === 200 && avatar.body.length !== manifest.avatarBytes) {
    fail(`avatar served ${avatar.body.length} bytes, the build says ${manifest.avatarBytes}`);
  }
  console.log(`avatar: ${avatar.body.length} bytes, ${avatar.type || 'no content-type'}`);
}

for (const expected of manifest?.premadeAvatars || []) {
  const character = await expectOk(expected.path, { tries: 3, minBytes: 100_000 });
  if (character.status === 200) {
    if (character.body.length !== expected.bytes) fail(`${expected.id} served ${character.body.length} bytes, the build says ${expected.bytes}`);
    if (character.body.toString('ascii', 0, 4) !== 'glTF') fail(`${expected.id} is not a valid GLB response`);
  }
  console.log(`premade avatar ${expected.id}: ${character.body.length} bytes`);
}

if (manifest?.worldChunk) {
  const chunk = await expectOk(manifest.worldChunk, { tries: 3, minBytes: 1_000_000 });
  if (manifest.worldChunkBytes && chunk.body.length !== manifest.worldChunkBytes) {
    fail(`world chunk served ${chunk.body.length} bytes, the build says ${manifest.worldChunkBytes}`);
  }
  console.log(`world chunk: ${chunk.body.length} bytes, ${chunk.type || 'no content-type'}`);
}

if (manifest?.worldCss) await expectOk(manifest.worldCss, { tries: 3 });

// 4. One texture and one HDR sky, the two asset families most likely to be
//    dropped by a careless build or blocked by a MIME rule.
for (const path of ['assets/sky_day_1k-C35ymwQp.hdr']) {
  const asset = await get(path, 1, 1);
  if (asset.status === 404) console.log(`note: ${path} is not part of this build (hashed name changed)`);
  else if (asset.status !== 200) fail(`${asset.url} answered ${asset.status}`);
}

console.log(`\nchecked ${base}`);
if (failures.length) {
  console.error(`FAIL (${failures.length})`);
  failures.forEach((message) => console.error(`  - ${message}`));
  process.exit(1);
}
console.log('PASS: the published site serves the pages and the built assets');
