import assert from 'node:assert/strict';
import test from 'node:test';
import {createStreetballGame,stepStreetballGame,settleStreetballGame} from '../src/world/streetball.js';
import {settleTournamentGame,tournamentView} from '../src/world/streetball-tournaments.js';
const initial=()=>({world:{},profile:{cash:100,reputation:0}});
function finish(view,won=true) {
  const game=createStreetballGame({courtId:view.courtId,mode:'3v3',id:view.matchId,seed:42});
  // Stage a close game's final frame, then let the real clock produce the receipt.
  Object.assign(game,{clock:.001,score:won?{home:5,away:4}:{home:4,away:5}});
  game.stats.shots=4;
  return stepStreetballGame(game,{},.07);
}
for(const court of ['chester','west-end'])test(court+' bracket persists, rematches and pays championship once',()=>{
  let save=initial();
  const view=()=>tournamentView(save,court);
  const first=finish(view(),false);
  assert.ok(first.result);
  let result=settleTournamentGame(save,first,first.id);
  assert.ok(result.ok);
  save=JSON.parse(JSON.stringify(result.save));
  assert.equal(view().round,0);
  assert.equal(save.profile.cash,100);
  assert.equal(settleTournamentGame(save,first,first.id).ok,false);
  for(let i=0;i<3;i++){
    const game=finish(view());
    assert.ok(game.result.won);
    const base=settleStreetballGame(save,game);
    assert.ok(base.ok);
    result=settleTournamentGame(base.save,game,game.id);
    assert.ok(result.ok);
    save=JSON.parse(JSON.stringify(result.save));
    assert.equal(view().round,i+1);
    assert.equal(settleTournamentGame(save,game,game.id).ok,false);
    assert.equal(result.champion,i===2);
  }
  assert.equal(save.profile.cash,100+view().cash);
  assert.equal(save.profile.reputation,view().rep);
  assert.equal(save.world.streetballTournaments[court].trophy,view().trophy);
  assert.equal(tournamentView(save,court==='chester'?'west-end':'chester').round,0);
});
