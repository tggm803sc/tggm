import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveCityDirector,LIVE_CITY_COOLDOWN,LIVE_CITY_EVENTS,liveCityEventLayout,settleLiveCityEvent} from '../src/world/live-city-events.js';

const sceneId='scene-neighborhood', profileId='test-career';
const seed = { profile:{id:profileId,cash:150,reputation:4,xp:0},world:{career:{gigs:1},mainStory:{unchanged:true}},progress:{} };
const earnedFirst=id=>LIVE_CITY_EVENTS.slice(0,LIVE_CITY_EVENTS.findIndex(event=>event.id===id)).map(event=>event.id);
function fixture(id='park-cypher') {
  const layout=liveCityEventLayout(sceneId,id);
  let ctx={eligible:true,profileId,sceneId,position:layout.start,grounded:true,inFrame:true,canPlace:()=>true,earned:earnedFirst(id)};
  const outcomes=[],notices=[],cues=[],jumps=[];
  const director=createLiveCityDirector({
    onJump:()=>{jumps.push(true);return true;},
    onSettle:proof=>{outcomes.push(proof);return settleLiveCityEvent(seed,proof,10);},
    onNotice:notice=>notices.push(notice),onCue:(...args)=>cues.push(args),
  });
  const update=change=>{ctx={...ctx,...change};};
  const step=(seconds,change)=>{if(change)update(change);
    let remaining=seconds;
    while(remaining>1e-8){const dt=Math.min(.25,remaining);director.tick(dt,ctx);remaining-=dt;}
    return director.view(ctx);
  };
  const act=(action,change)=>{if(change)update(change);return director.act(action,ctx);};
  const open=()=>{assert.equal(step(LIVE_CITY_COOLDOWN)?.id,id);return director.view();};
  return {layout,director,outcomes,notices,cues,jumps,step,act,open};
}

test('offer waits for 60 eligible ground seconds, no overlap, refuses invalid locations and expires without penalty',()=>{
  const stage=fixture();
  assert.equal(stage.step(80,{eligible:false}),null);
  assert.equal(stage.step(75,{eligible:true,grounded:false}),null);
  assert.equal(stage.step(75,{grounded:true,position:{x:200,z:40}}),null);
  assert.equal(stage.step(59.75,{position:stage.layout.start,canPlace:()=>false}),null);
  assert.equal(stage.step(.25),null);
  assert.equal(stage.step(.25,{canPlace:()=>true}).phase,'offer');
  assert.deepEqual(stage.cues,[['offer',undefined]]);
  assert.equal(stage.act('accept',{position:{x:200,z:40}}),false);
  assert.equal(stage.act('accept',{position:stage.layout.start,grounded:false}),false);
  assert.equal(stage.step(27.5,{grounded:true}).phase,'offer');
  assert.equal(stage.step(12,{eligible:false}),null,'no UI or ticking under a modal');
  assert.equal(stage.step(.5,{eligible:true}),null);
  assert.equal(stage.outcomes.length,0);
  assert.match(stage.notices.at(-1).text,/No payment/);
});

test('decline clears the beacon and rotates a full cooldown without touching career',()=>{
  const stage=fixture();
  stage.open();
  assert.equal(stage.act('decline'),true);
  assert.equal(stage.director.view(),null);
  assert.equal(stage.step(59.75),null);
  assert.equal(stage.step(.25).id,'rival-relay');
  assert.equal(stage.outcomes.length,0);
});

test('physical beat input earns exactly once; early/spam/late or missed cues cannot manufacture a success',()=>{
  const stage=fixture();
  stage.open();
  assert.equal(stage.act('accept'),true);
  assert.equal(stage.act('interact'),false,'not on a beat');
  stage.step(1.11);
  assert.equal(stage.act('interact'),true);
  assert.equal(stage.act('interact'),false,'same beat only counts once');
  stage.step(.8);
  assert.equal(stage.act('interact'),true);
  stage.step(.8);
  assert.equal(stage.act('interact'),true);
  assert.equal(stage.step(1.47),null);
  assert.equal(stage.outcomes.length,1);
  assert.equal(stage.outcomes[0].count,3);
  const settled=settleLiveCityEvent(seed,stage.outcomes[0],11);
  assert.equal(settled.save.profile.cash,168);
  assert.equal(settled.save.profile.reputation,6);
  assert.deepEqual(settled.save.world.mainStory,seed.world.mainStory);
  assert.deepEqual(settled.save.world.career,seed.world.career);
  const reload=JSON.parse(JSON.stringify(settled.save));
  assert.equal(settleLiveCityEvent(reload,stage.outcomes[0],12).already,true);
  assert.equal(settleLiveCityEvent(reload,stage.outcomes[0],12).save,reload);
  const missed=fixture();missed.open();missed.act('accept');missed.step(5);
  assert.equal(missed.outcomes.length,0);
  assert.equal(settleLiveCityEvent(seed,{...stage.outcomes[0],count:2},11).ok,false);
});

