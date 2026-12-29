import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {familyBuildUnitAt,canReachYardBuild,FAMILY_BUILD_UNIT,FAMILY_YARD_UNIT} from '../src/world/life/furniture-room.js';
import {buildFamilyHome,homeRoomAt} from '../src/world/game/family-home.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {moveCapsule} from '../src/world/game/foot-physics.js';
import {DEFAULT_FAMILY_FIXTURES,MIRROR_HEIGHTS,readFamilyFixtures,changeFamilyFixtures,validateFamilyFixtures,applyFamilyFixtures,findFamilyMirror,closeFamilyFixturePreview} from '../src/world/life/family-fixtures.js';
import {createCareerSave,writeSave,loadSave} from '../src/world/save.js';
test('strict design default and persisted v1 round-trip preserve legacy save and cash',()=>{
 const {save}=createCareerSave({profile:{id:'fixture-design-qa',name:'QA fixture career',cash:4000,careerId:'producer'}});
 const original=structuredClone(save);assert.deepEqual(readFamilyFixtures(save),DEFAULT_FAMILY_FIXTURES);
 for(const bad of [null,{}, {version:2,mirror:'higher'}, {version:1,mirror:['higher']},{version:1,mirror:'constructor'}, {version:1,mirror:'lower',x:9}]){
  assert.equal(validateFamilyFixtures(bad).ok,false);assert.equal(changeFamilyFixtures(save,bad).ok,false);
 }
 const result=changeFamilyFixtures(save,{version:1,mirror:'higher'});assert.equal(result.ok,true);
 assert.deepEqual(save,original);assert.deepEqual(result.save.profile,save.profile);assert.deepEqual(result.save.world.entry,save.world.entry);
 const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
 assert.equal(writeSave(result.save,storage).ok,true);
 const loaded=loadSave(result.save.slot,storage);assert.ok(loaded.ok||loaded.save);
 assert.deepEqual(readFamilyFixtures(loaded.save),{version:1,mirror:'higher'});
 const restored=changeFamilyFixtures(loaded.save,DEFAULT_FAMILY_FIXTURES);assert.equal(restored.ok,true);
 assert.deepEqual(readFamilyFixtures(restored.save),DEFAULT_FAMILY_FIXTURES);
});
test('same wall authored mesh moves as one draw and keeps original clearance/geometry',()=>{
 const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0},includeThresholdView:false});
 const {frame,glass}=findFamilyMirror(home.root),original=structuredClone(home.colliders);
 const tv=home.root.getObjectByName('sister-bedroom-television-screen');
 const tvPosition=tv.position.clone();
 assert.ok(frame.isGroup&&glass.isMesh);
 for(const [mirror,y] of Object.entries(MIRROR_HEIGHTS)){
  assert.equal(applyFamilyFixtures(home.root,{version:1,mirror}).ok,true);
  assert.equal(frame.position.y,y);assert.equal(glass.position.y,y);
  const box=new THREE.Box3().setFromObject(glass);
  assert.ok(box.min.y>.9&&box.max.y<2.3);
  assert.ok(home.colliders.some(c=>c.tag==='wall'&&box.max.x>=c.minX&&box.max.x-c.minX<.010&&c.minZ<=box.min.z&&c.maxZ>=box.max.z));
  assert.ok(!box.intersectsBox(new THREE.Box3().setFromObject(tv)));
  assert.deepEqual(home.colliders,original);assert.ok(tv.position.equals(tvPosition));
  assert.equal(moveCapsule({x:-2,y:.03,z:-5.7},0,-2.8,home.colliders).blocked,false);
 }
 assert.ok(home.batching.after<=185);
 assert.equal(applyFamilyFixtures(home.root,{version:1,mirror:'bogus'}).ok,false);
 assert.equal(glass.position.y,MIRROR_HEIGHTS.higher);
 const committed={version:1,mirror:'higher'};
 applyFamilyFixtures(home.root,{version:1,mirror:'original'});
 const owner={restore:()=>applyFamilyFixtures(home.root,committed)};
 let closed=0;
 closeFamilyFixturePreview(owner,()=>{
   assert.equal(frame.position.y,1.75);assert.equal(glass.position.y,1.75);closed++;
 });
 assert.equal(closed,1);owner.restore();assert.equal(glass.position.y,1.75,'queued close restoration is idempotent');

});
test('local placement persists through both connected coordinate frames',()=>{
 for(const streetFrame of [false,true]){
  const scene=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}});
  assert.equal(applyFamilyFixtures(scene.home.root,{version:1,mirror:'lower'}).ok,true);
  assert.equal(findFamilyMirror(scene.home.root).glass.position.y,1.45);
 }
});

test('authored sister annex gets indoor editor before overlapping historical yard envelope',()=>{
 const resolve=(x,z)=>familyBuildUnitAt(x,z,homeRoomAt(x,z));
 for(const [x,z] of [[-2,-8.5],[-2,-7.75],[-4.6,-9.2]]){
   assert.equal(homeRoomAt(x,z)?.id,'sister-bedroom');assert.ok(canReachYardBuild(x,z));
   assert.equal(resolve(x,z),FAMILY_BUILD_UNIT);
 }
 for(const [x,z] of [[-7,-10],[-8.2,8.25],[5.5,17.5],[-5,-9.2]]) {
   assert.equal(homeRoomAt(x,z),null);assert.equal(resolve(x,z),FAMILY_YARD_UNIT);
 }
 for(const [x,z] of [[-2,-5.7],[-1,4.55],[-.2,6.4],[12.05,2]])assert.equal(resolve(x,z),FAMILY_BUILD_UNIT);
 assert.equal(resolve(0,8.6),null,'porch cannot accidentally become a yard editor');
});
