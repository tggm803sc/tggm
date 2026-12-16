import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { HOUSES, STREETS } from '../src/world/life/neighborhood.js';

test('nearby Chester residential entrances and signs face Main on both sides', () => {
  const {root, colliders} = buildNeighbourhood();
  for (const id of ['doyle','okafor','rowan','pierre','stackhouse']) {
    const house = HOUSES.find(row=>row.id===id);
    const front = house.z > STREETS[0].from.z ? -1 : 1;
    const sign = root.getObjectByName('chester-sign-' + id);
    const entrance = root.getObjectByName('chester-home-door-' + id);
    assert.equal(sign.rotation.y, front < 0 ? Math.PI : 0, id);
    assert.equal(entrance.position.z, house.z + front * (house.d/2 + 0.08), id);
    assert.ok(colliders.some(c=>c.tag==='house' && c.minX===house.x-house.w/2 && c.maxX===house.x+house.w/2 &&
      c.minZ===house.z-house.d/2 && c.maxZ===house.z+house.d/2), id);
  }
  const roof = id => root.getObjectByName('chester-roof-' + id + '-front').rotation.x;
  assert.ok(Math.abs(roof('okafor')) > Math.abs(roof('doyle')));
});
