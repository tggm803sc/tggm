import test from 'node:test';
import assert from 'node:assert/strict';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {planChesterDowntown} from '../src/world/geo/chester-downtown.js';
import {planOperaExteriorApproach,buildOperaExteriorApproach,clearCivicPathPoint,OPERA_EXTERIOR_ID,OPERA_HISTORY_SOURCE} from '../src/world/game/chester-opera-exterior-approach.js';
import {blockedByCapsule} from '../src/world/game/foot-physics.js';
import {CHESTER_HOUSE_SETBACK} from '../src/world/life/chester-property-layout.js';
const opts={settings:{mobile:true,detail:'low'}};
test('actual Chester exterior path attaches to existing public civic landmark and is collision-clear throughout',()=>{
 const world=buildConnectedChester({...opts,streetFrame:true});
 const node=world.root.getObjectByName('chester-opera-exterior-approach'),plan=node.userData.plan;
 assert.ok(plan&&plan.length>=7.5,'safe visual path from Columbia verge');
 assert.equal(plan.sourceWay,'w129916664');
 assert.ok(world.root.getObjectByName('chester-city-hall-opera-house'));
 const point=world.chesterHeritage.places.find(p=>p.id===OPERA_EXTERIOR_ID);
 assert.ok(point&&point.action.includes('exterior marker')&&point.text.includes('no interior access'));
 assert.equal(point.x,plan.view.x);assert.equal(point.z,plan.view.z);
 assert.equal(node.userData.provenance.source,OPERA_HISTORY_SOURCE);
 assert.ok(node.getObjectByName('chester-opera-brick-path'));assert.ok(node.getObjectByName('chester-opera-exterior-floor-marker'));
 assert.ok(world.map.zones.some(z=>z.label==='City Hall / Opera House · exterior view'));
 assert.ok(world.colliders.some(c=>c.tag==='chester-opera-house'),'existing solid exterior retained');
 for(let i=0;i<=100;i++){
  const q=i/100,x=plan.start.x+(plan.view.x-plan.start.x)*q,z=plan.start.z+(plan.view.z-plan.start.z)*q;
  assert.ok(!blockedByCapsule(world.colliders,x,z,0),'walk capsule clear');
  assert.ok(clearCivicPathPoint({x,z},world.map.roads.filter(r=>r.from&&r.to&&Number.isFinite(r.width)),world.colliders),'public verge and paver width clear');
  assert.ok(world.grounds.some(g=>g.minX<=x&&g.maxX>=x&&g.minZ<=z&&g.maxZ>=z&&Number.isFinite(g.top)),'existing terrain supports path');
 }
});
test('marker shares existing coordinate frame transform without relocating the building',()=>{
 const a=buildConnectedChester({...opts,streetFrame:true}),b=buildConnectedChester({...opts,streetFrame:false});
 const site=w=>w.chesterHeritage.places.find(p=>p.id===OPERA_EXTERIOR_ID);
 assert.equal(site(a).x,site(b).x);assert.ok(Math.abs(site(b).z-site(a).z-CHESTER_HOUSE_SETBACK)<1e-7);
});
test('no invented route if mapped Columbia verge is obstructed, no new colliders or ground/road authority',()=>{
 const roads=planChesterDowntown(),blockers=[{minX:-236,maxX:-200,minZ:-140,maxZ:-105}];
 assert.equal(planOperaExteriorApproach({roads,colliders:blockers}),null);
 const noRoute=buildOperaExteriorApproach({roads,colliders:blockers});
 assert.deepEqual(noRoute.places,[]);assert.equal(noRoute.root.children.length,0);
 const p=buildOperaExteriorApproach({roads,colliders:[]});
 assert.ok(p.plan&&p.plan.length>=7.5);assert.deepEqual(p.colliders,[]);assert.deepEqual(p.grounds,[]);
});
