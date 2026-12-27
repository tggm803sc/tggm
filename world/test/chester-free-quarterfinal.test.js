import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave,writeSave,loadSave} from '../src/world/save.js';
import {createStreetballGame,stepStreetballGame,settleStreetballGame,readStreetball} from '../src/world/streetball.js';
import {chesterParkLadder} from '../src/world/chester-park-ladder.js';
import {readStreetballMerch} from '../src/world/streetball-merch.js';
const fresh=()=>createCareerSave({profile:{id:'quarterfinal-contract-qa',name:'Court QA',careerId:'producer',cash:1466,reputation:18,xp:10}}).save;
test('unfinished free Quarterfinal cannot settle or unlock gear',()=>{
 const save=fresh(),game=createStreetballGame({courtId:'chester',mode:'3v3',seed:2027,chesterParkRound:0});
 const result=settleStreetballGame(save,game);assert.equal(result.ok,false);assert.equal(result.save,save);
 assert.equal(readStreetball(save).rep,0);assert.equal(readStreetballMerch(save).items.find(d=>d.id==='chester-court-lows').unlocked,false);
});
test('a completed original free Quarterfinal earns only its actual verdict and gear eligibility once',()=>{
 const save=fresh();let game=createStreetballGame({courtId:'chester',mode:'3v3',seed:2027,chesterParkRound:0});
 // Pure local game contract, not a browser match or a forced live outcome.
 // Take ordinary shots in the simulation and let the original controller decide.
 for(let i=0;i<5500&&game.phase==='playing';i++){
  const shoot=game.ball.ownerId===game.playerId&&(!game.shot.active||game.shot.meter<game.shot.sweetSpot);
  game=stepStreetballGame(game,{shoot},.025);
 }
 assert.equal(game.phase,'finished');assert.ok(game.result.stats.shots>0);
 const result=settleStreetballGame(save,game);assert.ok(result.ok);assert.equal(result.paid,false);assert.equal(result.cashPayout,0);assert.deepEqual(result.save.profile,save.profile);
 const won=game.result.winner==='home',ledger=readStreetball(result.save),ladder=chesterParkLadder(result.save);
 assert.equal(ledger.rep,won?6:2);assert.equal(ledger.games,1);assert.deepEqual(ledger.settled,[game.id]);
 assert.equal(ladder.won,Number(won));assert.equal(ladder.losses,Number(game.result.winner==='away'));assert.equal(ladder.draws,Number(game.result.winner===null));assert.equal(ladder.champion,false);
 const gear=readStreetballMerch(result.save);assert.equal(gear.items.find(d=>d.id==='chester-court-lows').unlocked,true);assert.deepEqual(gear.equipped,{sneakers:null,apparel:null});
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 assert.ok(writeSave(result.save,storage).ok);const continued=loadSave(save.slot,storage).save;
 const duplicate=settleStreetballGame(continued,game);assert.equal(duplicate.already,true);assert.equal(duplicate.save,continued);
 assert.equal(readStreetball(continued).rep,ledger.rep);assert.equal(continued.profile.cash,1466);assert.deepEqual(chesterParkLadder(continued),ladder);
});