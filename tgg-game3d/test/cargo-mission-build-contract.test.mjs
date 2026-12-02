import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function source(path) {
  return readFile(resolve(root, path), 'utf8');
}

test('production build bundles and copies the separate cargo mission route', async () => {
  const build = await source('build.mjs');
  assert.match(build, /entryPoints: \[resolve\(here, 'cargo-mission-game\.js'\)\]/);
  assert.match(build, /outfile: resolve\(out, 'cargo-mission-game\.js'\)/);
  assert.match(build, /cargo-mission\.html/);
  assert.match(build, /cargo-mission\.css/);
});

test('TGG World launch card links to the standalone Salt Flats campaign', async () => {
  const html = await source('index.html');
  assert.match(html, /href="\.\/cargo-mission\.html"/);
  assert.match(html, /SALT FLATS AIR CARGO/);
});

test('offline shell precaches the cargo campaign and preserves route navigation', async () => {
  const worker = await source('sw.js');
  assert.match(worker, /\.\/cargo-mission\.html/);
  assert.match(worker, /\.\/cargo-mission-game\.js/);
  assert.match(worker, /\.\/cargo-mission\.css/);
  assert.match(worker, /caches\.match\(request\)/);
});
