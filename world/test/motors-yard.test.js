import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICT_ROADS } from '../src/world/data/district.js';
import { installDom } from './fixtures/headless-dom.js';
import { buildDistrict } from '../src/world/game/city.js';
import { buildSurfaceIndex, groundAt, stepFoot } from '../src/world/game/foot-physics.js';
import { addMotorsYard, MOTORS_YARD } from '../src/world/game/motors-yard.js';

const dom = installDom();
after(() => dom.restore());

test('Midtown Motors Yard has a branded walk-up, not a road or Undertow obstruction',()=>{
  const district=buildDistrict({settings:{mobile:true},quality:'mobile-low'});
  const originalColliders = district.colliders.slice();
  const service = addMotorsYard(district);
  assert.deepEqual(service,MOTORS_YARD);
  const structure=district.root.getObjectByName(MOTORS_YARD.id);
  const sign=structure.getObjectByName(MOTORS_YARD.id+'-sign');
  assert.match(sign.material.userData.tggSign.text,/REPAIRS.*ALLOY RIMS/);
  assert.ok(district.landmarks.some(l=>l.id===MOTORS_YARD.id));
  const fixtures=district.colliders.slice(originalColliders.length);
  assert.ok(fixtures.length >= 3);
  const overlap = (a,b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
  for (const road of DISTRICT_ROADS) {
    const roadBounds={minX:road.x-road.w/2,maxX:road.x+road.w/2,minZ:road.z-road.d/2,maxZ:road.z+road.d/2};
    assert.ok(fixtures.every(f=>!overlap(f,roadBounds)), `No fixture in ${road.name}`);
  }
  assert.ok(fixtures.every(f=>originalColliders.every(b=>!overlap(f,b))),'Does not overlap city fixtures');
  const world={surfaces:buildSurfaceIndex(district.grounds),colliders:district.colliders};
  const from = {x:107,z:74.2}; // leave room for the separate tunnel hatch
  assert.ok(Math.hypot(service.x-from.x,service.z-from.z)>service.radius+1.6);
  let pose={...from,y:groundAt(world.surfaces,from.x,from.z).top,vy:0,grounded:true};
  for(let i=0;i<220;i++)pose=stepFoot(pose,{dirX:1,dirZ:0,speed:2.45},world,1/60);
  assert.ok(pose.grounded);
  assert.ok(Math.hypot(service.x-pose.x,service.z-pose.z)<service.radius, 'Reach Garage service with the real walk solver');
  assert.equal(addMotorsYard(district),service);
  assert.equal(district.colliders.length,originalColliders.length+fixtures.length,'Repeated initialization adds no objects');
});
