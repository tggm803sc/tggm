import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, applyMissionResult, loadSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { publishConsoleMaster } from '../src/world/releases.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { isVenueOpen, venueById, applyVenueAction } from '../src/world/venues.js';
import { blockedByCapsule,buildSurfaceIndex,groundAt } from '../src/world/game/foot-physics.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { TRU_FEST_CHECK_IN,TRU_FEST_MIC,TRU_FEST_VENUE,createTruFestSet,festOwnedReleases,readTruFestHeadliner,
  settleTruFestHeadliner,tickTruFestSet,truFestGate } from '../src/world/tru-fest-headliner.js';

const dom=installDom();
after(()=>dom.restore());
const title=['Light off Tryon','Room Door Open','First Light Home'];
function career({start='entrepreneur',n=3,campaign=true}={}){
  let save=createCareerSave({profile:{id:'fest-test',name:'Jordan',cash:6000,careerId:start},now:10}).save;
  if(campaign)for(const [missionId,flag] of [
    ['m3-04-signature','signature-own'],['m4-04-meridian-festival','festival-open'],
    ['m4-26-owner-block','owner-ade-partnership'],['m4-28-last-twenty',null],['m4-33-pier-twelve','catalog-masters'],
  ]) save=applyMissionResult(save,{missionId,rewards:{flags:flag?[flag]:[]},at:11}).save;
  for(let i=0;i<n;i++){
    const made=publishConsoleMaster(save,{title:title[i],channel:'independent',signature:'unique'+i,day:i+1,at:20+i});
    assert.ok(made.ok,made.reason);
    save=made.save;
  }
  return save;
}
function play(save,{miss=0}={}){
  let state=createTruFestSet(save,{hour:19}).set;
  state=tickTruFestSet(state,{atMic:true,interact:true});
  for(let i=0;i<180&&state.phase==='playing';i++){
    const next=state.elapsed+.1;
    const now=state.songs.some(song=>!song.hit&&!(miss&(1<<song.index))&&Math.abs(next-song.cue)<=.05);
    state=tickTruFestSet(state,{delta:.1,atMic:true,interact:now});
  }
  return state;
}

