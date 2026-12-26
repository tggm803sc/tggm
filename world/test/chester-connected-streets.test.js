import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster,Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_STREET_LINKS,saludaMainCrossingArt } from '../src/world/game/chester-connected-streets.js';
import { CHESTER_PARK_ACCESS } from '../src/world/game/chester-saluda-park-link.js';
import { STREETS } from '../src/world/life/neighborhood.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { buildSurfaceIndex,stepFoot,blockedByCapsule } from '../src/world/game/foot-physics.js';
import { GADSDEN_DEPOT } from '../src/world/game/chester-gadsden-depot.js';

const chester=buildNeighbourhood({settings:{mobile:true,detail:'low'},includeStackhouse:false});
chester.root.updateMatrixWorld(true);
const asphalt=chester.root.getObjectByName('chester-closed-loop-asphalt');
const sidewalk=chester.root.getObjectByName('chester-connected-sidewalks');
const project=(a,b,x,z)=>{
  const dx=b.x-a.x,dz=b.z-a.z, t=Math.max(0,Math.min(1,
    ((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
};
const ray=new Raycaster(new Vector3(0,5,0),new Vector3(0,-1,0),0,8);
const hit=(mesh,x,z)=>{ray.ray.origin.set(x,5,z);return ray.intersectObject(mesh).length>0;};
test('local street ends join other pavement rather than ending at the verge',()=>{
  const rows=CHESTER_STREET_LINKS;
  for(const s of [...STREETS.slice(1), CHESTER_PARK_ACCESS]) {
    assert.ok(rows.some(r=>r.points.slice(1).some((b,i)=>project(r.points[i],b,s.to.x,s.to.z)<4.1)),s.name||s.label);
  }
  const d=planChesterDowntown(), graph=new Map();
  const key=q=>q.x.toFixed(4)+':'+q.z.toFixed(4);
  for(const {from,to} of d)for(const [a,b] of [[from,to],[to,from]]){
    const q=graph.get(key(a))||{q:a,neighbors:new Set()};
    q.neighbors.add(key(b));graph.set(key(a),q);
  }
  const endpoints=[...graph.values()].filter(v=>v.neighbors.size===1).map(v=>v.q);
  assert.equal(endpoints.length,6);
  for(const q of endpoints)assert.ok(hit(asphalt,q.x,q.z)||q.z===7.55,'connected at '+JSON.stringify(q));
  assert.ok(hit(asphalt,-170,12),'end of Main bends onto the Saluda collector');
  assert.ok(hit(asphalt,750,46.5)&&hit(asphalt,874,46.5),'both bypass returns use actual pavement');
  assert.ok(hit(asphalt,-117.8,87),'park turnaround ties back into southern collector');
});
test('all added lane centers support the sedan with real rendered asphalt and no fixed collisions',()=>{
  for(const {label,points} of CHESTER_STREET_LINKS)for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i], d=Math.hypot(b.x-a.x,b.z-a.z);
    const heading=Math.atan2(b.x-a.x,b.z-a.z);
    for(let n=0;n<=Math.ceil(d);n++){
      const t=n/Math.ceil(d),car={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,heading,speed:2};
      assert.ok(hit(asphalt,car.x,car.z),label+' pavement at '+JSON.stringify(car));
      const after=resolveVehicleFootprint(car,chester.colliders,{radius:.95,halfLength:1.38});
      assert.ok(Math.hypot(after.x-car.x,after.z-car.z)<.001,label+' clearance at '+JSON.stringify(car));
    }
  }
});
test('pedestrian paving and stop bars share batched real geometry',()=>{
  assert.ok(hit(sidewalk,750-7.6,52),'rural shoulder reaches local bypass');
  assert.ok(hit(sidewalk,-38,99.2),'southern sidewalk is physically continuous');
  assert.ok(chester.root.getObjectByName('chester-round-curb-ends').geometry.index.count>30);
  assert.ok(chester.root.getObjectByName('chester-intersection-crossings-stop-bars').geometry.index.count>100);
  assert.ok(chester.root.getObjectByName('chester-loop-streetlamps').isInstancedMesh);
});

test('the named Chester road network is one connected physical map component',()=>{
  const edges=chester.map.roads.flatMap(r=>{
    const points=[r.from,...(r.via||[]),r.to];
    return points.slice(1).map((to,i)=>({...r,from:points[i],to}));
  });
  const parents=edges.map((_,i)=>i);
  const group=i=>parents[i]===i?i:(parents[i]=group(parents[i]));
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
    const a=edges[i],b=edges[j];
    const gap=Math.min(project(a.from,a.to,b.from.x,b.from.z),project(a.from,a.to,b.to.x,b.to.z),
      project(b.from,b.to,a.from.x,a.from.z),project(b.from,b.to,a.to.x,a.to.z));
    if(gap<(a.width+b.width)/2-.02)parents[group(i)]=group(j);
  }
  assert.equal(new Set(edges.map((_,i)=>group(i))).size,1);
});

test('Saluda/Main visual curb cuts align to the existing painted crossing, without changing the original road or floor',()=>{
 const a=saludaMainCrossingArt(STREETS);assert.equal(a.x,-170);assert.equal(a.z,17.5);assert.equal(a.roadHalf,3.6);
 const finish=chester.root.getObjectByName('chester-saluda-main-crossing-finish');
 assert.ok(finish);assert.equal(finish.children.length,5,'bounded extra draw objects');
 assert.equal(finish.getObjectByName('chester-saluda-main-existing-landing-finish').count,44);
 assert.equal(finish.getObjectByName('chester-saluda-main-original-brick-landing-edge').count,4);
 const ramp=finish.getObjectByName('chester-saluda-main-existing-curb-cuts'),curbs=chester.root.getObjectByName('chester-round-curb-ends');
 assert.equal(ramp.geometry.index.count,12);
 for(const side of [-1,1]){
   assert.ok(hit(ramp,a.x+side*(a.roadHalf+a.walkInner)/2,a.z),'art bridges the existing road/sidewalk seam');
   assert.equal(hit(curbs,a.x+side*a.walkInner,a.z),false,'raised decorative curb not painted across crossing');
   assert.ok(hit(curbs,a.x+side*a.walkInner,a.z+2.0),'original curb remains intact outside art cut');
   assert.ok(hit(asphalt,a.x+side*1.8,a.z),'same road lanes remain');
 }
 assert.ok(!chester.grounds.some(g=>g.tag?.includes('saluda-main-crossing-finish')),'no new physical ground or grade');
 assert.ok(!chester.colliders.some(b=>b.tag?.includes('saluda-main-crossing-finish')),'no new physical collider');
});
test('existing Depot east approach to Main walking route remains grounded through the Saluda crossing',()=>{
 const a=saludaMainCrossingArt(STREETS),start=GADSDEN_DEPOT.approach;
 const world={colliders:chester.colliders,surfaces:buildSurfaceIndex(chester.grounds)};
 const west=a.x-a.walkCenter,east=a.x+a.walkCenter;
 const targets=[{x:west,z:40},{x:west,z:33},{x:west,z:27},{x:west,z:21},{x:west,z:a.z},{x:east,z:a.z},{x:east,z:18.42},{x:-157,z:18.42}];
 let s={...start,vy:0,grounded:true};
 for(const target of targets){
   let n=0;
   while(Math.hypot(s.x-target.x,s.z-target.z)>.08&&n++<2200){
     const d=Math.hypot(target.x-s.x,target.z-s.z);
     s=stepFoot(s,{dirX:(target.x-s.x)/d,dirZ:(target.z-s.z)/d,speed:2.4},world);
     assert.equal(s.grounded,true);assert.ok(s.y<.36);
   }
   assert.ok(n<2200,JSON.stringify({target,s}));
 }
 assert.ok(!blockedByCapsule(chester.colliders,s.x,s.z,s.y));
});
