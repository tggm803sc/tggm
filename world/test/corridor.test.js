import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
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
    ['Exit 82 · Rock Hill', 'NC state line', 'Fort Mill', '721 East Apartments'],
  );
  // The arrival milestone, the guidance arrival anchor, the map zone and the
  // home anchor are one place, not four copies of a z value that can drift.
  const arrival = corridor.homeAnchors.find((anchor) => anchor.id === 'arrive-charlotte');
  const zone = corridor.map.zones.find((entry) => entry.label === '721 East Apartments');
  assert.equal(arrival.z, corridor.arrival.z);
  assert.equal(zone.z, corridor.arrival.z);
  assert.equal(corridor.milestones.at(-1).z, corridor.arrival.z);
  // The anchor belongs to the drive to Charlotte; the return leg ends at the
  // corridor's own gate, not at an apartment gate behind the driver.
  assert.equal(corridor.arrival.destination, 'charlotte');
});

test('the Charlotte approach is clear of skyline colliders', () => {
  const blocking = corridor.colliders.filter(
    (solid) => solid.tag !== 'traffic' && solid.maxZ > 700 && solid.minZ < 918 && solid.maxX > 0.4 && solid.minX < 31.6,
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
