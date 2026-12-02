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

test('airport cargo milestones reuse save-v2 journal instead of a parallel save key', async () => {
  const progress = await source('src/progress.js');
  const cargoProgress = await source('src/cargo-mission-progress.js');
  const main = await source('src/main.js');
  assert.match(progress, /export const SAVE_VERSION = 2/);
  assert.match(progress, /journal: \{ completed: \[\] \}/);
  assert.match(cargoProgress, /appendJournalCompletion/);
  assert.match(cargoProgress, /writeProgressVerified/);
  assert.doesNotMatch(cargoProgress, /storage\.setItem\(SAVE_KEY/);
  assert.match(cargoProgress, /SAVE_KEY/);
  assert.doesNotMatch(cargoProgress, /tgg\.world\.aircargo\.v1/);
  assert.match(main, /mergeLatestSaveBeforeWrite/);
});

test('fresh cargo campaign presents the Local return-to-city intro before the mission briefing', async () => {
  const html = await source('cargo-mission.html');
  const game = await source('cargo-mission-game.js');
  assert.match(html, /id="storyIntro"/);
  assert.match(html, /id="storyNext"/);
  assert.match(game, /AIRPORT_CARGO_INTRO_BEATS/);
  assert.match(game, /finishStoryIntro/);
});

test('airport cargo route reuses the living city, traffic, signals and rain systems', async () => {
  const game = await source('cargo-mission-game.js');
  assert.match(game, /createCity\(\)/);
  assert.match(game, /city\.setWetness\(0\.42\)/);
  assert.match(game, /new Traffic\(/);
  assert.match(game, /new Signals\(/);
  assert.match(game, /new Rain\(/);
  assert.match(game, /smallScreen \? 1\.15 : 1\.5/);
  assert.match(game, /count: smallScreen \? 160 : 420/);
  assert.match(game, /traffic\.update\(dt, van\.pos, worldTime\)/);
  assert.match(game, /signals\.update\(worldTime\)/);
  assert.match(game, /rain\.update\(dt, van\.pos\)/);
  assert.match(game, /canCargoVanOccupyWithTraffic/);
});
