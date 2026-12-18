/** Wave 53 — touch shaping, gamepad input, best scores and game audio. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joystickVector, JOYSTICK_DEADZONE, JOYSTICK_RUN } from '../src/game/joystick.js';
import { readGamepad } from '../src/game/gamepad.js';
import { BEST_SCORE_KEY, bestScore, readBestScores, recordBestScore } from '../src/game/score-record.js';
import { GAME_CUES, createGameAudio, cuePlan } from '../src/game/game-audio.js';

function memoryStore() {
  const data = new Map();
  return {
    data,
    readJSON(key, fallback = null) {
      return data.has(key) ? data.get(key) : fallback;
    },
    writeJSON(key, value) {
      data.set(key, value);
      return true;
    },
  };
}

test('W5-22 joystick shaping applies a deadzone, analog strength and edge sprint', () => {
  assert.deepEqual(joystickVector({ x: 0.03, y: -0.04 }), { x: 0, z: 0, strength: 0, run: false });
  assert.deepEqual(joystickVector({ x: JOYSTICK_DEADZONE, y: 0 }), { x: 0, z: 0, strength: 0, run: false });
  const slow = joystickVector({ x: 0.2, y: 0 });
  assert.equal(slow.x, 0.2);
  assert.equal(slow.strength, 0.2);
  assert.equal(slow.run, false);
  const sprint = joystickVector({ x: 0.9, y: 0 });
  assert.equal(sprint.x, 0.9);
  assert.equal(sprint.run, true);
  const clamped = joystickVector({ x: 1.4, y: -1.4 });
  assert.equal(clamped.strength, 1);
  assert.ok(Math.abs(Math.hypot(clamped.x, clamped.z) - 1) < 1e-9);
  assert.deepEqual(joystickVector({ x: 'nope', y: 0 }), { x: 0, z: 0, strength: 0, run: false });
  assert.equal(joystickVector({ x: JOYSTICK_RUN, y: 0 }).run, true);
});

test('W5-23 gamepad mapping reads sticks, run buttons and jump without sticking', () => {
  assert.deepEqual(readGamepad(null), { connected: false, x: 0, z: 0, strength: 0, run: false, jump: false });
  const pad = {
    connected: true,
    axes: [0.62, -0.2],
    buttons: [{ pressed: true }, { pressed: false }, { pressed: false }, { pressed: false }],
  };
  const read = readGamepad(pad);
  assert.equal(read.connected, true);
  assert.equal(read.jump, true);
  assert.equal(read.run, false);
  assert.ok(read.strength > 0.6 && read.strength < 0.7);
  assert.ok(read.z < 0);
  assert.equal(readGamepad({ connected: true, axes: [0.02, 0.02] }).strength, 0);
  assert.equal(readGamepad({ connected: true, axes: [0, 0], buttons: { 7: { value: 0.8 } } }).run, true);
  assert.equal(readGamepad({ connected: true, axes: [0, 0], buttons: [{ value: 0.9 }] }).jump, true);
  assert.equal(readGamepad({ connected: true, axes: [0.95, 0] }).run, true);
  assert.equal(readGamepad({ connected: false, axes: [1, 0] }).connected, false);
});

test('W5-45 best score persists per project and only moves upward', () => {
  const store = memoryStore();
  assert.equal(bestScore('project-a', store), 0);
  assert.deepEqual(recordBestScore('project-a', 420.9, store), { best: 420, improved: true, saved: true });
  assert.equal(bestScore('project-a', store), 420);
  assert.deepEqual(recordBestScore('project-a', 200, store), { best: 420, improved: false, saved: false });
  assert.equal(bestScore('project-b', store), 0);
  assert.equal(recordBestScore('project-b', 650, store).best, 650);
  assert.deepEqual(readBestScores(store), { 'project-a': 420, 'project-b': 650 });
  assert.equal(store.data.get(BEST_SCORE_KEY)['project-b'], 650);
  assert.deepEqual(recordBestScore('project-a', 'nope', store), { best: 420, improved: false, saved: false });
  store.data.set(BEST_SCORE_KEY, 'broken');
  assert.deepEqual(readBestScores(store), {});
  store.data.set(BEST_SCORE_KEY, { 'project-c': Infinity, 'project-d': 12.8 });
  assert.deepEqual(readBestScores(store), { 'project-c': 0, 'project-d': 12 });
});

test('W5-45 a failed score write leaves the previous best intact', () => {
  const store = memoryStore();
  recordBestScore('project-a', 300, store);
  store.writeJSON = () => false;
  assert.deepEqual(recordBestScore('project-a', 900, store), { best: 300, improved: false, saved: false });
  assert.equal(bestScore('project-a', store), 300);
});

test('W5-44 game audio plans cues and stays silent when disabled', () => {
  assert.deepEqual(Object.keys(GAME_CUES), ['jump', 'pickup', 'win']);
  assert.equal(cuePlan('missing'), null);
  assert.equal(cuePlan('jump').type, 'square');

  const calls = [];
  class FakeContext {
    constructor() {
      this.currentTime = 1;
      this.state = 'running';
      this.destination = { name: 'destination' };
    }
    createOscillator() {
      const osc = {
        frequency: {
          setValueAtTime: (...args) => calls.push(['frequency', ...args]),
          linearRampToValueAtTime: (...args) => calls.push(['ramp', ...args]),
        },
        connect: (target) => calls.push(['osc-connect', target]),
        start: (at) => calls.push(['start', at]),
        stop: (at) => calls.push(['stop', at]),
      };
      return osc;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: (...args) => calls.push(['gain', ...args]),
          exponentialRampToValueAtTime: (...args) => calls.push(['decay', ...args]),
        },
        connect: (target) => calls.push(['gain-connect', target]),
      };
    }
  }
  const audio = createGameAudio({ AudioContextClass: FakeContext });
  assert.equal(audio.cue('pickup'), true);
  assert.equal(audio.active, true);
  assert.deepEqual(calls.find((call) => call[0] === 'frequency'), ['frequency', 620, 1]);
  assert.ok(calls.some((call) => call[0] === 'start' && call[1] === 1));
  assert.equal(audio.cue('missing'), false);
  const silent = createGameAudio({ AudioContextClass: FakeContext, enabled: () => false });
  assert.equal(silent.cue('win'), false);
  assert.equal(silent.active, false);
  audio.close();
  assert.equal(audio.active, false);
});
