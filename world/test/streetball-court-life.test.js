import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { createStreetballGame, stepStreetballGame } from '../src/world/streetball.js';
import { courtMotion, courtScoreboard } from '../src/world/game/streetball-court-life.js';
import { buildStreetballCourt, CHESTER_COURT, WEST_END_COURT } from '../src/world/game/streetball-venues.js';

test('Chester ambient ballers dribble and arc their ball through both hoops', () => {
  assert.notEqual(courtMotion(0,8.3).ball.y,courtMotion(.22,8.3).ball.y);
  const apex = courtMotion(8.08,8.3).ball;
  assert.ok(apex.y>3.05 && apex.x>4.4 && apex.x<8.3);
  const drop = courtMotion(8.8,8.3).ball;
  assert.ok(Math.abs(drop.y-3.05)<.01 && Math.abs(drop.x-8.3)<.01);
  assert.equal(courtMotion(24.8,8.3).ball.x,-8.3);
  for(let t=0;t<32;t+=.1) for(const actor of courtMotion(t,8.3).lineup) {
    assert.ok(Math.abs(actor.x)<9 && Math.abs(actor.z)<5.6);
  }
});

test('Chester has textured-board backing and shows the genuine pickup clocks and players', () => {
  const scene = new Group();
  const venue = buildStreetballCourt(scene,CHESTER_COURT);
  const view = scene.getObjectByName('chester-court-ambient-pickup');
  const ball = view.getObjectByName('chester-court-basketball');
  let screen;
  view.traverse(child=>{ if(child.userData.scoreboard) screen=child; });
  assert.ok(ball && screen && view.getObjectByName('chester-court-scoreboard'));
  assert.ok(venue.colliders.filter(c=>c.tag==='streetball-scoreboard-post').every(c=>c.minZ>36));
  assert.equal(screen.userData.scoreboard.status,'PICKUP READY');
  const original = ball.position.clone();
  venue.life.update(.15,{x:300,z:300});
  assert.ok(ball.position.equals(original),'offscreen activity does not advance');
  venue.life.update(.15,{x:54,z:30});
  assert.ok(!ball.position.equals(original));
  let game = createStreetballGame({courtId:'chester',mode:'3v3',seed:65});
  game=stepStreetballGame(game,{},.08);
  venue.life.setGame(game);
  venue.life.update(.08,{x:54,z:30});
  assert.deepEqual(screen.userData.scoreboard,courtScoreboard(game));
  for(let i=1;i<=6;i++)assert.equal(view.getObjectByName('chester-court-baller-'+i).visible,true);
  venue.life.setGame(null);
  venue.life.update(.08,{x:54,z:30});
  assert.equal(screen.userData.scoreboard.status,'PICKUP READY');
  assert.equal(view.getObjectByName('chester-court-baller-6').visible,false);
  assert.equal(buildStreetballCourt(scene,WEST_END_COURT).life,null);
});

test('Chester 3D pickup wears the saved kit only on the controlled actor', () => {
  const scene = new Group();
  const venue = buildStreetballCourt(scene,CHESTER_COURT);
  const game = createStreetballGame({courtId:'chester',mode:'3v3',seed:65});
  const hero = scene.getObjectByName('chester-court-baller-'+(game.actors.findIndex(a=>a.id===game.playerId)+1));
  const teammate = scene.getObjectByName('chester-court-baller-2');
  const base = hero.getObjectByName('chester-court-shirt').material;
  const teammateColor = teammate.getObjectByName('chester-court-shirt').material.color.getHexString();
  venue.life.setLook({drip:{top:'chester-hoodie',sneakers:'uptown-hi',hat:'chester-cap',chain:'gold-rope',
    hair:'short-locs',hairColor:'copper'}});
  venue.life.setGame(game);
  const wardrobe=hero.getObjectByName('chester-court-player-wardrobe');
  assert.ok(wardrobe?.visible);
  assert.equal(hero.getObjectByName('chester-court-shirt').material.color.getHexString(),'606a45');
  assert.equal(hero.getObjectByName('chester-court-sneaker').material.color.getHexString(),'7b3139');
  assert.equal(wardrobe.getObjectByName('chester-court-player-hat').visible,true);
  assert.equal(wardrobe.getObjectByName('chester-court-player-chain').visible,true);
  assert.equal(wardrobe.getObjectByName('chester-court-player-hood').visible,true);
  assert.equal(wardrobe.getObjectByName('chester-court-player-hair').visible,false);
  assert.equal(teammate.getObjectByName('chester-court-shirt').material.color.getHexString(),teammateColor);
  venue.life.setLook({drip:{hair:'short-locs',hairColor:'copper'},streetballGear:{sneakerColor:'#00baba'}});
  assert.equal(wardrobe.getObjectByName('chester-court-player-hair').visible,true);
  assert.equal(hero.getObjectByName('chester-court-sneaker').material.color.getHexString(),'00baba');
  venue.life.setGame(null);
  assert.equal(hero.getObjectByName('chester-court-shirt').material,base);
  assert.equal(hero.getObjectByName('chester-court-player-wardrobe'),undefined);
  assert.equal(wardrobe.visible,false);
});

test('a live match snapshot moves the real 3D ball and raises a rebounding player even while the world is paused',()=>{
  const scene=new Group(),{life}=buildStreetballCourt(scene,CHESTER_COURT);
  const ball=scene.getObjectByName('chester-court-basketball');
  const player=scene.getObjectByName('chester-court-baller-1');
  const game=createStreetballGame({courtId:'chester',mode:'3v3',seed:65});
  life.setGame(game);
  const grounded=player.position.y;
  const jump={...game,playerGesture:{kind:'rebound',remaining:.2,duration:.4},
    ball:{ownerId:null,x:1.2,z:-11.7,height:2.37}};
  life.setGame(jump);
  assert.ok(player.position.y>grounded+.4);
  assert.ok(Math.abs(ball.position.y-2.37)<.2,'uses actual ballistic Y, not the old fixed height');
  assert.ok(ball.position.x<0,'ball flies to the home hoop in court-local coordinates');
});
