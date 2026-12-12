import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSceneNavigation, corridorMapGoal, selectRoadExit } from '../src/world/world-navigation.js';
import { gateForScene } from '../src/world/geo/guidance.js';
import { roadLinkPoint, roadLinksFor } from '../src/world/world-road-links.js';

test('721 East map tracks the chosen westbound exit instead of always pointing to Meridian', () => {
  const sceneId = 'scene-apartments';
  const links = roadLinksFor(sceneId);
  const east = selectRoadExit(links, { heading: Math.PI / 2 });
  const west = selectRoadExit(links, { heading: -Math.PI / 2 });
  assert.equal(east.id, 'apartments-meridian');
  assert.equal(west.id, 'apartments-i77-south');
  assert.equal(selectRoadExit(links, { destination: 'chester', heading: Math.PI / 2 }), west);
  assert.equal(selectRoadExit(links, { targetId: 'road:' + east.id, destination: 'chester' }), east);
  const map = buildSceneNavigation({ sceneId, driving: true, roadLinks: links.map(roadLinkPoint), objective: west });
  assert.equal(map.points[0].label, west.label);
  assert.equal(map.points[0].x, west.x);
});

test('the interstate map shows the real local Chester gate and preserves Charlotte outbound', () => {
  const sceneId = 'scene-corridor';
  const info = { vanSpawn: { x: 2.6 }, arrival: { x: 5, z: 907 }, returnExit: { spawn: { x: 44, z: 99 } } };
  const inbound = gateForScene(sceneId, { destination: 'chester' });
  const home = corridorMapGoal(info, 'chester', inbound);
  assert.deepEqual(home, { x: 2.6, z: inbound.at, label: 'I-77 South / Chester' });
  assert.equal(corridorMapGoal(info, 'charlotte').z, 907);
  assert.equal(corridorMapGoal(info, 'meridian').label, 'Charlotte / 721 East');
  assert.equal(corridorMapGoal(info, 'chester', null), null);
});
