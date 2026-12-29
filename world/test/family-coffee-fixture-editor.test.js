import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyHome,HOME_ANCHORS} from '../src/world/game/family-home.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {FOOT,blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
import {HOME_FURNITURE_SEATS,availableFurnitureSeat} from '../src/world/game/furniture-seating.js';
import {FAMILY_TV} from '../src/world/life/family-visits.js';
import {FAMILY_RADIO_SHELF} from '../src/world/game/world-radio-props.js';
import {readFamilyFixtures,changeFamilyFixtures,validateFamilyFixtures,applyFamilyFixtures,readFamilyCoffeeLayout,COFFEE_LAYOUTS,FAMILY_COFFEE_OWNER,findFamilyMirror,closeFamilyFixturePreview} from '../src/world/life/family-fixtures.js';
import {createCareerSave,writeSave,loadSave} from '../src/world/save.js';
const options={settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false};
const plan=(coffeeTable,mirror='original')=>({version:2,mirror,coffeeTable});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,`${actual} != ${expected}`);
const feet=(x,z)=>({x,y:.03,z});
const lane=[[-1.6,4.2],[-3.9,4.4],[-3.9,5.6],[-4.86,5.6],[-7.14,5.6],[-6.78,5.95],[-7.14,5.6],[-4.86,5.6],[-4.58,6.1],[-4.56,5.55],[-3.9,5.6],[-3.9,4.4],[-1.6,4.2]];
function proveClear(h){
 const c=h.colliders.find(row=>row.tag==='coffee-table');
 assert.ok(h.colliders.filter(row=>row!==c).every(row=>c.maxX<=row.minX+1e-6||c.minX>=row.maxX-1e-6||c.maxZ<=row.minZ+1e-6||c.minZ>=row.maxZ-1e-6));
 for(let i=1;i<lane.length;i++){
  const a=lane[i-1],b=lane[i],m=moveCapsule(feet(...a),b[0]-a[0],b[1]-a[1],h.colliders);
  assert.equal(m.blocked,false,JSON.stringify({a,b,m}));near(m.x,b[0]);near(m.z,b[1]);
 }
 for(const s of h.furnitureSeats.filter(s=>s.id.startsWith("home-sofa-")))assert.equal(availableFurnitureSeat(h.furnitureSeats,feet(s.approachX,s.approachZ),h.colliders)?.id,s.id);
 assert.equal(blockedByCapsule(h.colliders,FAMILY_TV.x,FAMILY_TV.z,.03),null);
 const radio=feet(-4.56,5.55);assert.ok(Math.hypot(radio.x-FAMILY_RADIO_SHELF.x,radio.z-FAMILY_RADIO_SHELF.z)<1.35);assert.equal(blockedByCapsule(h.colliders,radio.x,radio.z,.03),null);
 const atlas=h.homeAnchors.find(a=>a.id==='atlas'),reader=feet(-6.78,5.95);
 assert.ok(Math.hypot(reader.x-atlas.x,reader.z-atlas.z)<atlas.radius);
 assert.equal(blockedByCapsule(h.colliders,reader.x,reader.z,.03),null);
}
test('V1 design stays valid; V2 saves strictly allow two presets, preserve legacy entry/cash and reject the blocked center',()=>{
 const initial=createCareerSave({profile:{id:'coffee-fixture-private',name:'Jordan',careerId:'producer',cash:500}}).save;
 const old=changeFamilyFixtures(initial,{version:1,mirror:'higher'});assert.ok(old.ok);
 assert.deepEqual(readFamilyFixtures(old.save),{version:1,mirror:'higher'});
 for(const bad of [plan('center'),plan('constructor'),{...plan('south'),x:-6}, {version:2,mirror:'original'}]){
  assert.equal(validateFamilyFixtures(bad).ok,false);assert.equal(changeFamilyFixtures(old.save,bad).ok,false);
 }
 const original=structuredClone(old.save);
 const changed=changeFamilyFixtures(old.save,plan('south','higher'));
 assert.ok(changed.ok);assert.deepEqual(old.save,original);
 assert.deepEqual(changed.save.profile,old.save.profile);assert.deepEqual(changed.save.world.entry,old.save.world.entry);
 const mem=new Map(),storage={getItem:key=>mem.get(key),setItem:(key,v)=>mem.set(key,v)};
 assert.equal(writeSave(changed.save,storage).ok,true);
 const loaded=loadSave(changed.save.slot,storage).save;
 assert.deepEqual(readFamilyFixtures(loaded),plan('south','higher'));
});
test('both authored layouts move actual table top, legs, Atlas and mug data as a single logical model, leaving all other vertices/materials and strict budget unchanged',()=>{
 const h=buildFamilyHome(options);
 assert.ok(applyFamilyFixtures(h.root,{version:1,mirror:'original'},h).ok);
 const originalColliders=structuredClone(h.colliders),originalAtlas=structuredClone(HOME_ANCHORS),originalRows=structuredClone(h.furnishingDetails.rows);
 let meshes=0,triangles=0;
 const surfaces=[];
 h.root.traverse(n=>{
  if(!n.isMesh)return;
  meshes++;const p=n.geometry.getAttribute('position');triangles+=(n.geometry.index?.count??p.count)/3;
  const ranges=(n.userData.fixtureRanges||[]).filter(r=>r.owner===FAMILY_COFFEE_OWNER);
  if(!ranges.length&&n.userData.fixtureOwner!==FAMILY_COFFEE_OWNER)return;
  surfaces.push({node:n,p,original:p.array.slice(),ranges,uv:n.geometry.getAttribute('uv')?.array.slice(),material:n.material,location:n.position.clone()});
 });
 assert.deepEqual([h.batching.before,h.batching.after,h.batching.batches,h.batching.geometryBytes],[1111,185,66,1117584]);
 assert.equal(meshes,186);assert.equal(triangles,66482);assert.ok(triangles<=66500);
 assert.equal(h.furnishingDetails.rows.length,15);assert.deepEqual(h.furnishingDetails.skipped,[]);
 assert.equal(h.furnishingDetails.batching.after,1);
 for(const layout of ['west','south','west','south','west']){
  const result=applyFamilyFixtures(h.root,plan(layout,'higher'),h);assert.equal(result.ok,true,result.reason);
  const at=COFFEE_LAYOUTS[layout],dx=at.x-COFFEE_LAYOUTS.west.x,dz=at.z-COFFEE_LAYOUTS.west.z;
  const c=h.colliders.find(row=>row.tag==='coffee-table');
  assert.equal(readFamilyCoffeeLayout(h.root),layout);
  near(c.minX,at.x-.6);near(c.maxZ,at.z+.3);
  const top=h.root.getObjectByName('coffee-table-top').userData.mergedBounds;
  near(top.minX,c.minX);near(top.maxX,c.maxX);near(top.minZ,c.minZ);near(top.maxZ,c.maxZ);
  const atlas=h.homeAnchors.find(a=>a.id==='atlas'),read=h.seatedFixtures.find(a=>a.id===FAMILY_COFFEE_OWNER);
  near(atlas.x,at.x);near(atlas.z,at.z);near(read.x,at.x);near(read.z,at.z);
  for(const s of surfaces){
   assert.equal(s.node.material,s.material);
   if(s.uv)assert.deepEqual(s.node.geometry.getAttribute('uv').array,s.uv);
   for(let i=0;i<s.p.count;i++){
    const moving=s.ranges.some(r=>i>=r.start&&i<r.start+r.count);
    if(moving){near(s.p.getX(i),s.original[i*3]+dx);near(s.p.getZ(i),s.original[i*3+2]+dz);}
    else {assert.equal(s.p.getX(i),s.original[i*3]);assert.equal(s.p.getZ(i),s.original[i*3+2]);}
    assert.equal(s.p.getY(i),s.original[i*3+1]);
   }
   if(!s.ranges.length){near(s.node.position.x,s.location.x+dx);near(s.node.position.z,s.location.z+dz);}
  }
  const mug=h.furnishingDetails.rows.find(r=>r.id==='family-living-mug');
  assert.ok(mug.bounds.minX>=c.minX&&mug.bounds.maxX<=c.maxX&&mug.bounds.minZ>=c.minZ&&mug.bounds.maxZ<=c.maxZ);
  near(mug.bounds.minY,.40);
  if(layout==='west')assert.deepEqual(mug.bounds,originalRows.find(r=>r.id==='family-living-mug').bounds);
  assert.deepEqual(h.colliders.filter(row=>row.tag!=='coffee-table'),originalColliders.filter(row=>row.tag!=='coffee-table'));
  assert.deepEqual(HOME_ANCHORS,originalAtlas);
  assert.deepEqual(h.furnishingDetails.rows.filter(r=>r.id!=='family-living-mug'),originalRows.filter(r=>r.id!=='family-living-mug'));
  proveClear(h);
 }
 assert.equal(findFamilyMirror(h.root).glass.position.y,1.75);
 const west=plan('west','higher');
 applyFamilyFixtures(h.root,plan('south','lower'),h);
 closeFamilyFixturePreview({restore:()=>applyFamilyFixtures(h.root,west,h)},()=>{
  assert.equal(readFamilyCoffeeLayout(h.root),'west');
  assert.equal(findFamilyMirror(h.root).glass.position.y,1.75);
 });
 const rejected=applyFamilyFixtures(h.root,plan('south','lower'),h,{player:feet(COFFEE_LAYOUTS.south.x,COFFEE_LAYOUTS.south.z)});
 assert.equal(rejected.ok,false);assert.equal(readFamilyCoffeeLayout(h.root),'west');
 assert.equal(findFamilyMirror(h.root).glass.position.y,1.75);
 h.colliders.push({tag:'player-built-test',minX:-7.9,maxX:-7.7,minZ:6.4,maxZ:6.6});
 assert.equal(applyFamilyFixtures(h.root,plan('south','lower'),h).ok,false);
 assert.equal(readFamilyCoffeeLayout(h.root),'west');
});
test('same persisted layout moves connected house in both coordinate frames exactly once',()=>{
 for(const streetFrame of [false,true]){
  const scene=buildConnectedChester({streetFrame,settings:options.settings});
  const root=scene.home.root,offset=scene.familyPlotOffsetZ;
  assert.ok(applyFamilyFixtures(root,plan('south'),scene).ok);
  const c=scene.colliders.find(row=>row.tag==='coffee-table'),atlas=scene.homeAnchors.find(row=>row.id==='atlas');
  near(c.minZ,COFFEE_LAYOUTS.south.z+offset-.3);near(atlas.z,COFFEE_LAYOUTS.south.z+offset);
  const top=root.getObjectByName('coffee-table-top');const pos=top.getWorldPosition(new THREE.Vector3());
  near(pos.z,COFFEE_LAYOUTS.south.z+offset);
  const map=scene.map.zones.find(row=>row.label==='Atlas of Echoes');near(map.z,atlas.z);
  assert.ok(applyFamilyFixtures(root,{version:1,mirror:'higher'},scene).ok);
  near(c.minZ,COFFEE_LAYOUTS.west.z+offset-.3);near(atlas.z,COFFEE_LAYOUTS.west.z+offset);
 }
});
