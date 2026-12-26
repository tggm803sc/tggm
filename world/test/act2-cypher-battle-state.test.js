import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, readSaveSlots, writeSave } from '../src/world/save.js';
import {
  CYPHER_BAR_CARDS,CYPHER_BAR_MS,CYPHER_BEAT_OFFSET_MS,CYPHER_TURN_MS,CYPHER_RECONNECT_MS,
  CYPHER_SCORE_WEIGHTS,createCypherBattle,cypherBattleView,cypherWeightedScore,
  advanceCypherBattle,submitCypherBar,startNextCypherRound,settleCypherBattle,readCypherBattleCareer,
  disconnectCypherBattle,reconnectCypherBattle,cypherElo,
} from '../src/act2-cypher-battle-state.js';

function start(o={}){
  return createCypherBattle({id:'plaza-1123',now:100,availableRep:25,stake:5,profileId:'jordan',...o});
}
function playerTurn(state){
  return advanceCypherBattle(state,state.turnStartedAt+CYPHER_TURN_MS);
}
function beat(state,i,offset=0){
  return state.turnStartedAt+i*CYPHER_BAR_MS+CYPHER_BEAT_OFFSET_MS+offset;
}
const normal=CYPHER_BAR_CARDS.filter(x=>!x.rebuttal).map(x=>x.id);
const wallet={profile:{id:'jordan',reputation:25,cash:1020,xp:55},
  progress:{level:3,xp:103,missionsCompleted:['family']},world:{entry:{stage:'chester'},act2Radio:{hype:7}}};
const last=s=>cypherBattleView(s,s.lastNow);

function playAll(seed){
  let s=seed;
  for(let round=0;round<3;round++){
    s=playerTurn(s);
    for(let i=0;i<8;i++)s=submitCypherBar(s,normal[round*8+i],beat(s,i));
    if(round<2)s=startNextCypherRound(s,s.lastNow);
  }
  return s;
}

test('Section 9 validates the precise weights and locks an affordable REP-only stake',()=>{
  assert.equal(Object.values(CYPHER_SCORE_WEIGHTS).reduce((x,y)=>x+y,0),1);
  assert.equal(cypherWeightedScore({pocket:100,delivery:0,crowd:0}),40);
  assert.equal(cypherWeightedScore({pocket:0,delivery:100,crowd:100}),60);
  assert.equal(start({stake:6}),null);
  assert.equal(start({stake:20,availableRep:10}),null);
  assert.equal(Object.isFrozen(start()),true);
  const seed=start();
  assert.equal(startNextCypherRound(seed,200),seed);
  assert.equal(advanceCypherBattle(seed,200).stake,5);
});

test('the authored AI plays eight deterministic bars on the same scoring weights and never rubber-bands to player rating',()=>{
  const s=start();
  assert.equal(advanceCypherBattle(s,100),s);
  const one=advanceCypherBattle(s,1200);
  assert.equal(one.opponentBars.length,1);
  assert.equal(last(one).opponentTopic,'roots');
  const full=playerTurn(one),hard=playerTurn(start({rating:1400,stake:20}));
  assert.equal(full.stage,'player');
  assert.equal(full.opponentBars.length,8);
  assert.deepEqual(last(hard).opponentMeters,last(full).opponentMeters);
  assert.equal(last(full).turnMsLeft,45000);
  assert.equal(last(full).nextBeatInMs,1100);
  assert.equal(last(full).playerMeters.score,0);
  assert.ok(last(full).opponentMeters.score>70);
});

test('a beat is timed and first-four-bar rebuttals have a real bonus; selecting it at bar five does not earn it',()=>{
  const p=playerTurn(start());
  const hit=submitCypherBar(p,'answer-roots',beat(p,0));
  assert.equal(last(hit).lastEvent.kind,'rebuttal');
  assert.deepEqual(hit.playerBars.map(({pocket,rebuttal,repeated,index})=>({pocket,rebuttal,repeated,index})),
    [{pocket:100,rebuttal:true,repeated:false,index:0}]);
  assert.equal(submitCypherBar(hit,'map-fold',beat(hit,0,100)),hit);
  const rushed=submitCypherBar(p,'answer-roots',beat(p,0,900));
  assert.equal(last(rushed).lastEvent.kind,'off-beat');
  assert.equal(rushed.playerBars[0].rebuttal,false);
  assert.ok(last(hit).playerMeters.score>last(rushed).playerMeters.score);
  const late=submitCypherBar(p,'answer-roots',beat(p,4));
  assert.equal(late.playerBars[0].index,4);
  assert.equal(late.playerBars[0].rebuttal,false);
});

test('repeat penalties apply to the very same authored bar both in a turn and across rounds',()=>{
  const p=playerTurn(start());
  const first=submitCypherBar(p,'brick-one',beat(p,0));
  const repeated=submitCypherBar(first,'brick-one',beat(first,1));
  assert.equal(last(repeated).lastEvent.kind,'repeat');
  assert.ok(repeated.playerBars[1].delivery<first.playerBars[0].delivery);
  assert.ok(repeated.playerBars[1].crowd<first.playerBars[0].crowd);
  const result=advanceCypherBattle(repeated,p.turnStartedAt+CYPHER_TURN_MS);
  assert.equal(result.stage,'round-result');
  assert.equal(result.rounds[0].player.pocket,25);
  const next=playerTurn(startNextCypherRound(result,result.lastNow));
  assert.equal(submitCypherBar(next,'brick-one',beat(next,0)).playerBars[0].repeated,true);
});

