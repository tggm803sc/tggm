import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_I77_ROUTE, studioTouchSteer } from '../scripts/lib/studio-808-i77-route.mjs';
import { ROAD_LINKS } from '../src/world/world-road-links.js';
import { SCENE_GATES } from '../src/world/geo/guidance.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

test('the Studio 808 replay stays on a clear physical northbound lane from SC-9 to the real arrival gate',()=>{
  const {points,laneError,handoff}=STUDIO_I77_ROUTE;
  const spawn=ROAD_LINKS.find(link=>link.id==='chester-i77').spawn;
  const gate=SCENE_GATES['scene-corridor'].outbound;
  assert.deepEqual(points[0],[spawn.x,spawn.z]);
  assert.ok(points.every(([x],i)=>x===spawn.x&&(!i||points[i][1]>points[i-1][1])));
  assert.equal(handoff,gate.scene);
  assert.ok(points.at(-1)[1]>gate.at);
  assert.ok(laneError<2);
  const world=buildCorridor({settings:{mobile:true}});
  const statics=world.colliders.filter(box=>box.tag!=='traffic');
  for(let z=points[0][1];z<=points.at(-1)[1];z+=2){
    const p={x:spawn.x,z,heading:0,speed:9};
    const moved=resolveVehicleFootprint(p,statics,{radius:1.05,halfLength:1.35});
    assert.ok(Math.hypot(p.x-moved.x,p.z-moved.z)<.005,'lane blocked near z='+z);
    assert.ok(world.grounds.some(g=>g.tag!=='verge'&&p.x>=g.minX&&p.x<=g.maxX&&z>=g.minZ&&z<=g.maxZ),'lane over verge near z='+z);
  }
});
test('touch steering proportionally corrects either inherited heading without instant full lock',()=>{
  assert.equal(studioTouchSteer(-.13),.221);
  assert.equal(studioTouchSteer(.13),-.221);
  assert.equal(studioTouchSteer(.03),-.051);
  assert.equal(studioTouchSteer(1),-.72);
});
