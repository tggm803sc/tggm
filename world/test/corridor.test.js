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
  const arrival = corridor.homeAnchors.find((anchor) => anchor.id === 'arrive-charlotte');
  assert.ok(arrival && arrival.z > 900, 'the arrival gate is at the Charlotte end');
  assert.ok(corridor.bounds.maxZ >= 950);
  const before = corridor.traffic[0].z;
  corridor.update(1);
  assert.notEqual(corridor.traffic[0].z, before, 'traffic advances on the world clock');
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
