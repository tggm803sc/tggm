import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildChesterBypass,CHESTER_BYPASS_CLEARING,CHESTER_WASH_CLEARING,CHESTER_BYPASS_SIGNAL,
  sampleBypassTraffic,nextBypassTraffic,
} from '../src/world/game/chester-bypass.js';
import { buildChesterRuralApproach } from '../src/world/game/chester-sc9-rural.js';
import { nearbyRoadsideFood,DINER_DRIVE_THRU } from '../src/world/life/roadside-food.js';
import { sc9PointAt,SC9_WIDTH } from '../src/world/life/chester-sc9-route.js';

const inside=(p,b)=>p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ;
const material=()=>new THREE.MeshStandardMaterial();
test('Bypass aprons physically reach both SC-9 pavement edges without replacing through lanes',()=>{
  const b=buildChesterBypass(material(),{mobile:true});
  const conns=b.roads.filter(r=>r.label.includes('connection'));
  assert.equal(conns.length,2);
  for(const c of conns){
    const p=sc9PointAt(c.to.x);
    assert.equal(c.to.z,p.z);
    assert(b.grounds.some(g=>g.tag==='bypass-sc9-apron'&&inside({x:p.x,z:p.z-SC9_WIDTH/2},g)));
    assert(!b.grounds.some(g=>inside(p,g)),'do not overlay the SC-9 centerline');
  }
  assert(b.landmarks.every(l=>!b.colliders.some(c=>inside(l.entrance,c))));
});
test('Diner pickup connects to existing orders; Palmetto wash fits an unobstructed drive-through',()=>{
  const b=buildChesterBypass(material(),{mobile:true});
  const pickup=b.roadsideFood[0];
  assert.equal(nearbyRoadsideFood(b.roadsideFood,{mode:'vehicle',position:pickup,speed:0,driver:true}).menu,DINER_DRIVE_THRU);
  assert.equal(nearbyRoadsideFood(b.roadsideFood,{mode:'vehicle',position:pickup,speed:5,driver:true}).ready,false);
  assert.equal(nearbyRoadsideFood(b.roadsideFood,{mode:'foot',position:pickup}),null);
  const chain=[[759,28.8],[759,18],[759,10],[759,7.4],[772,7.4],[786,8],[786,20],[786,29.4]];
  assert(chain.every(([x,z])=>b.grounds.some(g=>inside({x,z},g))&&!b.colliders.some(c=>inside({x,z},c))));
  const wash=b.landmarks.find(l=>l.id==='palmetto-wash').entrance;
  for(let dz=-5;dz<=12;dz++) assert(!b.colliders.some(c=>inside({x:wash.x,z:wash.z+dz},c)));
  const rural=buildChesterRuralApproach(material(),{clearings:[CHESTER_BYPASS_CLEARING,CHESTER_WASH_CLEARING]});
  assert(rural.roadsideFood.some(p=>p.offerId==='palmetto-snack'));
  const mat=new THREE.Matrix4();
  rural.root.traverse(mesh=>{
    if(!mesh.isInstancedMesh||!['sc9-rural-oak','sc9-rural-pine'].includes(mesh.name))return;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,mat);const [x,,z]=mat.elements.slice(12,15);
      for(const a of [CHESTER_BYPASS_CLEARING,CHESTER_WASH_CLEARING]) assert(!inside({x,z},a));
    }
  });
});
test('Bypass signals stop an approaching vehicle before the crossing and release it on green',()=>{
  const line=CHESTER_BYPASS_SIGNAL.stopX;
  const at=line-sampleBypassTraffic(0).x-1;
  const red=nextBypassTraffic(at,4,'red');
  assert.equal(sampleBypassTraffic(red).x,line);
  assert.equal(nextBypassTraffic(red,4,'yellow'),red);
  assert.equal(sampleBypassTraffic(nextBypassTraffic(red,4,'green')).x,line+4);
  const b=buildChesterBypass(material(),{mobile:true});
  assert.equal(b.obstacleBoxes().length,1);
  assert.equal(b.snapshot().phase,'green');
  for(let frame=0;frame<160;frame++)b.update(.10);
  assert.equal(b.snapshot().phase,'red');
  assert.equal(b.obstacleBoxes().length,1);
});
test('Motors Yard meet stays on the side pad and caps Mobile Low draw work',()=>{
  const b=buildChesterBypass(material(),{mobile:true});
  const high=buildChesterBypass(material());
  b.update(.12, {hour:19});
  high.update(.12, {hour:19});
  const lowMeet=b.snapshot().meet, fullMeet=high.snapshot().meet;
  assert.deepEqual([lowMeet.cars.length,lowMeet.people.length,lowMeet.active],[1,2,true]);
  assert.deepEqual([fullMeet.cars.length,fullMeet.people.length,fullMeet.active],[2,3,true]);
  for(const p of [...fullMeet.cars,...fullMeet.people]){
    assert(b.grounds.some(g=>g.tag==='chester-motors-meet-pad'&&inside(p,g)));
    assert(!b.grounds.some(g=>(g.tag==='bypass-north'||g.tag==='bypass-sc9-apron'||g.tag==='chester-motors-meet-apron')&&inside(p,g)));
  }
  const meet=b.root.getObjectByName('chester-motors-car-meet-crew');
  assert(meet.children.every(mesh=>mesh.isInstancedMesh));
  const arms=meet.children.find(mesh=>mesh.name==='chester-meet-arms');
  const before=Array.from(arms.instanceMatrix.array);
  b.update(.12,{hour:19});assert.notDeepEqual(Array.from(arms.instanceMatrix.array),before);
  b.update(.12,{hour:11});assert.equal(b.snapshot().meet.active,false);
  assert.equal(b.colliders.filter(c=>c.tag.startsWith('chester-motors-parked-')).length,1);
});
