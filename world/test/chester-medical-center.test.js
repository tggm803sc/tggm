import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { CHESTER_MEDICAL_CENTER as site } from '../src/world/game/chester-medical-center.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

const town = buildNeighbourhood({ settings: { mobile: true, detail: 'low' } });
const overlap = (a, b) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
test('the medical frontage and parked ambulance do not overlap existing Chester colliders', () => {
  const own = town.colliders.filter(b => b.tag?.startsWith('chester-medical-'));
  assert.ok(own.some(b => b.tag === 'chester-medical-parked-ambulance'));
  for (const a of own) assert.ok(!town.colliders.some(b => !own.includes(b) && overlap(a, b)), a.tag);
  assert.ok(town.map.buildings.some(b => b.label === site.label));
  assert.ok(town.map.roads.some(r => r.label === site.road.label));
  for (let z = site.approach.z; z < site.road.to.z; z += .3) {
    const v = resolveVehicleFootprint({ x: site.x, z, heading: 0, speed: 4 }, town.colliders, { radius: 1, halfLength: 1.25 });
    assert.ok(Math.hypot(v.x - site.x, v.z - z) < .02);
  }
});
test('the public approach, doorway and visitor board are connected by walkable surfaces', () => {
  const scene = { surfaces: buildSurfaceIndex(town.grounds), colliders: town.colliders, bounds: town.bounds };
  let foot = { ...site.approach, y: .066, grounded: true, vy: 0 };
  for (const target of [site.lobby, site.visitorDesk]) {
    for (let i = 0; i < 950; i++) {
      const dx = target.x - foot.x, dz = target.z - foot.z, d = Math.hypot(dx, dz);
      if (d < .055) break;
      foot = stepFoot(foot, { dirX: dx / d, dirZ: dz / d, speed: 2.6 }, scene, 1 / 60);
    }
    assert.ok(Math.hypot(target.x - foot.x, target.z - foot.z) < .06, JSON.stringify({ target, foot }));
  }
  assert.ok(Math.abs(foot.y - .14) < .01);
  assert.equal(town.eastChesterPlaces.find(b => b.id === site.id).action, 'Read the medical center visitor board');
});
