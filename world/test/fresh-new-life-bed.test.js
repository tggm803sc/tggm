import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

test('only fresh New Life waits visibly in bed; normal Wake records once and keeps the walking spawn', () => {
  const dom=installDom(); const actions=[];
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Wake QA'}),backgroundId:'graft',careerId:'producer',now:10});
  const {save}=createCareerSave({profile,now:20});
  const {session}=createHeadlessSession({dom,save,callbacks:{onHomeAction:action=>actions.push(action)}});
  const ticks=(count=1)=>{for(let i=0;i<count;i++) session.debugTick(1/60);};
  const position=()=>{const {x,y,z}=session.debugPose().player;return {x,y,z};};
  try {
    session.start('family-home',{opening:true});
    ticks(15);
    const before=session.debugBody(), spawn=position();
    console.log('FRESH_INITIAL',JSON.stringify({visible:before.visible,pitch:before.rx,bounds:before.bounds,phase:before.openingBed,spawn,actions}));
    assert.equal(before.openingBed,'lying');
    assert.ok(before.visible && before.rx<-1.5);
    assert.ok(before.bounds.max[2]-before.bounds.min[2]>before.bounds.max[1]-before.bounds.min[1]);
    assert.deepEqual(actions,[]);
    ticks(90);
    assert.equal(session.debugBody().openingBed,'lying');
    assert.deepEqual(actions,[]);
    session.tapInteract();
    ticks(32);
    const rise=session.debugBody();
    assert.equal(rise.openingBed,'rising');
    assert.ok(rise.rx>-1.55 && rise.rx<-.1);
    assert.deepEqual(position(),spawn,'visual pose must not move the gameplay capsule');
    ticks(130);
    const after=session.debugBody();
    assert.equal(after.openingBed,null);
    assert.ok(after.visible && Math.abs(after.rx)<.01);
    assert.deepEqual(actions,['bed']);
    assert.deepEqual(position(),spawn);
    session.start('family-home');
    ticks(15);
    assert.equal(session.debugBody().openingBed,null,'return/Continue does not receive the fresh-picker flag');
    assert.ok(Math.abs(session.debugBody().rx)<.01);
  } finally {session.destroy();dom.restore();}
});
