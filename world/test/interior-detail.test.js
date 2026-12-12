/**
 * Interior detail must stay decoration. These tests build every room kind the
 * shared interior builder owns and hold the contract: the detail group exists,
 * it stays bounded and inside the shell, it adds no light and no collider, and
 * the room's spawn, exit, activity and shift points are untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { buildInterior } from '../src/world/game/interiors.js';
import { resolveFootCamera } from '../src/world/game/foot-camera.js';
import { venueById } from '../src/world/venues.js';
import { buildInteriorDetail, DETAIL_LIMIT } from '../src/world/game/interior-detail.js';

const KINDS = [
  'club', 'radio', 'casting', 'diner', 'office', 'warehouse', 'shop', 'executive',
  'festival', 'salon', 'studio', 'hall', 'block', 'pier', 'flats', 'vault',
];

const BOUNDS = { minX: -11.8, maxX: 11.8, minZ: -7.8, maxZ: 7.8 };

function venueFor(kind) {
  return {
    id: `test-${kind}`,
    kind,
    name: `Test ${kind}`,
    blurb: 'detail fixture',
    spawn: { x: 0, z: 6.2, heading: Math.PI },
    exit: { x: 0, z: 8.1, radius: 2.3 },
    activity: { id: 'work', x: 0, z: -6.2, radius: 2.8, prompt: 'work the room' },
    shift: { label: 'Door shift', pay: 90, reputation: 3, x: -6.8, z: 5, radius: 2.4, prompt: 'work the door' },
    npc: { id: 'host', name: 'Host', role: 'Host', position: { x: 4.4, z: 1.4 }, heading: -0.75, barks: ['hello'] },
    extraNpcs: [],
  };
}

function meshStats(root) {
  let meshes = 0;
  let lights = 0;
  root.traverse((node) => {
    if (node.isMesh) meshes += 1;
    if (node.isLight) lights += 1;
  });
  return { meshes, lights };
}

test('every room kind gets a bounded, lit-by-material detail pass', () => {
  for (const kind of KINDS) {
    const detail = buildInteriorDetail(venueFor(kind), { bounds: BOUNDS, ceiling: 5.4, palette: {} });
    assert.ok(detail.group.isGroup, `${kind}: detail is a group`);
    assert.equal(detail.group.name, `interior-detail-${kind}`);
    const stats = meshStats(detail.group);
    assert.ok(stats.meshes >= 30, `${kind}: detail is too thin (${stats.meshes} meshes)`);
    assert.ok(stats.meshes <= DETAIL_LIMIT, `${kind}: detail exceeds the budget (${stats.meshes} > ${DETAIL_LIMIT})`);
    assert.equal(stats.lights, 0, `${kind}: detail may not add a light`);
  }
});

test('the detail stays inside the room shell and off the floor plane', () => {
  for (const kind of KINDS) {
    const detail = buildInteriorDetail(venueFor(kind), { bounds: BOUNDS, ceiling: 5.4 });
    detail.group.updateMatrixWorld(true);
    const shell = new THREE.Box3().setFromObject(detail.group);
    assert.ok(shell.min.x >= -13.2 && shell.max.x <= 13.2, `${kind}: x ${shell.min.x.toFixed(2)}..${shell.max.x.toFixed(2)}`);
    assert.ok(shell.min.z >= -8.8 && shell.max.z <= 9.4, `${kind}: z ${shell.min.z.toFixed(2)}..${shell.max.z.toFixed(2)}`);
    assert.ok(shell.min.y >= -0.1, `${kind}: detail sinks through the floor (${shell.min.y.toFixed(2)})`);
    assert.ok(shell.max.y <= 5.6, `${kind}: detail pokes through the ceiling (${shell.max.y.toFixed(2)})`);
  }
});

test('the detail is deterministic', () => {
  for (const kind of ['diner', 'shop', 'salon', 'club']) {
    const a = buildInteriorDetail(venueFor(kind), { bounds: BOUNDS, ceiling: 5.4 });
    const b = buildInteriorDetail(venueFor(kind), { bounds: BOUNDS, ceiling: 5.4 });
    assert.equal(a.meshes, b.meshes, `${kind}: mesh count drifted between builds`);
    a.group.updateMatrixWorld(true);
    b.group.updateMatrixWorld(true);
    const ba = new THREE.Box3().setFromObject(a.group);
    const bb = new THREE.Box3().setFromObject(b.group);
    assert.deepEqual(ba.min.toArray(), bb.min.toArray(), `${kind}: geometry drifted between builds`);
    assert.deepEqual(ba.max.toArray(), bb.max.toArray(), `${kind}: geometry drifted between builds`);
  }
});

/**
 * Rooms are built with canvas-backed sign textures, which do not exist in the
 * node runner. A stub with the same two-dimensional calls is enough to build
 * the geometry; nothing here renders or uploads a texture.
 */
