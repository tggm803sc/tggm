import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { createManualFamilyFridge, createLiveKitchenProps } from '../src/world/game/live-kitchen-props.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';

test('manual fridge reuses the authored stocked hinge, caps draws and restores the closed mesh',()=>{
 const {root,colliders,batching}=buildFamilyHome({settings:{dynamicLights:0,mobile:true,detail:'low'},includeThresholdView:false});
 const closed=root.getObjectByName('tgg-kitchen-closed-fridge');
 const before=root.children.length;
 assert.ok(closed?.visible);assert.ok(batching.after<=185);
 assert.deepEqual(colliders.find(x=>x.tag==='fridge'),{minX:8.15,maxX:8.85,minZ:1.65,maxZ:2.35,tag:'fridge'});
 const control=createManualFamilyFridge({root});
 assert.equal(control.snapshot().active,false);assert.equal(root.children.length,before);
 assert.equal(control.toggle(),true);assert.equal(closed.visible,false);
 control.update(.275);
 assert.ok(root.getObjectByName('tgg-live-fridge-door').rotation.y>.7);
 control.update(.275);
 assert.deepEqual(control.snapshot().open,1);
 assert.ok(control.snapshot().leafDraws<=47);
 for(const name of ['milk-carton','butcher-paper-package','egg-shell','refrigerated-produce','fridge-shelf'])assert.ok(root.getObjectByName(name)?.isMesh,name);
 assert.equal(root.getObjectByName('warm-fridge-practical'),undefined);
 assert.equal(root.getObjectByName('tgg-live-kitchen-performance'),undefined);
 assert.equal(control.toggle(),true);
 control.update(.55);
 assert.ok(closed.visible);assert.equal(root.children.length,before);
 assert.equal(control.toggle(),true);control.update(.55,{near:false});
 assert.equal(control.snapshot().active,false);
 assert.ok(closed.visible);
 // Existing cooking may still use its own model after manual use releases it.
 const cooking=createLiveKitchenProps({root,mobile:true});
 cooking.update({phase:'fridge-reach',progress:.3});
 assert.equal(closed.visible,false);cooking.stop();assert.ok(closed.visible);
 control.dispose();
});

test('manual family fridge responds to ordinary Action presses independently of meal and career state',async()=>{
 const dom=installDom();
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Fridge test'}),backgroundId:'graft',careerId:'producer',now:10});
 const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
 const snapshot=JSON.stringify(save);
 let meals=0;
 const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{onFinishChesterCooking(){meals++;}}});
 const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
 const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step(15);};
 try{
  session.start('free-roam');
  session.enterScene('scene-family-home',{spawn:{x:7.62,z:1.25,heading:Math.PI/2}});
  session.skipCinematic();
  for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
  step(8);assert.match(prompts.at(-1),/open fridge/i);
  act();assert.equal(session.debugManualFridge().open,1);
  assert.match(prompts.at(-1),/close fridge/i);assert.equal(session.debugCooking(),null);
  act();assert.equal(session.debugManualFridge().active,false);
  act();assert.ok(session.debugManualFridge().active);
  hud.touchState.y=1;step(25);hud.touchState.y=0;step(15);
  assert.equal(session.debugManualFridge().active,false);
  assert.equal(meals,0);assert.equal(JSON.stringify(save),snapshot);
 }finally{session.destroy();dom.restore();}
});
