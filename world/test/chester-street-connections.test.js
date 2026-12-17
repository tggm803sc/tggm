import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';
import { crossedRoadLink } from '../src/world/world-road-links.js';

const chester = buildNeighbourhood({ settings: { mobile: true, quality: 'low' } });
chester.root.updateMatrixWorld(true);

function instanceBounds(name) {
  const mesh = chester.root.getObjectByName(name);
  assert.ok(mesh?.isInstancedMesh, name);
  mesh.geometry.computeBoundingBox();
  const transform = new Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, transform);
    transform.premultiply(mesh.matrixWorld);
    return mesh.geometry.boundingBox.clone().applyMatrix4(transform);
  });
}
const covers = (bounds, x, z) => bounds.some(({ min, max }) => (
  x > min.x + 1e-6 && x < max.x - 1e-6 && z > min.z + 1e-6 && z < max.z - 1e-6
));

test('Chester street mouths are open without losing the opposite sidewalk at T-junctions', () => {
  const sidewalks = instanceBounds('chester-cut-sidewalks');
  const kerbs = instanceBounds('chester-main-kerbs');
  for (const [x, z] of [[0, 6.5], [0, 17.8], [-36, 17.8], [36, 17.8], [-4.7, 12], [4.7, 12]]) {
    assert.equal(covers(sidewalks, x, z), false, 'a raised slab crosses ' + [x,z]);
  }
  for (const x of [-36, 36]) {
    assert.equal(covers(kerbs, x, 16.67), false, 'T-junction mouth stays clear');
    assert.ok(covers(sidewalks, x, 6.3), 'opposite curb keeps its pedestrian route');
    assert.ok(covers(kerbs, x, 7.33), 'opposite side is not also cut');
  }
  assert.ok(covers(sidewalks, -20, 17.3), 'a block away from the junction is still paved');
  assert.ok(covers(kerbs, -20, 16.67));
  assert.equal(covers(instanceBounds('chester-centre-lines'), 0, 12), false, 'no paint straight through the intersecting road');
  assert.equal(covers(instanceBounds('chester-crosswalk'), 0, 12), false, 'the zebra stays out of the middle of the junction');
});

test('the parents-house driveway has a connected walk and a drivable approach to the signed SC-9 gate', () => {
  const drive = chester.root.getObjectByName('chester-family-driveway');
  const walk = chester.root.getObjectByName('chester-home-to-drive');
  const exit = chester.root.getObjectByName('sc9-exit-road');
  assert.ok(drive && walk && exit);
  const drivewayBounds = new Box3().setFromObject(drive);
  const walkBounds = new Box3().setFromObject(walk);
  assert.ok(walkBounds.intersectsBox(drivewayBounds), 'porch walkway and driveway touch');
  assert.ok(drivewayBounds.max.y > 0.065, 'driveway does not z-fight Main Street');
  const sc9 = new Box3().setFromObject(exit);
  const main = chester.map.roads.find((road) => road.label === 'Main Street');
  assert.ok(main);
  assert.ok(Math.abs(sc9.min.x - main.to.x) < 1e-6, 'the physical seam is flush, not two coplanar road surfaces');
  assert.equal(sc9.max.x, TOWN_EXIT.to.x);
  const z = chester.driveway.z;
  const start = chester.driveway.x;
  for (let x = start; x < TOWN_EXIT.triggerX + 2; x += 0.25) {
    const moved = resolveVehicleFootprint({ x, z, heading: chester.driveway.heading, speed: 8 },
      chester.colliders, { radius: 1.15, halfLength: 1.3 });
    assert.ok(Math.hypot(moved.x - x, moved.z - z) < 1e-4, 'scene obstacle blocks drive at x=' + x);
  }
  const handoff = crossedRoadLink('scene-neighborhood', { x: TOWN_EXIT.triggerX + 1, z }, { driving: true });
  assert.equal(handoff?.to, 'scene-corridor');
  assert.equal(crossedRoadLink('scene-neighborhood', { x: TOWN_EXIT.triggerX + 1, z: -3 }, { driving: true }), null);
});

