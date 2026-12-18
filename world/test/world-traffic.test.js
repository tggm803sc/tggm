import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIGNAL_CYCLE,
  aheadDistance,
  axisForHeading,
  createTrafficAI,
  createTrafficLightSystem,
  lawViolation,
  laneBlockedAhead,
  phaseAt,
  signalStateAt,
} from '../src/world/traffic-ai.js';
import { INTERSECTIONS, TRAFFIC_LANES, districtColliders, loopLength, sampleLoop } from '../src/world/data/district.js';

// A closed rectangular loop with one straight approach through (0, 0).
const STRAIGHT_LANE = {
  id: 'test-loop',
  speed: 12,
  cars: 1,
  points: [
    { x: 0, z: -60 },
    { x: 0, z: 60 },
    { x: 10, z: 60 },
    { x: 10, z: -60 },
  ],
};
const TEST_INTERSECTION = { id: 'test-meridian', name: 'Test / Meridian', x: 0, z: 0 };
const STEP = 1 / 60;

function run(ai, seconds, context = {}, step = STEP) {
  const ticks = Math.round(seconds / step);
  for (let i = 0; i < ticks; i += 1) ai.update(step, context);
  return ai.cars[0];
}

test('all six Midtown intersections run exclusive signal phases', () => {
  assert.equal(INTERSECTIONS.length, 6);
  const system = createTrafficLightSystem(INTERSECTIONS);

  for (const intersection of system.intersections) {
    const seen = { z: new Set(), x: new Set() };
    for (let t = 0; t < SIGNAL_CYCLE; t += 0.25) {
      const z = phaseAt(t, 'z', intersection.offset);
      const x = phaseAt(t, 'x', intersection.offset);
      seen.z.add(z);
      seen.x.add(x);
      assert.notEqual(z === 'green' && x === 'green', true, `${intersection.id} cannot give both axes green at ${t}`);
      assert.ok(['green', 'amber', 'red'].includes(z));
      assert.ok(['green', 'amber', 'red'].includes(x));
    }
    assert.equal(seen.z.size, 3, `${intersection.id} shows green, amber and red on the avenue`);
    assert.equal(seen.x.size, 3, `${intersection.id} shows green, amber and red on the cross street`);
  }

  const snapshots = system.stateAt(0, 'z');
  assert.equal(snapshots.length, 6);
  assert.ok(snapshots.every((state) => state.id && state.z && state.x));
});

test('a red light stops a car before the stop line and green releases it', () => {
  // 13.5 s is the start of the cross-street green, so the avenue is red.
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 13.5,
    spawns: [{ laneIndex: 0, distance: 0, speed: 12 }],
  });
  const car = run(ai, 6);
  assert.equal(car.reason, 'signal');
  assert.equal(car.speed, 0);
  assert.ok(car.z <= -8.5 && car.z > -10.5, `car stopped at z=${car.z.toFixed(2)} instead of the line`);

  // The avenue stays red until 24 s and then turns green.
  run(ai, 4.6);
  assert.ok(Math.abs(car.speed) < 0.5, 'car waits through the rest of the red');
  run(ai, 3.2);
  assert.ok(car.z > -5, `car pulled away from the line (z=${car.z.toFixed(2)})`);
});

test('green-light traffic drives through the intersection', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 0, speed: 12 }],
  });
  const car = run(ai, 6);
  assert.ok(car.z > 0, `car crossed the intersection (z=${car.z.toFixed(2)})`);
  assert.ok(car.speed > 4, 'car keeps moving on green');
});

test('following traffic keeps a safe gap behind a slower car', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [
      { laneIndex: 0, distance: 38, speed: 10 },
      { laneIndex: 0, distance: 30, speed: 10 },
    ],
  });
  const [leader, follower] = ai.cars;
  let minGap = Infinity;
  let minSpeed = Infinity;
  for (let i = 0; i < 6 * 60; i += 1) {
    ai.update(STEP, {});
    const gap = aheadDistance(follower.distance, leader.distance, follower.length);
    minGap = Math.min(minGap, gap);
    minSpeed = Math.min(minSpeed, follower.speed);
  }
  assert.ok(minGap >= 5.5, `cars overlapped (min centre gap ${minGap.toFixed(2)} m)`);
  assert.ok(minSpeed < 6, 'the follower actually slowed for the leader');
});

test('cars stop for a pedestrian in the carriageway', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  const pedestrian = { x: 0, z: -10 };
  let minGap = Infinity;
  for (let i = 0; i < 8 * 60; i += 1) {
    ai.update(STEP, { peds: [pedestrian] });
    const car = ai.cars[0];
    minGap = Math.min(minGap, Math.hypot(car.x - pedestrian.x, car.z - pedestrian.z));
  }
  const car = ai.cars[0];
  assert.ok(car.speed < 0.2, `car speed ${car.speed}`);
  assert.ok(minGap > 1.5, `car came within ${minGap.toFixed(2)} m of the pedestrian`);
  assert.equal(car.reason, 'pedestrian');
});

