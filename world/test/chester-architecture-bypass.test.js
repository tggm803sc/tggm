import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, Vector3 } from 'three';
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