test('the headliner gate requires actual Signature, festival and Act IV ending receipts; no career class is substituted',()=>{
  assert.equal(truFestGate(career({campaign:false})).status,'ownership');
  const c=career();
  assert.equal(truFestGate(c).status,'ready');
  assert.equal(c.profile.careerId,'entrepreneur');
  for (const id of ['m4-04-meridian-festival','m4-26-owner-block','m4-28-last-twenty','m4-33-pier-twelve']){
    const short=structuredClone(c);
    short.progress.missionsCompleted=short.progress.missionsCompleted.filter(row=>row!==id);
    assert.equal(truFestGate(short).status,'campaign');
  }
  for(const flag of ['signature-sell','signature-share','catalog-crown']){
    const changed=structuredClone(c);
    changed.world.story.flags[flag]=true;
    assert.equal(truFestGate(changed).status,'ownership');
  }
  assert.equal(truFestGate(career({n:2})).status,'masters');
  assert.equal(truFestGate(c,{hour:10,requireOpen:true}).status,'closed');
  assert.ok(isVenueOpen(venueById(TRU_FEST_VENUE),22));
});
test('release agreements must explicitly leave the catalogue recordings with the player',()=>{
  const c=career();
  assert.deepEqual(festOwnedReleases(c).map(row=>row.title),[...title].reverse());
  for(const mutate of [
    row=>row.master='northside',
    row=>delete row.master,
    row=>row.status='unreleased',
    row=>row.release.ownership='northside',
    row=>delete row.release.ownership,
    row=>row.release.channel='northside',
  ]){
    const changed=structuredClone(c);
    mutate(changed.world.music.tracks[0]);
    assert.equal(truFestGate(changed).status,'masters');
  }
});
test('no performance is credited at check-in, with a missed drop, or after abandoning the actual microphone',()=>{
  const c=career();
  const checked=createTruFestSet(c,{hour:18}).set;
  assert.equal(tickTruFestSet(checked,{interact:true,atMic:false}).phase,'checked-in');
  assert.equal(tickTruFestSet(tickTruFestSet(checked,{interact:true,atMic:true}),{atMic:false}).phase,'abandoned');
  assert.equal(settleTruFestHeadliner(c,checked).ok,false);
  assert.equal(settleTruFestHeadliner(c,play(c,{miss:1})).ok,false);
  assert.equal(readTruFestHeadliner(c),null);
});
test('three valid live drops write the distinct headliner receipt once, survive Continue, and do not replace the Meridian side set',()=>{
  const c=career(),perf=play(c);
  const settled=settleTruFestHeadliner(c,perf,{day:7,at:90});
  assert.ok(settled.ok,settled.reason);
  assert.deepEqual(settled.save.world.venues,c.world.venues);
  assert.deepEqual(settled.save.world.music,c.world.music);
  assert.deepEqual(settled.save.progress,c.progress);
  assert.equal(settled.save.profile.cash,c.profile.cash);
  assert.equal(truFestGate(settled.save).status,'complete');
  assert.equal(settleTruFestHeadliner(settled.save,perf).save,settled.save);
  assert.ok(applyVenueAction(TRU_FEST_VENUE,{},'perform',{day:7,hour:18}));
  const fake=new Map();
  const store={getItem:key=>fake.get(key)??null,setItem:(key,v)=>fake.set(key,v)};
  assert.ok(writeSave(settled.save,store).ok);
  assert.ok(fake.has(SAVE_KEY));
  const continued=loadSave(settled.save.slot,store).save;
  assert.deepEqual(readTruFestHeadliner(continued),settled.receipt);
  const forged=structuredClone(perf);forged.songs[0].hit.at=15.2;
  assert.equal(settleTruFestHeadliner(c,forged).ok,false);
});
test('live stage entrance and both marks remain grounded and center lane stays clear',()=>{
  const place=buildInterior(venueById(TRU_FEST_VENUE),{settings:{id:'mobile-low',mobile:true},detail:false});
  assert.ok(place.truFest);
  const root=place.root.getObjectByName('tru-fest-live-stage');
  assert.equal(root.visible,false,'legacy stage display is unchanged by default');
  assert.ok(!blockedByCapsule(place.colliders,TRU_FEST_CHECK_IN.x,TRU_FEST_CHECK_IN.z,0));
  assert.ok(!blockedByCapsule(place.colliders,TRU_FEST_MIC.x,TRU_FEST_MIC.z,0));
  assert.equal(groundAt(buildSurfaceIndex(place.grounds),TRU_FEST_MIC.x,TRU_FEST_MIC.z,{feetY:0})?.surface.tag,
    'meridian-festival-floor');
  place.truFest.update({available:true,set:{phase:'playing',songs:[{hit:true},{},{},]}});
  assert.equal(root.visible,true);
  assert.equal(root.children.filter(c=>c.isInstancedMesh&&c.visible).length,2);
});
test('the actual World session enters Meridian, checks in, responds to visible cues, and persists a real headliner finish',async()=>{
  const initial=career();
  let stored=null,positionOverride=null;
  const h=createHeadlessSession({dom,save:initial,displayProfile:'mobile-low',callbacks:{
    onTruFestHeadliner({save,positionOverride:position}){stored=save;positionOverride=position;return {ok:true,save};},
  }});
  const {session,hud,prompts}=h;
  const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
  function walk(x,z){
    hud.touchState.active=true;
    for(let i=0;i<420;i++){
      const p=session.debugPose().player;
      const dx=x-p.x,dz=z-p.z,len=Math.hypot(dx,dz),heading=p.yaw+p.orbitYaw;
      if(len<.20)break;
      hud.touchState.x=(-dx*Math.cos(heading)+dz*Math.sin(heading))/len*.57;
      hud.touchState.y=-(dx*Math.sin(heading)+dz*Math.cos(heading))/len*.57;
      step();
    }
    hud.touchState.x=hud.touchState.y=0;hud.touchState.active=false;
    step(3);
    const p=session.debugPose().player;
    assert.ok(Math.hypot(p.x-x,p.z-z)<.35,'walk reaches '+x+', '+z+' via real capsule');
  }
  try {
    session.start('free-roam');
    session.enterScene('scene-district');
    session.skipCinematic();
    for(let i=0;i<120&&session.playerIdentity.status==='loading';i++)await new Promise(resolve=>setImmediate(resolve));
    session.debugSetHour(19);
    session.debugTeleport(-48,160.8,Math.PI);
    step(5);
    assert.match(prompts.at(-1),/enter Meridian Festival/i);
    act();step(4);
    assert.equal(session.debugScene().sceneId,'scene-venue-meridian-festival');
    walk(0,4.45);walk(TRU_FEST_CHECK_IN.x,TRU_FEST_CHECK_IN.z);
    step(3);assert.match(prompts.at(-1),/check in for Tru Go Getta Fest/i);
    act();assert.equal(session.debugTruFest().phase,'checked-in');
    assert.equal(stored,null);
    walk(0,4.35);walk(0,.55);walk(TRU_FEST_MIC.x,TRU_FEST_MIC.z);
    step(3);assert.match(prompts.at(-1),/start the three-song set/i);
    act();
    for(let i=0;i<1200&&session.debugTruFest().phase==='playing';i++){
      const now=session.debugTruFest();
      if(now.cue!==null&&!now.hit[now.cue]&&/hit the drop/i.test(prompts.at(-1)??''))act();
      else step();
    }
    assert.equal(session.debugTruFest().phase,'played');
    assert.deepEqual(session.debugTruFest().hit,[true,true,true]);
    assert.equal(stored,null);
    assert.match(prompts.at(-1),/finish the headline set/i);
    act();
    assert.equal(readTruFestHeadliner(stored)?.cues,3);
    assert.equal(positionOverride?.sceneId,'scene-district');
    assert.ok(Math.hypot(positionOverride.player.x+48,positionOverride.player.z-160.8)<.6);
    assert.equal(stored.profile.cash,initial.profile.cash);
    assert.deepEqual(stored.world.venues,initial.world.venues);
  }finally{session.destroy();}
});
