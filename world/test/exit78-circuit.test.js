import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXIT78_CIRCUIT, circuitGhost, circuitLength, crossedCircuitGate, onCircuit } from '../src/world/exit78-circuit.js';
import { exit78Receipt } from '../src/world/exit78-race.js';
import { driveTrial, startTrial } from '../src/world/game/exit78-drive.js';
import { beginRivalRace, settleRivalRace } from '../src/world/act2-rival-race.js';
import { createCareerSave } from '../src/world/save.js';

const dt = 1 / 60;
const runCircuit = ({ tuned = false, rolling = false } = {}) => {
  let attempt = startTrial({ route: EXIT78_CIRCUIT.id, tuned, rolling });
  if (rolling) for (let i = 0; i < 38; i++) attempt = driveTrial(attempt, { accelerate: true }, dt);
  attempt = driveTrial(attempt, { accelerate: true, flash: true }, dt);
  let distance = 0;
  for (let i = 0; i < 6000 && attempt.race.phase === 'running'; i++) {
    // A simple keyboard-only lap keeps this an authored physical route, not a
    // scripted pose change: the simulation must integrate every frame itself.
    const { car } = attempt;
    let bestDistance = Infinity, nextDistance = distance;
    for (let step = -2; step <= 7; step += .25) {
      const at = Math.max(0, Math.min(circuitLength, distance + step));
      const p = circuitGhost(at / circuitLength, 0);
      const error = Math.hypot(car.x - p.x, car.z - p.z);
      if (error < bestDistance) { nextDistance = at; bestDistance = error; }
    }
    distance = Math.max(distance, nextDistance);
    const ahead = distance + 7;
    const p = ahead <= circuitLength ? circuitGhost(ahead / circuitLength, 0)
      : { x: EXIT78_CIRCUIT.start.x, z: EXIT78_CIRCUIT.start.z - ahead + circuitLength };
    const desired = Math.atan2(p.x - car.x, p.z - car.z);
    const steer = Math.atan2(Math.sin(desired - car.heading), Math.cos(desired - car.heading));
    attempt = driveTrial(attempt, { accelerate: car.speed < 15, brake: car.speed > 15.5,
      left: steer > .045, right: steer < -.045 }, dt);
  }
  return attempt.race;
};

test('physical keyboard driving steers around both bends and completes one full lap', () => {
  const race = runCircuit();
  assert.equal(race.phase, 'finished');
  const receipt = exit78Receipt(race);
  assert.equal(receipt.checkpointCount, 5);
  assert.equal(receipt.event, EXIT78_CIRCUIT.id);
  assert.ok(receipt.milliseconds < 31_000);
  assert.ok(receipt.milliseconds > 10_000);
});

test('infield shortcuts, reverse gate travel and off-track crossings are invalid', () => {
  const west = { x: 51, z: 105 }, east = { x: 59, z: 105 };
  assert.equal(crossedCircuitGate(west, east, 1), true);
  assert.equal(crossedCircuitGate(east, west, 1), false);
  assert.equal(crossedCircuitGate({ ...west, z: 116 }, { ...east, z: 116 }, 1), false);
  assert.equal(onCircuit({ x: 55, z: 165 }), false);
  let attempt = driveTrial(startTrial({ route: EXIT78_CIRCUIT.id }), { flash: true }, dt);
  for (let i = 0; i < 600 && attempt.race.phase === 'running'; i++) {
    attempt = driveTrial(attempt, { accelerate: true, right: true }, dt);
  }
  assert.equal(attempt.race.phase, 'aborted');
  assert.equal(exit78Receipt(attempt.race), null);
});

test('only a completed rolling lap can beat the named circuit boss; another route cannot transfer the stake', () => {
  const { save } = createCareerSave({ profile: { id: 'jordan', name: 'Jordan', careerId: 'music-producer' }, now: 10 });
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  const { ticket } = beginRivalRace(save, { rivalId: 'switchback', kind: 'stem', stakeId: 'jordan-midnight', confirmed: true },
    { storage, id: 'lap-one', at: 20 });
  assert.equal(ticket.route, EXIT78_CIRCUIT.id);
  const race = runCircuit({ tuned: true, rolling: true });
  const before = JSON.stringify(save.world);
  for (const receipt of [{ ...race, route: 'exit78-closed-trial', gate: 3 },
    { ...race, gate: 4 }, { ...race, rollingStarted: false, phase: 'aborted' }]) {
    assert.equal(settleRivalRace(save, ticket, receipt).ok, false);
  }
  assert.equal(JSON.stringify(save.world), before);
  const result = settleRivalRace(save, ticket, race);
  assert.equal(result.outcome, 'won');
  assert.equal(result.result.route, EXIT78_CIRCUIT.id);
  assert.deepEqual(result.save.world.midnightRivals.stems, ['jordan-midnight', 'switchback-last-lap']);
  assert.equal(settleRivalRace(result.save, ticket, race).already, true);
});
