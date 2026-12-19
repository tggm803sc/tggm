import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../src/world/story/cinematic-cutscenes-157.json' with { type: 'json' };
import {
  ALBUM_DIRECTOR_ALBUMS,
  ALBUM_DIRECTOR_SCENES,
  albumDirectorBoard,
  albumDirectorBudget,
  albumDirectorDistrictTrigger,
  applyAlbumDirector,
  cinematicSequenceForAlbumScene,
} from '../src/world/story/cinematic-cutscenes-157.js';

test('album director manifest is complete and guarded', () => {
  assert.equal(manifest.albumCount, 22);
  assert.equal(manifest.sceneCount, 157);
  assert.equal(ALBUM_DIRECTOR_ALBUMS.length, 22);
  assert.equal(ALBUM_DIRECTOR_SCENES.length, 157);
  const ids = new Set();
  for (const scene of ALBUM_DIRECTOR_SCENES) {
    assert.ok(scene.id && !ids.has(scene.id));
    ids.add(scene.id);
    assert.ok(scene.camera.duration <= 30);
    assert.ok(scene.camera.shotCount <= 6);
    assert.equal(scene.guardrails.mobileMaxFps, 30);
    assert.equal(scene.guardrails.desktopMaxFps, 60);
    assert.equal(scene.guardrails.save, 'receipt-only');
    assert.match(scene.captions?.srt || '', /\.srt$/);
  }
});

test('album director budget enforces fps caps', () => {
  assert.deepEqual(albumDirectorBudget('desktop-high'), { maxFps: 60, pixelRatioCap: 1.5, shadowMap: true });
  assert.deepEqual(albumDirectorBudget('mobile-low'), { maxFps: 30, pixelRatioCap: 1.1, shadowMap: false });
});

test('album director applies one receipt and is idempotent', () => {
  const scene = ALBUM_DIRECTOR_SCENES[0];
  const base = { profile: { id: 'p1', cash: 10, reputation: 1, xp: 2 }, world: {}, modified: 1 };
  const first = applyAlbumDirector(base, 'complete', { id: scene.id }, { at: 100 });
  assert.equal(first.ok, true);
  assert.equal(first.save.profile.cash, 10 + scene.rewards.cash);
  assert.equal(first.save.profile.reputation, 1 + scene.rewards.reputation);
  const second = applyAlbumDirector(first.save, 'complete', { id: scene.id }, { at: 200 });
  assert.equal(second.already, true);
  assert.equal(second.save.profile.cash, first.save.profile.cash);
});

test('district trigger selects first unplayed scene for a scene id', () => {
  const save = { world: { albumDirector: { receipts: {} } } };
  const first = albumDirectorDistrictTrigger('scene-neighborhood', save);
  assert.ok(first);
  assert.equal(first.district, 'Chester');
  const after = { world: { albumDirector: { receipts: { [first.id]: { id: first.id } } } } };
  const next = albumDirectorDistrictTrigger('scene-neighborhood', after);
  assert.ok(!next || next.id !== first.id);
});

test('cinematic sequence is clamped for mobile', () => {
  const scene = { ...ALBUM_DIRECTOR_SCENES[0], camera: { duration: 99, shotCount: 99, preset: 'orbit' }, dialogue: [{ speaker: 'Jordan', line: 'hi' }] };
  const seq = cinematicSequenceForAlbumScene(scene, { mobile: true });
  assert.equal(seq.skippable, true);
  assert.ok(seq.shots.length <= 3);
  const total = seq.shots.reduce((n, s) => n + s.duration, 0);
  assert.ok(total <= 30.1);
  assert.equal(seq.shots.at(-1).fade, true);
});

test('board reports totals', () => {
  const board = albumDirectorBoard({ world: { albumDirector: { receipts: { [ALBUM_DIRECTOR_SCENES[0].id]: { id: ALBUM_DIRECTOR_SCENES[0].id } } } } });
  assert.equal(board.total, 157);
  assert.equal(board.played, 1);
  assert.equal(board.albums.length, 22);
});
