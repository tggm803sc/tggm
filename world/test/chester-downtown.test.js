import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildSurfaceIndex, blockedByCapsule, groundAt } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint, clampToBounds } from '../src/world/driving.js';
import { TOWN_EXIT, STREETS } from '../src/world/life/neighborhood.js';
import { CHESTER_DOWNTOWN_WAYS } from '../src/world/geo/chester-downtown-source.js';
import { CHESTER_DOWNTOWN_ANCHOR, CHESTER_DOWNTOWN_SOURCE, CHESTER_DOWNTOWN_BOUNDS, planChesterDowntown, projectChesterDowntown } from '../src/world/geo/chester-downtown.js';

test('each playable Chester way is a contiguous excerpt from the shipped ODbL road extract',()=>{
 const source=JSON.parse(readFileSync(new URL('../public/geo/chester.json',import.meta.url),'utf8'));
 assert.equal(source.provenance.license,CHESTER_DOWNTOWN_SOURCE.license);
 assert.equal(source.provenance.version,CHESTER_DOWNTOWN_SOURCE.version);
 for(const way of CHESTER_DOWNTOWN_WAYS){
  const original=source.roads.find(w=>w.id===way.id);
  assert.ok(original,way.id);
  for(const field of ['kind','name','ref','oneway'])assert.equal(original[field],way[field],way.id);
  assert.ok(original.points.some((_,i)=>JSON.stringify(original.points.slice(i,i+way.points.length))===JSON.stringify(way.points)),way.id);
 }
 assert.deepEqual(projectChesterDowntown([179.5,221.5]),CHESTER_DOWNTOWN_ANCHOR);
});

test('all six real named streets connect at retained source vertices to the sole authored seam',()=>{
 const roads=planChesterDowntown();
 const k=p=>p.x+':'+p.z;
 const seen=new Set(),adj=new Map();
 for(const s of roads){
  const a=k(s.from),b=k(s.to);if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);
  adj.get(a).push(b);adj.get(b).push(a);
 }
 const seam=roads.filter(s=>s.sourceWay===null);
 assert.equal(seam.length,1);
 assert.ok(seam[0].from.x>STREETS[0].from.x&&seam[0].from.z>=STREETS[0].from.z-STREETS[0].width/2);
 const stack=[k(seam[0].from)];
 while(stack.length){const id=stack.pop();if(seen.has(id))continue;seen.add(id);stack.push(...adj.get(id));}
 assert.equal(seen.size,adj.size);
 for(const name of ['Main Street','Gadsden Street','Saluda Street','York Street','Columbia Street','Pinckney Street']){
  assert.ok(roads.some(r=>r.label===name&&seen.has(k(r.from))),name);
 }
 for(const s of roads.filter(s=>s.sourceWay)){
  for(const point of [s.from,s.to]){
   assert.ok(point.x-s.width/2>CHESTER_DOWNTOWN_BOUNDS.minX&&point.x+s.width/2<CHESTER_DOWNTOWN_BOUNDS.maxX);
   assert.ok(point.z-s.width/2>CHESTER_DOWNTOWN_BOUNDS.minZ&&point.z+s.width/2<CHESTER_DOWNTOWN_BOUNDS.maxZ);
  }
 }
});

test('the real Chester scene mounts a drivable deck and mapped roads without moving SC-9',()=>{
 const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
 const geo=scene.root.getObjectByName('chester-downtown-osm-road-surface');
 assert.ok(geo?.isMesh&&geo.geometry.index.count>100);
 const normals=geo.geometry.attributes.normal;
 assert.ok(normals.getY(0)>.9,'asphalt faces upward');
 assert.equal(scene.exitRoute,TOWN_EXIT);
 const surface=buildSurfaceIndex(scene.grounds);
 for(const {from,to} of planChesterDowntown()){
  for(const f of [0,.25,.5,.75,1]){
   const x=from.x+(to.x-from.x)*f,z=from.z+(to.z-from.z)*f;
   assert.ok(groundAt(surface,x,z,{feetY:Infinity}),'ground at '+[x,z]);
   assert.ok(!blockedByCapsule(scene.colliders,x,z,0),'clear at '+[x,z]);
   for (const heading of [Math.atan2(to.x-from.x,to.z-from.z),Math.atan2(to.x-from.x,to.z-from.z)+Math.PI]) {
    const car=resolveVehicleFootprint(clampToBounds({x,z,heading,speed:8},scene.bounds),scene.colliders,{radius:1.15,halfLength:1.3});
    assert.ok(Math.hypot(car.x-x,car.z-z)<1e-4,'vehicle footprint remains on road '+[x,z]);
   }
  }
 }
 assert.ok(scene.map.roads.some(r=>r.sourceWay==='w178231390'));
 scene.geo?.dispose?.();
});

