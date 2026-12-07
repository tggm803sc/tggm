import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  VEHICLE_PROFILES,
  getProfile,
  listProfiles,
  wheelCount,
  isMotorcycle,
  distinctSilhouette,
} from '../src/world/game/vehicle-geometry.js';

test('ten vehicle profiles are defined', () => {
  assert.equal(listProfiles().length, 10);
});

test('motorcycle has two wheels', () => {
  assert.equal(wheelCount('motorcycle'), 2);
  assert.equal(isMotorcycle('motorcycle'), true);
});

test('each profile is distinct in dimensions or cabin', () => {
  const ids = listProfiles();
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      assert.equal(distinctSilhouette(ids[i], ids[j]), true, `${ids[i]} vs ${ids[j]}`);
    }
  }
});

test('getProfile throws on unknown', () => {
  assert.throws(() => getProfile('hovercraft'), /Unknown vehicle profile/);
});
