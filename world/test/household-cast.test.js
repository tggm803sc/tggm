import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHouseholdVisual, HOUSEHOLD_CAST } from '../src/world/game/household-cast.js';

const fallback = () => new THREE.Group();
function source() {
  const scene = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: '#eeeedd', roughness: 0.1, metalness: 0.5 });
  material.name = 'Skin';
  const geo = new THREE.BoxGeometry(0.5, 1.6, 0.4);
  const body = new THREE.SkinnedMesh(geo, material);
  const bone = new THREE.Bone();
  body.add(bone);
  body.bind(new THREE.Skeleton([bone]));
  scene.add(body);
  const idle = new THREE.AnimationClip('Idle', 1, []);
  const talk = new THREE.AnimationClip('Talk', 1, []);
  return { scene, material, body, roleClip: role => role === 'talk' ? talk : idle, groundOffset: 0.05 };
}

test('household rig replaces the fallback, retains world position, and clones palette and skeleton', async () => {
  const resource = source();
  let released = 0;
  const denise = createHouseholdVisual('denise-stackhouse', {
    fallback: fallback(), disposeFallback: () => released++, load: async () => resource,
  });
  const nia = createHouseholdVisual('nia-stackhouse', { fallback: fallback(), load: async () => resource });
  denise.root.position.set(5.2, 0, 3.4);
  assert.equal(denise.root.children.length, 1);
  assert.equal(denise.status, 'loading');
  assert.deepEqual(await Promise.all([denise.ready, nia.ready]), [true, true]);
  assert.equal(denise.root.children.length, 1);
  assert.equal(denise.root.position.x, 5.2);
  assert.equal(released, 1);
  const model = denise.root.getObjectByProperty('isSkinnedMesh', true);
  const second = nia.root.getObjectByProperty('isSkinnedMesh', true);
  assert.notEqual(model.skeleton, resource.body.skeleton);
  assert.notEqual(model.skeleton, second.skeleton);
  assert.equal(model.material.color.getHexString(), HOUSEHOLD_CAST['denise-stackhouse'].colors.Skin.slice(1));
  assert.notEqual(model.material.color.getHex(), second.material.color.getHex());
  assert.equal(resource.material.metalness, 0.5);
  assert.equal(model.material.metalness, 0);
  assert.ok(model.material.roughness >= 0.82);
  assert.equal(denise.update(0.04, true), true);
  assert.equal(denise.update(0.04, false), true);
  denise.dispose();
  denise.dispose();
  assert.equal(released, 1);
  assert.equal(denise.root.children.length, 0);
  assert.equal(nia.status, 'authored');
  nia.dispose();
});

test('asset rejection keeps the fallback and an in-flight load cannot attach after teardown', async () => {
  const missing = createHouseholdVisual('ray-stackhouse', { fallback: fallback(), load: async () => { throw new Error('offline'); } });
  assert.equal(await missing.ready, false);
  assert.equal(missing.status, 'fallback');
  assert.equal(missing.root.children[0], missing.fallback);
  assert.equal(missing.update(0.04, false), false);
  missing.dispose();
  let finish;
  const fetch = new Promise(resolve => { finish = resolve; });
  const gone = createHouseholdVisual('ray-stackhouse', { fallback: fallback(), load: () => fetch });
  await Promise.resolve();
  gone.dispose();
  finish(source());
  assert.equal(await gone.ready, false);
  assert.equal(gone.root.children.length, 0);
  assert.equal(gone.status, 'disposed');
});
