import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { chesterParkLadder, CHESTER_PARK_ROUNDS } from '../src/world/chester-park-ladder.js';
import { buildStreetballCourt, CHESTER_COURT } from '../src/world/game/streetball-venues.js';
import { chesterCourtPad } from '../src/world/game/chester-park-pickup.js';
import { createStreetballGame, reserveStreetballStake, settleStreetballGame, stepStreetballGame } from '../src/world/streetball.js';

const saveAtCourt=()=>createCareerSave({
  profile:{id:'chester-pickup-proof',name:'Jordan',careerId:'artist',districtId:'chester',cash:250}, now:1000,
}).save;
const clamp=v=>Math.max(-1,Math.min(1,v*5));
function play(game,attack=true){
  for(let i=0;i<5500&&game.phase==='playing';i++){
    const jordan=game.actors[0];
    const nearby=Math.min(...game.actors.filter(a=>a.team==='away').map(a=>Math.hypot(a.x-jordan.x,a.z-jordan.z)));
    let input={};
    if(game.ball.ownerId===game.playerId){
      if(game.shot.active)input={shoot:game.shot.meter<game.shot.sweetSpot};
      else if(!attack)input={shoot:true};
      else if(Math.abs(jordan.x-5.8)<.08&&Math.abs(jordan.z+10)<.08)input={shoot:true};
      else input={moveX:clamp(5.8-jordan.x),moveZ:clamp(-10-jordan.z),dribble:nearby<2.22&&game.dribbleCooldown<=0};
    }
    if(!attack&&game.shot.active)input={};
    game=stepStreetballGame(game,input,.025);
  }
  assert.equal(game.phase,'finished');
  return game;
}

test('Chester 1v1 cash plays and settles the real virtual entry exactly once; West End stays 3v3-only',()=>{
  const save=saveAtCourt();
  const game=createStreetballGame({courtId:'chester',mode:'1v1',seed:2027});
  const stake=reserveStreetballStake(save,game);
  assert.equal(stake.ok,true);
  assert.equal(stake.save.profile.cash,save.profile.cash-25);
  assert.equal(reserveStreetballStake(stake.save,game).cost,0);
  const receipt=settleStreetballGame(stake.save,play(game));
  assert.equal(receipt.paid,true);
  assert.equal(receipt.cashPayout,50);
  assert.equal(receipt.save.profile.cash,save.profile.cash+25);
  assert.equal(settleStreetballGame(receipt.save,play(game)).already,true);
  assert.equal(reserveStreetballStake(save,createStreetballGame({courtId:'west-end',mode:'1v1'})).ok,false);
  assert.equal(reserveStreetballStake(save,createStreetballGame({courtId:'west-end',mode:'3v3'})).ok,true);
});

test('three playable Chester 3v3 wins advance distinct rounds, survive Reload→Continue, and cannot be counted twice',()=>{
  let save=saveAtCourt();
  const wallet=save.profile.cash;
  const storage={ value:null,getItem(){return this.value;},setItem(_key,value){this.value=value;} };
  for(let round=0;round<CHESTER_PARK_ROUNDS.length;round++){
    assert.equal(chesterParkLadder(save).next,CHESTER_PARK_ROUNDS[round]);
    const game=createStreetballGame({courtId:'chester',mode:'3v3',seed:2027+round,chesterParkRound:round});
    assert.equal(reserveStreetballStake(save,game).ok,false,'no paid entry for the tournament');
    const result=play(game);
    assert.equal(result.result.winner,'home');
    const settled=settleStreetballGame(save,result);
    assert.equal(settled.ladder.won,round+1);
    assert.equal(settled.save.profile.cash,wallet);
    assert.equal(writeSave(settled.save,storage).ok,true);
    const reload=loadSave(save.slot,storage);
    assert.equal(reload.ok,true);
    save=reload.save;
    assert.equal(chesterParkLadder(save).won,round+1);
    assert.equal(settleStreetballGame(save,result).already,true);
  }
  assert.equal(chesterParkLadder(save).champion,true);
});

test('a result from a later rung cannot skip the first, and regular play leaves the ladder alone',()=>{
  const save=saveAtCourt();
  const later=play(createStreetballGame({courtId:'chester',mode:'3v3',seed:2029,chesterParkRound:2}));
  assert.equal(settleStreetballGame(save,later).ladder,null);
  const game=createStreetballGame({courtId:'west-end',mode:'3v3',seed:2030,chesterParkRound:0});
  assert.equal(game.chesterParkRound,undefined);
  assert.equal(settleStreetballGame(save,play(game)).ladder,null);
});

test('baseline view sticks behind the live player and the physical home rim in either Chester frame',()=>{
  const outer=new Group();
  const venue=buildStreetballCourt(outer,CHESTER_COURT);
  const game=createStreetballGame({seed:3});
  assert.equal(venue.life.chesterView(),null);
  venue.life.setGame(game);
  const base=venue.life.chesterView();
  assert.ok(base.position.x>base.hero.x+4);
  assert.ok(base.hoop.x<base.hero.x-7);
  assert.ok(base.position.y<4);
  assert.ok(base.target.x<base.hero.x);
  outer.position.set(10,0,120);
  const translated=venue.life.chesterView(true);
  assert.equal(translated.hero.x,base.hero.x+10);
  assert.equal(translated.hero.z,base.hero.z+120);
  assert.equal(translated.hoop.z,base.hoop.z+120);
  const move=stepStreetballGame(game,{moveX:1,moveZ:-1},.2);
  venue.life.setGame(move);
  const moved=venue.life.chesterView(true);
  assert.ok(moved.hero.x<translated.hero.x && moved.hero.z<translated.hero.z);
});
test('standard Xbox mapping uses X to shoot and preserves a generous neutral axis deadzone',()=>{
  const buttons=Array.from({length:17},()=>({pressed:false}));
  for(const i of [0,2,5,9,15])buttons[i].pressed=true;
  assert.deepEqual(chesterCourtPad({axes:[.09,-.74],buttons}),{
    x:0,z:-.74,shoot:true,pass:true,crossover:false,steal:true,back:false,menu:true,
    up:true,down:false,left:false,right:true,
  });
});