test('a parked cargo van blocks the lane and becomes a solid obstacle box', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  const van = { x: 0, z: -10, heading: 0, speed: 0 };
  for (let i = 0; i < 8 * 60; i += 1) ai.update(STEP, { van });
  const car = ai.cars[0];
  assert.ok(car.speed < 0.2, `car speed ${car.speed}`);
  assert.ok(car.z <= van.z - 7.5, `car stopped ${(van.z - car.z).toFixed(2)} m behind the van`);
  assert.equal(car.reason, 'van');

  const boxes = ai.obstacleBoxes();
  assert.equal(boxes.length, 1);
  assert.ok(boxes[0].minX <= car.x && boxes[0].maxX >= car.x);
  assert.ok(car.z >= boxes[0].minZ - 2 && car.z <= boxes[0].maxZ + 2);
});

test('buildings and parked cars stop a car before it reaches the box', () => {
  const box = { minX: -3, maxX: 3, minZ: -12, maxZ: -10, tag: 'parked-or-wall' };
  const blocked = laneBlockedAhead(STRAIGHT_LANE.points, 30, [box]);
  assert.ok(blocked, 'the lane scan finds the obstacle');

  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  for (let i = 0; i < 8 * 60; i += 1) ai.update(STEP, { obstacles: [box] });
  const car = ai.cars[0];
  assert.ok(car.speed < 0.2, `car speed ${car.speed}`);
  assert.ok(car.z + 2.15 < box.minZ, `car nose at ${(car.z + 2.15).toFixed(2)} passed the box at ${box.minZ}`);
  assert.equal(car.reason, 'obstacle');
});

test('Midtown lane centre lines are clear of every building and parked car', () => {
  const colliders = districtColliders();
  for (const lane of TRAFFIC_LANES) {
    const length = loopLength(lane.points);
    for (let d = 0; d < length; d += 1) {
      const point = sampleLoop(lane.points, d);
      const inside = colliders.some(
        (box) => point.x >= box.minX && point.x <= box.maxX && point.z >= box.minZ && point.z <= box.maxZ,
      );
      assert.equal(inside, false, `${lane.id} drives through a collider at ${point.x.toFixed(1)}, ${point.z.toFixed(1)}`);
    }
  }
});

test('traffic lanes serve all six Midtown intersections on the right axis', () => {
  const ai = createTrafficAI({ lanes: TRAFFIC_LANES, intersections: INTERSECTIONS });
  const approaches = ai.cars.flatMap((car) => car.approaches);
  assert.ok(approaches.length >= 9, `only ${approaches.length} intersection approaches were detected`);
  approaches.forEach((entry) => {
    assert.ok(['x', 'z'].includes(entry.axis), `${entry.intersection.id} has no axis`);
    assert.ok(entry.setback > 0);
  });
  const approached = new Set(approaches.map((entry) => entry.intersection.id));
  INTERSECTIONS.forEach((intersection) => {
    assert.ok(approached.has(intersection.id), `${intersection.id} is approached by traffic`);
  });

  // Avenue lanes are z-axis approaches; cross-street lanes are x-axis.
  const meridian = ai.cars.filter((car) => car.laneId.startsWith('meridian'));
  assert.ok(meridian.length > 0);
  assert.ok(meridian.every((car) => car.approaches.every((entry) => entry.axis === 'z')));
  const eighth = ai.cars.filter((car) => car.laneId === '8th-loop');
  assert.ok(eighth.length > 0);
  assert.ok(eighth.every((car) => car.approaches.every((entry) => entry.axis === 'x')));
  assert.equal(axisForHeading(0), 'z');
  assert.equal(axisForHeading(Math.PI / 2), 'x');
});

test('cornering slows the car and turns the heading gradually', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 90, speed: 12 }],
  });
  const car = ai.cars[0];
  let minCornerSpeed = Infinity;
  let maxTurnStep = 0;
  let previous = car.heading;
  for (let i = 0; i < 8 * 60; i += 1) {
    ai.update(STEP, {});
    maxTurnStep = Math.max(maxTurnStep, Math.abs(car.heading - previous));
    previous = car.heading;
    if (car.distance > 108 && car.distance < 132) minCornerSpeed = Math.min(minCornerSpeed, car.speed);
  }
  assert.ok(minCornerSpeed < 6, `corner speed was ${minCornerSpeed.toFixed(2)} m/s`);
  assert.ok(maxTurnStep <= (1.8 + 2.2) * STEP + 1e-6, `heading jumped ${maxTurnStep.toFixed(4)} rad in one tick`);
  assert.ok(car.heading > 1.2, `car turned onto the next leg (heading ${car.heading.toFixed(2)})`);
});

