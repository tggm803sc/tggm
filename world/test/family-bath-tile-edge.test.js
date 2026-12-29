import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyHome,HOME_ROOMS,familyVisualFloorExtent} from '../src/world/game/family-home.js';
import {moveCapsule} from '../src/world/game/foot-physics.js';
test('only rendered bathroom tile covers actual interior edge; room and physics contract unchanged',()=>{
 const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0},includeThresholdView:false});
 const room=HOME_ROOMS.find(r=>r.id==='bathroom'),v=familyVisualFloorExtent(room);
 assert.deepEqual([room.minZ,room.maxZ],[.5,3.2]);assert.deepEqual([v.minZ,v.maxZ],[.15,3.35]);
 assert.equal(home.rooms.find(r=>r.id==='bathroom'),room);
 const ground=home.grounds.find(g=>g.tag==='bathroom');
 assert.deepEqual([ground.minZ,ground.maxZ,ground.top],[.5,3.2,.03]);
 for(const other of HOME_ROOMS.filter(r=>r!==room))assert.equal(familyVisualFloorExtent(other),other);
 home.root.updateMatrixWorld(true);
 for(const z of [.22,.48,.51,3.12,3.25,3.282,3.34]){
  const hits=new THREE.Raycaster(new THREE.Vector3(-4.5,1,z),new THREE.Vector3(0,-1,0)).intersectObject(home.root,true);
  // The last sample sits underneath the already-existing visible baseboard;
  // all exposed gap samples must now hit actual tile as their first surface.
  const hit=z===3.34?hits.find(x=>x.object.name.startsWith('floor-')):hits[0];
  assert.equal(hit?.object.name,'floor-bathroom',`real rendered tile at z=${z}`);
  assert.ok(Math.abs(hit.point.y-.03)<1e-6);
 }
 const floor=home.root.getObjectByName('floor-bathroom');
 assert.equal(floor.material.map.name,'chester-floor-slate-tile');
 const uv=floor.geometry.attributes.uv,ao=floor.geometry.attributes.uv1;
 const span=(arr,axis)=>Math.max(...Array.from({length:arr.count},(_,i)=>axis==='x'?arr.getX(i):arr.getY(i)))-Math.min(...Array.from({length:arr.count},(_,i)=>axis==='x'?arr.getX(i):arr.getY(i)));
 assert.ok(Math.abs(span(uv,'x')-6/1.8)<1e-6);assert.ok(Math.abs(span(uv,'y')-3.2/1.8)<1e-6);
 assert.ok(Math.abs(span(ao,'x')-1)<1e-6&&Math.abs(span(ao,'y')-1)<1e-6);
 assert.equal(home.batching.after,185);assert.equal(home.batching.batches,66);
 assert.equal(home.batching.geometryBytes,1117584);
 const p=moveCapsule({x:-1.6,y:.03,z:1.91},-2.74,0,home.colliders);
 assert.ok(Math.hypot(p.x+4.34,p.z-1.91)<.05);
});
