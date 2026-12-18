import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { crossedRoadLink } from '../src/world/world-road-links.js';
import { normalizeWorldPosition, readWorldPosition, withWorldPosition } from '../src/world/world-position.js';
import { PAD, connectedGamepad, gameplayPad } from '../src/world/game/controller.js';

const dom = installDom();
after(()=>dom.restore());
function career() {
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'One World QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
  return createCareerSave({profile,now:20}).save;
}

test('airport and city gates are lane-bounded and have non-retriggering arrival poses',()=>{
  const drive={driving:true};
  const outbound=crossedRoadLink('scene-district',{x:0,z:203},drive);
  assert.equal(outbound?.to,'scene-airport');
  const inbound=crossedRoadLink('scene-airport',{x:162,z:80},drive);
  assert.equal(inbound?.to,'scene-district');
  for(const link of [outbound,inbound]) assert.equal(crossedRoadLink(link.to,link.spawn,drive),null);
  assert.equal(crossedRoadLink('scene-airport',{x:162,z:60},drive),null);
  assert.equal(crossedRoadLink('scene-district',{x:25,z:203},drive),null);
});

test('existing career storage round-trips the optional exact world position',()=>{
  let save=career();
  const point={version:1,sceneId:'scene-airport',mode:'vehicle',
    player:{x:151,y:0,z:80,heading:-Math.PI/2},vehicle:{id:'family-sedan',x:151,z:80,heading:-Math.PI/2},seatId:'driver'};
  const store=new Map();
  const storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
  save=withWorldPosition(save,point);
  assert.ok(writeSave(save,storage).ok);
  assert.deepEqual(readWorldPosition(loadSave('slot-1',storage).save),point);
  assert.equal(normalizeWorldPosition({...point,player:{...point.player,x:Infinity}}),null);
  assert.equal(normalizeWorldPosition({...point,vehicle:null}),null);
  assert.equal(readWorldPosition({...save,world:{...save.world,entry:{...save.world.entry,mode:'mission'}}}),null);
  assert.equal(readWorldPosition(career()),null);
});

test('actual session restores a safe standing pose and the parked vehicle',()=>{
  const save=career();
  const {session}=createHeadlessSession({dom,save});
  const checkpoint={version:1,sceneId:'scene-airport',mode:'foot',
    player:{x:139,y:0,z:79,heading:0.25},vehicle:{id:'family-sedan',x:151,z:80,heading:-Math.PI/2},seatId:null};
  assert.equal(session.restoreWorldPosition(checkpoint).restored,true);
  assert.deepEqual(session.worldPosition(),checkpoint);
  const occupied={...checkpoint,mode:'vehicle',player:{x:151,y:0,z:80,heading:-Math.PI/2},seatId:'driver'};
  assert.equal(session.restoreWorldPosition(occupied).restored,true);
  assert.deepEqual(session.worldPosition(),occupied);
  const invalid={...checkpoint,player:{...checkpoint.player,x:9000}};
  assert.equal(session.restoreWorldPosition(invalid).restored,false);
  session.destroy();
});

test('standard gamepad mapping supports sparse slots, analog triggers and camera',()=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
  buttons[PAD.RT].value=0.8;buttons[PAD.LT].value=0.35;
  buttons[PAD.A].pressed=true;buttons[PAD.LB].pressed=true;buttons[PAD.LS].pressed=true;
  const pad={connected:true,axes:[0.5,-0.7,0.4,0.05],buttons};
  assert.equal(connectedGamepad({getGamepads:()=>[null,pad]}),pad);
  assert.deepEqual(gameplayPad(pad),{x:0.5,y:0.7,lookX:0.4,lookY:0,accelerate:0.8,brake:0.35,interact:true,interactButtons:1,sprint:true,handbrake:true});
  assert.equal(gameplayPad(null).accelerate,0);
  assert.equal(connectedGamepad({getGamepads:()=>{throw Error('unavailable')}}),null);
});

test('Xbox X and A share the ACT input, with distinct bits for press and release',()=>{
  const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
  const pad={connected:true,buttons};
  assert.equal(gameplayPad(pad).interact,false);
  buttons[PAD.X].pressed=true;
  assert.equal(gameplayPad(pad).interact,true);
  assert.equal(gameplayPad(pad).interactButtons,2);
  const held=gameplayPad(pad).interactButtons;
  assert.equal(gameplayPad(pad).interactButtons & ~held,0);
  buttons[PAD.A].pressed=true;
  assert.equal(gameplayPad(pad).interactButtons & ~held,1);
  assert.equal(gameplayPad(pad).interactButtons,3);
  assert.equal(gameplayPad(null).interactButtons,0);
});