test('traffic behaves identically at 60 fps, 20 fps and uneven deltas', () => {
  const makeAI = () =>
    createTrafficAI({
      lanes: [STRAIGHT_LANE],
      intersections: [TEST_INTERSECTION],
      now: 13.5,
      spawns: [
        { laneIndex: 0, distance: 0, speed: 12 },
        { laneIndex: 0, distance: 120, speed: 10 },
      ],
    });
  const context = { peds: [{ x: 0, z: -6 }], van: { x: 0, z: 40, heading: 0, speed: 0 } };
  const sixty = makeAI();
  const twenty = makeAI();
  const uneven = makeAI();

  for (let i = 0; i < 180; i += 1) sixty.update(1 / 60, context);
  for (let i = 0; i < 60; i += 1) twenty.update(1 / 20, context);
  const pattern = [0.1, 0.05, 0.02, 0.03, 0.1, 0.2];
  let elapsed = 0;
  while (elapsed < 3 - 1e-9) {
    for (const delta of pattern) {
      if (elapsed >= 3 - 1e-9) break;
      uneven.update(delta, context);
      elapsed += delta;
    }
  }

  // The clocks start at the forced red phase (13.5 s) and must all advance 3 s.
  assert.ok(Math.abs(sixty.time - 16.5) < 0.02, `60 fps simulated ${(sixty.time - 13.5).toFixed(3)} s`);
  assert.ok(Math.abs(twenty.time - 16.5) < 0.02, `20 fps simulated ${(twenty.time - 13.5).toFixed(3)} s`);
  assert.ok(Math.abs(uneven.time - 16.5) < 0.02, `uneven simulated ${(uneven.time - 13.5).toFixed(3)} s`);
  sixty.cars.forEach((car, index) => {
    assert.ok(Math.abs(car.distance - twenty.cars[index].distance) < 1e-6, `car ${index} distance differs at 20 fps`);
    assert.ok(Math.abs(car.speed - twenty.cars[index].speed) < 1e-6, `car ${index} speed differs at 20 fps`);
    assert.ok(Math.abs(car.distance - uneven.cars[index].distance) < 1e-6, `car ${index} distance differs on uneven deltas`);
  });
});

test('traffic brakes for the player on foot and stops short of them', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  const player = { x: 0, z: -10 };
  let minGap = Infinity;
  for (let i = 0; i < 8 * 60; i += 1) {
    ai.update(STEP, { player });
    const car = ai.cars[0];
    minGap = Math.min(minGap, Math.hypot(car.x - player.x, car.z - player.z));
  }
  const car = ai.cars[0];
  assert.ok(car.speed < 0.2, `car speed ${car.speed}`);
  assert.equal(car.reason, 'player');
  assert.ok(car.waiting, 'the car is reported as waiting for the player');
  assert.ok(minGap > 6, `car came within ${minGap.toFixed(2)} m of the player on foot`);
});

test('a car that cannot stop in time never drives through the player', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    // 5 m of room at 12 m/s: braking alone needs 8.5 m, so the hard contact
    // guard is the only thing that can keep the player out of the bonnet.
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  const player = { x: 0, z: -25 };
  let minGap = Infinity;
  let closestZ = -Infinity;
  for (let i = 0; i < 4 * 60; i += 1) {
    ai.update(STEP, { player });
    const car = ai.cars[0];
    minGap = Math.min(minGap, Math.hypot(car.x - player.x, car.z - player.z));
    closestZ = Math.max(closestZ, car.z);
  }
  assert.ok(closestZ < player.z, `car centre reached z=${closestZ.toFixed(2)}, past the player at ${player.z}`);
  assert.ok(minGap >= 2.4, `car overlapped the player (min centre gap ${minGap.toFixed(2)} m)`);
});

test('a player on the pavement does not stop the lane', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  const player = { x: 10.5, z: -10 };
  for (let i = 0; i < 6 * 60; i += 1) ai.update(STEP, { player });
  const car = ai.cars[0];
  assert.ok(car.z > 20, `car only reached z=${car.z.toFixed(2)} beside a kerbside player`);
  assert.notEqual(car.reason, 'player');
});

test('the lane resumes once the player steps out of the road', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [{ laneIndex: 0, distance: 30, speed: 12 }],
  });
  const player = { x: 0, z: -10 };
  for (let i = 0; i < 5 * 60; i += 1) ai.update(STEP, { player });
  assert.ok(ai.cars[0].speed < 0.2, 'car waits while the player blocks the lane');
  for (let i = 0; i < 6 * 60; i += 1) ai.update(STEP, {});
  assert.ok(ai.cars[0].z > -5, `lane stayed blocked after the player left (z=${ai.cars[0].z.toFixed(2)})`);
});

