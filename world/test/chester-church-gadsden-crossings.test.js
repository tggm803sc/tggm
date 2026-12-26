import test from 'node:test';
import assert from 'node:assert/strict';
import { planChesterChurchGadsdenCrossings,buildChesterChurchGadsdenCrossings,mountChesterChurchGadsdenCrossings,CHURCH_GADSDEN_WIDTH } from '../src/world/game/chester-church-gadsden-crossings.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_STREET_LINKS } from '../src/world/game/chester-connected-streets.js';
import { churchEastContour,CHURCH_EAST_POINTS,buildChesterChurchEastWalk } from '../src/world/game/chester-church-east-walk.js';
import { buildChesterDowntownFinish } from '../src/world/game/chester-downtown-finish.js';
const roads=planChesterDowntown();
const all=[...roads,...CHESTER_STREET_LINKS.flatMap(r=>r.points.slice(1).map((to,i)=>({from:r.points[i],to,width:r.width,label:r.label})))];
const plan=planChesterChurchGadsdenCrossings(roads);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function edge(p,r){
 const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z,t=Math.max(0,Math.min(1,((p.x-r.from.x)*dx+(p.z-r.from.z)*dz)/(dx*dx+dz*dz)));
 return Math.hypot(p.x-r.from.x-t*dx,p.z-r.from.z-t*dz)-r.width/2;
}
const same=(a,b)=>distance(a,b)<.002;
test('pin both crossings and exact original road dimensions',()=>{
 assert.equal(CHURCH_GADSDEN_WIDTH,1.5);
 assert.ok(same(plan.church.center,{x:-105.31213,z:-136.65531}));
 assert.ok(same(plan.route[0],CHURCH_EAST_POINTS.at(-1)));
 assert.ok(same(plan.route[1],{x:-110.333236,z:-135.761719}));
 assert.ok(same(plan.gadsden.center,{x:-114.477224,z:-147.071986}));
 assert.ok(same(plan.route[2],{x:-114.617377,z:-141.973912}));
 assert.ok(same(plan.route[3],{x:-114.337071,z:-152.170059}));
 assert.ok(Math.abs(distance(plan.route[1],plan.route[2])-7.5462)<.001);
 for(const row of [plan.church,plan.gadsden]){
  assert.equal(row.road.width,8);
  assert.ok(Math.abs(distance(...row.landings)-10.2)<1e-8);
  assert.ok(Math.abs(distance(...row.roadEdges)-8)<1e-8);
 }
});
test('clear 1.50m link, no road encroachment by paved approach contours',()=>{
 for(let f=0;f<=1;f+=.002){let a=plan.walk[0],b=plan.walk[1],p={x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};assert.ok(Math.min(...all.map(r=>edge(p,r)))>=1.0999);}
 for(const path of plan.paths){
  for(const p of churchEastContour(path)){
   assert.ok(Math.min(...all.map(r=>edge(p,r)))>=-.0002,'visual ribbon vertex outside asphalt '+JSON.stringify(p));
  }
 }
});
test('paint geometry lies on the selected road only, no road/ground/collider changes',()=>{
 const result=buildChesterChurchGadsdenCrossings();
 assert.deepEqual(Object.keys(result),['root']);
 for(const row of [plan.church,plan.gadsden]){
  const mesh=result.root.getObjectByName('chester-'+row.id+'-zebra-existing-asphalt');
  const position=mesh.geometry.getAttribute('position');
  for(let i=0;i<position.count;i++){
   const p={x:position.getX(i),z:position.getZ(i)};
   assert.ok(Math.abs(position.getY(i)-.072)<1e-5);
   assert.ok(edge(p,row.road)<-.075,'crossing stripe remains inside asphalt');
   assert.ok(Math.min(...all.filter(r=>r!==row.road).map(r=>edge(p,r)))>1.9,'no neighbouring road overlap');
  }
 }
 const vertices=result.root.getObjectByName('chester-church-gadsden-flush-footway').geometry.getAttribute('position');
 for(let i=0;i<vertices.count;i++){assert.ok(Math.abs(vertices.getY(i)-.012)<1e-5);}
});

test('batch preserves every original and added position, normal and UV with no additional draw meshes',()=>{
 const church=buildChesterChurchEastWalk(),downtown=buildChesterDowntownFinish();
 const original=[church.root.getObjectByName('chester-church-east-pavement'),downtown.root.getObjectByName('chester-downtown-zebra-crosswalks')];
 const add=buildChesterChurchGadsdenCrossings().root;
 const extra=[[add.getObjectByName('chester-church-gadsden-flush-footway')],[add.getObjectByName('chester-church-zebra-existing-asphalt'),add.getObjectByName('chester-gadsden-zebra-existing-asphalt')]];
 const count=root=>{let n=0;root.traverse(o=>{if(o.isMesh)n++;});return n;};
 const meshCount=[count(church.root),count(downtown.root)],materials=original.map(m=>m.material);
 const sourceLists=original.map((m,i)=>[m,...extra[i]].map(o=>o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()));
 mountChesterChurchGadsdenCrossings({churchEastRoot:church.root,downtownRoot:downtown.root});
 assert.deepEqual([count(church.root),count(downtown.root)],meshCount);
 for(let i=0;i<original.length;i++){
  const m=original[i];assert.equal(m.material,materials[i]);
  for(const name of ['position','normal','uv']){
   const expected=sourceLists[i].flatMap(g=>Array.from(g.getAttribute(name).array));
   assert.deepEqual(Array.from(m.geometry.getAttribute(name).array),expected);
  }
  assert.ok(m.geometry.boundingBox&&m.geometry.boundingSphere);
  for(const g of sourceLists[i])g.dispose();
 }
});
