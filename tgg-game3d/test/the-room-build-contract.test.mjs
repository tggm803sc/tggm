import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(root, '..');
const source = (path) => readFile(resolve(root, path), 'utf8');

test('production build bundles The Room and copies its route shell', async () => {
  const build = await source('build.mjs');
  assert.match(build, /entryPoints: \[resolve\(here, 'the-room-game\.js'\)\]/);
  assert.match(build, /outfile: resolve\(out, 'the-room-game\.js'\)/);
  assert.match(build, /'the-room\.html'/);
  assert.match(build, /'the-room\.css'/);
});

test('TGG World links The Room from the launch card and from the cargo completion', async () => {
  const index = await source('index.html');
  const cargo = await source('cargo-mission.html');
  assert.match(index, /href="\.\/the-room\.html"/);
  assert.match(index, /THE ROOM/);
  assert.match(cargo, /href="\.\/the-room\.html"/);
  assert.match(cargo, /CONTINUE TO THE ROOM/);
});

test('offline shell precaches The Room route', async () => {
  const worker = await source('sw.js');
  assert.match(worker, /\.\/the-room\.html/);
  assert.match(worker, /\.\/the-room\.css/);
  assert.match(worker, /\.\/the-room-game\.js/);
});

test('the route keeps its gate, review, release and completion surfaces', async () => {
  const html = await source('the-room.html');
  for (const id of ['gate', 'reviewPanel', 'releasePanel', 'completePanel', 'beatAction', 'grid', 'checklist']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  }
  assert.match(html, /href="\.\/cargo-mission\.html"/);
  assert.match(html, /Character dialogue is not approved for this build/);
});

test('the route advances beats only through the gated story module', async () => {
  const game = await source('the-room-game.js');
  assert.match(game, /from '\.\/src\/the-room-story\.js'/);
  assert.match(game, /completeRoomBeat\(/);
  assert.match(game, /theRoomScene\(/);
  // The route must not write the journal or re-implement the airport gate.
  assert.doesNotMatch(game, /saveMayaStoryEvent/);
  assert.doesNotMatch(game, /parseMayaStoryProgress/);
  assert.doesNotMatch(game, /appendJournalCompletion/);

  const story = await source('src/the-room-story.js');
  assert.match(story, /parseMayaStoryProgress/);
  assert.match(story, /saveMayaStoryEvent/);
  assert.match(story, /airport-cargo-required/);
});

test('the sequencer keeps 44px cells and does not shrink them on a phone', async () => {
  const css = await source('the-room.css');
  assert.match(css, /--cell:44px/);
  assert.doesNotMatch(css, /--cell:\s*(3\d|2\d|1\d)px/);
  assert.match(css, /\.grid-wrap\{[^}]*overflow-x:auto/);
});

test('the machine-readable canon marks The Room playable and keeps its event order', async () => {
  const canon = JSON.parse(await readFile(resolve(repoRoot, 'game/world/story-canon-v1.json'), 'utf8'));
  const actThree = canon.acts.find((act) => act.id === 'act-iii');
  const room = actThree.missions.find((mission) => mission.id === 'the-room');
  assert.equal(room.status, 'playable-browser-preview');
  assert.equal(room.route, 'the-room.html');
  assert.deepEqual(room.journalEvents, [
    'maya:met',
    'maya:assignments-complete',
    'maya:dante-met',
    'maya:recording-complete',
    'maya:review-approved',
    'maya:release-complete',
  ]);
  assert.equal(room.careerLock, false);
});

test('a reload shows the released take that is stored in the save', async () => {
  const game = await source('the-room-game.js');
  assert.match(game, /studioRelease/);
  assert.match(game, /let releasedSummary = takeSummary\(studioRelease\(progress\)\)/);
  assert.doesNotMatch(game, /the take itself is not stored/);
});


test('the live room shows state and owns no duplicate controls', async () => {
  const html = await source('the-room.html');
  for (const id of ['interior', 'interiorCaption', 'figMaya', 'figDante']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  }
  assert.match(html, /STUDIO 808 · LIVE ROOM/);
  // The room must not re-implement recording or leaving.
  assert.doesNotMatch(html, /id="surfaces"/);
  assert.match(html, /class="back" href="\.\/index\.html"/);
  assert.match(html, /id="btnRecord"/);

  const game = await source('the-room-game.js');
  assert.match(game, /from '\.\/src\/studio-interior\.js'/);
  assert.match(game, /studioInterior\(/);
  assert.doesNotMatch(game, /data-surface/);
  assert.doesNotMatch(game, /addEventListener\('click', \(event\) => \{\n  const surface/);

  const css = await source('the-room.css');
  assert.match(css, /\.interior\{grid-area:room/);
  assert.doesNotMatch(css, /\.surface\{/);
});


test('Studio 808 playback follows live tempo changes and stops when the route is hidden or left', async () => {
  const game = await source('the-room-game.js');
  assert.match(game, /let playbackTick = null/);
  assert.match(game, /clearInterval\(playTimer\);[\s\S]*?setInterval\(playbackTick, Math\.max\(60, stepDurationMs\(session\.tempo\)\)\)/);
  assert.match(game, /document\.addEventListener\('visibilitychange'/);
  assert.match(game, /document\.visibilityState === 'hidden'/);
  assert.match(game, /window\.addEventListener\('pagehide', stopPlayback\)/);
});


test('Studio 808 restores and autosaves its arrangement through the shared campaign save', async () => {
  const game = await source('the-room-game.js');
  const save = await source('src/maya-story-progress.js');
  const progress = await source('src/progress.js');
  assert.match(game, /studioSession\(progress\) \?\? createStudioSession\(\)/);
  assert.match(game, /saveMayaStudioSession\(storage, snapshot\)/);
  assert.match(game, /persistSession\(\);/);
  assert.match(save, /export function saveMayaStudioSession/);
  assert.match(save, /writeProgressVerified\(storage, next\)/);
  assert.match(progress, /export function normalizeStudioSession/);
  assert.match(progress, /export function setStudioSession/);
  assert.match(progress, /payload\.studioSession = session/);
});


test('the launch screen uses one canonical Local player profile creator', async () => {
  const html = await source('index.html');
  const build = await source('build.mjs');
  const profile = await source('src/profile-panel.js');
  assert.match(html, /id="playerIdentity"/);
  assert.match(build, /src\/profile-panel\.js/);
  assert.match(build, /src="\.\/profile\.js"/);
  assert.match(profile, /alias: 'Local'/);
  assert.match(profile, /identity\.textContent/);
  assert.doesNotMatch(html, /id="playerCareerForm"/);
});


test('the canonical player profile bundle is part of the offline shell', async () => {
  const build = await source('build.mjs');
  const worker = await source('sw.js');
  assert.match(build, /outfile: resolve\(out, 'profile\.js'\)/);
  assert.match(build, /src="\.\/profile\.js"/);
  assert.match(worker, /\.\/profile\.js/);
});
