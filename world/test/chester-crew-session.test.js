import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { applyMissionResult, createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { applyCrewHangout, crewHangoutView, readCrewHangout } from '../src/world/crew-hangouts.js';
import { CHESTER_COURTHOUSE_CYPHER, CHESTER_HANGOUT_SEAT, chesterCrewEligible } from '../src/world/chester-crew.js';
import { logCall } from '../src/world/phone.js';

function fresh(){
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester QA'}),
    backgroundId:'graft',careerId:'producer',now:10});
  return createCareerSave({profile,now:20}).save;
}
const finish=(save,missionId)=>applyMissionResult(save,{missionId}).save;

function harness(seed){
  const dom=installDom();
  let save=seed;
  const {session,hud,prompts,engine}=createHeadlessSession({dom,save,callbacks:{
    onPhone(action,payload){
      if(action==='call')save=logCall(save,payload.contactId,123).save;
      return save;
    },
    onCrewHangout(action,payload,context){
      const outcome=applyCrewHangout(save,action,payload,context);
      if(outcome.ok)save=outcome.save;
      return outcome;
    },
  }});
  const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
  const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
  async function ready(){
    session.skipCinematic();
    for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
    step(12);
  }
  return {dom,session,hud,prompts,engine,step,act,ready,read:()=>save,close:()=>{session.destroy();dom.restore();}};
}

test('Chester invite uses story gates and exact foot arrival/seat, with no new reward',()=>{
  let save=fresh();
  for(const id of ['denise-stackhouse','ray-stackhouse','tariq-vaughn','maya-osei','dante-story'])
    assert.equal(chesterCrewEligible(save,id),false,id);
  save=skipMovingDay(save,21).save;
  for(const id of ['denise-stackhouse','ray-stackhouse'])assert.equal(chesterCrewEligible(save,id),true,id);
  const id='maya-osei', ctx={free:true,scene:'scene-neighborhood',gap:1,onFoot:true};
  save=logCall(save,id,22).save;
  assert.equal(Object.hasOwn(crewHangoutView(save).options,'chester'),false);
  assert.equal(applyCrewHangout(save,'plan',{kind:'chester',contactId:id},ctx).ok,false);
  save=finish(finish(save,'m1-01-deadline-gate-9'),'m1-02-the-room');
  assert.equal(chesterCrewEligible(save,'tariq-vaughn'),true);
  assert.equal(Object.hasOwn(crewHangoutView(save).options,'chester'),true);
  save=applyCrewHangout(save,'plan',{kind:'chester',contactId:id},ctx).save;
  const payload={id:readCrewHangout(save).id};
  assert.equal(applyCrewHangout(save,'meet',payload,ctx).ok,false);
  assert.equal(applyCrewHangout(save,'meet',payload,{...ctx,arrived:true,onFoot:false}).ok,false);
  save=applyCrewHangout(save,'meet',payload,{...ctx,arrived:true}).save;
  assert.equal(applyCrewHangout(save,'chesterDone',payload,{...ctx,seatId:'other',diningSeat:true}).ok,false);
  const done=applyCrewHangout(save,'chesterDone',payload,{...ctx,seatId:CHESTER_HANGOUT_SEAT,diningSeat:true});
  assert.equal(done.ok,true);
  assert.equal(done.save.profile.cash,save.profile.cash);
  assert.deepEqual(done.save.progress,save.progress);
  assert.equal(applyCrewHangout(done.save,'chesterDone',payload,ctx).ok,false);
});

test('actual Chester session brings Maya to Market Patio and requires the native chair before ACT completes',async()=>{
  const h=harness(finish(skipMovingDay(fresh(),21).save,'m1-02-the-room'));
  const {session,act,step,prompts}=h;
  try{
    session.start('free-roam');
    session.phoneAction('call',{contactId:'maya-osei'});
    session.phoneAction('planCrewHangout',{kind:'chester',contactId:'maya-osei'});
    assert.equal(readCrewHangout(h.read())?.stage,'planned');
    session.enterScene('scene-neighborhood',{spawn:{x:26.5,z:22.10,heading:0}});
    await h.ready();
    step(70);
    assert.match(prompts.at(-1),/meet Maya at.*patio/i);
    act();
    assert.equal(readCrewHangout(h.read())?.stage,'met');
    session.debugTeleport(23.49,22.10,Math.PI);
    step(80);
    assert.match(prompts.at(-1),/sit.*patio/i);
    act();step(24);
    assert.equal(session.debugSeating().player?.phase,'seated');
    assert.match(prompts.at(-1),/catch up with Maya/i);
    const cash=h.read().profile.cash;
    act();
    assert.equal(readCrewHangout(h.read()),null);
    assert.equal(h.read().world.lastCrewHangout.kind,'chester');
    assert.equal(h.read().world.lastCrewHangout.contactId,'maya-osei');
    assert.equal(h.read().profile.cash,cash);
  }finally{h.close();}
});

