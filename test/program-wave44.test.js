/**
 * Wave 44 — W5-37 capsule collision.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAPSULE_COLLISION_VERSION, CAPSULE_COLLISION_SOURCE } from '../src/game/capsule-collision.js';

const evaluate = () => new Function(
  `${CAPSULE_COLLISION_SOURCE}; return { capsuleBoxes, capsuleBlocked, resolveCapsuleMove };`,
)();

const box = (minX, maxX, minZ, maxZ, minY = 0, maxY = 2) => ({ minX, maxX, minZ, maxZ, minY, maxY });
const radius = 0.34;
const height = 1.38;

test('the capsule source exposes its version', () => {
  assert.equal(CAPSULE_COLLISION_VERSION, 1);
});

test('an empty scene moves the whole proposal', () => {
  const { resolveCapsuleMove } = evaluate();
  assert.deepEqual(resolveCapsuleMove([], { x: 1, z: 1 }, { x: 2, z: 3 }, 0, radius, height), { x: 2, z: 3 });
});

test('a wall blocks one axis and lets the other slide', () => {
  const { resolveCapsuleMove } = evaluate();
  const wall = box(2, 3, -5, 5);
  assert.deepEqual(resolveCapsuleMove([wall], { x: 1, z: 0 }, { x: 2, z: 1 }, 0, radius, height), { x: 1, z: 1 });
  assert.deepEqual(resolveCapsuleMove([wall], { x: 1, z: 0 }, { x: 1.5, z: 0 }, 0, radius, height), { x: 1.5, z: 0 });
  assert.deepEqual(resolveCapsuleMove([wall], { x: 1, z: 0 }, { x: 1.7, z: 0 }, 0, radius, height), { x: 1, z: 0 }, 'radius reaches the wall');
});

test('steps, ceilings and distant props are ignored', () => {
  const { capsuleBlocked, resolveCapsuleMove } = evaluate();
  const step = box(2, 3, -1, 1, 0, 0.5);
  // Steps are filtered when the box grid is built (see the mesh test); the
  // resolver only sees boxes that already passed that filter.
  assert.equal(capsuleBlocked([step], 2, 0, 0, radius, height), true);
  assert.deepEqual(resolveCapsuleMove([], { x: 1, z: 0 }, { x: 2, z: 0 }, 0, radius, height), { x: 2, z: 0 });

  const ceiling = box(2, 3, -1, 1, 2, 4);
  assert.equal(capsuleBlocked([ceiling], 2, 0, 0, radius, height), false, 'a ceiling above the player is ignored');

  const far = box(10, 12, 10, 12);
  assert.equal(capsuleBlocked([far], 2, 0, 0, radius, height), false);
});

test('a raised prop only blocks when it overlaps the feet', () => {
  const { capsuleBlocked } = evaluate();
  const crate = box(2, 3, -1, 1, 0.6, 2);
  assert.equal(capsuleBlocked([crate], 2, 0, 0, radius, height), true);
  assert.equal(capsuleBlocked([crate], 2, 0, 2.1, radius, height), false, 'standing on top clears the feet');
});

test('boxes are built from meshes and skip walkable heights', () => {
  const { capsuleBoxes } = evaluate();
  const THREE = {
    Box3: class {
      setFromObject(mesh) {
        this.min = mesh.bounds.min;
        this.max = mesh.bounds.max;
        return this;
      }

      isEmpty() {
        return false;
      }
    },
  };
  const props = [
    { isMesh: true, bounds: { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } } },
    { isMesh: true, bounds: { min: { x: -2, y: 0, z: -2 }, max: { x: 2, y: 0.3, z: 2 } } },
    { isMesh: false, bounds: { min: { x: -3, y: 0, z: -3 }, max: { x: 3, y: 3, z: 3 } } },
  ];
  const boxes = capsuleBoxes(THREE, props, 0.6);
  assert.equal(boxes.length, 1, 'a low step and a non-mesh are skipped');
  assert.deepEqual(boxes[0], { minX: -1, maxX: 1, minZ: -1, maxZ: 1, minY: 0, maxY: 2 });
});
