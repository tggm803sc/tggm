import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initialRoom, spawn, editRoom, startRoom, moveRoom } from '../src/chester-quick-state.js';
import { buildChesterDiningChair } from '../../src/world/game/chester-dining-chair.js';
import { MeshStandardMaterial } from 'three';

test('production studio mounts the optional room lazily from its original entry', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(html, /id="chester-edit-play"/);
  assert.match(source, /await import\('\.\/chester-quick-room\.js'\)/);
  assert.equal((html.match(/id="chester-edit-play"/g) || []).length, 1);
});

test('a 1 m chair move and lamp 25% to 75% transfer into stationary Play snapshot', () => {
  const draft = editRoom(editRoom(initialRoom, 'chairX', 1), 'lamp', 75);
  const play = startRoom(draft);
  assert.deepEqual(play.scene, { chairX: 1, lamp: 75 });
  assert.deepEqual(play.walker, spawn);
  assert.equal(editRoom(draft, 'lamp', 10).lamp, 10);
  assert.equal(play.scene.lamp, 75);
  assert.deepEqual(initialRoom, { chairX: 0, lamp: 25 });
});

test('walking is bounded and respects furniture in the edited position', () => {
  const play = startRoom(editRoom(initialRoom, 'chairX', 1));
  assert.notDeepEqual(moveRoom(play, 'ArrowRight').walker, play.walker);
  assert.equal(moveRoom({ ...play, walker: { x: 1, z: 0.95 } }, 'ArrowUp').walker.z, 0.95);
  let west = play;
  for (let n = 0; n < 30; n++) west = moveRoom(west, 'ArrowLeft');
  assert.equal(west.walker.x, -1.72);
  assert.equal(moveRoom(play, 'unknown'), play);
});

test('malformed values cannot escape the small room editor', () => {
  assert.equal(editRoom(initialRoom, 'chairX', 500).chairX, 1);
  assert.equal(editRoom(initialRoom, 'lamp', -1).lamp, 0);
  assert.equal(editRoom(initialRoom, 'lamp', NaN), initialRoom);
  assert.equal(editRoom(initialRoom, 'save', 1), initialRoom);
});

test('preview and game use eight original Chester chair parts', () => {
  const wood = new MeshStandardMaterial();
  const chair = buildChesterDiningChair(wood);
  assert.equal(chair.children.length, 8);
  assert.equal(chair.getObjectByName('dining-chair-seat').position.y, 0.4125);
  assert.equal(chair.getObjectByName('dining-chair-back').position.z, -0.18);
  assert.ok(chair.children.every(mesh => mesh.material === wood));
});
