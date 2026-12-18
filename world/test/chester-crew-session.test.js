import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { applyMissionResult, createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { applyCrewHangout, crewHangoutView, readCrewHangout } from '../src/world/crew-hangouts.js';
import { CHESTER_COURTHOUSE_CYPHER, CHESTER_HANGOUT_SEAT, chesterCrewEligible } from '../src/world/chester-crew.js';
import { applyProceduralStory,proceduralStoryBoard,settleProceduralStory } from '../src/world/procedural-stories.js';
import { CYPHER_BAR_CARDS,CYPHER_BAR_MS,CYPHER_BEAT_OFFSET_MS,settleCypherBattle } from '../src/act2-cypher-battle-state.js';
import { PAD } from '../src/world/game/controller.js';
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
    onCityCall(action,payload,context){
      const result=applyProceduralStory(save,action,payload,context);
      if(result.ok)save=result.save;
      return result;
    },
    onCypherDuelFinish(battle,context){
      const result=settleCypherBattle(save,battle);
      if(!result.ok)return result;
      const bonus=settleProceduralStory(result.save,{family:'cypher',site:context.site,success:result.verdict==='win',
        key:'cypher:'+result.receipt.id},context);
      save=bonus.save;
      return {...result,save};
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

test('the real Chester Counter booth supports a qualified Maya visit without ordering or moving Meridian Diner',async()=>{
  const h=harness(finish(skipMovingDay(fresh(),21).save,'m1-02-the-room'));
  const {session,act,step,prompts}=h;
  try{
    session.start('free-roam');
    session.phoneAction('call',{contactId:'maya-osei'});
    assert.equal(session.phoneAction('planCrewHangout',{kind:'chester-counter',contactId:'maya-osei'}),true);
    session.enterScene('scene-neighborhood',{spawn:{x:-6.64,z:20.65,heading:0}});
    await h.ready();step(70);
    assert.match(prompts.at(-1),/meet Maya at the Chester Counter booth/i);
    act();
    assert.equal(readCrewHangout(h.read())?.stage,'met');
    session.debugTeleport(-10.31,20.65,Math.PI);step(80);
    assert.match(prompts.at(-1),/sit.*outdoor booth/i);
    act();step(24);
    assert.equal(session.debugSeating().player?.phase,'seated');
    assert.match(prompts.at(-1),/catch up with Maya/i);
    const cash=h.read().profile.cash;
    act();
    assert.equal(readCrewHangout(h.read()),null);
    assert.equal(h.read().world.lastCrewHangout?.kind,'chester-counter');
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

test('fresh Xbox X opens the courthouse duel and the full native three-round win settles one City Call',async()=>{
  const mids=['m1-01-deadline-gate-9','m1-02-the-room','m1-03-play-it-for-the-city','m1-04-first-drop'];
  let save=mids.reduce(finish,skipMovingDay(fresh(),21).save);
  let day=1;
  for(;day<301;day+=3)if(proceduralStoryBoard(save,{day,scope:'chester'}).offer?.site==='chester-courthouse')break;
  save={...save,world:{...save.world,day,hour:16}};
  const job=proceduralStoryBoard(save,{day,scope:'chester'}).offer;
  const cash=save.profile.cash;
  const h=harness(save);
  const {dom,session,step,prompts,engine}=h;
  const proto=Object.getPrototypeOf(dom.document.body);
  let now=1000,id=0,pressedX=false;
  const fixtureNavigator=globalThis.navigator;
  const nativePads=Object.getOwnPropertyDescriptor(fixtureNavigator,'getGamepads');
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
    Object.defineProperty(fixtureNavigator,'getGamepads',{configurable:true,value:()=>[{
      connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({
        pressed:i===PAD.X&&pressedX,value:i===PAD.X&&pressedX?1:0,
      })),
    }]});
    session.enterScene('scene-neighborhood',{spawn:{x:x+4,z,heading:0}});
    await h.ready();
    assert.equal(session.phoneAction('cityCall',{kind:'scope',scope:'chester'}).ok,true);
    assert.equal(session.phoneAction('cityCall',{kind:'accept',id:job.id}).ok,true);
    assert.equal(session.phoneAction('cityCall',{kind:'route',id:job.id}).ok,true);
    assert.equal(session.debugPose().navigation.target,'city-call:'+job.id);
    assert.ok(engine.scene.getObjectByName('act2-cypher-chester-courthouse'));
    pressedX=true;step();
    assert.equal(dom.document.body.querySelector('.act2-cypher-duel'),null,'X away from the ring');
    session.debugTeleport(x,z,0);step(8);
    assert.match(prompts.at(-1),/X.*flash cypher/i);
    assert.equal(dom.document.body.querySelector('.act2-cypher-duel'),null,'Held X is not a fresh press');
    pressedX=false;step();
    pressedX=true;step();
    const panel=dom.document.body.querySelector('.act2-cypher-duel');
    assert.equal(panel?.getAttribute('aria-label'),'Courthouse Flash Cypher 1v1');
    step(10);
    const button=text=>panel.querySelectorAll('button').find(item=>item.textContent===text);
    button('Lock REP and start').click();
    const score=new Map(CYPHER_BAR_CARDS.map(card=>[card.id,card.delivery+card.crowd]));
    for(let round=0;round<3;round++){
      const start=now+41_000;
      frame(start);
      for(let bar=0;bar<8;bar++){
        frame(start+bar*CYPHER_BAR_MS+CYPHER_BEAT_OFFSET_MS);
        const cards=panel.querySelector('.cypher-cards')?.querySelectorAll('button')
          .filter(choice=>!choice.disabled&&choice.dataset.played!=='true')
          .sort((a,b)=>Number(b.dataset.rebuttal==='true')-Number(a.dataset.rebuttal==='true')+
            (score.get(b.dataset.cardId)-score.get(a.dataset.cardId))/300);
        assert.ok(cards?.length,panel.textContent);
        cards[0].click();
        if(bar===0)assert.match(panel.querySelector('.cypher-player').textContent,/Jordan:/);
      }
      if(round<2)button('Next round').click();
    }
    assert.match(panel.textContent,/Jordan wins/);
    assert.equal(h.read().profile.cash,cash+job.pay);
    assert.equal(proceduralStoryBoard(h.read(),{day,scope:'chester'}).active,null);
    frame(now+50_000);
    assert.equal(h.read().profile.cash,cash+job.pay);
  }finally{
    try{h.close();}
    finally{
      restore(fixtureNavigator,{getGamepads:nativePads});
      restore(proto,elementMethods);
      restore(performance,{now:performanceNow});
      restore(globalThis,saved);
    }
  }
});
