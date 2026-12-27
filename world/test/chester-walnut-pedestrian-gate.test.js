import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWalnutRailroad,WALNUT_CROSSING as C,WALNUT_PEDESTRIAN_WALKS} from '../src/world/game/chester-walnut-railroad.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {moveCapsule} from '../src/world/game/foot-physics.js';

test('four small pedestrian gates sit on existing sidewalk spans only, same phase and no permanent blockers',()=>{
 const r=buildWalnutRailroad({mobile:true});
 assert.equal(WALNUT_PEDESTRIAN_WALKS.length,2);
 assert.ok(Math.abs(WALNUT_PEDESTRIAN_WALKS[0].minX+175.91)<1e-8);
 assert.ok(Math.abs(WALNUT_PEDESTRIAN_WALKS[0].maxX+173.97)<1e-8);
 assert.ok(Math.abs(WALNUT_PEDESTRIAN_WALKS[1].minX+166.03)<1e-8);
 assert.ok(Math.abs(WALNUT_PEDESTRIAN_WALKS[1].maxX+164.09)<1e-8);
 assert.equal(r.colliders.length,2,'existing signal masts only');
 const arms=r.root.children.filter(c=>c.name.startsWith('walnut-pedestrian-arm-'));
 assert.equal(arms.length,4);assert.ok(arms.every(a=>Math.abs(a.rotation.z)>1));
 assert.deepEqual(r.pedestrianObstacleBoxes(),[]);
 r.update(28);
 assert.ok(arms.every(a=>Math.abs(a.rotation.z)<.001));
 const gates=r.pedestrianObstacleBoxes();
 assert.equal(gates.length,4);
 for(const b of gates){assert.equal(b.tag,'walnut-closed-pedestrian-gate');assert.ok(b.maxX<=C.x-C.roadWidth/2||b.minX>=C.x+C.roadWidth/2);}
 const vehicles=r.obstacleBoxes();
 assert.equal(vehicles.filter(b=>b.tag==='walnut-closed-crossing-gate').length,2);
 assert.ok(vehicles.every(b=>b.tag!=='walnut-closed-pedestrian-gate'),'bus/vehicle boxes unchanged');
 r.update(26);
 assert.deepEqual(r.pedestrianObstacleBoxes(),[]);assert.ok(arms.every(a=>Math.abs(a.rotation.z)>1));
});

for(const walk of WALNUT_PEDESTRIAN_WALKS)for(const approach of [-1,1]){
 test('closed pedestrian approach blocks normal .42m capsule, inside can leave, open passes: '+walk.side+'/'+approach,()=>{
  const r=buildWalnutRailroad({mobile:true}),x=(walk.minX+walk.maxX)/2;
  r.update(28);
  const outside={x,z:C.z+approach*(C.gateOffset+1.6),y:0};
  const blocked=moveCapsule(outside,0,-approach*3.2,[...r.colliders,...r.pedestrianObstacleBoxes(outside)]);
  assert.equal(blocked.blockedZ,true);
  assert.ok(approach*(blocked.z-C.z)>=C.gateOffset+.21+.42-1e-6);
  // Pure deterministic foot physics, no train hazard route: already inside
  // on the approach side, moving away from the tracks.
  const inside={x,z:C.z+approach*3,y:0};
  const exit=r.pedestrianObstacleBoxes(inside);
  assert.ok(!exit.some(b=>b.minX===walk.minX&&Math.sign((b.minZ+b.maxZ)/2-C.z)===approach));
  assert.ok(exit.some(b=>b.minX===walk.minX&&Math.sign((b.minZ+b.maxZ)/2-C.z)===-approach));
  const escape=moveCapsule(inside,0,approach*5,[...r.colliders,...exit]);
  assert.equal(escape.blocked,false);assert.ok(approach*(escape.z-C.z)>C.gateOffset);
  const middle=r.pedestrianObstacleBoxes({x,z:C.z});
  assert.ok(!middle.some(b=>b.minX===walk.minX&&b.minZ>C.z),'exact middle chooses a deterministic exit');
  r.update(26);
  const open=moveCapsule(outside,0,-approach*(2*C.gateOffset+3.2),[...r.colliders,...r.pedestrianObstacleBoxes(outside)]);
  assert.equal(open.blocked,false);assert.ok(approach*(open.z-C.z)<-C.gateOffset);
 });
}

for(const streetFrame of [true,false]){
 test('pedestrian gate boxes translate to current Chester scene frame '+streetFrame,()=>{
  const b=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}}),r=b.walnutRailroad,offset=streetFrame?0:17;
  r.update(28);
  const walk=WALNUT_PEDESTRIAN_WALKS[0],x=(walk.minX+walk.maxX)/2,inside={x,z:C.z+3+offset};
  const boxes=r.pedestrianObstacleBoxes(inside);
  assert.equal(boxes.length,3);
  assert.ok(boxes.some(q=>q.minX===walk.minX&&Math.abs(q.minZ-(C.z-C.gateOffset-.21+offset))<1e-8));
  assert.ok(!boxes.some(q=>q.minX===walk.minX&&Math.abs(q.minZ-(C.z+C.gateOffset-.21+offset))<1e-8));
  assert.ok(r.obstacleBoxes().every(q=>q.tag!=='walnut-closed-pedestrian-gate'));
 });
}