test('rival relay uses only ordered live foot crossings and stops on region change or time-out',()=>{
  const stage=fixture('rival-relay');
  stage.open();stage.act('accept');
  const [first,second,last]=stage.layout.points;
  assert.equal(stage.step(1,{position:last,walked:true}).progress,0);
  assert.equal(stage.step(1,{position:first,walked:false}).progress,0);
  assert.equal(stage.step(1,{position:first,walked:true}).progress,1);
  assert.equal(stage.step(1,{position:last,walked:true}).progress,1);
  assert.equal(stage.step(1,{position:second,walked:true}).progress,2);
  assert.equal(stage.step(1,{position:last,walked:true}),null);
  assert.equal(stage.outcomes[0].count,3);
  const left=fixture('rival-relay');left.open();left.act('accept');
  assert.equal(left.step(1,{sceneId:'scene-corridor'}),null);
  assert.equal(left.outcomes.length,0);
  const late=fixture('rival-relay');late.open();late.act('accept');late.step(20);
  assert.equal(late.outcomes.length,0);
});

test('camera requires real jump, in-frame airtime and landing on the ring',()=>{
  const stage=fixture('camera-pop');
  stage.open();stage.act('accept');
  assert.equal(stage.step(1).progress,0,'stillness is not a stunt');
  stage.step(.25,{grounded:false,jumping:false});
  stage.step(.25,{grounded:true,jumping:false});
  assert.equal(stage.outcomes.length,0,'falling is not a jump');
  stage.step(.15,{grounded:false,jumping:true});
  stage.step(.2,{grounded:false,jumping:false,inFrame:false});
  stage.step(.1,{grounded:true,inFrame:true});
  assert.equal(stage.outcomes.length,0,'an off-camera take does not count');
  assert.equal(stage.act('interact',{inFrame:false}),false);
  assert.equal(stage.act('interact',{inFrame:true}),true);
  assert.equal(stage.jumps.length,1);
  stage.step(.15,{grounded:false,jumping:true});
  stage.step(.2,{grounded:false,jumping:false,inFrame:true});
  stage.step(.1,{grounded:true,inFrame:true});
  assert.equal(stage.outcomes.length,1);
  assert.equal(stage.outcomes[0].count,1);
});

test('VIP kit pickup and handoff require distinct physical interactions, no vehicle or missing profile credit',()=>{
  const stage=fixture('vip-kit');
  stage.open();stage.act('accept');
  const [pickup,handoff]=stage.layout.points;
  assert.equal(stage.act('interact',{position:handoff}),false);
  assert.equal(stage.act('interact',{position:pickup,eligible:false}),false);
  assert.equal(stage.step(1,{position:pickup,eligible:true}).progress,0,'walking near a kit does not pick it up');
  assert.equal(stage.act('interact'),true);
  assert.equal(stage.step(1,{position:handoff}).progress,1);
  assert.equal(stage.act('interact'),true);
  assert.equal(stage.outcomes[0].count,2);
  assert.equal(settleLiveCityEvent(seed,{...stage.outcomes[0],profileId:'another'},22).ok,false);
  assert.equal(settleLiveCityEvent(seed,{...stage.outcomes[0],sceneId:'scene-corridor'},22).ok,false);
  assert.equal(settleLiveCityEvent(seed,{...stage.outcomes[0],seconds:Infinity},22).ok,false);
});

test('drivers may see a nearby pop-up but cannot accept or complete it from the car',()=>{
  const stage=fixture();
  const driving={onFoot:false,driving:true,grounded:false};
  const offer=stage.step(60,driving);
  assert.equal(offer.phase,'offer');
  assert.equal(offer.local,false,'no controller B capture in the vehicle');
  assert.equal(offer.ready,false);
  assert.equal(stage.act('accept'),false);
  assert.equal(stage.act('decline'),false);
  assert.equal(stage.act('accept',{onFoot:true,driving:false,grounded:true}),true);
  assert.equal(stage.step(.25,driving),null,'entering a vehicle ends the on-foot challenge');
  assert.equal(stage.outcomes.length,0);
});
