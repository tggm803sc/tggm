import test from 'node:test';
import assert from 'node:assert/strict';
import { regionalRoadRoute } from '../src/world/geo/regional-road-route.js';
import { journeyChoices } from '../src/world/geo/guidance.js';

test('the phone can plan the authored Chester–airport drive and return without inventing links', () => {
  const a = regionalRoadRoute('scene-neighborhood', 'scene-airport');
  const b = regionalRoadRoute('scene-airport', 'scene-neighborhood');
  assert.deepEqual(a.map(leg => leg.to), ['scene-corridor','scene-apartments','scene-district','scene-airport']);
  assert.deepEqual(b.map(leg => leg.to), ['scene-district','scene-apartments','scene-corridor','scene-neighborhood']);
  assert.equal(a.at(-1).id, 'meridian-airport');
  assert.equal(b[0].id, 'airport-meridian');
  assert.equal(regionalRoadRoute('scene-wild-kingdom','scene-airport'), null);
  assert.deepEqual(regionalRoadRoute('scene-airport','scene-airport'), []);
  assert.equal(journeyChoices().find(row => row.id === 'airport').via, 'meridian');
});
