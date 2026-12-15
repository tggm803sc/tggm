import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhoneGameHandoff } from '../src/world/game/phone-game-handoff.mjs';
function setup() {
  let now=1,allowed=true,paired=true,fail=false,trackStopped=false,releases=0,actions=0,stops=0,captures=0,inputs=[];
  const track={stop(){trackStopped=true;}};
  const client={
    async start(){return {code:'a'.repeat(20),expiresAt:now+60000};},
    async poll(){if(fail)throw Error('lost');return paired;},
    sample(){return {direction:'north',interact:true};},async stop(){stops++;}
  };
  const controls=createPhoneGameHandoff({client,allowed:()=>allowed,capture:()=>{captures++;return {getTracks:()=>[track],getVideoTracks:()=>[track]};},
    show(){},move:(key,ms)=>{inputs.push([key,ms]);return ()=>releases++;},act:()=>actions++,now:()=>now});
  return {controls,loss(){fail=true;},hide(){allowed=false;},at(v){now=v;},unpair(){paired=false;},stats:()=>({trackStopped,releases,actions,stops,captures,inputs})};
}
test('explicit owner consent and disposable game readiness are mandatory',async()=>{
  const x=setup();
  assert.equal(await x.controls.start(false),false);
  x.hide();
  assert.equal(await x.controls.start(true),false);
  assert.equal(x.stats().captures,0);
  assert.equal(x.stats().actions,0);
});
test('Stop releases game input and the game canvas track immediately',async()=>{
  const x=setup();
  assert.equal(await x.controls.start(true),true);
  await x.controls.tick();
  assert.deepEqual(x.stats().inputs,[['w',140]]);
  assert.equal(x.stats().actions,1);
  x.controls.stop();
  assert.equal(x.stats().trackStopped,true);
  assert.equal(x.stats().releases,1);
  assert.equal(x.controls.state().status,'off');
  await x.controls.tick();
  assert.equal(x.stats().actions,1);
});
test('a missing feed stops remote input and will not replay when it returns',async()=>{
  const x=setup();
  await x.controls.start(true);
  await x.controls.tick();
  x.loss();
  await x.controls.tick();
  assert.equal(x.stats().trackStopped,true);
  assert.equal(x.controls.state().status,'off');
  await x.controls.tick();
  assert.equal(x.stats().actions,1);
});
test('an expired unpaired code and hiding the phone both revoke',async()=>{
  const waiting=setup();
  waiting.unpair();
  await waiting.controls.start(true);
  await waiting.controls.tick();
  assert.equal(waiting.controls.state().status,'pairing');
  waiting.at(60002);
  await waiting.controls.tick();
  assert.equal(waiting.stats().actions,0);
  assert.equal(waiting.stats().trackStopped,true);
  const x=setup();
  await x.controls.start(true);
  x.hide();
  await x.controls.tick();
  assert.equal(x.stats().actions,0);
  assert.equal(x.stats().trackStopped,true);
});
