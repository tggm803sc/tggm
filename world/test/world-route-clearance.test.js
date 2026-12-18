import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_ANCHORS, HOME_ROOMS } from '../src/world/game/family-home.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';

const PLAYER_RADIUS = 0.35;

function inside(collider, x, z, pad = 0) {
  return x > collider.minX - pad && x < collider.maxX + pad && z > collider.minZ - pad && z < collider.maxZ + pad;
}

/** Distance from a point to a collider rectangle, zero when inside. */
function clearance(collider, x, z) {
  const dx = Math.max(collider.minX - x, 0, x - collider.maxX);
  const dz = Math.max(collider.minZ - z, 0, z - collider.maxZ);
  return Math.hypot(dx, dz);
}

function clearFloorAt(colliders, x, z, radius = PLAYER_RADIUS) {
  return colliders.every((collider) => clearance(collider, x, z) >= radius);
}

test('every family-home interaction anchor stands on clear floor', () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 2 } });
  // The bed is the one deliberate exception: you use it lying on it.
  for (const id of ['dress', 'pack', 'gear', 'family', 'breakfast', 'door']) {
    const anchor = HOME_ANCHORS.find((row) => row.id === id);
    assert.ok(anchor, `${id} exists`);
    assert.ok(
      clearFloorAt(home.colliders, anchor.x, anchor.z),
      `${id} at (${anchor.x}, ${anchor.z}) is not inside furniture or a wall`,
    );
    assert.ok(HOME_ROOMS.some((room) => inside(room, anchor.x, anchor.z)), `${id} is inside a room`);
  }
});

test('the kitchen doorway has a capsule-wide walking line', () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 2 } });
  // Table leaves z 5.2; the hall wall starts at z 6.2. The centre of that gap
  // must still clear the player's radius on both sides.
  for (const x of [3, 5.3, 7.8]) {
    assert.equal(clearFloorAt(home.colliders, x, 5.7), true, `kitchen doorway line at x=${x} is walkable`);
  }
  assert.equal(clearFloorAt(home.colliders, 3, 6.4), false, 'the hall wall still blocks the far edge');
  assert.equal(clearFloorAt(home.colliders, 5.3, 5.3), false, 'the table still blocks the near edge');
});

test('Apartment 2B recording-corner anchor stands in front of the desk', () => {
  const apartment = buildApartments({ settings: { dynamicLights: 2 } });
  const anchor = apartment.homeAnchors.find((row) => row.id === 'studio');
  assert.ok(anchor);
  assert.equal(clearFloorAt(apartment.colliders, anchor.x, anchor.z), true, 'studio anchor is standable');
  assert.ok(
    apartment.apartmentRooms.some((room) => inside(room, anchor.x, anchor.z)),
    'studio anchor is inside unit 2B',
  );
});

test('the continuous runner\'s 2B route is walkable end to end', () => {
  const apartment = buildApartments({ settings: { dynamicLights: 2 } });
  // Mirrors scripts/acceptance-continuous.mjs after the 2B door. The old route
  // cut the re-entrant corner at x = 18 / z = -4 and aimed behind the studio
  // desk; this is the route the runner now walks, checked with the player's own
  // radius so a blocked waypoint fails here instead of as a browser timeout.
  const route = [
    [5.9, -6.0, 'hall'],
    [15.4, -6.8, '2B door'],
    [14.8, -3.2, '2B opening'],
    [16.7, -2.6, 'studio east'],
    [16.4, -0.4, 'studio aisle'],
    [15.2, -0.4, 'recording corner'],
  ];
  for (const [x, z, label] of route) {
    assert.equal(clearFloorAt(apartment.colliders, x, z), true, `${label} (${x}, ${z}) is walkable`);
  }
  for (let i = 0; i < route.length - 1; i += 1) {
    const [ax, az, from] = route[i];
    const [bx, bz, to] = route[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      assert.equal(
        clearFloorAt(apartment.colliders, x, z),
        true,
        `${from} → ${to} is blocked at (${x.toFixed(2)}, ${z.toFixed(2)})`,
      );
    }
  }
});

test('the 2B hall and unit doorway are walkable on the normal route', () => {
  const apartment = buildApartments({ settings: { dynamicLights: 2 } });
  for (const [x, z, label] of [
    [5.6, -6, 'hall after the office door'],
    [15.4, -6.8, '2B door in the hall'],
    [15.4, -4.8, 'unit threshold'],
    [14.8, -0.4, 'recording corner'],
  ]) {
    assert.equal(clearFloorAt(apartment.colliders, x, z), true, `${label} is walkable`);
  }
});
