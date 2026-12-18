import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { createStreetballGame, readStreetball, settleStreetballGame, stepStreetballGame } from '../src/world/streetball.js';
import { describeProTiming, proBadgeCard, proContestLabel, proCourtPose, shotWindow } from '../src/world/streetball-pro.js';

const newGame = (options = {}) => createStreetballGame({ rules: 'pro', seed: 65, ...options });
const player = game => game.actors.find(a => a.id === game.playerId);
const away = game => game.actors.find(a => a.team === 'away');
const step = (game, input, dt = .025) => stepStreetballGame(game, input, dt);
function advance(game, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds/.025); i += 1) game=step(game,input);
  return game;
}
function charge(game, mode = 'green') {
  game=step(game,{ shoot:true });
  const wanted=mode==='green'?game.shot.sweetSpot:game.shot.sweetSpot-game.shot.sweetWidth;
  for(let i=0;i<40 && game.shot.meter<wanted;i+=1)game=step(game,{shoot:true});
  return step(game,{});
}

test('shot badges distinguish release timing and contest; signature and badge tune the meter', () => {
  const clean=newGame();
  Object.assign(player(clean),{x:2,z:-8});
  Object.assign(away(clean),{x:-6,z:7});
  const green=charge(clean);
  assert.equal(green.feedback.label,'GREEN RELEASE — EXCELLENT!');
  assert.equal(green.feedback.contestLabel,'Open');
  assert.equal(advance(green,.75).stats.makes,1);
  assert.equal(charge(clean,'slightly early').feedback.key,'slightly-early');
  const tight=shotWindow({distance:9,pressure:.48,stamina:.58});
  assert.equal(proContestLabel(.48),'CONTESTED');
  assert.equal(describeProTiming(.84,.66,.10).key,'late');
  assert.ok(tight.sweetWidth<shotWindow({distance:9,pressure:0,stamina:.9}).sweetWidth);
  assert.ok(tight.sweetWidth<shotWindow({distance:9,pressure:.48,stamina:.58,limitless:true}).sweetWidth);
  assert.notEqual(tight.sweetSpot,shotWindow({distance:9,pressure:.48,stamina:.58,signature:'uptown'}).sweetSpot);
});

test('timed dribble beats a leaning defender, does not mutate the prior state, and respects recovery', () => {
  const before=newGame();
  Object.assign(away(before),{x:-.58,z:-.2,vx:-1.15});
  const snapshot=JSON.stringify(before);
  const moving=step(before,{moveX:1,dribble:true});
  assert.equal(JSON.stringify(before),snapshot);
  assert.equal(moving.stats.breakers,1);
  assert.ok(away(moving).stun>.6);
  assert.equal(player(moving).motion.kind,'crossover');
  assert.equal(player(step(moving,{behind:true})).motion.kind,'crossover');
  const follow=step(advance(moving,.95),{behind:true});
  assert.equal(player(follow).motion.kind,'behind-back');
  assert.notEqual(proCourtPose({...player(follow).motion,elapsed:.18}).arm,0);
});

test('euro and spin gathers become timed layups; contact dunks and alley-oops use distinct finishing arcs', () => {
  for(const [move,style] of [['euro','euro-layup'],['spin','spin-layup']]) {
    const g=newGame();
    Object.assign(player(g),{x:1,z:-9.25});
    Object.assign(away(g),{x:-6,z:5});
    const finish=charge(advance(step(g,{[move]:true}),.55));
    assert.equal(finish.flight.style,style);
    assert.equal(advance(finish,.9).stats.layups,1);
  }
  const dunk=newGame({badges:['posterizer']});
  Object.assign(player(dunk),{x:0,z:-10.6}); Object.assign(away(dunk),{x:0,z:-11.2});
  const poster=step(dunk,{dunk:true});
  assert.equal(poster.flight.style,'poster');
  assert.equal(advance(poster,1).stats.posterDunks,1);
  const motion={...player(poster).motion,elapsed:.5};
  assert.ok(proCourtPose(motion).lift>.9);
  assert.equal(proCourtPose(motion,true).snap,0);
  const team=newGame({mode:'3v3'});
  Object.assign(player(team),{x:0,z:-6});
  const mate=team.actors.find(a=>a.team==='home'&&a.id!==team.playerId);
  Object.assign(mate,{x:-1,z:-10});
  team.actors.filter(a=>a.team==='away').forEach((a,i)=>Object.assign(a,{x:5,z:i}));
  const lob=step(team,{lob:true});
  assert.equal(lob.flight.style,'alley-oop');
  assert.ok(advance(lob,.28).ball.height>3.05);
  assert.equal(advance(lob,1.1).stats.alleyOops,1);
});

