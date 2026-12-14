import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { createGuidance, milestonesForScene, SCENE_GATES } from '../src/world/geo/guidance.js';
import { auditEnvironment } from '../src/world/game/walkability-gate.js';
import { createTrip, runTrip, completeTrip } from '../src/world/life/travel.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const corridor = buildCorridor({ settings: { dynamicLights: 0 } });

test('the I-77 corridor is a real, gated drivable scene', () => {
  const gate = auditEnvironment('i77-corridor', corridor);
  assert.deepEqual(gate.findings, []);
  assert.equal(corridor.spawn.x, -1.2, 'the player starts beside the car, not on the carriageway');
  assert.ok(corridor.vanSpawn, 'the selected vehicle has a spawn');
  assert.notDeepEqual(corridor.spawn, corridor.vanSpawn);
  assert.ok(corridor.grounds.some((surface) => surface.tag === 'i77-north'));
  assert.ok(corridor.grounds.some((surface) => surface.tag === 'i77-south'));
  assert.ok(corridor.grounds.some((surface) => surface.tag === 'exit-ramp'));
});

test('the corridor has divided carriageways, traffic, a fuel stop and an arrival', () => {
  assert.ok(corridor.traffic.length >= 8, 'traffic is present and moving');
  assert.ok(corridor.homeAnchors.some((anchor) => anchor.id === 'fuel-stop'));
  assert.ok(corridor.fuelStop && corridor.fuelStop.radius >= 10, 'the fuel stop can be used from the car');
  const arrival = corridor.homeAnchors.find((anchor) => anchor.id === 'arrive-charlotte');
  assert.ok(arrival && arrival.z > 900, 'the arrival gate is at the Charlotte end');
  assert.ok(corridor.bounds.maxZ >= 950);
  const before = corridor.traffic[0].z;
  corridor.update(1);
  assert.notEqual(corridor.traffic[0].z, before, 'traffic advances on the world clock');
});

test('the milestones the HUD reads are the places this scene built', () => {
  assert.deepEqual(
    corridor.milestones.map((mark) => mark.label),
    ['Exit 82 · Rock Hill', 'NC state line', 'Fort Mill', '721 East Apartments', 'Exit 78 · Chester · SC-9'],
  );
  // The arrival milestone, the guidance arrival anchor, the map zone and the
  // home anchor are one place, not four copies of a z value that can drift.
  const arrival = corridor.homeAnchors.find((anchor) => anchor.id === 'arrive-charlotte');
  const zone = corridor.map.zones.find((entry) => entry.label === '721 East Apartments');
  assert.equal(arrival.z, corridor.arrival.z);
  assert.equal(zone.z, corridor.arrival.z);
  assert.equal(corridor.milestones.find((mark) => mark.label === '721 East Apartments').z, corridor.arrival.z);
  // The anchor belongs to the drive to Charlotte; the return leg ends at the
  // corridor's own gate, not at an apartment gate behind the driver.
  assert.equal(corridor.arrival.destination, 'charlotte');
});

test('the southbound off-ramp is built, paved and published as a road', () => {
  const ramp = corridor.map.roads.find((road) => road.from?.x === 25 && road.from?.z === 150);
  assert.ok(ramp, 'the ramp is a published road from Exit 78');
  assert.equal(ramp.to.z, 48, 'it lands on the SC-9 pavement');
  assert.ok(corridor.milestones.some((mark) => mark.label.includes('Exit 78')), 'Exit 78 is a milestone');
  assert.ok(corridor.colliders.some((solid) => solid.tag === 'off-ramp-barrier'), 'the ramp has barriers');

  // The return path from the carriageway to the gate must be paved the whole
  // way: this is the 62 m of verge the drive home used to cross.
  const paved = (x, z) =>
    corridor.grounds.some(
      (surface) =>
        surface.top > 0 &&
        x >= surface.minX &&
        x <= surface.maxX &&
        z >= surface.minZ &&
        z <= surface.maxZ,
    );
  for (const [x, z] of [[25, 140], [20, 110], [12, 80], [6, 60], [2.4, 44], [0, 24], [0, 13]]) {
    assert.ok(paved(x, z), `(${x}, ${z}) is on a paved surface, not the verge`);
  }
});

test('the Charlotte approach is clear of skyline colliders', () => {
  const blocking = corridor.colliders.filter(
    (solid) => solid.tag !== 'traffic' && solid.maxZ > 700 && solid.minZ < 918 &&
      ((solid.maxX > 0.4 && solid.minX < 13.6) || (solid.maxX > 18.4 && solid.minX < 31.6)),
  );
  assert.deepEqual(blocking, [], 'no building or scenery collider crosses the carriageway before the gate');
});

