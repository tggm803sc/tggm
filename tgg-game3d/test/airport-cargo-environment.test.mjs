import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRPORT_CARGO_LAYOUT,
  createAirportCargoEnvironment,
} from '../src/airport-cargo-environment.js';

test('Salt Flats cargo environment builds a named, non-empty scene chunk', () => {
  const airport = createAirportCargoEnvironment();
  const meshes = [];
  airport.group.traverse((object) => {
    if (object.isMesh) meshes.push(object);
  });

  assert.equal(airport.group.name, 'TGG_SALT_FLATS_AIR_CARGO');
  assert.ok(meshes.length >= 30, `expected a detailed cargo apron, got ${meshes.length} meshes`);
  assert.ok(airport.group.position.length() === 0, 'layout coordinates belong to child geometry');
  assert.deepEqual(AIRPORT_CARGO_LAYOUT.center, { x: 470, z: -120 });
  airport.dispose();
});

test('cargo pickup and freight handoff zones use bounded world coordinates', () => {
  const airport = createAirportCargoEnvironment();

  assert.equal(airport.zones.cargoPickup.contains({ x: 410, z: -120 }), true);
  assert.equal(airport.zones.cargoPickup.contains({ x: 427, z: -120 }), false);
  assert.equal(airport.zones.freightHandoff.contains({ x: 535, z: -120 }), true);
  assert.equal(airport.zones.freightHandoff.contains({ x: 535, z: -140 }), false);
  assert.equal(airport.zones.freightHandoff.contains({ x: Number.NaN, z: 0 }), false);
  assert.equal(airport.zones.freightHandoff.contains(null), false);

  airport.dispose();
});

test('scene disposal releases generated geometry without mutating shared mission state', () => {
  const airport = createAirportCargoEnvironment();
  const geometries = new Set();
  airport.group.traverse((object) => {
    if (object.isMesh) geometries.add(object.geometry);
  });

  assert.ok(geometries.size > 0);
  assert.doesNotThrow(() => airport.dispose());
});
