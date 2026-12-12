import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_GARAGE_BAY } from '../src/world/game/family-home.js';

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
