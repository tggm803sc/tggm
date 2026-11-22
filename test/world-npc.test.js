import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NPC_STATE,
  activityAt,
  citizenSnapshot,
  createCitizen,
  routeLength,
  sampleRoute,
  separationFor,
  stepCitizen,
  wrapHour,
} from '../src/world/npc-ai.js';
import { DISTRICT_NPCS, PED_ROUTES, districtColliders, pointInCollider } from '../src/world/data/district.js';

const colliders = districtColliders();
const NIGHT = 21;

function citizenFor(route, index = 0) {
  return createCitizen({
    id: `${route.id}-${index}`,
    name: 'Pedestrian',
    route: route.points,
    speed: route.speed || 1.2,
    distance: index * 9,
    schedule: route.schedule,
    barks: route.barks,
    anchor: route.place,
    seed: index,
  });
}

test('schedules wrap midnight and pick the covering window', () => {
  assert.equal(wrapHour(-1), 23);
  assert.equal(wrapHour(25), 1);
  const schedule = [
    { from: 22, to: 3, state: 'work' },
    { from: 3, to: 22, state: 'walk' },
  ];
  assert.equal(activityAt(schedule, 23).state, 'work');
  assert.equal(activityAt(schedule, 2.5).state, 'work');
  assert.equal(activityAt(schedule, 3).state, 'walk');
  assert.equal(activityAt(schedule, 12).state, 'walk');
});

test('every pedestrian route carries a schedule, a loiter point and barks', () => {
  assert.ok(PED_ROUTES.length >= 6);
  for (const route of PED_ROUTES) {
    assert.ok(route.schedule.length >= 2, `${route.id} has no schedule`);
    assert.ok(route.schedule.some((entry) => entry.state !== NPC_STATE.WALK && entry.at), `${route.id} has no on-location window`);
    assert.ok(route.barks.length >= 3, `${route.id} has no conversation lines`);
    assert.ok(route.place, `${route.id} has no loiter point`);
    assert.ok(!pointInCollider(route.place, colliders), `${route.id} loiters inside a building`);
  }
});

test('walking citizens advance along their route', () => {
  const route = PED_ROUTES[0];
  const citizen = citizenFor(route);
  const start = { ...citizen.position };
  for (let step = 0; step < 90; step += 1) {
    stepCitizen(citizen, { delta: 1 / 60, hour: 12, obstacles: colliders });
  }
  assert.equal(citizen.state, NPC_STATE.WALK);
  assert.ok(Math.hypot(citizen.position.x - start.x, citizen.position.z - start.z) > 0.5);
});

test('night-shift workers walk to their post and stay there', () => {
  const route = PED_ROUTES[0];
  const citizen = citizenFor(route);
  for (let step = 0; step < 3000; step += 1) {
    stepCitizen(citizen, { delta: 1 / 30, hour: NIGHT, obstacles: colliders });
  }
  assert.equal(citizen.state, NPC_STATE.WORK);
  const distance = Math.hypot(citizen.position.x - route.place.x, citizen.position.z - route.place.z);
  assert.ok(distance < 2.5, `worker is ${distance.toFixed(2)} m from the door`);
});

test('proximity conversation fires once, then respects its cooldown', () => {
  const route = PED_ROUTES[0];
  const citizen = citizenFor(route);
  const player = { x: citizen.position.x + 1, z: citizen.position.z };
  const first = stepCitizen(citizen, { delta: 0.1, hour: 12, player, now: 0 });
  assert.equal(citizen.state, NPC_STATE.TALK);
  assert.ok(first.greeting);
  assert.equal(first.greeting.line, route.barks[0]);

  const second = stepCitizen(citizen, { delta: 0.1, hour: 12, player, now: 1 });
  assert.equal(second.greeting, null);

  const later = stepCitizen(citizen, { delta: 0.1, hour: 12, player, now: 20 });
  assert.ok(later.greeting);
  assert.equal(later.greeting.line, route.barks[1]);
});

test('separation pushes overlapping citizens apart', () => {
  const a = { position: { x: 0, z: 0 } };
  const b = { position: { x: 0.2, z: 0 } };
  const push = separationFor(a.position, [a, b]);
  assert.ok(push.x < 0, 'force should point away from the neighbour');
  assert.equal(separationFor(a.position, [a]).x, 0);
});

test('citizens step aside for the van', () => {
  const route = PED_ROUTES[0];
  const citizen = citizenFor(route);
  const van = { x: citizen.position.x + 0.5, z: citizen.position.z };
  stepCitizen(citizen, { delta: 1 / 60, hour: 12, van, obstacles: colliders });
  const distance = Math.hypot(citizen.position.x - van.x, citizen.position.z - van.z);
  assert.ok(distance > 1.5, `citizen stayed ${distance.toFixed(2)} m from the van`);
});

test('pedestrians never end up inside a building at any hour', () => {
  for (const route of PED_ROUTES) {
    const citizens = [0, 1].map((index) => citizenFor(route, index));
    for (const hour of [3, 9, 15, NIGHT]) {
      for (let step = 0; step < 240; step += 1) {
        citizens.forEach((citizen) => stepCitizen(citizen, { delta: 1 / 30, hour, obstacles: colliders, others: citizens }));
      }
      citizens.forEach((citizen) => {
        assert.ok(
          !pointInCollider(citizen.position, colliders),
          `${route.id} is inside a collider at ${hour}:00 (${citizen.position.x.toFixed(1)}, ${citizen.position.z.toFixed(1)})`,
        );
      });
    }
  }
});

test('named characters keep persistent identities and schedules', () => {
  assert.ok(DISTRICT_NPCS.length >= 2);
  for (const npc of DISTRICT_NPCS) {
    assert.ok(npc.id && npc.name && npc.role);
    assert.equal(npc.district, 'midtown');
    assert.ok(npc.workplace, `${npc.id} has no workplace`);
    assert.ok(npc.schedule.length >= 2, `${npc.id} has no schedule`);
    assert.ok(npc.barks.length >= 3, `${npc.id} has no barks`);
    assert.equal(activityAt(npc.schedule, NIGHT).state, NPC_STATE.WORK);
    assert.ok(npc.lines.idle && npc.lines.near);
  }
});

test('route sampling closes the loop and snapshots stay serialisable', () => {
  const route = PED_ROUTES[0];
  const start = sampleRoute(route.points, 0);
  const looped = sampleRoute(route.points, routeLength(route.points));
  assert.ok(Math.abs(start.x - looped.x) < 0.001);
  assert.ok(Math.abs(start.z - looped.z) < 0.001);
  const citizen = citizenFor(route);
  const snapshot = citizenSnapshot(citizen);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
  assert.ok(['idle', 'walk', 'talk', 'work'].includes(snapshot.state));
});
