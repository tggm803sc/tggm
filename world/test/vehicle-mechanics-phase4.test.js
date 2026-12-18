/**
 * Phase 4 / Team B: suspension, steering sync, pedal travel, indicators and
 * audio descriptors.
 *
 * Everything here is headless. The motion channel is driven the way the session
 * drives it (one update per frame with a road height per corner), the indicator
 * channel is driven by whole seconds so the flash timing is a documented number
 * rather than a screenshot, and the audio module is asserted on the plain values
 * a runtime would bind to an oscillator.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  createVehicleMotion,
  createSteeringSync,
  applySteeringWheel,
  pedalTravel,
  applyPedals,
  SUSPENSION_DEFAULTS,
} from '../src/world/game/vehicle-motion.js';
import {
  indicatorChannel,
  updateIndicatorLights,
  updateVehicleLighting,
  INDICATOR_DEFAULTS,
} from '../src/world/game/vehicle-lighting.js';
import {
  engineAudio,
  tyreAudio,
  brakeAudio,
  environmentAudio,
  vehicleAudioState,
  AUDIO_DEFAULTS,
} from '../src/world/game/vehicle-audio.js';

const FRAME = 1 / 60;

function node(extra = {}) {
  return {
    rotation: { x: 0, y: 0, z: 0 },
    position: { x: 0, y: 0, z: 0 },
    userData: {},
    ...extra,
  };
}

function rig() {
  return {
    wheels: [
      { spin: node(), steer: node() },
      { spin: node(), steer: node() },
      { spin: node(), steer: null },
      { spin: node(), steer: null },
    ],
    body: node(),
    wheelRadius: 0.34,
    wheelbase: 3,
    track: 1.8,
  };
}

function settle(motion, road, frames = 90) {
  for (let index = 0; index < frames; index += 1) {
    motion.update(FRAME, { speed: 0, road });
  }
  return motion.stats();
}

test('suspension is off by default and moves nothing', () => {
  const motion = createVehicleMotion();
  const target = rig();
  settle(motion, [0.08, 0.08, 0, 0]);
  motion.apply(target);
  const stats = motion.stats();
  assert.deepEqual([stats.wheelFL, stats.wheelFR, stats.wheelRL, stats.wheelRR], [0, 0, 0, 0]);
  assert.equal(target.wheels[0].steer.position.y, 0, 'a stock vehicle keeps its wheel height');
  assert.equal(stats.suspension, 0);
});

test('a bump compresses the wheel and it settles back to rest', () => {
  const motion = createVehicleMotion({ suspension: true });
  const peak = (() => {
    let max = 0;
    for (let index = 0; index < 20; index += 1) {
      motion.update(FRAME, { speed: 0, road: [0.07, 0.07, 0, 0] });
      max = Math.max(max, motion.stats().wheelFL);
    }
    return max;
  })();
  assert.ok(peak > 0.02, `the wheel should travel on a 7 cm bump, got ${peak.toFixed(3)} m`);

  // The road goes flat again: the spring must return to rest, not stay compressed.
  const settled = settle(motion, [0, 0, 0, 0], 240);
  assert.ok(Math.abs(settled.wheelFL) < 0.002, `wheel should settle at rest, got ${settled.wheelFL.toFixed(4)} m`);
});

test('one wheel on a kerb differs from the other side', () => {
  const motion = createVehicleMotion({ suspension: true });
  const stats = settle(motion, [0.06, 0, 0.06, 0], 60);
  assert.ok(stats.wheelFL > 0.02, 'the loaded corner compresses');
  assert.ok(stats.wheelFR < stats.wheelFL / 2, 'the unloaded corner does not');
  assert.ok(Math.abs(stats.wheelFL - stats.wheelRL) < 0.01, 'the same axle matches');
});

test('the wheel never goes past the bump stop or the droop limit', () => {
  const motion = createVehicleMotion({ suspension: true });
  let highest = -Infinity;
  let lowest = Infinity;
  for (let index = 0; index < 120; index += 1) {
    // A 30 cm kerb is far past the stop on purpose.
    motion.update(FRAME, { speed: 0, road: [0.3, 0.3, 0.3, 0.3] });
    const stats = motion.stats();
    const offsets = [stats.wheelFL, stats.wheelFR, stats.wheelRL, stats.wheelRR];
    highest = Math.max(highest, ...offsets);
    lowest = Math.min(lowest, ...offsets);
  }
  assert.ok(highest <= SUSPENSION_DEFAULTS.maxCompression + 1e-9, `compression capped, got ${highest}`);
  assert.ok(lowest >= -SUSPENSION_DEFAULTS.maxDroop - 1e-9, `droop capped, got ${lowest}`);
});

test('the offset is published on the wheel and the mount rest height is captured once', () => {
  const motion = createVehicleMotion({ suspension: true });
  const target = rig();
  target.wheels[0].steer.position.y = 0.34;
  motion.update(FRAME, { speed: 0, road: [0.06, 0, 0, 0] });
  motion.apply(target);
  const first = target.wheels[0].steer.position.y;
  assert.ok(first > 0.34, 'the wheel moves up over the bump');
  assert.equal(target.wheels[0].suspension, motion.stats().wheelFL);
  // A second frame must not treat the already-moved height as the rest height.
  motion.apply(target);
  assert.equal(target.wheels[0].steer.position.y, first);
  assert.equal(target.wheels[0].steer.userData.restY, 0.34);
});

test('steering wheel sync is rate limited and self-centres', () => {
  const sync = createSteeringSync({ lockTurns: 1.5, rate: 7, returnRate: 12 });
  const lock = Math.PI * 1.5;
  sync.update(FRAME, 1);
  assert.ok(Math.abs(sync.angle) <= 7 * FRAME + 1e-9, `rate limited, got ${sync.angle}`);
  for (let index = 0; index < 60; index += 1) sync.update(FRAME, 1);
  assert.ok(Math.abs(sync.angle - lock) < 0.05, 'reaches the lock');

  const held = sync.angle;
  sync.update(FRAME, 0);
  assert.ok(sync.angle < held, 'letting go starts to return');
  for (let index = 0; index < 60; index += 1) sync.update(FRAME, 0);
  assert.ok(Math.abs(sync.angle) < 0.01, 'centres itself');

  const wheel = node();
  applySteeringWheel(wheel, 0.4);
  assert.equal(wheel.rotation.z, 0.4);
});

test('pedal travel is proportional and clamps at full travel', () => {
  const half = pedalTravel({ brake: 0.5, throttle: 0.5 });
  assert.ok(half.brakeAmount === 0.5 && half.throttleAmount === 0.5);
  assert.ok(half.brakeAngle < 0 && half.throttleAngle < 0, 'pedals rotate towards the firewall');
  assert.ok(Math.abs(half.brakeAngle) > Math.abs(half.throttleAngle), 'the brake has more travel');

  const full = pedalTravel({ brake: 2, throttle: -3 });
  assert.equal(full.brakeAmount, 1);
  assert.equal(full.throttleAmount, 0);

  const controls = { brakePedal: node(), accelerator: node() };
  const contacts = { brake: node(), accelerator: node() };
  applyPedals(controls, contacts, full);
  assert.ok(controls.brakePedal.rotation.x < 0);
  assert.equal(controls.accelerator.rotation.x, 0);
  assert.ok(contacts.brake.position.z < 0, 'the toe contact follows the pad');
});

test('indicators flash on the documented period and hazard overrides the side', () => {
  assert.equal(INDICATOR_DEFAULTS.period, 0.72);
  const state = { side: 0, elapsed: 0, on: false, straightFor: 0 };
  let flashes = 0;
  let previous = false;
  for (let index = 0; index < 60; index += 1) {
    const channel = indicatorChannel(state, { dt: 0.05, signal: 1 });
    if (channel.on && !previous) flashes += 1;
    previous = channel.on;
  }
  assert.equal(state.side, 1, 'the stalk latches to the right');
  // Three seconds at a 0.72 s period is about four flashes.
  assert.ok(flashes >= 3 && flashes <= 5, `expected ~4 flashes in 3 s, got ${flashes}`);

  const hazardState = { side: 1, elapsed: 0, on: false, straightFor: 0 };
  const hazard = indicatorChannel(hazardState, { dt: 0.1, signal: 0, hazard: true });
  assert.equal(hazard.side, 0, 'hazards flash both sides');
  assert.equal(hazard.hazard, true);
});

test('the indicator cancels once the car has been straight for a moment', () => {
  const state = { side: 0, elapsed: 0, on: false, straightFor: 0 };
  indicatorChannel(state, { dt: FRAME, signal: 1, steer: 0.4, speed: 12 });
  assert.equal(state.side, 1);
  let cancelled = false;
  for (let index = 0; index < 80; index += 1) {
    const channel = indicatorChannel(state, { dt: FRAME, signal: 0, steer: 0, speed: 12 });
    cancelled = cancelled || channel.cancelled;
  }
  assert.ok(cancelled, 'a lane change does not leave the indicator running');
  assert.equal(state.side, 0);
});

test('the vehicle lighting pass drives the indicator material', () => {
  const material = { color: new THREE.Color('#5a4416') };
  const brakeMaterial = { color: new THREE.Color('#c8242c') };
  const mesh = {
    userData: {
      lighting: {
        decal: { material: { opacity: 0 } },
        spill: { material: { opacity: 0 } },
        tail: brakeMaterial,
        reverse: null,
        rest: new THREE.Color('#d8453a'),
        lit: new THREE.Color('#ff7b6d'),
        brake: 0,
      },
      lights: { indicatorMaterial: material },
    },
  };
  updateVehicleLighting(mesh, { dt: 0.05, brake: 0, signal: 1 });
  const colours = new Set();
  for (let index = 0; index < 40; index += 1) {
    updateVehicleLighting(mesh, { dt: 0.05, brake: 0, signal: 1 });
    colours.add(material.color.getHexString());
  }
  assert.equal(colours.size, 2, `the lamp must flash between two colours, saw ${[...colours]}`);
  assert.ok(mesh.userData.lighting.indicatorState.side === 1);
});

test('audio descriptors stay in range at idle and at the redline', () => {
  const idle = engineAudio({ speed: 0, throttle: 0, running: true });
  assert.equal(idle.running, true);
  assert.ok(idle.rpm >= AUDIO_DEFAULTS.idleRpm - 1, `idle rpm, got ${idle.rpm}`);
  assert.ok(idle.frequency > 0 && idle.frequency < 400, `firing frequency at idle, got ${idle.frequency}`);

  const redline = engineAudio({ speed: 60, throttle: 1, gear: 1, running: true });
  assert.ok(redline.rpm <= AUDIO_DEFAULTS.redlineRpm, 'rpm is clamped to the redline');
  assert.ok(redline.gain > idle.gain, 'more throttle is louder');
  assert.ok(redline.cutoffHz > idle.cutoffHz, 'more load opens the filter');

  const stalled = engineAudio({ speed: 0, running: false });
  assert.equal(stalled.rpm, 0);
  assert.equal(stalled.gain, 0);
});

test('tyre, brake and environment values respond to the state they describe', () => {
  const parked = tyreAudio({ speed: 0, slip: 0 });
  const moving = tyreAudio({ speed: 20, slip: 0.6 });
  assert.ok(parked.gain === 0);
  assert.ok(moving.gain > parked.gain && moving.gain <= 1);

  assert.equal(brakeAudio({ brake: 1, speed: 0 }).squeal, 0, 'a stopped car does not squeal');
  assert.ok(brakeAudio({ brake: 1, speed: 8 }).squeal > 0, 'a hard stop at speed does');

  const still = environmentAudio({ speed: 0 });
  const fast = environmentAudio({ speed: 40 });
  assert.ok(fast.windGain > still.windGain);
  assert.ok(fast.windCutoffHz > still.windCutoffHz);

  const state = vehicleAudioState({ speed: 15, throttle: 0.5, brake: 0.2, slip: 0.1 });
  assert.ok(state.engine && state.tyre && state.brake && state.environment);
  for (const value of [state.engine.gain, state.tyre.gain, state.environment.windGain]) {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
  }
});