test('courthouse and Gadsden storefronts leave drivable lanes clear',async()=>{
 const {buildNeighbourhood}=await import('../src/world/game/chester.js');
 const town=buildNeighbourhood({settings:{mobile:true,detail:'low',dynamicLights:0}});
 const street=town.root.getObjectByName('chester-downtown-osm-road-surface');
 assert.ok(street?.isMesh);
 for(const name of ['chester-county-courthouse','chester-historic-storefronts','chester-downtown-road-paint']){
   assert.ok(town.root.getObjectByName(name),name);
 }
 const boxes=town.colliders.filter(box=>box.tag.startsWith('chester-county-courthouse')||
   box.tag.startsWith('chester-historic-storefronts'));
 assert.ok(boxes.length>=4);
 for(const road of planChesterDowntown()){
   const length=Math.hypot(road.to.x-road.from.x,road.to.z-road.from.z);
   for(let i=0;i<=Math.ceil(length);i++){
    const t=i/Math.ceil(length),x=road.from.x+(road.to.x-road.from.x)*t,z=road.from.z+(road.to.z-road.from.z)*t;
    assert.ok(!boxes.some(b=>x+2.8>b.minX&&x-2.8<b.maxX&&z+2.8>b.minZ&&z-2.8<b.maxZ),road.label);
   }
 }
});

test('new square landing is on the existing floor, below the soundcheck cue, and clear of roads',()=>{
 const scene=buildNeighbourhood({settings:{mobile:true,detail:'low',dynamicLights:0}});
 const house=scene.root.getObjectByName('chester-county-courthouse');
 assert.ok(house);
 const surfaces=buildSurfaceIndex(scene.grounds);
 const a=1.78,c=Math.cos(a),sn=Math.sin(a);
 const world=(u,v)=>({x:-208+c*u+sn*v,z:-171-sn*u+c*v});
 const distance=(p,r)=>{
  const dx=r.to.x-r.from.x,dz=r.to.z-r.from.z;
  const t=Math.max(0,Math.min(1,((p.x-r.from.x)*dx+(p.z-r.from.z)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(p.x-r.from.x-t*dx,p.z-r.from.z-t*dz)-r.width/2;
 };
 const roads=planChesterDowntown();
 // All extents remain on the original downtown support, not road surface,
 // stairs, colliders or a fabricated additional physical ground.
 for(const u of [1.07,1.8,2.57,3.3,4.07])for(const v of [8.14,8.7,9.32,9.9,10.50]){
  const p=world(u,v);
  assert.ok(roads.every(r=>distance(p,r)>1.4),'clear existing road '+JSON.stringify(p));
  assert.equal(groundAt(surfaces,p.x,p.z,{feetY:Infinity}).top,0);
  assert.ok(!blockedByCapsule(scene.colliders,p.x,p.z,0),'walkable existing support '+JSON.stringify(p));
 }
 const p={x:-199.5,z:-175.9};
 assert.equal(groundAt(surfaces,p.x,p.z,{feetY:Infinity}).top,0);
 assert.ok(!blockedByCapsule(scene.colliders,p.x,p.z,0));
 assert.equal(scene.grounds.some(g=>/square-landing/.test(g.tag||'')),false);
 const parts=['chester-historic-pavers','chester-historic-stone'].map(n=>house.getObjectByName(n));
 for(const mesh of parts)assert.ok(mesh?.geometry?.attributes?.position);
 let narrow=0,high=-Infinity;
 for(const mesh of parts){
  const a=mesh.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
   if(a.getX(i)>1.06&&a.getX(i)<4.08&&a.getZ(i)>8.13&&a.getZ(i)<10.51){narrow++;high=Math.max(high,a.getY(i));}
  }
 }
 assert.ok(narrow>100,'real landing geometry');
 assert.ok(high<.025,'cue visible above flush decoration');
});
