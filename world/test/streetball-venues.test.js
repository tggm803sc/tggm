import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { installDom } from './fixtures/headless-dom.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildDistrict } from '../src/world/game/city.js';
import { buildSurfaceIndex, groundAt } from '../src/world/game/foot-physics.js';
import { simulateRoute } from '../src/world/game/walkability.js';
import { createStreetballGame } from '../src/world/streetball.js';
import { CHESTER_COURT, TGG_BOUTIQUE, WEST_END_COURT } from '../src/world/game/streetball-venues.js';

const dom = installDom();
after(() => dom.restore());
const settings = { detail: 'low', dynamicLights: 0, mobile: true, quality: 'low' };
const chester = buildNeighbourhood({ settings });
const west = buildDistrict({ settings, quality: 'mobile' });

function assertRoute(scene, points) {
  const surfaces = buildSurfaceIndex(scene.grounds);
  const result = simulateRoute({ points, start: points[0], colliders: scene.colliders, surfaces });
  assert.equal(result.ok, true, JSON.stringify(result));
}

test('Chester sidewalk and West End sidewalk connect to both court prompts and onto the playing floor', () => {
  for (const [scene, anchor, curb, floor, y] of [
    [chester, CHESTER_COURT, { x: 54, z: 17.9 }, { x: 54, z: 30 }, 0.08],
    [west, WEST_END_COURT, { x: -81.1, z: 23 }, { x: -69.5, z: 23 }, 0.22],
  ]) {
    assert.ok(scene.streetballVenues.includes(anchor));
    assert.ok(scene.root.getObjectByName('streetball-venue-' + anchor.id));
    assert.equal(groundAt(buildSurfaceIndex(scene.grounds), floor.x, floor.z)?.top, y);
    assertRoute(scene, [curb, anchor, floor]);
    assertRoute(scene, [floor, anchor, curb]);
    assert.equal(scene.colliders.filter(b => b.tag === 'streetball-fixture').length, 3);
  }
});

test('West End boutique interaction stands on the sidewalk, outside the shop shell', () => {
  assert.ok(west.streetballVenues.includes(TGG_BOUTIQUE));
  assert.ok(west.root.getObjectByName('streetball-venue-tgg-boutique'));
  assertRoute(west, [{ x: -103, z: 32.2 }, TGG_BOUTIQUE]);
});


test('West End keeps animating athletes and ball out of Midtown static batches', () => {
  const life=west.streetballCourtLife;
  const actors=life.dynamicRoot.children.filter(node=>node.name.startsWith('chester-court-baller-'));
  const ball=life.dynamicRoot.getObjectByName('chester-court-basketball');
  assert.equal(actors.length,6);
  assert.ok(ball.children.filter(node=>node.isMesh).length>=4);
  assert.ok(actors.every(actor=>actor.getObjectByName('chester-court-sneaker')?.parent),
    'Midtown cannot bake the animated children at the tipoff coordinates');
  assert.equal(life.dynamicRoot.visible,false,'West End is empty before a local match');
  life.setGame(createStreetballGame({courtId:'west-end',mode:'3v3',seed:12}));
  life.update(.02);
  assert.equal(actors.filter(a=>a.visible).length,6);
  life.setGame(createStreetballGame({courtId:'west-end',mode:'practice',seed:12}));
  life.setExternalHero(true);
  life.update(.02);
  assert.equal(actors.filter(a=>a.visible).length,0,'solo practice shows only the actual Jordan body');
  life.setExternalHero(false);
  life.setGame(null);
  life.update(0);
});
