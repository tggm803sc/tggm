import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTHORED_CHARACTERS, CAST_CLIPS } from '../src/world/game/character-catalog.js';
import {
  CAROLINAS_AUTHORED_CAST as cast, castAtVenue, castEncounterView, getAuthoredCastNpc,
  normalizeCastProgress, stepCastEncounter,
} from '../src/world/game/carolinas-authored-cast.js';

const issueNames={
  collaborator:['Trey V','G-Boy','Bowser','Pachino','Lord-G','Keon','Juice','Yon Cali','Live Sosa','Meechie Bow Boa','Nyce the Rapper','Uncle Ray'],
  townsperson:['Ms. Evelyn','Deacon Marcus','Coach Darnell','Tasha Barber','Big Earl','Conductor Sam','Driver Denise','Nurse Carmen','Officer Daniels','Static','DJ Blaze','Aria Vance'],
};
const context=npc=>({sceneId:npc.sceneId,venueId:npc.encounter.venueId});
const fire=(npc,state,type,extra)=>stepCastEncounter(state,{type,id:npc.encounter.id,...extra},context(npc));

test('issue #1086 maps exactly the 24 requested names into distinct fictional NPC assets and nearby encounter contracts',()=>{
  assert.equal(cast.length,24);
  for(const group in issueNames)assert.deepEqual(cast.filter(n=>n.group===group).map(n=>n.name),issueNames[group]);
  const unique=read=>assert.equal(new Set(cast.map(read)).size,24);
  for(const field of [
    n=>n.id,n=>n.encounter.id,n=>n.encounter.reward.id,n=>n.dialogue.greeting,n=>n.dialogue.memory,
    n=>n.appearance.outerwear,n=>n.appearance.hairstyle,n=>[n.sceneId,n.anchorId].join('/'),
  ])unique(field);
  assert.deepEqual([...new Set(cast.map(n=>n.district))].sort(),['charlotte','chester','rock-hill']);
  for(const npc of cast){
    assert.ok(AUTHORED_CHARACTERS[npc.appearance.bodyPreset]);
    assert.equal(npc.appearance.reference,'original-fictional');
    assert.equal(npc.idle.clip,CAST_CLIPS[npc.idle.role]);
    assert.match(npc.appearance.accent,/^#[0-9a-f]{6}$/);
    assert.equal(npc.dialogue.choices[0].action.targetId,npc.encounter.id);
    assert.equal(getAuthoredCastNpc(npc.id),npc);
    assert.ok(Object.isFrozen(npc.encounter.reward));
  }
  assert.equal(getAuthoredCastNpc('denise-stackhouse'),null,'Mom remains a separate existing NPC');
  assert.equal(getAuthoredCastNpc('ray-stackhouse'),null,'the existing Dad is not Uncle Ray');
  assert.notEqual(getAuthoredCastNpc('driver-denise').sceneId,getAuthoredCastNpc('uncle-ray').sceneId);
});

test('mount reads require real checked anchors from one loaded venue; no global 24-rig mount',()=>{
  const npc=getAuthoredCastNpc('trey-v'), pos={x:2,y:.12,z:-3,heading:1.2,walkable:true};
  const query=context(npc);
  assert.deepEqual(castAtVenue(query),[]);
  assert.deepEqual(castAtVenue({...query,resolveAnchor:()=>({...pos,walkable:false})}),[]);
  assert.deepEqual(castAtVenue({...query,resolveAnchor:()=>({...pos,x:NaN})}),[]);
  assert.deepEqual(castAtVenue({...query,resolveAnchor:()=>({...pos,heading:null})}),[]);
  assert.deepEqual(castAtVenue({...query,venueId:'the-vault',resolveAnchor:()=>pos}),[]);
  assert.equal(castAtVenue({...query,resolveAnchor:()=>pos,limit:100}).length,4);
  // Test the budget independently of roster moves, such as Bowser's real venue.
  const current=castAtVenue({...query,resolveAnchor:()=>pos}).map(row=>row.npc);
  const fifth={...npc,id:'fixture-far-actor',anchorId:'fixture-far-anchor'};
  const registry=[...current,fifth];
  const spaced=anchor=>({...pos,x:anchor===fifth.anchorId?40:0});
  assert.ok(!castAtVenue({...query,registry,resolveAnchor:spaced,focus:{x:0,z:0}}).some(i=>i.npc===fifth));
  assert.equal(castAtVenue({...query,registry,resolveAnchor:spaced,focus:{x:40,z:-3}})[0].npc,fifth);
  assert.deepEqual(castAtVenue({...query,resolveAnchor:anchor=>anchor===npc.anchorId?pos:null}),
    [{npc,position:{x:2,y:.12,z:-3,heading:1.2}}]);
});

test('all 24 journeys require authored checkpoints in order, survive the save round trip, and grant once',()=>{
  let state={};
  for(const npc of cast){
    const {id,checkpoints,reward}=npc.encounter;
    assert.notEqual(castEncounterView(npc.id,state).greeting,npc.dialogue.memory);
    assert.equal(stepCastEncounter(state,{id,type:'offer'},{...context(npc),venueId:'other'}).ok,false);
    assert.equal(fire(npc,state,'redeem').ok,false);
    const offered=fire(npc,state,'offer');
    assert.equal(offered.ok,true);
    assert.equal(offered.checkpoint,checkpoints[0]);
    assert.equal(fire(npc,offered.state,'checkpoint',{checkpoint:checkpoints[1]}).ok,false);
    state=normalizeCastProgress(JSON.parse(JSON.stringify(offered.state)));
    for(const checkpoint of checkpoints){
      assert.equal(castEncounterView(npc.id,state).checkpoint,checkpoint);
      const result=fire(npc,state,'checkpoint',{checkpoint});
      assert.equal(result.ok,true);
      state=result.state;
    }
    assert.equal(castEncounterView(npc.id,state).greeting,npc.dialogue.memory);
    assert.equal(castEncounterView(npc.id,state).rewardAvailable,true);
    const redemption=fire(npc,state,'redeem');
    assert.equal(redemption.ok,true);
    assert.deepEqual(redemption.reward,reward);
    state=redemption.state;
    assert.equal(fire(npc,state,'redeem').ok,false);
    assert.equal(fire(npc,state,'offer').ok,false);
  }
  assert.equal(Object.keys(state.completed).length,24);
  assert.equal(Object.keys(state.redeemed).length,24);
});

test('one active encounter, clean cancel, and bad save values cannot unlock the reward',()=>{
  const a=getAuthoredCastNpc('trey-v'), b=getAuthoredCastNpc('tasha-barber'), id=a.encounter.id;
  assert.deepEqual(normalizeCastProgress({completed:{[id]:'true',unknown:true},redeemed:{[id]:true},active:{id,step:999}}),
    {active:null,completed:{},redeemed:{}});
  const offer=fire(a,{},'offer');
  assert.equal(fire(b,offer.state,'offer').ok,false);
  assert.equal(fire(b,offer.state,'cancel').ok,false);
  assert.equal(fire(a,offer.state,'redeem').ok,false);
  assert.equal(fire(a,offer.state,'cancel').state.active,null);
});
