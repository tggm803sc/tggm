import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {FAMILY_RADIO_SHELF,mountWorldRadioProps} from '../src/world/game/world-radio-props.js';
import {FAMILY_BOOMBOX} from '../src/world/game/custom-music-playback.js';
import {FAMILY_TV} from '../src/world/life/family-visits.js';
import {createCareerSave} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
const options={settings:{mobile:true,dynamicLights:0},includeThresholdView:false};
function bounds(root,name){const node=root.getObjectByName(name);assert.ok(node,name);root.updateMatrixWorld(true);return new THREE.Box3().setFromObject(node);}
test('actual radio receiver rests on a clear low shelf, with its same live source and LED facing the room',()=>{
 const h=buildFamilyHome(options),source=mountWorldRadioProps(h.root,{sceneId:'scene-family-home'}).find(x=>x.id==='chester-speaker');
 const speaker=h.root.getObjectByName(source.id),box=bounds(h.root,source.id),shelf=h.root.getObjectByName('family-living-radio-shelf').userData.mergedBounds;
 assert.deepEqual(speaker.position.toArray(),[source.x,source.y,source.z]);assert.deepEqual([source.x,source.y,source.z],[FAMILY_RADIO_SHELF.x,FAMILY_RADIO_SHELF.y,FAMILY_RADIO_SHELF.z]);
 assert.ok(Math.abs(box.min.y-shelf.maxY)<.001);assert.ok(box.min.x>=shelf.minX-.001&&box.max.x<=shelf.maxX+.001&&box.min.z>=shelf.minZ-.001&&box.max.z<=shelf.maxZ+.001);
 assert.ok(new THREE.Vector3(0,0,1).applyQuaternion(speaker.quaternion).z<-.99);
 const led=speaker.children.at(-1).material;source.setPlaying(true);assert.equal(led.color.getHexString(),'79e6bc');source.setPlaying(false);assert.equal(led.color.getHexString(),'394651');
 assert.equal(source.zone,'house');assert.equal(source.range,8.5);assert.equal(source.radius,1.35);
 const existing=h.root.getObjectByName('chester-family-boombox');assert.equal(existing.position.x,FAMILY_BOOMBOX.x);assert.equal(existing.position.z,FAMILY_BOOMBOX.z);
 assert.ok(!box.containsPoint(new THREE.Vector3(-1.9,.4,5)),'old floor block gone');
 assert.equal(h.batching.after,185);assert.equal(h.batching.batches,66);assert.ok(h.batching.geometryBytes<=1125648);
});
test('bookcase is separate from the chaise and reachable from the living floor without clipping or changing footprint',()=>{
 const h=buildFamilyHome(options),book=h.colliders.find(c=>c.tag==='bookshelf'),sofa=h.colliders.filter(c=>c.tag.startsWith('sofa'));
 for(const s of sofa)assert.ok(book.minX>=s.maxX||book.maxX<=s.minX||book.minZ>=s.maxZ||book.maxZ<=s.minZ);
 let player={x:-2,y:.03,z:5.55};
 for(const [dx,dz] of [[-2.56,0],[0,.42]]){const moved=moveCapsule(player,dx,dz,h.colliders);assert.equal(moved.blocked,false);player={x:moved.x,z:moved.z,y:.03};}
 assert.ok(!blockedByCapsule(h.colliders,player.x,player.z,.03));
 assert.ok(!blockedByCapsule(h.colliders,FAMILY_TV.x,FAMILY_TV.z,.03),'original TV control remains physically reachable');assert.ok(Math.hypot(player.x-FAMILY_RADIO_SHELF.x,player.z-FAMILY_RADIO_SHELF.z)<1.35);
 const tv=bounds(h.root,'family-television-screen');
 const speakers=[];h.root.traverse(n=>{if(n.name==='family-living-speaker')speakers.push(n.userData.mergedBounds);});
 assert.equal(speakers.length,2);assert.ok(speakers.some(s=>s.maxX<tv.min.x)&&speakers.some(s=>s.minX>tv.max.x));
});
test('connected street and home frames place the same radio exactly once at the shelf offset; other radio sources remain unchanged',()=>{
 for(const streetFrame of [false,true]){
  const scene=buildConnectedChester({streetFrame,settings:options.settings});
  const source=mountWorldRadioProps(scene.root,{sceneId:streetFrame?'scene-neighborhood':'scene-family-home',familyZ:scene.familyPlotOffsetZ}).find(x=>x.id==='chester-speaker');
  assert.equal(source.z,FAMILY_RADIO_SHELF.z+scene.familyPlotOffsetZ);const bounds3=bounds(scene.root,source.id);assert.ok(Math.abs(bounds3.min.y-FAMILY_RADIO_SHELF.y)<.001);
 }
 const root=new THREE.Group();const apartment=mountWorldRadioProps(root,{sceneId:'scene-apartments'})[0];assert.deepEqual([apartment.x,apartment.y,apartment.z],[12.35,.12,4.6]);
});


test('receiver offers radio ACT nearby but never steals the existing living TV power prompt',async()=>{
 const dom=installDom();const career=skipMovingDay(createCareerSave({profile:{id:'placement-qa',name:'Jordan',careerId:'producer',cash:4000}}).save).save;
 const h=createHeadlessSession({dom,save:career,displayProfile:'mobile-low'});
 try{
  const {session,prompts}=h;session.start('free-roam');session.enterScene('scene-family-home');session.skipCinematic();
  for(let i=0;session.playerIdentity.status==='loading'&&i<150;i++)await new Promise(resolve=>setImmediate(resolve));
  const step=()=>{for(let i=0;i<4;i++)session.debugTick(.05);};
  session.debugTeleport(FAMILY_TV.x,FAMILY_TV.z,Math.PI);step();assert.match(prompts.at(-1),/switch on the TV/);
  h.hud.touchState.interact=true;session.debugTick(.05);h.hud.touchState.interact=false;session.debugTick(.05);
  assert.equal(session.debugHomeDetails().tv?.name,'family-television-screen');
  session.debugTeleport(-4.56,5.55,Math.PI);step();assert.match(prompts.at(-1),/Family Bluetooth speaker \(Radio\)/);
  assert.equal(session.debugHomeDetails().tv?.name,'family-television-screen');
  assert.deepEqual(h.live().world.entry,career.world.entry);assert.equal(h.live().profile.cash,career.profile.cash);
 }finally{h.session.destroy();dom.restore();}
});