test('traffic is solid and brakes for the player instead of driving through them', () => {
  const northbound = corridor.traffic.find((car) => car.direction > 0 && car.speed > 0);
  assert.ok(northbound, 'a moving northbound car exists');
  assert.ok(northbound.collider, 'the car registers a dynamic collider');
  northbound.speed = northbound.baseSpeed;
  const lane = northbound.x;
  corridor.update(0.5, { vehicle: { x: northbound.x, z: northbound.z - 20, speed: 5 } });
  assert.ok(northbound.speed < northbound.baseSpeed, 'the car lifts off instead of closing the gap');
  assert.ok(Math.abs(northbound.x - lane) > 0.5, 'the car pulls out of the player lane instead of parking in it');
  assert.equal(northbound.collider.minZ, northbound.z - northbound.halfLength);
  assert.equal(northbound.collider.maxZ, northbound.z + northbound.halfLength);
});

test('arriving from the manual drive completes the same travel record as the planner', () => {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Corridor Test' }),
    backgroundId: 'graft',
    careerId: 'producer',
  });
  assert.equal(profile.ok, true, profile.errors?.join(' '));
  const save = createCareerSave({ profile: profile.profile, now: 20 }).save;
  const started = createTrip(save, { mode: 'drive' });
  assert.equal(started.ok, true, started.reason);
  const finished = runTrip(started.trip, { stopAtFuel: false });
  assert.equal(finished.arrived, true);
  const done = completeTrip(save, finished);
  assert.equal(done.ok, true, done.reason);
  assert.equal(done.save.world.entry.stage, 'first-apartment');
  assert.equal(done.save.world.life.travel.arrivedCharlotte, true);
  assert.ok(done.save.world.life.travel.visits.includes('charlotte'));
});

test('the southbound ramp matches its published map endpoints', () => {
  const road = corridor.map.roads.find((r) => r.label === 'Exit 78 · Chester');
  const ramp = corridor.root.getObjectByName('sc9-return-ramp');
  assert.ok(road && ramp);
  corridor.root.updateMatrixWorld(true);
  const { width, depth } = ramp.geometry.parameters;
  for (const point of [road.from, road.to]) {
    const local = ramp.worldToLocal(ramp.position.clone().set(point.x, ramp.position.y, point.z));
    assert.ok(Math.abs(local.x) < width / 2);
    assert.ok(Math.abs(local.z) < depth / 2);
  }
});

test('raised median leaves both return crossings physically open', () => {
  const median = corridor.root.children.filter((node) => node.name === 'i77-raised-median');
  assert.equal(median.length, 2);
  for (const [lo, hi] of [[80, 140], [842, 878]]) {
    for (const mesh of median) {
      const half = mesh.geometry.parameters.depth / 2;
      assert.ok(mesh.position.z + half <= lo || mesh.position.z - half >= hi);
    }
  }
});

test('turnaround is paved, mapped and before the Charlotte handoff', () => {
  const road = corridor.map.roads.find((r) => r.label === 'Chester return turnaround');
  const deck = corridor.root.getObjectByName('i77-return-turnaround');
  const surface = corridor.grounds.find((g) => g.tag === 'return-turnaround');
  assert.ok(road && deck && surface);
  assert.ok(surface.maxZ < 908);
  assert.ok(surface.minX <= road.from.x && surface.maxX >= road.to.x);
  assert.equal(deck.position.z, road.from.z);
  assert.equal(deck.geometry.parameters.depth, road.width);
});

/** The drive-home lane: the Exit 78 ramp as the map publishes it. */
const RETURN_LANE = (() => {
  const road = corridor.map.roads.find((r) => r.label === 'Exit 78 · Chester');
  const dx = road.to.x - road.from.x;
  const dz = road.to.z - road.from.z;
  const length = Math.hypot(dx, dz);
  return { road, ux: dx / length, uz: dz / length, nx: -dz / length, nz: dx / length, length };
})();

/** How far a point is from the drive-home centreline, and where along it. */
function returnLaneOffset(x, z) {
  const { from } = RETURN_LANE.road;
  const px = x - from.x;
  const pz = z - from.z;
  return {
    along: px * RETURN_LANE.ux + pz * RETURN_LANE.uz,
    lateral: px * RETURN_LANE.nx + pz * RETURN_LANE.nz,
  };
}