test('a car waits outside a junction that has not cleared, even on green', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [
      // Stopped dead in the middle of the crossing.
      { laneIndex: 0, distance: 60, speed: 0 },
      { laneIndex: 0, distance: 30, speed: 12 },
    ],
  });
  ai.cars[0].cruise = 0;
  for (let i = 0; i < 8 * 60; i += 1) ai.update(STEP, {});
  const car = ai.cars[1];
  assert.equal(car.reason, 'junction');
  assert.ok(car.speed < 0.2, `car speed ${car.speed}`);
  assert.ok(car.z <= -8.5, `car entered the blocked junction at z=${car.z.toFixed(2)}`);
});

test('cars never overlap when the leader emergency-stops for a pedestrian', () => {
  const ai = createTrafficAI({
    lanes: [STRAIGHT_LANE],
    intersections: [TEST_INTERSECTION],
    now: 0,
    spawns: [
      { laneIndex: 0, distance: 45, speed: 12 },
      { laneIndex: 0, distance: 39, speed: 12 },
    ],
  });
  const [leader, follower] = ai.cars;
  let minGap = Infinity;
  for (let i = 0; i < 6 * 60; i += 1) {
    const context = i > 60 ? { peds: [{ x: leader.x, z: leader.z + 9 }] } : {};
    ai.update(STEP, context);
    minGap = Math.min(minGap, aheadDistance(follower.distance, leader.distance, follower.length));
  }
  assert.ok(minGap >= 4.5, `cars overlapped (min centre gap ${minGap.toFixed(2)} m)`);
});

test('a car blocked by a stopped vehicle changes to a clear parallel lane', () => {
  const lanes = [
    { ...STRAIGHT_LANE, id: 'lane-a', points: [{ x: 0, z: -60 }, { x: 0, z: 60 }, { x: 2, z: 60 }, { x: 2, z: -60 }] },
    { ...STRAIGHT_LANE, id: 'lane-b', points: [{ x: 3.6, z: -60 }, { x: 3.6, z: 60 }, { x: 5.6, z: 60 }, { x: 5.6, z: -60 }] },
  ];
  const ai = createTrafficAI({
    lanes,
    intersections: [],
    spawns: [
      { laneIndex: 0, distance: 40, speed: 0 },
      { laneIndex: 0, distance: 25, speed: 8 },
    ],
  });
  ai.cars[0].cruise = 0;
  for (let i = 0; i < 12 * 60; i += 1) ai.update(STEP, {});
  const car = ai.cars[1];
  assert.equal(car.laneIndex, 1, 'the blocked car moved into the parallel lane');
  assert.equal(car.laneId, 'lane-b');
  assert.ok(Math.abs(car.x - 3.6) < 0.6, `car sits at x=${car.x.toFixed(2)} instead of the new lane centre`);
  assert.ok(car.speed > 3, `car did not recover speed (${car.speed.toFixed(2)} m/s)`);
});

test('player law checks flag red-light running and speeding only in the junction', () => {
  const system = createTrafficLightSystem([TEST_INTERSECTION]);
  const base = { system, time: 14, intersections: [TEST_INTERSECTION] };
  const red = lawViolation({ x: 0, z: 0, heading: 0, speed: 8 }, base);
  assert.equal(red?.type, 'red-light');
  assert.equal(red.intersectionId, 'test-meridian');
  assert.equal(lawViolation({ x: 0, z: 0, heading: Math.PI / 2, speed: 8 }, base), null, 'cross street is green at 14 s');
  assert.equal(lawViolation({ x: 0, z: 40, heading: 0, speed: 8 }, base), null, 'outside the junction there is no red-light rule');
  assert.equal(lawViolation({ x: 0, z: 40, heading: 0, speed: 22 }, base)?.type, 'speeding');
  assert.equal(lawViolation({ x: 0, z: 0, heading: 0, speed: 0.4 }, base), null, 'a stopped car is not a violation');
});

test('signal helpers use the documented cycle', () => {
  assert.equal(phaseAt(0, 'z'), 'green');
  assert.equal(phaseAt(0, 'x'), 'red');
  assert.equal(phaseAt(14, 'x'), 'green');
  assert.equal(phaseAt(14, 'z'), 'red');
  assert.equal(phaseAt(23.5, 'z'), 'red');
  assert.equal(phaseAt(23.5, 'x'), 'red');
  const system = createTrafficLightSystem([TEST_INTERSECTION]);
  assert.equal(signalStateAt(system, 0, 'z', system.intersections[0]), 'green');
  assert.equal(signalStateAt(system, 14, 'z', system.intersections[0]), 'red');
});
