import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster,Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_STREET_LINKS } from '../src/world/game/chester-connected-streets.js';
import { CHESTER_PARK_ACCESS } from '../src/world/game/chester-saluda-park-link.js';
import { STREETS } from '../src/world/life/neighborhood.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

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
