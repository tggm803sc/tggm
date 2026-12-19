import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, Vector3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { groundAt, blockedByCapsule, buildSurfaceIndex } from '../src/world/game/foot-physics.js';
import { buildChesterArchitectureBypass } from '../src/world/game/chester-architecture-bypass.js';
import { sc9PointAt, SC9_WIDTH } from '../src/world/life/chester-sc9-route.js';

const pavement=new MeshStandardMaterial();
const contains=(box,x,z)=>x>box.minX&&x<box.maxX&&z>box.minZ&&z<box.maxZ;

test('Cochran architecture fills four supporting parcels on both sides without fencing SC-9',()=>{
  const city=buildChesterArchitectureBypass(pavement,{mobile:true});
  assert.deepEqual(city.stats.lots,['west-plaza','south-plaza','motors-bays','east-plaza']);
  assert.equal(city.buildings.filter(b=>b.z<sc9PointAt(b.x).z).length,2);
  assert.equal(city.buildings.filter(b=>b.z>sc9PointAt(b.x).z).length,2);
  assert.equal(city.grounds.filter(g=>g.tag.endsWith('-approach')).length,4);
  for(let x=687;x<=940;x+=.5) {
    const p=sc9PointAt(x);
    for(const side of [-1,0,1]){
      const z=p.z+side*(SC9_WIDTH/2-.3);
      assert.ok(!city.colliders.some(a=>contains(a,x,z)),`lane footprint collided at ${x},${z}`);
      assert.ok(!city.grounds.some(a=>contains(a,x,z)),`original shoulder grading overwritten at ${x},${z}`);
    }
  }
  for(const y of [9,12,15]){
    assert.ok(city.colliders.every(c=>c.minZ>y||c.maxZ<y));
  }
});

test('all Motors Yard bay centers are paved and remain clear through the entry',()=>{
  const city=buildChesterArchitectureBypass(pavement,{mobile:true});
  const bays=city.grounds.filter(g=>/motors-bays-bay-\d$/.test(g.tag));
  assert.equal(bays.length,3);
  for(const {minX,maxX,minZ,maxZ} of bays){
    const cx=(minX+maxX)/2;
    for(let z=minZ+.8;z<maxZ+5;z+=.28){
      for(const dx of [-1,0,1])assert.ok(!city.colliders.some(c=>contains(c,cx+dx,z)));
    }
  }
});

test('existing solid fixtures win and every Mobile Low batch remains finite',()=>{
  const occupied={minX:700,maxX:732,minZ:32,maxZ:45};
  const city=buildChesterArchitectureBypass(pavement,{mobile:true,colliders:[occupied]});
  assert.equal(city.stats.lots.includes('west-plaza'),false);
  assert.equal(city.stats.lots.length,3);
  assert.ok(city.stats.drawBatches<=10);
  assert.ok(city.stats.boxInstances<=260);
  city.root.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return;
    assert.ok(mesh.boundingSphere?.center instanceof Vector3&&Number.isFinite(mesh.boundingSphere.radius));
  });
});

test('Cochran brick walls use one batched PBR material with metre-scale UVs',()=>{
 for(const mobile of [true,false]){
  const city=buildChesterArchitectureBypass(pavement,{mobile});
  const walls=city.root.children.filter(mesh=>mesh.name==='chester-bypass-infill-wall');
  assert.equal(walls.length,1);
  const mesh=walls[0],{uv,position,color}=mesh.geometry.attributes;
  assert.equal(mesh.material.userData.pbr,'brick');
  assert.equal(mesh.material.vertexColors,true);
  assert.equal(uv.count,position.count);
  assert.equal(color.count,position.count);
  assert.ok(mesh.geometry.boundingSphere?.radius>0);
  assert.ok(uv.array.every(Number.isFinite));
  assert.ok(Math.max(...uv.array)>8,'long walls repeat the shared tile rather than one stamp');
  assert.ok(city.stats.drawBatches<=10);
 }
});

const linkTag='chester-bypass-motors-pedestrian-link';
const eastWalk={tag:'chester-continuous-walk',minX:880.59,maxX:882.61,minZ:28.2,maxZ:61,top:.101};

test('Motors link joins actual east and west sidewalks continuously off the roadway',()=>{
 const city=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
 const link=city.grounds.find(g=>g.tag===linkTag);
 assert.ok(link);
 const via=city.grounds.find(g=>g.tag===eastWalk.tag&&g.maxX===link.minX);
 const bay=city.grounds.find(g=>g.tag==='chester-bypass-infill-motors-bays-side-pavement'&&g.minX===link.maxX);
 assert.ok(via&&bay);
 assert.ok(Math.abs(link.top-via.top)<.03&&Math.abs(link.top-bay.top)<.03);
 assert.ok(link.maxZ-link.minZ>1.5);
 const surfaces=buildSurfaceIndex(city.grounds);
 for(let x=via.maxX-.2;x<=bay.minX+.2;x+=.25){
  for(const z of [37.55,38,38.45]){
   assert.ok(groundAt(surfaces,x,z,{feetY:Infinity}));
   assert.equal(blockedByCapsule(city.colliders,x,z,link.top),null);
  }
 }
 for(const g of city.grounds.filter(g=>['bypass-north','bypass-sc9-apron','chester-continuous-street'].includes(g.tag))){
  assert.ok(g.maxX<link.minX);
 }
});

test('Motors link never appears if its public pavement or clear corridor is absent',()=>{
 assert.ok(!buildChesterArchitectureBypass(pavement).grounds.some(g=>g.tag===linkTag));
 const barrier={minX:885,maxX:886,minZ:37,maxZ:39,tag:'protected-test-solid'};
 const blocked=buildChesterArchitectureBypass(pavement,{grounds:[eastWalk],colliders:[barrier]});
 assert.ok(blocked.stats.lots.includes('motors-bays'));
 assert.ok(!blocked.grounds.some(g=>g.tag===linkTag));
 const clear=buildChesterArchitectureBypass(pavement,{grounds:[eastWalk],mobile:true});
 assert.ok(clear.grounds.some(g=>g.tag===linkTag));
 assert.equal(clear.stats.drawBatches,buildChesterArchitectureBypass(pavement,{mobile:true}).stats.drawBatches);
});
