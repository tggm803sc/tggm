import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildRealisticDoor, doorToFootprint, solidDoorPanels,
  doorBlocksPoint, validateRealisticDoors, animateDoor,
} from '../src/world/game/door-system.js';

test('buildRealisticDoor creates a positioned door group', () => {
  const { group, leaf, id } = buildRealisticDoor({
    id: 'entry', x: 3, z: 4, y: 0, heading: 0, open: 0, hingeSide: 1,
  });
  assert.ok(group instanceof THREE.Group);
  assert.equal(group.name, 'door-entry');
  assert.equal(group.position.x, 3);
  assert.equal(group.position.z, 4);
  assert.equal(group.userData.id, 'entry');
  assert.ok(leaf);
  assert.equal(id, 'entry');
});

test('doorToFootprint produces a collision footprint', () => {
  const { group } = buildRealisticDoor({ id: 'd', heading: 0, open: 0, hingeSide: 1 });
  const footprint = doorToFootprint({ group, id: 'd' });
  assert.equal(footprint.id, 'd');
  assert.equal(footprint.width, 0.82);
  assert.equal(footprint.open, 0);
  assert.equal(footprint.hingeSide, 1);
});

test('solidDoorPanels returns solid panels only for shut doors', () => {
  const shut = buildRealisticDoor({ id: 'shut', open: 0 });
  const open = buildRealisticDoor({ id: 'open', open: 1 });
  const panels = solidDoorPanels([shut.group, open.group]);
  assert.equal(panels.length, 1);
  assert.equal(panels[0].doorId, 'shut');
});

test('doorBlocksPoint returns false when the door is open', () => {
  const { group } = buildRealisticDoor({ id: 'd', open: 1 });
  assert.equal(doorBlocksPoint(group, 0, 0), false);
});

test('doorBlocksPoint returns true when shut and the point is in the leaf footprint', () => {
  const { group } = buildRealisticDoor({ id: 'd', open: 0, hingeSide: 1, heading: 0, width: 0.82 });
  // Leaf lies along +z at x≈0, spanning z -0.82..0.
  assert.equal(doorBlocksPoint(group, 0.02, -0.4), true);
  // Far to the side is not blocked.
  assert.equal(doorBlocksPoint(group, 5, 5), false);
});

test('validateRealisticDoors reports heading problems', () => {
  const { group } = buildRealisticDoor({ id: 'bad' });
  group.userData.heading = Math.PI / 4; // non-cardinal, bypassing the snap
  const problems = validateRealisticDoors([{ group }]);
  assert.ok(problems.some((p) => p.includes('heading')));
});

test('animateDoor clamps open between 0 and 1', () => {
  const { group } = buildRealisticDoor({ id: 'a', open: 0 });
  const next = animateDoor({ group }, 1, true, 1.0);
  assert.ok(next > 0 && next <= 1);
  const back = animateDoor({ group }, 1, false, 1.0);
  assert.ok(back >= 0 && back < next);
});