test('three full eight-bar rounds settle once, persist the outcome gate, and preserve XP, cash and legacy radio',()=>{
  const finish=playAll(start());
  assert.equal(finish.stage,'complete');
  assert.equal(finish.rounds.length,3);
  assert.equal(finish.used.length,48);
  assert.equal(last(finish).result.verdict,'win');
  const saved=settleCypherBattle(wallet,finish,{at:12345});
  assert.equal(saved.ok,true);
  assert.equal(saved.repDelta,5);
  assert.equal(saved.rating,1016);
  assert.equal(saved.save.profile.reputation,30);
  assert.equal(saved.save.profile.xp,55);
  assert.equal(saved.save.profile.cash,1020);
  assert.deepEqual(saved.save.progress,wallet.progress);
  assert.deepEqual(saved.save.world.act2Radio,wallet.world.act2Radio);
  assert.equal(readCypherBattleCareer(saved.save).wonPlaza,true);
  const reloaded=JSON.parse(JSON.stringify(saved.save));
  assert.deepEqual(readCypherBattleCareer(reloaded).last,saved.receipt);
  assert.equal(settleCypherBattle(reloaded,finish).ok,false);
  assert.equal(settleCypherBattle(wallet,{...finish}).ok,false);
  assert.equal(settleCypherBattle({...wallet,profile:{...wallet.profile,id:'other'}},finish).ok,false);
});

test('the exact 45-second deadline ends an empty turn and a lost 1v1 deducts only locked REP',()=>{
  let s=start({stake:20});
  for(let i=0;i<3;i++){
    s=playerTurn(s);
    assert.equal(last(advanceCypherBattle(s,s.turnStartedAt+44999)).stage,'player');
    s=submitCypherBar(s,'brick-one',s.turnStartedAt+45000);
    if(i<2)s=startNextCypherRound(s,s.lastNow);
  }
  assert.equal(last(s).result.verdict,'loss');
  const result=settleCypherBattle(wallet,s);
  assert.equal(result.ok,true);
  assert.equal(result.save.profile.reputation,5);
  assert.equal(result.repDelta,-20);
  assert.equal(result.receipt.repDelta,-20);
  assert.equal(result.rating,984);
  assert.equal(cypherElo(1000,1000,'draw'),1000);
  assert.equal(cypherElo(1200,1000,'win'),1208);
  assert.equal(settleCypherBattle({...wallet,profile:{...wallet.profile,reputation:10}},s).ok,false);
});

test('a dropped active turn forfeits that round only and reconnect has a finite, no-settlement timeout',()=>{
  const playing=playerTurn(start());
  const interrupted=disconnectCypherBattle(playing,beat(playing,0));
  assert.equal(last(interrupted).stage,'connecting');
  assert.equal(last(interrupted).reconnectMsLeft,CYPHER_RECONNECT_MS);
  assert.equal(interrupted.rounds.length,1);
  assert.equal(interrupted.rounds[0].forfeit,'player');
  assert.equal(settleCypherBattle(wallet,interrupted).ok,false);
  const back=reconnectCypherBattle(interrupted,interrupted.lastNow+1000);
  assert.equal(last(back).stage,'round-result');
  assert.equal(startNextCypherRound(back,back.lastNow).round,2);
  const expired=reconnectCypherBattle(interrupted,interrupted.lastNow+CYPHER_RECONNECT_MS+1);
  assert.equal(last(expired).stage,'closed');
  assert.equal(settleCypherBattle(wallet,expired).ok,false);
});

test('the normal save envelope preserves the REP/rating receipt and monotonic replay guard',()=>{
  const base=createCareerSave({profile:{id:'jordan',name:'Jordan',careerId:'producer',reputation:25,cash:80,xp:12}}).save;
  const finished=playAll(start());
  const settled=settleCypherBattle(base,finished,{at:20000});
  assert.equal(settled.ok,true);
  const items=new Map();
  const storage={getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)};
  assert.equal(writeSave(settled.save,storage).ok,true);
  const loaded=readSaveSlots(storage);
  assert.equal(loaded.ok,true);
  const [restored]=loaded.saves;
  assert.equal(restored.profile.reputation,30);
  assert.equal(restored.profile.cash,80);
  assert.equal(restored.profile.xp,12);
  assert.deepEqual(readCypherBattleCareer(restored).last,settled.receipt);
  assert.equal(settleCypherBattle(restored,finished).ok,false);
});

test('zero-stake loss stores canonical positive zero through actual save envelope and Continue',()=>{
  const seed=createCareerSave({profile:{id:'jordan',name:'Jordan',careerId:'producer',reputation:25,cash:80,xp:12}}).save;
  let s=start({stake:0});
  for(let i=0;i<3;i++){
    s=playerTurn(s);
    s=submitCypherBar(s,'brick-one',s.turnStartedAt+CYPHER_TURN_MS);
    if(i<2)s=startNextCypherRound(s,s.lastNow);
  }
  assert.equal(s.stage,'complete');assert.equal(last(s).result.verdict,'loss');
  const result=settleCypherBattle(seed,s,{at:21000});
  assert.equal(result.ok,true);assert.equal(result.receipt.stake,0);
  assert.equal(result.repDelta,0);assert.equal(result.receipt.repDelta,0);
  assert.equal(Object.is(result.repDelta,-0),false);assert.equal(result.rating,984);
  assert.equal(result.save.profile.reputation,25);assert.equal(result.save.profile.cash,80);assert.equal(result.save.profile.xp,12);
  assert.deepEqual(result.save.progress,seed.progress);
  const items=new Map(),storage={getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value)};
  assert.equal(writeSave(result.save,storage).ok,true);
  const loaded=readSaveSlots(storage);assert.equal(loaded.ok,true);
  const [restored]=loaded.saves;
  assert.deepEqual(readCypherBattleCareer(restored).last,result.receipt);
  assert.equal(restored.profile.reputation,25);assert.equal(settleCypherBattle(restored,s).ok,false);
});
