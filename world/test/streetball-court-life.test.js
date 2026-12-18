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
