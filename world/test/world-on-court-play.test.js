import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group } from 'three';
import { createStreetballGame, stepStreetballGame, settleStreetballGame } from '../src/world/streetball.js';
import { buildStreetballCourt, CHESTER_COURT, WEST_END_COURT } from '../src/world/game/streetball-venues.js';
import { courtPadInput } from '../src/world/game/on-court-camera.js';

const step=(game,input={},n=1)=>{
  for(let i=0;i<n;i++) game=stepStreetballGame(game,input,.02);
  return game;
};
const jordan=game=>game.actors.find(a=>a.id===game.playerId);

test('the two real courts put a low camera behind Jordan facing the active basket',()=>{
  for(const [entry,id] of [[CHESTER_COURT,'chester'],[WEST_END_COURT,'west-end']]){
    const {life}=buildStreetballCourt(new Group(),entry);
    life.setGame(createStreetballGame({courtId:id,mode:'3v3',live:true}));
    life.update(.016,entry);
    const view=life.cameraView();
    const towards={x:view.hoop.x-view.hero.x,z:view.hoop.z-view.hero.z};
    const behind={x:view.position.x-view.hero.x,z:view.position.z-view.hero.z};
    assert.ok(towards.x*behind.x+towards.z*behind.z<0,'camera trails away from the attacked rim');
    assert.ok(Math.hypot(behind.x,behind.z)<4.5);
    assert.ok(view.position.y-view.hero.y<3);
    assert.ok(view.target.y<view.hoop.y);
    assert.ok(Math.abs(view.hoop.x-view.hero.x)+Math.abs(view.hoop.z-view.hero.z)>8);
    life.setGame(null);
    assert.equal(life.cameraView(),null);
  }
});

test('solo shootaround keeps one athlete and the ball, never advances clocks or settles career cash',()=>{
  let game=createStreetballGame({mode:'practice',seed:5});
  game=step(game,{moveZ:-1},90);
  assert.ok(jordan(game).z < -7.5);
  assert.equal(game.actors.length,1);
  const before={...jordan(game)};
  game=step(game,{shoot:true},32);
  assert.ok(game.shot.active);
  game=step(game,{});
  assert.match(game.shotFeedback.message,/Green Release/i);
  assert.equal(game.flight.kind,'shot');
  game=step(game,{},85);
  assert.equal(game.stats.shots,1);
  assert.equal(game.ball.ownerId,'jordan');
  assert.equal(jordan(game).z,before.z);
  assert.equal(game.possessionClock,14);
  assert.equal(game.clock,100);
  assert.equal(settleStreetballGame({world:{}},{...game,phase:'finished',result:{}}).ok,false);
});

test('gamepad court layout maps X hold, A pass, B combo, Y high-ball action and stick flick',()=>{
  const pad={axes:[.6,-.7,.84,0],buttons:Array.from({length:18},()=>({pressed:false}))};
  for(const index of [0,2,3,6])pad.buttons[index].pressed=true;
  const input=courtPadInput(pad);
  assert.deepEqual(input,{moveX:.6,moveZ:-.7,shoot:true,pass:true,dribble:true,special:true,steal:true,exit:false,flickHeld:true});
  assert.equal(courtPadInput(pad,true).dribble,false,'held flick does not fire twice');
  assert.equal(courtPadInput({axes:[.1,-.13,.45,0]},true).flickHeld,true);
  assert.equal(courtPadInput({axes:[.1,-.13,.09,0]},true).flickHeld,false);
  pad.buttons[1].pressed=true;
  assert.equal(courtPadInput(pad,true).dribble,true);
});

test('live pass, step-back, alley-oop and defensive board share the existing court state',()=>{
  const against=createStreetballGame({mode:'3v3',live:true,id:'on-court-game',seed:53});
  let game=step(against,{dribble:true});
  assert.ok(jordan(game).z>.6);
  assert.equal(jordan(game).courtPose.kind,'step-back');
  game=step(game,{pass:true});
  assert.equal(game.flight.kind,'pass');
  game=createStreetballGame({mode:'3v3',live:true,seed:12});
  game.actors.find(a=>a.id==='home-1').z=-11.3;
  game.actors.find(a=>a.id==='home-1').x=.6;
  game=step(game,{special:true});
  assert.equal(game.flight.kind,'pass');
  assert.ok(game.flight.lob);
  game=createStreetballGame({mode:'1v1',live:true,seed:3});
  Object.assign(jordan(game),{x:0,z:-11.4});
  game.ball={x:0,z:-11.4,height:2,ownerId:null};
  game.flight={kind:'rebound',team:'home',from:{x:0,z:-12.7},to:{x:0,z:-11.1},remaining:.3,duration:.7};
  game=step(game,{special:true});
  assert.equal(game.flight,null);
  assert.equal(game.ball.ownerId,'jordan');
  assert.equal(jordan(game).courtPose.kind,'rebound');
  assert.equal(jordan(game).z,-11.4,'manual rebound never teleports the camera target');
});
