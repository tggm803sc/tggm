import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_GARAGE_BAY } from '../src/world/game/family-home.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';

test('garage material details are light-budgeted and leave the parking envelope open', () => {
  const h = buildFamilyHome({settings:{dynamicLights:0}});
  const board = h.root.getObjectByName('garage-perforated-pegboard');
  assert.ok(board?.isMesh && board.material.map?.isDataTexture);
  const { width, height, data } = board.material.map.image;
  assert.deepEqual([width,height,data.length],[128,64,32768]);
  assert.ok(data[0] > data[(4 * width + 4) * 4] + 100, 'visible repeated perforations');
  let lights = 0;
  h.root.traverse(n => { if(n.isLight) lights += 1; });
  assert.equal(lights,0,'no new Mobile Low light/shadow pass');
  const high = buildFamilyHome({settings:{dynamicLights:4}});
  const task = high.root.getObjectByName('garage-bench-task-light');
  assert.ok(task?.isPointLight && !task.castShadow,'higher tiers get a local task light without another shadow map');
  assert.ok(h.batching.after <= 185, 'garage detail stays within the existing mobile scene mesh budget');
  const b = HOME_GARAGE_BAY;
  assert.ok(h.colliders.every(c => c.maxX <= b.minX || c.minX >= b.maxX || c.maxZ <= b.minZ || c.minZ >= b.maxZ));
});

test('top tool drawer slides, reveals its tray and stays clear of the parked-car rectangle', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const control = h.garageDrawer;
  const visual = h.root.getObjectByName('garage-top-tool-drawer');
  assert.ok(visual?.isGroup);
  assert.equal(control.open, false);
  assert.equal(visual.children.filter(piece => piece.visible).length, 3);
  assert.equal(blockedByCapsule(h.colliders, control.x, control.z, 0), null);
  const chest = h.colliders.find(box => box.tag === 'garage-tool-chest');
  assert.ok(chest.maxZ < HOME_GARAGE_BAY.minZ, 'the fully open tray remains north of the parking bay');
  control.toggle();
  control.advance(0.2);
  assert.ok(visual.position.z > 0 && visual.position.z < 0.38, 'intermediate sliding frame');
  assert.equal(visual.children.filter(piece => piece.visible).length, 6);
  control.advance(0, true);
  assert.equal(visual.position.z, 0.38);
  control.toggle();
  control.advance(0, true);
  assert.equal(visual.position.z, 0);
  assert.equal(visual.children.filter(piece => piece.visible).length, 3);
});
