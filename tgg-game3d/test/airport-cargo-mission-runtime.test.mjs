import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAirportCargoMissionRuntime } from '../src/airport-cargo-mission-runtime.js';
import { SAVE_KEY, SAVE_VERSION, parseProgress } from '../src/progress.js';
import { MAYA_STORY_UNLOCK_ID } from '../src/cargo-mission-progress.js';

function makeScene() {
  const children = new Set();
  return {
    children,
    add(...objects) { objects.forEach((object) => children.add(object)); },
    remove(...objects) { objects.forEach((object) => children.delete(object)); },
  };
}

test('runtime mounts the airport chunk and cargo van without changing Act I scene contracts', () => {
  const scene = makeScene();
  const runtime = createAirportCargoMissionRuntime({ scene, canOccupy: () => true });
  assert.equal(scene.children.size, 2);
  assert.ok(runtime.van.group instanceof THREE.Group);
  assert.equal(runtime.snapshot().state.stage, 'collect-van');
  assert.equal(runtime.snapshot().objective, 'Collect the TGG cargo van');
  runtime.dispose();
  assert.equal(scene.children.size, 0);
});

test('runtime advances only through van pickup, cargo loading, airport handoff and HQ return', () => {
  const scene = makeScene();
  const runtime = createAirportCargoMissionRuntime({ scene, canOccupy: () => true });

  assert.equal(runtime.collectVan().state.stage, 'load-cargo');
  runtime.van.reset(410, -120, 0);
  assert.equal(runtime.updateInteraction().state.stage, 'deliver-to-airport');
  runtime.van.reset(535, -120, 0);
  assert.equal(runtime.updateInteraction().state.stage, 'return-van');
  runtime.van.reset(0, 0, 0);
  const completed = runtime.updateInteraction();
  assert.equal(completed.state.stage, 'complete');
  assert.match(completed.objective, /Maya story unlocked/);
  runtime.dispose();
});

test('runtime interactions are idempotent and disposal is safe to repeat', () => {
  const scene = makeScene();
  const runtime = createAirportCargoMissionRuntime({ scene });
  runtime.collectVan();
  runtime.van.reset(410, -120, 0);
  assert.equal(runtime.updateInteraction().changed, true);
  assert.equal(runtime.updateInteraction().changed, false);
  runtime.dispose();
  runtime.dispose();
  assert.equal(scene.children.size, 0);
  assert.equal(runtime.updateInteraction().reason, 'disposed');
});

test('runtime rejects invalid scene and HQ configuration', () => {
  assert.throws(() => createAirportCargoMissionRuntime(), /scene/);
  assert.throws(() => createAirportCargoMissionRuntime({
    scene: makeScene(), hq: { x: Number.NaN, z: 0 },
  }), /finite/);
  assert.throws(() => createAirportCargoMissionRuntime({
    scene: makeScene(), hqRadius: 0,
  }), /positive/);
});

test('cargo mission resumes from the existing save-v2 journal without touching Act I records', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
  const firstScene = makeScene();
  const first = createAirportCargoMissionRuntime({
    scene: firstScene, canOccupy: () => true, hq: { x: 39, z: 39 }, storage,
  });
  first.collectVan();
  first.van.reset(410, -120, 0);
  first.updateInteraction();
  assert.equal(first.snapshot().state.stage, 'deliver-to-airport');
  const saved = values.get(SAVE_KEY);
  const savedProgress = parseProgress(saved).progress;
  assert.equal(savedProgress.best, null);
  assert.deepEqual(savedProgress.journal.completed, ['airport-cargo:van-collected', 'airport-cargo:cargo-loaded']);
  first.dispose();

  const resumedScene = makeScene();
  const resumed = createAirportCargoMissionRuntime({
    scene: resumedScene, canOccupy: () => true, hq: { x: 39, z: 39 }, storage,
  });
  assert.equal(resumed.snapshot().state.stage, 'deliver-to-airport');
  assert.deepEqual(
    { x: resumed.van.pos.x, z: resumed.van.pos.z },
    { x: 410, z: -120 },
  );
  assert.equal(values.get(SAVE_KEY), saved);
  resumed.dispose();
});

test('runtime never resets or overwrites a cargo save from a newer schema', () => {
  const raw = JSON.stringify({ version: SAVE_VERSION + 1, best: 20, runs: 2, lastRun: 20, journal: { completed: [] } });
  const values = new Map([[SAVE_KEY, raw]]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
  const runtime = createAirportCargoMissionRuntime({
    scene: makeScene(), storage, hq: { x: 39, z: 39 },
  });
  assert.equal(runtime.snapshot().saveStatus, 'newer');
  assert.equal(runtime.collectVan().changed, true);
  assert.equal(runtime.snapshot().saveStatus, 'newer');
  assert.equal(values.get(SAVE_KEY), raw);
  runtime.dispose();
});

test('session-only cargo progress remains playable when storage is unavailable', () => {
  const runtime = createAirportCargoMissionRuntime({ scene: makeScene() });
  assert.equal(runtime.snapshot().saveStatus, 'unavailable');
  assert.equal(runtime.collectVan().state.stage, 'load-cargo');
  runtime.van.reset(410, -120, 0);
  assert.equal(runtime.updateInteraction().state.stage, 'deliver-to-airport');
  assert.equal(runtime.snapshot().saveStatus, 'unavailable');
  runtime.dispose();
});

test('completed airport return writes the Maya unlock marker to the shared journal', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
  const runtime = createAirportCargoMissionRuntime({
    scene: makeScene(), storage, canOccupy: () => true, hq: { x: 39, z: 39 },
  });
  runtime.collectVan();
  runtime.van.reset(410, -120, 0);
  runtime.updateInteraction();
  runtime.van.reset(535, -120, 0);
  runtime.updateInteraction();
  runtime.van.reset(39, 39, 0);
  const completed = runtime.updateInteraction();
  assert.equal(completed.state.mayaUnlocked, true);
  const saved = parseProgress(values.get(SAVE_KEY)).progress;
  assert.ok(saved.journal.completed.includes(MAYA_STORY_UNLOCK_ID));
  runtime.dispose();
});