test('nothing solid reaches into the Exit 78 return lane', () => {
  // The live return drive stopped dead on this ramp: the northbound off-ramp's
  // barrier posts cross the drive-home lane, so the van was pushed back out
  // whichever way it was driven. A collider may stand beside the lane, never
  // over it — tested on the nearest corner, which is what the van's bumper
  // meets, not on the collider's centre.
  const halfPavement = RETURN_LANE.road.width / 2;
  const vanReach = 1.15;
  const intruders = [];
  for (const solid of corridor.colliders) {
    const corners = [
      [solid.minX, solid.minZ],
      [solid.maxX, solid.minZ],
      [solid.minX, solid.maxZ],
      [solid.maxX, solid.maxZ],
    ];
    // A collider stands on the lane when its footprint straddles the pavement
    // on both sides; beside it (one side outside) the van drives past.
    const sides = corners.map(([x, z]) => returnLaneOffset(x, z).lateral);
    const reach = returnLaneOffset(
      (solid.minX + solid.maxX) / 2,
      (solid.minZ + solid.maxZ) / 2,
    );
    if (reach.along < -vanReach || reach.along > RETURN_LANE.length + vanReach) continue;
    const straddles = Math.min(...sides) < halfPavement + vanReach && Math.max(...sides) > -(halfPavement + vanReach);
    if (straddles) intruders.push({ tag: solid.tag, along: reach.along, lateral: reach.lateral, sides: sides.map((s) => +s.toFixed(2)) });
  }
  assert.deepEqual(intruders, [], 'no barrier, building or traffic car stands in the drive-home lane');
});

test('a car on the Exit 78 return lane is never wedged', () => {
  // The exact pose the return drive was stuck at, plus every step along the
  // ramp at the lane centre: the solver must accept forward motion at each, so
  // no part of the way home can pin the van.
  const { from, to } = RETURN_LANE.road;
  const steps = 60;
  const tucked = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    // One 60 fps step at cruise: what the van actually asks the solver for.
    const ahead = { x: x + Math.sin(heading) * 0.4, z: z + Math.cos(heading) * 0.4, heading, speed: 24 };
    const resolved = resolveVehicleFootprint(ahead, corridor.colliders, { radius: 1.15, halfLength: 1.3 });
    const moved = Math.hypot(resolved.x - ahead.x, resolved.z - ahead.z);
    const stalled = Math.abs(resolved.speed) < 1;
    if (moved > 0.01 || stalled) tucked.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, moved: +moved.toFixed(2), speed: resolved.speed });
  }
  assert.deepEqual(tucked, [], 'the solver lets the van drive the whole ramp at the lane centre');

  // The reported wedge: x 8.6, z 101, heading south on the ramp.
  const wedged = resolveVehicleFootprint(
    { x: 8.6, z: 101, heading: Math.PI, speed: 0.34 },
    corridor.colliders,
    { radius: 1.15, halfLength: 1.3 },
  );
  assert.ok(Math.abs(wedged.x - 8.6) < 0.01 && Math.abs(wedged.z - 101) < 0.01, 'x 8.6, z 101 is not pushed off the road');
  assert.equal(wedged.impact, 0, 'no impact at the reported wedge point');
});

test('the drive home stays on route all the way down the Exit 78 ramp', () => {
  // The live return drive called the last 80 m "Off route · turn back 70 m"
  // while the car drove straight down the asphalt: the guide only knew the two
  // carriageways as routes and read the ramp and the SC-9 approach as a stray.
  const guide = createGuidance({
    sceneId: 'scene-corridor',
    map: corridor.map,
    milestones: milestonesForScene('scene-corridor', corridor),
    arrival: corridor.arrival,
    gate: SCENE_GATES['scene-corridor'].inbound,
    destination: { id: 'chester', label: 'Chester', finalScene: 'scene-neighborhood' },
  });
  const { from, to } = RETURN_LANE.road;
  const reported = [];
  for (let i = 0; i <= 40; i += 1) {
    const t = i / 40;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    const readout = guide.updateAt(x, z, Math.PI);
    if (readout.offRoute) reported.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, lateral: Math.round(readout.lateral) });
  }
  assert.deepEqual(reported, [], 'the ramp is a road the guide follows, not a stray');

  // And the instruction on the way home is the gate, never an outbound milepost.
  const { x, z } = { x: 8.67, z: 40 };
  const home = guide.updateAt(x, z, Math.PI);
  assert.match(home.instruction, /Chester in \d+ m/);
  assert.doesNotMatch(home.instruction, /Exit 82|Rock Hill|Fort Mill|state line/);
});

