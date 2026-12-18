import assert from 'node:assert/strict';
import test from 'node:test';
import {createStreetballGame,stepStreetballGame} from '../src/world/streetball.js';
function attempt({z=-12,meter=.66,guard=5,stamina=1}={}) {
  const game=createStreetballGame({courtId:'chester',type:'1v1',matchId:'test-dunk',seed:18});
  const jordan=game.actors.find(p=>p.id===game.playerId);
  Object.assign(jordan,{x:0,z});
  Object.assign(game.actors.find(p=>p.team==='away'),{x:guard,z});
  game.held.shoot=true;game.shot.active=true;game.shot.meter=meter;game.stamina=stamina;
  return stepStreetballGame(game,{shoot:false},.001);
}
test('green, unguarded rim finish produces one dunk basket; far, mistimed, crowded or exhausted releases stay ordinary',()=>{
  let game=attempt();
  assert.equal(game.flight?.style,'dunk');
  for(let i=0;i<20&&!game.score.home;i++)game=stepStreetballGame(game,{},.05);
  assert.equal(game.score.home,1);
  assert.equal(game.lastEvent?.shotStyle,'dunk');
  for(const config of [{z:-6},{meter:.34},{guard:.3},{stamina:.05}])assert.notEqual(attempt(config).flight?.style,'dunk');
});
