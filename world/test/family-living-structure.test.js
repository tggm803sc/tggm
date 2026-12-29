import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyHome as buildRawFamilyHome,HOME_ROOMS,homeRoomAt,familyRoomAtScene} from '../src/world/game/family-home.js';
import {livingStructurePlan,validateLivingStructureChange,readLivingStructure} from '../src/world/life/family-living-structure.js';
import {prepareFamilyLivingStructurePatch,prepareLivingWidth,applyPreparedLivingWidth} from '../src/world/game/family-living-structure-patch.js';
import {buildFamilyStreetGroundGeometry} from '../src/world/game/chester.js';
import {buildSurfaceIndex,groundAt,blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
import {buildZone,buildZones,validateRoom,readRoom,changeRoom,PRO_ROOM_FORMAT,FAMILY_BUILD_UNIT,footprint} from '../src/world/life/furniture-room.js';
import {finishBuildRoom,originalBuildSurfaceMaterial} from '../src/world/game/tgg-room-surfaces.js';
import {applyFamilyFixtures,validateFamilyFixtures,changeFamilyFixtures} from '../src/world/life/family-fixtures.js';
const opts={settings:{mobile:true,dynamicLights:0,detail:'low'},includeThresholdView:false};
const buildFamilyHome=options=>{const h=buildRawFamilyHome(options);const r=applyFamilyFixtures(h.root,{version:1,mirror:'original'},h);assert.ok(r.ok,r.reason);return h;};
const wide=buildFamilyHome(opts),medium=buildFamilyHome({...opts,livingPreset:'medium'});
const snapshot=root=>{const list=[];root.traverse(n=>{if(n.isMesh)list.push(n)});return list;};
const meshState=m=>Object.fromEntries(['position','normal','uv','uv1'].filter(k=>m.geometry.attributes[k]).map(k=>[k,Array.from(m.geometry.attributes[k].array)]));
const own=m=>m.userData.familyLivingOwner||m.userData.familyLivingRanges;
const floor=(home)=>home.root.getObjectByName('floor-living');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,JSON.stringify({a,b}));
test('both authored shells share exact original draw/triangle budget, rooms and consistent world-metre density',()=>{
 assert.equal(livingStructurePlan('wide').area,52.5);assert.equal(livingStructurePlan('medium').area,47.25);
 assert.throws(()=>livingStructurePlan('arbitrary'));assert.equal(HOME_ROOMS.find(r=>r.id==='living').minX,-12);
 assert.deepEqual(wide.rooms.filter(x=>x.id!=='living'),medium.rooms.filter(x=>x.id!=='living'));
 for(const h of [wide,medium]){
  const x=h.livingStructure.wing.minX,mesh=floor(h),uv=mesh.geometry.attributes.uv;
  assert.equal(h.batching.after,185);assert.equal(h.batching.batches,66);
  const tri=snapshot(h.root).reduce((s,m)=>s+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);
  assert.ok(tri<=66500,tri);
  near(mesh.geometry.parameters.width,3-x);
  const ratio=Math.abs(uv.getX(1)-uv.getX(0))/(3-x);
  assert.ok(Number.isFinite(ratio)&&ratio>0);
  const route=[{x:-7.14,z:5.64,y:.03},{x:x+.85,z:5.64,y:.03},{x:x+.85,z:4.4,y:.03},{x:x+.85,z:6.4,y:.03}];
  assert.equal(homeRoomAt(x+.85,5.6,h.rooms)?.id,'living');
  assert.equal(homeRoomAt(x-.2,5.6,h.rooms),null);
  assert.ok(blockedByCapsule(h.colliders,x-.1,5.6,.03));
  assert.equal(groundAt(buildSurfaceIndex(h.grounds),x+.85,5.64).top,.03);
  let p=route[0];for(const at of route.slice(1)){const next=moveCapsule(p,at.x-p.x,at.z-p.z,h.colliders);assert.equal(next.blocked,false);p={...at};}
 }
 const a=floor(wide).geometry.attributes.uv,b=floor(medium).geometry.attributes.uv;
 near(Math.abs(a.getX(1)-a.getX(0))/15,Math.abs(b.getX(1)-b.getX(0))/13.5);
});
test('guard rejects shrinking through a person/portable footprint; no mutation',()=>{
 for(const guard of [{player:{x:-11,z:5.7}},{occupied:[{x:-11,z:5.7}]},{placements:[{minX:-11,maxX:-10,minZ:5,maxZ:6}]}]){
  const check=validateLivingStructureChange('medium',guard);assert.equal(check.ok,false);
  const patch=prepareFamilyLivingStructurePatch(wide,medium,guard);assert.equal(patch.ok,false);
  assert.equal(wide.livingStructure.id,'wide');
 }
 assert.equal(validateLivingStructureChange('medium',{player:{x:-4,z:4.4}}).ok,true);
});
test('in-place prepared transaction matches complete freshly-authored target, preserves every mesh/material/door/actor and restores exact original data',()=>{
 const realMeshes=snapshot(wide.root),targetMeshes=snapshot(medium.root),before=realMeshes.map(meshState),materials=realMeshes.map(m=>m.material);
 const positions=realMeshes.map(m=>m.position.toArray()),door=wide.doors[0],npc=wide.npcs[0],rooms=wide.rooms;
 const patch=prepareFamilyLivingStructurePatch(wide,medium,{player:{x:-4,z:4.4}});
 assert.equal(patch.ok,true);assert.equal(patch.ownerCount,38);
 assert.equal(wide.livingStructure.id,'wide');
 patch.apply();assert.equal(wide.livingStructure.id,'medium');assert.equal(wide.rooms,rooms);assert.equal(wide.doors[0],door);assert.equal(wide.npcs[0],npc);
 assert.deepEqual(snapshot(wide.root),realMeshes);
 for(let i=0;i<realMeshes.length;i++){
  const mesh=realMeshes[i],target=targetMeshes[i];assert.equal(mesh.material,materials[i]);
  if(own(mesh)){assert.deepEqual(meshState(mesh),meshState(target),mesh.name);assert.deepEqual(mesh.position.toArray(),target.position.toArray());}
  else {assert.deepEqual(meshState(mesh),before[i],mesh.name);assert.deepEqual(mesh.position.toArray(),positions[i]);}
 }
 assert.deepEqual(wide.colliders,medium.colliders);assert.deepEqual(wide.grounds,medium.grounds);assert.deepEqual(wide.weatherExclusions,medium.weatherExclusions);
 assert.deepEqual(wide.map,medium.map);assert.equal(wide.bounds.minX,medium.bounds.minX);
 patch.undo();assert.equal(wide.livingStructure.id,'wide');
 for(let i=0;i<realMeshes.length;i++){assert.deepEqual(meshState(realMeshes[i]),before[i]);assert.deepEqual(realMeshes[i].position.toArray(),positions[i]);}
 patch.finish();assert.throws(()=>patch.apply());
});
test('connected frame ground and normalized shared metadata update in place; no street replacement',()=>{
 const h=buildFamilyHome(opts),g=new THREE.Group(),grass=new THREE.Mesh(buildFamilyStreetGroundGeometry(h.livingStructure.wing));
 grass.name='chester-continuous-ground';grass.userData.familyLivingOwner='wing-street-ground';g.add(grass);
 const street={root:g},scene={...h,home:h,street,connectedChester:true,homeBounds:h.bounds,root:new THREE.Group()};
 scene.root.add(h.root,g);
 const before=Array.from(grass.geometry.attributes.position.array),target=buildFamilyStreetGroundGeometry(medium.livingStructure.wing);
 const p=prepareFamilyLivingStructurePatch(scene,medium,{player:{x:-4,z:5}});
 p.apply();assert.equal(scene.homeBounds.minX,-10.5);assert.equal(scene.livingStructure.id,'medium');
 assert.equal(g.getObjectByName('chester-continuous-ground'),grass);
 assert.deepEqual(Array.from(grass.geometry.attributes.position.array),Array.from(target.attributes.position.array));
 assert.deepEqual(Array.from(grass.geometry.attributes.uv.array),Array.from(target.attributes.uv.array));
 p.undo();assert.deepEqual(Array.from(grass.geometry.attributes.position.array),before);p.finish();target.dispose();
});