test('Exit 82 advance and ramp boards identify the verified streets and stay readable', () => {
  const a = corridor.root.getObjectByName('corridor-sign-exit-82-advance');
  const b = corridor.root.getObjectByName('corridor-sign-exit-82-rock-hill');
  for (const board of [a, b]) {
    assert.match(board.userData.tggSignText, /82 A–C/);
    assert.match(board.userData.tggSignText, /US 21 Cherry Rd/);
    assert.match(board.userData.tggSignText, /SC 161 Celanese Rd/);
    assert.equal(board.material[4].fog, false);
  }
  assert.ok(a.position.z < b.position.z && b.position.z < 480);
});

test('live exit contrast changes only the two sign faces on the existing scene', () => {
  const a = corridor.root.getObjectByName('corridor-sign-exit-82-advance');
  const b = corridor.root.getObjectByName('corridor-sign-exit-82-rock-hill');
  const original = a.material[4];
  assert.equal(corridor.setExitGuideContrast(false), true);
  assert.equal(original.fog, true);
  assert.equal(b.material[4].fog, true);
  assert.equal(corridor.setExitGuideContrast('true'), false);
  assert.equal(original.fog, true);
  assert.equal(corridor.setExitGuideContrast(true), true);
  assert.equal(a.material[4], original);
  assert.equal(original.fog, false);
  assert.equal(b.material[4].fog, false);
});

test('live editor restores foliage, lamp finish and facade without modifying the road', () => {
  const tree = corridor.root.getObjectByName('i77-verge-crowns');
  const trunk = corridor.root.getObjectByName('i77-verge-trunks');
  const store = corridor.root.getObjectByName('i77-fuel-store-facade');
  const lamp = corridor.root.getObjectByName('static-batches').children.find(obj => obj.material?.name === 'i77-lamp-fixture')?.material;
  const before = [tree.scale.y, trunk.scale.y, store.material.color.getHex(), lamp.emissive.getHex()];
  const roads = JSON.stringify(corridor.map.roads);
  const bounds = JSON.stringify(corridor.colliders);
  for (const [target, variant] of [['trees','tall'],['store','brick'],['lamps','white']]) assert.equal(corridor.setCorridorLook(target, variant), true);
  assert.equal(tree.scale.y, 1.22);
  assert.equal(trunk.scale.y, 1.22);
  assert.equal(store.material.color.getHexString(), '9d6248');
  assert.equal(lamp.emissive.getHexString(), '9bb6e4');
  assert.equal(corridor.setCorridorLook('trees', 999), false);
  assert.equal(corridor.setCorridorLook('road', 'new'), false);
  assert.equal(corridor.setCorridorLook('reset', 'default'), true);
  assert.deepEqual([tree.scale.y, trunk.scale.y, store.material.color.getHex(), lamp.emissive.getHex()], before);
  assert.equal(JSON.stringify(corridor.map.roads), roads);
  assert.equal(JSON.stringify(corridor.colliders), bounds);
});

test('corridor refresh reuses verge geometry and gives the existing crown batch varied colors', () => {
  const turf = corridor.root.getObjectByName('i77-textured-turf');
  const crowns = corridor.root.getObjectByName('i77-verge-crowns');
  assert.equal(turf.material.map.name, 'i77-procedural-turf');
  assert.deepEqual([turf.material.map.image.width, turf.material.map.image.height], [64,64]);
  assert.equal(turf.geometry.parameters.width, 320);
  assert.equal(crowns.isInstancedMesh, true);
  assert.equal(crowns.instanceColor.count, crowns.count);
  assert.ok(new Set(crowns.instanceColor.array).size > 4);
});

test('private traffic presets change pace without replacing colliders or affecting route geometry', () => {
  const authored = corridor.traffic.map(car => car.authoredSpeed);
  const objects = [...corridor.colliders];
  const roads = JSON.stringify(corridor.map.roads);
  assert.equal(corridor.setCorridorLook('traffic', 'free-flow'), true);
  const free = corridor.traffic.map(car => car.baseSpeed);
  assert.equal(corridor.setCorridorLook('traffic', 'busy'), true);
  assert.ok(corridor.traffic.every((car, i) => car.baseSpeed < free[i]));
  assert.equal(corridor.setCorridorLook('traffic', 'warp'), false);
  assert.equal(corridor.setCorridorLook('reset', 'default'), true);
  assert.deepEqual(corridor.traffic.map(car => car.baseSpeed), authored);
  assert.ok(corridor.colliders.every((x,i)=> x === objects[i]));
  assert.equal(JSON.stringify(corridor.map.roads), roads);
});
