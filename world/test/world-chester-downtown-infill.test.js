import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { STREET_TEXTURES } from '../src/world/game/street-kit.js';
import { buildChesterHistoricSet } from '../src/world/game/chester-historic-set.js';
import { planChesterDowntown, projectChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { CHESTER_INFILL_FOOTPRINTS, buildChesterDowntownInfill, infillOverlapsRoad } from '../src/world/geo/chester-downtown-infill.js';

test('infill selects exact centers from the attributed Chester OSM extract',()=>{
 const source=JSON.parse(readFileSync(new URL('../public/geo/chester.json',import.meta.url),'utf8'));
 const lookup=new Map(source.buildings.map(x=>[x.id,x.ring]));
 const out=buildChesterDowntownInfill();
 assert.equal(out.buildings.length,CHESTER_INFILL_FOOTPRINTS.length);
 assert.match(out.root.userData.provenance.attribution,/OpenStreetMap/);
 assert.equal(out.root.userData.provenance.license,'ODbL-1.0');
 for(const [id,x,z] of CHESTER_INFILL_FOOTPRINTS){
  const source=lookup.get(id);
  assert.ok(source,id);
  const center=(axis)=> {
    const v=source.filter((_,i)=>i%2===axis);
    return (Math.min(...v)+Math.max(...v))/2;
  };
  assert.deepEqual([x,z],[center(0),center(1)]);
  const b=projectChesterDowntown([x,z]);
  const actual=out.buildings.find(o=>o.id===id);
  assert.deepEqual({x:actual.x,z:actual.z},b);
 }
});

test('mobile budgets and protected real lanes/landmark footprint clearances',()=>{
 const historic=buildChesterHistoricSet({courthouse:{x:-208,z:-171,heading:1.78},row:{x:-86,z:-161}});
 const roads=planChesterDowntown(),infill=buildChesterDowntownInfill({roads,keepClear:historic.colliders});
 assert.equal(infill.buildings.length,20);
 assert.ok(infill.root.children.length<=4);
 const triangles=infill.root.children.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
 assert.ok(triangles<9000);
 for(const bounds of infill.colliders){
  assert.ok(!roads.some(road=>infillOverlapsRoad(bounds,road)));
  assert.ok(!historic.colliders.some(b=>b.minX<bounds.maxX&&b.maxX>bounds.minX&&b.minZ<bounds.maxZ&&b.maxZ>bounds.minZ));
 }
 const extra=infill.colliders[0];
 assert.equal(buildChesterDowntownInfill({roads,keepClear:[extra]}).buildings.length,19);
});

test('Gadsden approach adds three distinct licensed parcels without overlapping protected corridors',()=>{
 const ids=['w928784328','w1338989949','w928784310'];
 const roads=planChesterDowntown(), infill=buildChesterDowntownInfill({roads});
 assert.deepEqual(infill.root.userData.frontages.map(f=>f.sourceWay),ids);
 assert.equal(new Set(infill.root.userData.frontages.map(f=>f.type)).size,3);
 for(const id of ids){
   const b=infill.buildings.find(row=>row.id===id);
   assert.ok(b,id);
   assert.ok(!roads.some(road=>infillOverlapsRoad(b.bounds,road)),id);
   assert.equal(buildChesterDowntownInfill({roads,keepClear:[b.bounds]}).buildings.some(row=>row.id===id),false);
 }
});


test('Chester infill brick and timber use the existing shipped PBR maps',()=>{
 const {root}=buildChesterDowntownInfill({settings:{mobile:true,detail:'low',anisotropy:16}});
 for(const [bin,key] of [['brick','brick'],['clapboard','wood']]){
  const mesh=root.getObjectByName('chester-infill-'+bin);
  assert.equal(mesh.material.userData.pbr,key);
  assert.equal(mesh.material.vertexColors,true);
  assert.ok(mesh.geometry.getAttribute('uv'));
  for(const role of ['map','normal','rough','ao']){
   const f=STREET_TEXTURES[key][role];
   assert.ok(readFileSync(new URL('../public/assets/2026/web/'+f,import.meta.url)).length>0);
  }
 }
});

test('the live Chester scene retains all three Gadsden parcels without touching the murals',()=>{
 const scene=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
 const murals=scene.colliders.filter(b=>b.tag.startsWith('chester-mural-'));
 for(const id of ['w928784328','w1338989949','w928784310']){
   const b=scene.colliders.find(c=>c.tag==='osm-chester-infill:'+id);
   assert.ok(b,id);
   assert.ok(!murals.some(c=>b.minX<c.maxX&&b.maxX>c.minX&&b.minZ<c.maxZ&&b.maxZ>c.minZ),id);
 }
});