test('scene query uses actual normalized room and optional furnishing limits reject lost strip without erasing older saves',()=>{
 assert.equal(familyRoomAtScene(wide,-11,5.64)?.id,'living');
 assert.equal(familyRoomAtScene(medium,-11,5.64),null);
 const normalized={connectedChester:true,familyPlotOffsetZ:-17,home:{rooms:medium.rooms.map(r=>({...r,minZ:r.minZ-17,maxZ:r.maxZ-17}))}};
 assert.equal(familyRoomAtScene(normalized,-9.8,5.64)?.id,'living');
 assert.equal(familyRoomAtScene(normalized,-11,5.64),null);
 assert.equal(buildZone(FAMILY_BUILD_UNIT,-10.5).minX,-10.25);
 assert.equal(buildZones(FAMILY_BUILD_UNIT,-10.5).find(r=>r.id==='living').minX,-10);
 assert.throws(()=>buildZone(FAMILY_BUILD_UNIT,-99));
 const item={id:'west-table',catalogId:'side-table',x:-11,z:6.2,rotation:0};
 const layout={format:PRO_ROOM_FORMAT,unit:FAMILY_BUILD_UNIT,items:[item]};
 assert.equal(validateRoom(layout,{colliders:wide.colliders,livingMinX:-12}).ok,true);
 assert.equal(validateRoom(layout,{colliders:medium.colliders,livingMinX:-10.5}).ok,false);
 assert.equal(validateRoom(layout,{livingMinX:-99}).ok,false);
 const saved=changeRoom({profile:{cash:4000}},layout,{unit:FAMILY_BUILD_UNIT,colliders:wide.colliders});
 assert.equal(saved.ok,true);assert.equal(readRoom(saved.save,FAMILY_BUILD_UNIT).items[0].id,item.id);
 const rejected=changeRoom(saved.save,layout,{unit:FAMILY_BUILD_UNIT,colliders:medium.colliders,livingMinX:-10.5});
 assert.equal(rejected.ok,false);assert.equal(rejected.save,saved.save);
 assert.equal(readRoom(saved.save,FAMILY_BUILD_UNIT).items[0].id,item.id);
 const currentlyValid={format:PRO_ROOM_FORMAT,unit:FAMILY_BUILD_UNIT,items:[]};
 assert.equal(validateRoom(currentlyValid,{livingMinX:-10.5,colliders:medium.colliders}).ok,true);
});
test('native prepare validates actual authored seat/route, rejected player or portable strip and preserves original until explicit Apply',()=>{
 const h=buildFamilyHome(opts),guard={settings:opts.settings,player:{x:-1.6,z:4.2},colliders:h.colliders,seats:h.furnitureSeats};
 const before=h.root;
 assert.equal(prepareLivingWidth(h,-10.5,{...guard,player:{x:-11,z:5.6}}).ok,false);
 const item={id:'west-table',catalogId:'side-table',x:-11,z:6.2,rotation:0};
 assert.equal(prepareLivingWidth(h,-10.5,{...guard,placedColliders:[footprint(item)]}).ok,false);
 const blocked={...guard,colliders:[...h.colliders,{minX:-9.4,maxX:-9.0,minZ:3.5,maxZ:7,tag:'closed-wing'}]};
 assert.equal(prepareLivingWidth(h,-10.5,blocked).ok,false);
 const checked=prepareLivingWidth(h,-10.5,guard);
 assert.equal(checked.ok,true,checked.reason);assert.equal(readLivingStructure(h).id,'wide');
 assert.equal(applyPreparedLivingWidth(checked).id,'medium');assert.equal(h.root,before);
 assert.equal(readLivingStructure(h).id,'medium');assert.equal(familyRoomAtScene(h,-11,5.64),null);
 checked.undo();assert.equal(readLivingStructure(h).id,'wide');checked.finish();
});

test('active shared floor swatch is untouched, eventual original finish restores new per-room AO only',()=>{
 const h=buildFamilyHome(opts),living=floor(h),kitchen=h.root.getObjectByName('floor-kitchen');
 const original=living.material,kitchenOriginal=kitchen.material,oldAo=original.aoMap,kitchenAo=kitchenOriginal.aoMap;
 finishBuildRoom(h,{floor:'oak'});
 assert.equal(living.material,kitchen.material);const swatch=living.material;assert.equal(swatch.aoMap,null);
 assert.equal(originalBuildSurfaceMaterial(h,living),original);
 const patch=prepareFamilyLivingStructurePatch(h,medium,{player:{x:-1.6,z:4.2}});
 patch.apply();assert.equal(living.material,swatch);assert.equal(swatch.aoMap,null);assert.notEqual(original.aoMap,oldAo);
 assert.equal(kitchenOriginal.aoMap,kitchenAo);
 finishBuildRoom(h,{});assert.equal(living.material,original);assert.equal(kitchen.material,kitchenOriginal);
 patch.undo();assert.equal(original.aoMap,oldAo);patch.finish();
});
