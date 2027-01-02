import test from 'node:test';
import assert from 'node:assert/strict';
import { buildColumbiaApproach,buildColumbiaArrival } from '../src/world/game/columbia-corridor-review.js';
import { buildSouthernI77 } from '../src/world/game/i77-southern.js';
import { COLUMBIA_REVIEW_LINKS,COLUMBIA_REVIEW_FEATURE,COLUMBIA_APPROACH,COLUMBIA_ARRIVAL } from '../src/world/data/columbia-corridor-review.js';
import { SOUTHERN_I77 } from '../src/world/data/i77-southern.js';
import { crossedRoadLink } from '../src/world/world-road-links.js';
import { normalizeWorldPosition } from '../src/world/world-position.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { auditEnvironment } from '../src/world/game/walkability-gate.js';
import { scVisitAction } from '../src/world/life/south-carolina-region.js';
const cfg={settings:{mobile:true,detail:'low'}};
const open={driving:true,allowFeature:f=>f===COLUMBIA_REVIEW_FEATURE};
function lane(info,x,a,b,heading){
 for(let z=Math.min(a,b);z<=Math.max(a,b);z+=1){
  assert(info.grounds.some(g=>g.minX<=x&&g.maxX>=x&&g.minZ<=z&&g.maxZ>=z&&g.top>=.09),JSON.stringify({x,z}));
  const after=resolveVehicleFootprint({x,z,heading,speed:8},info.colliders.filter(c=>c.tag!=='traffic'),{radius:1.1,halfLength:1.55});
  assert(Math.hypot(after.x-x,after.z-z)<.01,JSON.stringify({x,z,after}));
 }
}
test('existing southern turn preserved, review connector is bidirectional and lane gated',()=>{
 const a=buildSouthernI77(cfg);lane(a,28,-18,21,Math.PI);lane(a,5,-18,21,0);
 assert.equal(crossedRoadLink(SOUTHERN_I77,{x:28,z:-13},open)?.to,COLUMBIA_APPROACH);
 assert.equal(crossedRoadLink(SOUTHERN_I77,{x:28,z:-13},{driving:true}),null);
 assert.equal(crossedRoadLink(SOUTHERN_I77,{x:28,z:-13},{...open,missionId:'story'}),null);
 assert.equal(crossedRoadLink(SOUTHERN_I77,{x:5,z:-13},open),null);
 assert.equal(scVisitAction('columbia').kind,'blocked');
});
test('new approach and arrival are actual scene meshes with continuous clear lanes and safe spawns',()=>{
 const a=buildColumbiaApproach(cfg),b=buildColumbiaArrival(cfg);
 for(const x of [28,5])lane(a,x,-6,518,x===28?Math.PI:0);
 for(const x of [4,-4])lane(b,x,-52,89,x===4?Math.PI:0);
 for(const [id,info] of [[COLUMBIA_APPROACH,a],[COLUMBIA_ARRIVAL,b]]){
  const report=auditEnvironment(id,info);assert.equal(report.ok,true,report.findings.join('; '));
  assert(info.root.children.length>15 && info.map.roads.length>1);
  const p=info.vanSpawn;assert.equal(normalizeWorldPosition({version:1,sceneId:id,mode:'vehicle',seatId:'driver',player:{...p,y:0},vehicle:{...p,id:'family-sedan'}})?.sceneId,id);
 }
 assert.equal(crossedRoadLink(COLUMBIA_APPROACH,{x:28,z:-1},open)?.to,COLUMBIA_ARRIVAL);
 assert.equal(crossedRoadLink(COLUMBIA_ARRIVAL,{x:-4,z:83},open)?.to,COLUMBIA_APPROACH);
 assert.equal(crossedRoadLink(COLUMBIA_APPROACH,{x:5,z:514},open)?.to,SOUTHERN_I77);
 assert.equal(COLUMBIA_REVIEW_LINKS.length,4);
});