function installCanvasStub() {
  const gradient = { addColorStop() {} };
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1,
    font: '', textAlign: '', textBaseline: '',
    fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    createRadialGradient: () => gradient, createLinearGradient: () => gradient,
  };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  return () => { delete globalThis.document; };
}

test('wiring the detail into a room changes no gameplay point or collider', () => {
  const restore = installCanvasStub();
  try {
    for (const kind of KINDS) {
      const venue = venueFor(kind);
      const plain = buildInterior(venue, { settings: { id: 'pc' }, detail: false });
      const dressed = buildInterior(venue, { settings: { id: 'pc' } });

    assert.equal(plain.interiorDetail, null, `${kind}: detail can be turned off`);
    assert.ok(dressed.interiorDetail, `${kind}: detail is attached when enabled`);
    assert.ok(dressed.root.getObjectByName(`interior-detail-${kind}`), `${kind}: detail group is in the room`);

    assert.deepEqual(dressed.spawn, venue.spawn, `${kind}: spawn moved`);
    assert.deepEqual(dressed.exit, venue.exit, `${kind}: exit moved`);
    assert.deepEqual(dressed.activity, venue.activity, `${kind}: activity moved`);
    assert.deepEqual(dressed.shift, venue.shift, `${kind}: shift moved`);

    assert.equal(dressed.colliders.length, plain.colliders.length, `${kind}: detail added a collider`);
    assert.deepEqual(dressed.colliders, plain.colliders, `${kind}: detail moved a collider`);
    assert.equal(meshStats(dressed.interiorDetail.group).lights, 0);

      const dressedRoom = meshStats(dressed.root);
      const plainRoom = meshStats(plain.root);
      assert.ok(dressedRoom.meshes > plainRoom.meshes, `${kind}: the room gained no meshes`);
      assert.equal(dressedRoom.lights, plainRoom.lights, `${kind}: the room's light count changed`);
    }
  } finally {
    restore();
  }
});


test('the Vault pitch camera sees past the chandelier without blocking the aisle', (t) => {
  t.after(installCanvasStub());
  const room = buildInterior(venueById('the-vault'), { detail: false });
  const chandelier = room.root.getObjectByName('vault-chandelier');
  assert.ok(chandelier?.isMesh);
  const blocker = room.cameraBlockers.find((box) => box.tag === chandelier.name);
  const shape = new THREE.Box3().setFromObject(chandelier);
  assert.ok(blocker.minZ < shape.min.z && blocker.maxZ > shape.max.z);
  assert.ok(blocker.minY > 3 && blocker.maxY > shape.max.y);
  assert.ok(!room.colliders.some((box) => box.tag === chandelier.name));
  const pitchPose = {
    target: { x: 0, y: 1.25, z: -3.45 },
    desired: { x: 0, y: 3.7, z: 2.35 },
    heading: Math.PI,
  };
  assert.equal(resolveFootCamera({ ...pitchPose, colliders: room.colliders }).collision.collided, false);
  const guarded = resolveFootCamera({ ...pitchPose, colliders: [...room.colliders, ...room.cameraBlockers] });
  assert.equal(guarded.collision.collided, true);
  assert.ok(guarded.position.z < shape.min.z && !guarded.hideBody);
  const offAxis = resolveFootCamera({
    ...pitchPose,
    target: { ...pitchPose.target, x: 2.5 },
    desired: { ...pitchPose.desired, x: 2.5 },
    colliders: [...room.colliders, ...room.cameraBlockers],
  });
  assert.equal(offAxis.collision.collided, false);
});

test('Vault gets a neutral exit and warm set without a third light, new shadows, or new collision', () => {
  const restore = installCanvasStub();
  try {
    const venue = venueById('the-vault');
    const room = buildInterior(venue, { settings:{ id:'mobile-low' } });
    const door = room.root.getObjectByName('venue-exit-door');
    const amber = room.root.getObjectByName('vault-baked-amber-set-pool');
    assert.equal(room.lights.length, 2);
    assert.equal(room.lights.every(l => l.isPointLight && !l.castShadow),true);
    assert.equal(room.lights[0].color.getHexString(),'e0e8e9');
    assert.equal(room.lights[1].color.getHexString(),'ffb767');
    assert.ok(amber?.isMesh && amber.material.isMeshBasicMaterial && !amber.material.depthWrite);
    assert.ok(room.root.getObjectByName('vault-amber-host-desk'));
    assert.ok(door.children[0].material.emissiveIntensity < 0.5);
    assert.deepEqual(room.spawn, venue.spawn);
    assert.deepEqual(room.exit, venue.exit);
    assert.deepEqual(room.activity, venue.activity);
    assert.deepEqual(room.doors.map(x => [x.id,x.width,x.open]), [['venue-exit',3.2,1]]);
    assert.ok(room.colliders.every(x => !x.tag.startsWith('vault-baked')));
    const theCurrent = buildInterior(venueById('the-current'));
    assert.equal(theCurrent.root.getObjectByName('vault-baked-amber-set-pool'),undefined);
  } finally { restore(); }
});
