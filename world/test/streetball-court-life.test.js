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

test('court figures use smooth meshes and jointed locomotion, charge and release', () => {
  const scene = new Group();
  const venue = buildStreetballCourt(scene, CHESTER_COURT);
  const game = createStreetballGame({ courtId:'chester', mode:'3v3', seed:65 });
  const hero = scene.getObjectByName('chester-court-baller-1');
  assert.ok(hero.getObjectByName('court-sculpted-head').geometry.attributes.normal);
  hero.traverse(part => {
    if (part.isMesh) {
      assert.ok(part.material.isMeshStandardMaterial);
      assert.notEqual(part.geometry.type,'BoxGeometry');
      assert.notEqual(part.geometry.type,'PlaneGeometry');
    }
  });
  const wrist=hero.getObjectByName('court-wrist'), hip=hero.getObjectByName('court-hip');
  const knee=hero.getObjectByName('court-knee'), ankle=hero.getObjectByName('court-ankle');
  assert.equal(knee.parent,hip);
  assert.equal(ankle.parent,knee);
  assert.equal(wrist.parent.name,'court-elbow');
  venue.life.setGame(game);
  venue.life.update(.05,{x:54,z:30});
  assert.equal(hip.rotation.x,0,'idle players do not simulate fake steps');
  game.actors[0].x+=.18;
  venue.life.update(.05,{x:54,z:30});
  assert.notEqual(hip.rotation.x,0,'advancing across the court moves the leg pivots');
  game.shot.active=true; game.shot.meter=.64;
  venue.life.update(.05,{x:54,z:30});
  assert.ok(knee.rotation.x>.25,'loaded jump shot bends the knees');
  game.flight={kind:'shot',shooterId:game.playerId,duration:1,remaining:.8};
  game.ball={x:2,z:4,height:2.7,ownerId:null};
  const loadedY=hero.position.y;
  venue.life.update(.05,{x:54,z:30});
  assert.ok(hero.position.y>loadedY+.2,'release is a real jump pose');
  assert.ok(hero.getObjectByName('court-shoulder').rotation.x<-2,'arms follow through on release');
  const ball=scene.getObjectByName('chester-court-basketball');
  assert.ok(ball.position.y-hero.position.y>2,'flight uses simulation trajectory height');
  venue.life.update(.05,{x:88,z:30});
  assert.equal(hero.getObjectByName('court-near-facial-detail').visible,false);
  venue.life.update(.05,{x:54,z:30});
  assert.equal(hero.getObjectByName('court-near-facial-detail').visible,true);
});
