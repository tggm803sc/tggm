import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorridor, CORRIDOR_LANDMARKS } from '../src/world/game/corridor-scene.js';
import { CATAWBA_CHANNEL, CATAWBA_WATER_Y } from '../src/world/game/catawba-crossing.js';
import { EXIT65_LANES } from '../src/world/game/exit65-interchange.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

test('the Catawba crossing has two visible decks, water below and signs north of Rock Hill', () => {
  const corridor=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const {minZ,maxZ}=CATAWBA_CHANNEL;
  assert.ok(minZ>CORRIDOR_LANDMARKS.exit82.z && maxZ<CORRIDOR_LANDMARKS.fortMill.z);
  for(const direction of ['northbound','southbound']){
    assert.ok(corridor.root.getObjectByName('catawba-'+direction+'-bridge-deck'));
  }
  assert.ok(corridor.root.getObjectByName('catawba-rock-hill-service-span'));
  assert.ok(corridor.root.getObjectByName('catawba-river-sign'));
  assert.ok(corridor.root.getObjectByName('catawba-water').position.y<CATAWBA_WATER_Y+.001);
  assert.ok(!corridor.grounds.some(g=>g.tag==='verge'&&g.minZ<maxZ&&g.maxZ>minZ));
});

test('concrete parapets do not displace a car anywhere in the six bridge lanes', () => {
  const corridor=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const {minZ,maxZ}=CATAWBA_CHANNEL;
  const footprint={radius:1.03,halfLength:1.52};
  const headings=[0,Math.PI];
  for(let i=0;i<2;i++) for(const x of EXIT65_LANES[i]) {
    for(let z=minZ-4;z<=maxZ+4;z+=.65) {
      const vehicle={x,z,heading:headings[i],speed:17};
      const result=resolveVehicleFootprint(vehicle,corridor.colliders.filter(c=>c.tag!=='traffic'),footprint);
      assert.equal(result.impact,0);
      assert.ok(Math.hypot(x-result.x,z-result.z)<.001, JSON.stringify(result));
      assert.ok(corridor.grounds.some(g=>g.tag==='i77-'+(i?'south':'north')&&g.minX<x&&g.maxX>x&&g.minZ<z&&g.maxZ>z));
    }
  }
});