test('Dante requires a prior neutral meetup and the Chester arrival remains a silent marker',async()=>{
  const contactId='dante-story', ctx={free:true,scene:'scene-venue-meridian-diner',onFoot:true,gap:1,diningSeat:true};
  let save=skipMovingDay(fresh(),21).save;
  assert.equal(chesterCrewEligible(save,contactId),false);
  save=logCall(save,contactId,22).save;
  save=applyCrewHangout(save,'plan',{kind:'diner',contactId},ctx).save;
  const id=readCrewHangout(save).id;
  save=applyCrewHangout(save,'meet',{id},ctx).save;
  save=applyCrewHangout(save,'dinerDone',{id},ctx).save;
  assert.equal(chesterCrewEligible(save,contactId),true);
  const h=harness(save);
  const {session,hud,engine,prompts,step,act}=h;
  const subtitles=[];
  hud.showSubtitle=(...line)=>subtitles.push(line);
  try{
    session.start('free-roam');
    session.phoneAction('call',{contactId});
    session.phoneAction('planCrewHangout',{kind:'chester',contactId});
    session.enterScene('scene-neighborhood',{spawn:{x:26.5,z:22.10,heading:0}});
    await h.ready();step(70);
    const marker=engine.scene.getObjectByName('dante-meetup-marker');
    assert.equal(marker?.children.length,1,'one marker, no invented visual actor');
    assert.match(prompts.at(-1),/meet Dante at.*patio/i);
    act();
    assert.equal(readCrewHangout(h.read())?.stage,'met');
    assert.equal(subtitles.some(line=>line[0]==='Dante'),false);
  }finally{h.close();}
});

test('the real courthouse marker opens the native duel, and a timed card enters the first player verse',async()=>{
  const h=harness(skipMovingDay(fresh(),21).save);
  const {dom,session,act,prompts,engine}=h;
  const proto=Object.getPrototypeOf(dom.document.body);
  let now=1000,id=0;
  const scheduled=new Map();
  const saved=Object.fromEntries(['requestAnimationFrame','cancelAnimationFrame'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const performanceNow=Object.getOwnPropertyDescriptor(performance,'now');
  const elementMethods=Object.fromEntries(['contains','replaceChildren'].map(k=>[k,Object.getOwnPropertyDescriptor(proto,k)]));
  const restore=(scope,descriptors)=>Object.entries(descriptors).forEach(([key,descriptor])=>{
    if(descriptor)Object.defineProperty(scope,key,descriptor);else delete scope[key];
  });
  function frame(at){
    now=at;
    const next=[...scheduled.values()];
    scheduled.clear();
    for(const f of next)f(now);
  }
  try{
    proto.contains=function contains(node){
      for(let next=node;next;next=next.parentNode)if(next===this)return true;
      return false;
    };
    proto.replaceChildren=function replaceChildren(...children){
      for(const child of [...this.childNodes])this.removeChild(child);
      this.textContent='';
      this.append(...children);
    };
    Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
    globalThis.requestAnimationFrame=callback=>{scheduled.set(++id,callback);return id;};
    globalThis.cancelAnimationFrame=handle=>scheduled.delete(handle);
    session.start('free-roam');
    const {x,z}=CHESTER_COURTHOUSE_CYPHER;
    session.enterScene('scene-neighborhood',{spawn:{x,z,heading:0}});
    await h.ready();
    assert.ok(engine.scene.getObjectByName('act2-cypher-chester-courthouse'));
    assert.match(prompts.at(-1),/flash cypher/i);
    act();
    const panel=dom.document.body.querySelector('.act2-cypher-duel');
    assert.equal(panel?.getAttribute('aria-label'),'Courthouse Flash Cypher 1v1');
    const button=text=>panel.querySelectorAll('button').find(item=>item.textContent===text);
    button('Lock REP and start').click();
    frame(41_000);frame(42_100);
    const card=panel.querySelector('.cypher-cards')?.querySelector('button');
    assert.ok(card, panel.textContent);
    card.click();
    assert.match(panel.querySelector('.cypher-player').textContent,/Jordan:/);
  }finally{
    h.close();
    restore(proto,elementMethods);
    restore(performance,{now:performanceNow});
    restore(globalThis,saved);
  }
});
