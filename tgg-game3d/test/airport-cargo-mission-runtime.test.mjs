import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAirportCargoMissionRuntime } from '../src/airport-cargo-mission-runtime.js';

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
