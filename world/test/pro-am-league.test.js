import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { createStreetballGame, settleStreetballGame } from '../src/world/streetball.js';
import { applyProAmGame, proAmNextFixture, readProAmLeague, startNextProAmSeason } from '../src/world/pro-am-league.js';

const career=()=>createCareerSave({profile:{id:'pro-am-qa',name:'League QA',careerId:'producer',cash:475}}).save;
const officialGame=(fixture, home=7, away=4)=>{
  const base=createStreetballGame({courtId:fixture.courtId,mode:'3v3',id:`test-fixture-${fixture.id}`,seed:2});
  return {...base,phase:'finished',proAmFixtureId:fixture.id,result:{
    winner:home===away?null:home>away?'home':'away',won:home>away,score:{home,away},
    stats:{shots:4,passes:2},stamina:.68,
  }};
};
const play=(save,home,away)=>{
  const fixture=proAmNextFixture(save);
  assert.ok(fixture,'Expected an active fixture');
  const result=applyProAmGame(save,officialGame(fixture,home,away));
  assert.ok(result.ok,result.reason);
  return result.save;
};

test('fresh league offers two local courts and a real five-round six-team table',()=>{
  const start=career();
  const fresh=readProAmLeague(start);
  assert.equal(fresh.season,1);
  assert.equal(fresh.phase,'regular');
  assert.equal(fresh.fixture.courtId,'chester');
  assert.equal(fresh.standings.length,6);
  assert.deepEqual(fresh.standings.map(row=>row.played),Array(6).fill(0));
  const opponents=new Set(),courts=[];
  let save=start;
  for(let round=0;round<5;round++){
    const fixture=proAmNextFixture(save);
    assert.equal(fixture.phase,'regular');
    assert.equal(fixture.number,round+1);
    assert.ok(fixture.coach);
    opponents.add(fixture.opponentId);
    courts.push(fixture.courtId);
    save=play(save,7,4);
    assert.ok(readProAmLeague(save).standings.every(row=>row.played===round+1));
  }
  assert.equal(opponents.size,5);
  assert.deepEqual(courts,['chester','west-end','chester','west-end','chester']);
  const regular=readProAmLeague(save);
  assert.equal(regular.standings[0].id,'tgg-three');
  assert.equal(regular.standings[0].points,15);
  assert.equal(regular.qualified,true);
  assert.equal(regular.phase,'semifinal');
  assert.equal(regular.fixture.courtId,'west-end');
  assert.equal(save.profile.cash,start.profile.cash);
  assert.equal(start.world.streetball?.proAmLeague,undefined);
});

test('rejects stale, wrong-court, unfinished, wrong-format and idle results without mutating saves',()=>{
  const start=career(), fixture=proAmNextFixture(start), game=officialGame(fixture);
  for(const wrong of [{...game,courtId:'west-end'},{...game,phase:'playing'},{...game,mode:'1v1'},
    {...game,proAmFixtureId:'spoof'},{...game,result:{...game.result,score:{home:2,away:3}}},
    {...game,result:{...game.result,won:false}},{...game,result:{...game.result,stats:{shots:0}}}]){
    const refused=applyProAmGame(start,wrong);
    assert.equal(refused.ok,false);
    assert.equal(refused.save,start);
  }
  const fresh=applyProAmGame(start,game).save;
  assert.equal(readProAmLeague(fresh).wins,1);
  assert.equal(applyProAmGame(fresh,game).ok,false);
  assert.equal(readProAmLeague(fresh).standings.find(r=>r.id==='tgg-three').played,1);
});

test('official finish can be persisted in the same normal settlement, then Continue restores it',()=>{
  const start=career();
  const fixture=proAmNextFixture(start),game=officialGame(fixture,3,7);
  const league=applyProAmGame(start,game);
  assert.ok(league.ok);
  const result=settleStreetballGame(league.save,game);
  assert.ok(result.ok);
  const stored=new Map();
  const disk={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)};
  assert.ok(writeSave(result.save,disk).ok);
  const resumed=loadSave('slot-1',disk).save;
  assert.equal(resumed.profile.cash,start.profile.cash);
  assert.equal(resumed.world.streetball.games,1);
  assert.equal(readProAmLeague(resumed).losses,1);
  assert.deepEqual(readProAmLeague(resumed).history[0].score,{home:3,away:7});
  assert.equal(proAmNextFixture(resumed).courtId,'west-end');
  assert.equal(applyProAmGame(resumed,game).ok,false);
});

test('qualifying season advances through the bracket, tied playoffs retry, and championship histories survive season restart',()=>{
  let save=career();
  assert.equal(startNextProAmSeason(save).ok,false);
  for(let i=0;i<5;i++)save=play(save,7,2);
  const semi=proAmNextFixture(save);
  assert.equal(semi.phase,'semifinal');
  assert.equal(applyProAmGame(save,officialGame(semi,4,4)).ok,false);
  save=play(save,7,4);
  const final=proAmNextFixture(save);
  assert.equal(final.phase,'final');
  assert.notEqual(final.opponentId,semi.opponentId);
  save=play(save,8,6);
  assert.equal(readProAmLeague(save).outcome,'champions');
  assert.equal(readProAmLeague(save).championships,1);
  assert.equal(proAmNextFixture(save),null);
  const next=startNextProAmSeason(save);
  assert.equal(next.league.season,2);
  assert.equal(next.league.championships,1);
  assert.equal(next.league.archive[0].outcome,'champions');
  assert.equal(next.league.history.length,0);
  assert.notEqual(next.league.fixture.id,semi.id);
  assert.equal(applyProAmGame(next.save,officialGame(semi)).ok,false);
});

test('missed postseason and playoff elimination allow a new season, not a replayed result',()=>{
  let lost=career(),qualified=career();
  for(let i=0;i<5;i++){
    lost=play(lost,2,7);
    qualified=play(qualified,7,2);
  }
  assert.equal(readProAmLeague(lost).outcome,'missed-postseason');
  assert.equal(startNextProAmSeason(lost).ok,true);
  qualified=play(qualified,3,7);
  assert.equal(readProAmLeague(qualified).outcome,'eliminated');
  assert.equal(startNextProAmSeason(qualified).ok,true);
});
