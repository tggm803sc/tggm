import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { applyCrewHangout, readCrewHangout } from '../src/world/crew-hangouts.js';
import { logCall } from '../src/world/phone.js';

function harness(){
  const dom=installDom();
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Hangout QA'}),
    backgroundId:'graft',careerId:'producer',now:10});
  let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
  const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{
    onPhone(action,payload) {
      if(action==='call')save=logCall(save,payload.contactId,123).save;
      return save;
    },
    onCrewHangout(action,payload,context) {
      const result=applyCrewHangout(save,action,payload,context);
      if(result.ok)save=result.save;
      return result;
    },
  }});
  const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
  const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
  async function ready(){
    session.skipCinematic();
    for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
    step(8);
  }
  return {session,hud,prompts,step,act,ready,read:()=>save,close:()=>{session.destroy();dom.restore();}};
}

test('real session phone call leads to Meridian guest and existing seated conversation, without a meal debit',async()=>{
  const h=harness();
  const {session,step,act,prompts}=h;
  try {
    session.start('free-roam');
    session.phoneAction('call',{contactId:'maya-osei'});
    session.phoneAction('planCrewHangout',{kind:'diner',contactId:'maya-osei'});
    assert.equal(readCrewHangout(h.read())?.kind,'diner');
    session.enterScene('scene-venue-meridian-diner',{spawn:{x:6.4,z:4.6,heading:0}});
    await h.ready();
    assert.match(prompts.at(-1),/meet Maya/i);
    act();
    assert.equal(readCrewHangout(h.read())?.stage,'met');
    session.debugTeleport(8.2,4.38,Math.PI);
    step(6);
    assert.match(prompts.at(-1),/sit at the dining table/i);
    act();
    step(24);
    assert.equal(session.debugSeating().player?.phase,'seated');
    assert.match(prompts.at(-1),/catch up with Maya/i);
    const wallet=h.read().profile.cash;
    act();
    assert.equal(readCrewHangout(h.read()),null);
    assert.equal(h.read().world.lastCrewHangout.kind,'diner');
    assert.equal(h.read().profile.cash,wallet);
  }finally{h.close();}
});

test('actual vehicle ACT picks up crew and drops at Studio 808 without completing early',async()=>{
  const h=harness();
  const {session,step,act,prompts}=h;
  try {
    session.start('free-roam');
    session.phoneAction('call',{contactId:'ray-stackhouse'});
    session.phoneAction('planCrewHangout',{kind:'studio',contactId:'ray-stackhouse'});
    session.enterScene('scene-district');
    await h.ready();
    assert.ok(session.debugNpcs().some(p=>p.id==='ray-stackhouse'));
    session.debugSetVan(-117,52,Math.PI);
    session.getInVehicle('driver');
    step(36);
    assert.match(prompts.at(-1),/pick up Ray for Studio 808/i);
    act();
    assert.equal(readCrewHangout(h.read())?.stage,'riding');
    assert.ok(readCrewHangout(h.read())?.seatId!=='driver');
    assert.equal(h.read().world.lastCrewHangout,undefined);
    session.debugSetVan(-117,-115,Math.PI);
    step(8);
    assert.match(prompts.at(-1),/drop off Ray at Studio 808/i);
    act();
    assert.equal(readCrewHangout(h.read()),null);
    assert.equal(h.read().world.lastCrewHangout.kind,'studio');
  }finally{h.close();}
});