test('block only succeeds during the early release window with the defender ahead and within reach', () => {
  function defendAt(z) {
    const g=newGame();
    g.possession='away';
    Object.assign(away(g),{x:0,z:9.65,actionTime:0});
    Object.assign(player(g),{x:0,z});
    g.ball={ownerId:away(g).id,x:0,z:9.65,height:.65};
    return g;
  }
  const inFlight=step(defendAt(10.72));
  assert.equal(inFlight.flight?.team,'away');
  const block=step(inFlight,{block:true,guard:true});
  assert.equal(block.flight.blocked,true);
  assert.equal(block.stats.blocks,1);
  assert.equal(advance(block,.8).stats.clampsStops,1);
  assert.equal(step(advance(inFlight,.30),{block:true}).stats.blocks,0);
  assert.equal(step(step(defendAt(8.54)),{block:true}).stats.blocks,0);
});

test('MyCareer rep and badges settle once and survive career serialization', () => {
  const g=newGame();
  g.phase='finished';
  g.result={won:true, stats:{ shots:8,makes:7,deepMakes:3,breakers:3,posterDunks:2,clampsStops:3 }};
  const save=createCareerSave({profile:{id:'pro-test',name:'Jordan',careerId:'artist',districtId:'chester'},now:100}).save;
  const res=settleStreetballGame(save,g);
  const storage={value:null,getItem(){return this.value},setItem(_key,value){this.value=value}};
  assert.equal(writeSave(res.save,storage).ok,true);
  const recovered=loadSave(save.slot,storage);
  assert.equal(recovered.ok,true);
  const rep=readStreetball(recovered.save);
  assert.equal(rep.rep,6);
  assert.ok(proBadgeCard(rep).badges.every(b=>b.earned));
  assert.equal(settleStreetballGame(recovered.save,g).already,true);
});

test('normal player inputs complete a Pro match, earn rep, and call for a cutting teammate', () => {
  let solo=newGame();
  const axis=amount=>Math.max(-1,Math.min(1,amount*5));
  for(let i=0;i<5000&&solo.phase==='playing';i+=1) {
    const me=player(solo);
    const dx=5.8-me.x,dz=-10-me.z;
    const near=Math.abs(dx)<.16&&Math.abs(dz)<.16;
    const input=solo.ball.ownerId!==me.id ? {guard:true}
      : solo.shot.active||near ? {shoot:solo.shot.meter<solo.shot.sweetSpot} : {moveX:axis(dx),moveZ:axis(dz)};
    solo=step(solo,input);
  }
  assert.equal(solo.phase,'finished');
  assert.equal(solo.result.won,true);
  assert.ok(solo.result.stats.greens>=3 && solo.result.stats.cornerMakes>=2);
  const settled=settleStreetballGame({world:{}},solo);
  assert.equal(readStreetball(settled.save).rep,6);
  let team=newGame({mode:'3v3'});
  team=advance(team,1.05,{moveZ:-1});
  team=step(team,{lob:true});
  assert.equal(team.lastEvent.kind,'cut');
  assert.equal(advance(team,2.4).stats.alleyOops,1);
});
