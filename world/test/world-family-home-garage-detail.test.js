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

test('garage contact shading is limited to existing surface textures', () => {
  const scene=buildFamilyHome({settings:{dynamicLights:0}});
  const floor=scene.root.getObjectByName('floor-garage');
  const sample=(map,u,v)=> {
    const {width,height,data}=map.image;
    return data[(Math.floor(v*height)*width+Math.floor(u*width))*4];
  };
  assert.deepEqual([floor.material.map.image.width,floor.material.map.image.height],[128,128]);
  const at=(x,z)=>sample(floor.material.map,(x-9)/5.65,(5.6-z)/8.2);
  assert.ok(at(11.375,-2.04)+15 < at(11.375,-1.43),'bench contact darker than the approach');
  assert.ok(at(14.245,0.8)+12 < at(13.7,0.8),'rack contact darker than the aisle edge');
  const peg=scene.root.getObjectByName('garage-perforated-pegboard').material.map;
  const pegAt=(x,y)=>sample(peg,0.5+(x-11.375)/1.94,0.5+(y-1.43)/0.66);
  assert.ok(pegAt(10.60,1.198)+15 < pegAt(10.49,1.198),'hammer shade falls below the tool, not across the board');
});
