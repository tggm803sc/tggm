/**
 * Driver controls and the vehicle audio binding.
 *
 * The cockpit pedals are measured from `pedalTravel` (the same numbers the
 * mechanical layer owns) and `animateVanControls` is their only writer. The
 * audio side drives the engine, tyre and brake descriptors from `vehicle-audio`
 * onto real WebAudio nodes, verified here against a fake context so the binding
 * is asserted on node values rather than on the descriptor alone.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { animateVanControls, makeVan } from '../src/world/game/meshes.js';
import { pedalTravel } from '../src/world/game/vehicle-motion.js';
import { createAudio } from '../src/world/game/audio.js';

const dom = installDom();
after(() => dom.restore());

const REST = -0.18;

function parameter(value = 0) {
  return {
    value,
    setValueAtTime(next) {
      this.value = next;
    },
    setTargetAtTime(next) {
      this.value = next;
    },
    exponentialRampToValueAtTime(next) {
      this.value = next;
    },
  };
}

function fakeContext() {
  const nodes = [];
  const context = {
    state: 'running',
    sampleRate: 100,
    currentTime: 0,
    destination: { connect() {} },
    resume() {
      return Promise.resolve();
    },
    close() {},
    createGain() {
      const node = { gain: parameter(1), connect(target) { return target; },
        disconnect() { this.disconnected = true; } };
      nodes.push(node);
      return node;
    },
    createOscillator() {
      const node = {
        type: 'sine',
        frequency: parameter(440),
        connect(target) { return target; },
        disconnect() { this.disconnected = true; },
        start() { this.started = true; },
        stop() { this.stopped = true; },
      };
      nodes.push(node);
      return node;
    },
    createBiquadFilter() {
      const node = {
        type: 'lowpass',
        frequency: parameter(350),
        Q: parameter(1),
        connect(target) { return target; },
        disconnect() { this.disconnected = true; },
      };
      nodes.push(node);
      return node;
    },
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      const node = {
        buffer: null,
        loop: false,
        connect(target) { return target; },
        disconnect() { this.disconnected = true; },
        start() { this.started = true; },
        stop() { this.stopped = true; },
      };
      nodes.push(node);
      return node;
    },
  };
  context.nodes = nodes;
  return context;
}

test('the cockpit pedals are driven through pedal travel with one writer', () => {
  const van = makeVan();
  const controls = van.userData.controls;
  const contacts = van.userData.pedalContacts;
  const authoredBrakeZ = contacts.brake.position.z;
  const authoredAcceleratorZ = contacts.accelerator.position.z;

  animateVanControls(van, { steer: 0, throttle: 0, brake: 0, speed: 0 });
  assert.equal(controls.accelerator.rotation.x, REST, 'a released accelerator keeps the authored rest angle');
  assert.equal(controls.brakePedal.rotation.x, REST, 'a released brake keeps the authored rest angle');
  assert.equal(contacts.brake.position.z, authoredBrakeZ, 'a released pedal leaves the toe on the pad face');
  assert.equal(contacts.accelerator.position.z, authoredAcceleratorZ, 'and the accelerator contact too');

  const travel = pedalTravel({ brake: 1, throttle: 1 });
  animateVanControls(van, { steer: 0.5, throttle: 1, brake: 1, speed: 6 });
  assert.ok(
    Math.abs(controls.accelerator.rotation.x - (REST + travel.throttleAngle)) < 1e-9,
    'the accelerator throw is exactly the mechanical travel',
  );
  assert.ok(
    Math.abs(controls.brakePedal.rotation.x - (REST + travel.brakeAngle)) < 1e-9,
    'the brake throw is exactly the mechanical travel',
  );
  assert.ok(
    Math.abs(contacts.brake.position.z - (authoredBrakeZ - travel.brakeOffset)) < 1e-9,
    'the brake toe contact rides the pad',
  );
  assert.ok(
    Math.abs(contacts.accelerator.position.z - (authoredAcceleratorZ - travel.throttleOffset)) < 1e-9,
    'the accelerator toe contact rides the pad',
  );

  animateVanControls(van, { steer: 0, throttle: 0, brake: 0, speed: 0 });
  assert.equal(controls.brakePedal.rotation.x, REST, 'releasing the pedal returns the pad to rest');
  assert.equal(contacts.brake.position.z, authoredBrakeZ, 'and the toe contact with it');
});

test('a caller that already stepped the rig presents controls without a second step', () => {
  const van = makeVan();
  animateVanControls(van, { throttle: 0.5, motion: false });
  assert.equal(van.userData.motionState, undefined, 'motion:false neither creates nor steps the motion state');
  animateVanControls(van, { throttle: 0.5 });
  assert.ok(van.userData.motionState, 'the default call still owns the motion channel');
});

test('the engine, tyre and brake descriptors drive real audio node values', async () => {
  const context = fakeContext();
  const audio = createAudio({ createContext: () => context });
  audio.startEngine();

  const idle = audio.vehicleAudio({ speed: 0, throttle: 0, brake: 0, running: true });
  const idleReadout = audio.vehicleAudioState();
  assert.equal(idleReadout.context, 'running', 'the context is live');
  assert.equal(idle.engine.frequency, 25, 'idle firing frequency is 750 rpm on a four-cylinder');
  assert.equal(idleReadout.engine.frequency, idle.engine.frequency, 'the oscillator carries the descriptor');
  assert.equal(idleReadout.engine.gain, idle.engine.gain, 'the engine gain carries the descriptor');
  assert.equal(idleReadout.engine.cutoff, idle.engine.cutoffHz, 'the filter carries the descriptor');
  assert.equal(idle.tyre.gain, 0, 'a parked car has no tyre noise');
  assert.equal(idle.brake.gain, 0, 'a parked car has no brake squeal');
  assert.ok(idleReadout.tyre, 'the tyre bed exists even when silent');
  assert.ok(idleReadout.brake, 'the brake squeal node exists even when silent');

  const moving = audio.vehicleAudio({ speed: 16, throttle: 1, brake: 1 });
  const movingReadout = audio.vehicleAudioState();
  assert.ok(moving.engine.frequency > idle.engine.frequency, 'speed raises the firing frequency');
  assert.ok(moving.engine.gain > idle.engine.gain, 'and the engine gain');
  assert.ok(moving.tyre.gain > 0.05, `tyre noise is audible at 16 m/s, got ${moving.tyre.gain}`);
  assert.equal(moving.tyre.cutoffHz, 1000, 'asphalt uses the asphalt band');
  assert.ok(moving.brake.gain > 0, 'a hard pedal at speed produces squeal gain');
  assert.equal(movingReadout.engine.frequency, moving.engine.frequency);
  assert.equal(movingReadout.engine.gain, moving.engine.gain);
  assert.equal(movingReadout.tyre.gain, moving.tyre.gain);
  assert.equal(movingReadout.tyre.cutoff, moving.tyre.cutoffHz);
  assert.equal(movingReadout.brake.gain, moving.brake.gain);
  assert.equal(movingReadout.brake.frequency, moving.brake.frequency);

  audio.stopEngine();
  const ducked = audio.vehicleAudioState();
  assert.equal(ducked.engine.gain, 0.0001, 'the engine is ducked before the sources are stopped');
  assert.equal(ducked.tyre, null, 'the tyre band is released immediately');
  assert.equal(ducked.brake, null, 'the brake squeal is released immediately');
  // The nodes are stopped after their fade, so the graph does not click.
  await new Promise((resolve) => setTimeout(resolve, 450));
  const stopped = audio.vehicleAudioState();
  assert.equal(stopped.engine, null, 'the engine nodes are gone');
  assert.equal(stopped.tyre, null, 'the tyre node is released');
  assert.equal(stopped.brake, null, 'the brake node is released');
  const stoppedSources = context.nodes.filter((node) => node.stopped);
  assert.ok(stoppedSources.length >= 3, `engine oscillators and the tyre bed are stopped, got ${stoppedSources.length}`);
});

test('without an audio context the descriptors are still produced and finite', () => {
  const audio = createAudio({ enabled: false });
  const descriptors = audio.vehicleAudio({ speed: NaN, throttle: NaN, brake: NaN });
  assert.ok(descriptors.engine && descriptors.tyre && descriptors.brake, 'all three descriptors are returned');
  for (const value of [
    descriptors.engine.frequency,
    descriptors.engine.gain,
    descriptors.tyre.gain,
    descriptors.brake.gain,
  ]) {
    assert.ok(Number.isFinite(value), `descriptor values stay finite, got ${value}`);
  }
  assert.equal(audio.vehicleAudioState().context, 'none', 'a muted runtime reports no context');
  assert.equal(audio.vehicleAudioState().engine, null);
});

test('preview rolling stem stays quiet without supported asphalt, never retunes the engine, and releases on mute', () => {
  const context=fakeContext(), audio=createAudio({createContext:()=>context});
  assert.equal(audio.updateRollingTyre({speed:9,surface:'asphalt'}),false,'cannot create the graph before engine/gesture');
  assert.equal(context.nodes.length,0);
  audio.startEngine();
  audio.engineSpeed(9);
  const legacy=audio.vehicleAudioState().engine;
  for(const surface of [undefined,null,'concrete','gravel','wet','unknown']){
    assert.equal(audio.updateRollingTyre({speed:9,surface}),false);
    assert.equal(audio.vehicleAudioState().rollingTyre,null);
  }
  assert.equal(audio.updateRollingTyre({speed:1.49,surface:'asphalt'}),false);
  assert.equal(audio.updateRollingTyre({speed:9,surface:'asphalt'}),true);
  const state=audio.vehicleAudioState();
  assert.deepEqual(state.engine,legacy);
  assert.equal(state.brake,null);
  assert.equal(state.tyre,null);
  assert.equal(state.rollingTyre.surface,'asphalt');
  assert.equal(state.rollingTyre.cutoff,1000);
  assert.ok(state.rollingTyre.target>0 && state.rollingTyre.target<=.024);
  const count=context.nodes.length;
  audio.updateRollingTyre({speed:20,surface:'asphalt'});
  assert.equal(context.nodes.length,count,'one looping source, one filter and one gain are reused');
  audio.setMuted(true);
  assert.equal(audio.vehicleAudioState().rollingTyre,null);
  assert.ok(context.nodes.some(n=>n.loop&&n.stopped&&n.disconnected));
  assert.equal(audio.updateRollingTyre({speed:20,surface:'asphalt'}),false);
  audio.setMuted(false);
  audio.updateRollingTyre({speed:3,surface:'asphalt'});
  assert.ok(audio.vehicleAudioState().rollingTyre);
  audio.stopRollingTyre();
  assert.equal(audio.vehicleAudioState().rollingTyre,null);
  audio.dispose();
});
