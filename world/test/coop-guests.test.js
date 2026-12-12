import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Object3D } from 'three';
import { createCoopGuests } from '../src/world/game/coop-session.js';

const view = { scene: 'scene-family-home', x: 0, z: 0, onFoot: true };
const peer = { ...view, id: 'peer', x: 1, y: 0, speed: 0, heading: 0 };
const settle = () => new Promise(resolve => setImmediate(resolve));
function figure({ identity = 'casual-man-cc0', skinned = true } = {}) {
  const calls = [];
  const model = new Group();
  const body = new Object3D();
  body.isSkinnedMesh = skinned;
  model.add(body);
  return {
    identity, model, calls,
    setRole: kind => calls.push(kind),
    mixer: { update: delta => calls.push(delta) },
    dispose: () => { model.removeFromParent(); calls.push('disposed'); },
  };
}

test('co-op mounts only approved skinned models and walks their real mixer', async () => {
  const scene = new Group();
  const avatar = figure();
  const guests = createCoopGuests({ mount: node => scene.add(node), loadFigure: () => avatar });
  guests.update(view, [peer], 0.05, 1);
  assert.deepEqual(guests.snapshot(), []);
  await settle();
  assert.equal(guests.snapshot()[0].identity, 'casual-man-cc0');
  assert.equal(guests.snapshot()[0].skinnedMeshes, 1);
  guests.update(view, [{ ...peer, x: 3, speed: 2 }], 0.05, 2);
  assert.ok(guests.snapshot()[0].x > 1);
  assert.deepEqual(avatar.calls, ['walk', 0.05]);
  guests.update(view, [{ ...peer, x: 70 }], 0.05, 3);
  assert.deepEqual(guests.snapshot(), []);
  assert.equal(avatar.calls.at(-1), 'disposed');
});

test('failed or stale actor loads never introduce a procedural substitute', async () => {
  const model = figure({ skinned: false });
  const scene = new Group();
  let resolve;
  const wait = new Promise(r => { resolve = r; });
  const guests = createCoopGuests({ mount: node => scene.add(node), loadFigure: () => wait });
  guests.update(view, [peer], 0.05, 1);
  resolve(model);
  await settle();
  assert.deepEqual(guests.snapshot(), []);
  assert.deepEqual(model.calls, ['disposed']);
  guests.clear();
  assert.equal(scene.children.length, 0);

  const late = figure();
  const pending = createCoopGuests({ mount: node => scene.add(node), loadFigure: () => late });
  pending.update(view, [peer], 0.05, 1);
  pending.clear();
  await settle();
  assert.deepEqual(late.calls, ['disposed']);
  assert.equal(scene.children.length, 0);
});

test('only the constrained room outfit reaches the approved identity loader', async () => {
  const seen = [];
  const guests = createCoopGuests({ mount: () => {},loadFigure: profile => {seen.push(profile);return figure();} });
  guests.update(view,[
    {...peer,profile:{alias:'Night Shift',outfit:'studio',body:'external model'}},
    {...peer,id:'invalid',profile:{alias:'<input>',outfit:'fake'}},
  ],0.05,1);
  await settle();
  assert.deepEqual(seen,[{alias:'Night Shift',outfit:'studio'},{alias:'Guest',outfit:'street'}]);
  assert.deepEqual(guests.snapshot().map(({alias,outfit})=>({alias,outfit})),seen);
  guests.clear();
});
