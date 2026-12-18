import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildChesterDowntownFinish, planChesterDowntownFinish } from '../src/world/game/chester-downtown-finish.js';
import { buildChesterHistoricSet } from '../src/world/game/chester-historic-set.js';
import { buildChesterDowntownInfill } from '../src/world/geo/chester-downtown-infill.js';
import { planChesterDowntown } from '../src/world/geo/chester-downtown.js';
import { STORES, NEIGHBORHOOD_ANCHORS } from '../src/world/life/neighborhood.js';

const roads=planChesterDowntown();
const historic=buildChesterHistoricSet({courthouse:{x:-208,z:-171,heading:1.78},row:{x:-86,z:-161,heading:0}});
const infill=buildChesterDowntownInfill({roads,keepClear:historic.colliders});
const options={roads,colliders:[...historic.colliders,...infill.colliders]};
function roadDistance(p,{from,to}){
  const dx=to.x-from.x,dz=to.z-from.z,q=dx*dx+dz*dz;
  const t=q?Math.max(0,Math.min(1,((p.x-from.x)*dx+(p.z-from.z)*dz)/q)):0;
  return Math.hypot(p.x-from.x-t*dx,p.z-from.z-t*dz);
}
const point=(x,z)=>({x,z});

test('paired historic Main and Gadsden zebra crossings sit on the existing OSM-sourced game pavement',()=>{
  const sites=planChesterDowntownFinish(options);
  const pair=sites.find(s=>s.key==='main-gadsden');
  assert.deepEqual(pair.crossings.map(c=>c.road.label),['Main Street','Gadsden Street']);
  assert.ok(pair.crossings.every(c=>c.walks.length>=2));
  assert.equal(sites.filter(s=>s.sign).length,4);
  const {root,colliders}=buildChesterDowntownFinish(options);
  const paint=root.getObjectByName('chester-downtown-zebra-crosswalks');
  assert.ok(paint.geometry.attributes.position.count>100);
  const a=paint.geometry.attributes.position;
  for(let i=0;i<a.count;i++){
    const p=point(a.getX(i),a.getZ(i));
    assert.ok(roads.some(r=>roadDistance(p,r)<r.width*.5-.04));
    assert.ok(a.getY(i)>.066 && a.getY(i)<.085);
  }
  assert.equal(colliders.length,4);
  for(const c of colliders){
    for(const x of [c.minX,c.maxX])for(const z of [c.minZ,c.maxZ]){
      assert.ok(roads.every(r=>roadDistance(point(x,z),r)>r.width*.5+.70));
      assert.ok(options.colliders.every(b=>x<=b.minX||x>=b.maxX||z<=b.minZ||z>=b.maxZ));
    }
  }
});
test('brick sidewalks stay off roads; lamp batches add no dynamic lights',()=>{
  const {root}=buildChesterDowntownFinish(options);
  const {geometry}=root.getObjectByName('chester-downtown-brick-sidewalks');
  const a=geometry.attributes.position;
  for(let i=0;i<a.count;i++){
    assert.ok(roads.every(r=>roadDistance(point(a.getX(i),a.getZ(i)),r)>r.width*.5));
  }
  let lights=0;
  root.traverse(o=>{if(o.isLight)lights++;});assert.equal(lights,0);
});
test('Second Spin vinyl display leaves the existing interaction intact and doorway clear',()=>{
  const shop=STORES.find(s=>s.id==='second-spin'),anchor=NEIGHBORHOOD_ANCHORS.find(a=>a.id==='records');
  const {root}=buildChesterDowntownFinish(options);
  assert.equal(root.getObjectByName('chester-records-vinyl-sleeves').userData.albumDisplayCount,12);
  const vinylWindow=new THREE.Box3().setFromObject(root.getObjectByName('chester-records-vinyl-sleeves'));
  assert.ok(vinylWindow.max.x < shop.door.x-1.4);
  assert.deepEqual(shop.open,[11,20]);
  assert.equal(anchor.x,shop.door.x);
  assert.equal(anchor.prompt,'Dig through the records');
});
test('omitting the downtown graph cannot place signs or crosswalks on empty land',()=>{
  const result=buildChesterDowntownFinish({roads:[]});
  assert.equal(result.sites.length,0);
  assert.equal(result.colliders.length,0);
  assert.equal(result.root.getObjectByName('chester-downtown-zebra-crosswalks'),undefined);
});
