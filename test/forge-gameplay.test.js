import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGameManifest,
  createScenario,
  scenarioDiff,
  simulateScenario,
  validateScenario,
} from '../src/forge/gameplay.js';

function characterAsset() {
  return {
    id: 'asset-courier',
    name: 'Courier Mech',
    kind: 'character',
    format: 'glb',
    sizeBytes: 1200,
    hash: 'abc123',
    revision: 1,
    stats: { joints: 17, animationCount: 2, animations: [{ name: 'Walk' }] },
    license: { name: 'TGG Procedural Output — project use' },
    provenance: { model: 'tgg-local-procedural' },
  };
}

function propAsset() {
  return {
    id: 'asset-crate',
    name: 'Cargo Crate',
    kind: 'prop',
    format: 'glb',
    sizeBytes: 1000,
    hash: 'def456',
    revision: 1,
    stats: { joints: 0, animationCount: 0, animations: [] },
    license: { name: 'TGG Procedural Output — project use' },
    provenance: { model: 'tgg-local-procedural' },
  };
}

test('a patrol scenario validates and completes with rigged, animated character', () => {
  const scenario = createScenario({
    assetId: 'asset-courier',
    assetName: 'Courier Mech',
    mechanic: 'patrol',
    speed: 1.8,
    duration: 12,
  });
  assert.equal(validateScenario(scenario).ok, true);
  const result = simulateScenario(scenario, characterAsset());
  const byId = Object.fromEntries(result.checks.map((check) => [check.id, check]));
  assert.equal(result.status, 'pass');
  assert.equal(byId.route.pass, true);
  assert.equal(byId.rig.pass, true);
  assert.equal(byId.animation.pass, true);
  assert.equal(byId.bounds.pass, true);
  assert.equal(byId.time.pass, true);
  assert.ok(result.metrics.frames > 1);
  assert.ok(result.metrics.distance > 1);
});

test('a character without a rig or clip fails the patrol checks', () => {
  const scenario = createScenario({ assetId: 'asset-courier', mechanic: 'patrol' });
  const asset = { ...characterAsset(), stats: { joints: 0, animationCount: 0, animations: [] } };
  const result = simulateScenario(scenario, asset);
  assert.equal(result.status, 'fail');
  const byId = Object.fromEntries(result.checks.map((check) => [check.id, check]));
  assert.equal(byId.asset.pass, true);
  assert.equal(byId.rig.pass, false);
  assert.equal(byId.animation.pass, false);
  assert.ok(result.issues.length >= 2);
});

test('the prop collect mechanic reaches the prop and fails for a character asset', () => {
  const scenario = createScenario({ assetId: 'asset-crate', mechanic: 'collect', speed: 1.4, duration: 8 });
  const passResult = simulateScenario(scenario, propAsset());
  assert.equal(passResult.status, 'pass');
  const byId = Object.fromEntries(passResult.checks.map((check) => [check.id, check]));
  assert.equal(byId.prop.pass, true);
  assert.equal(byId.route.detail.includes('collected'), true);
  const failResult = simulateScenario(scenario, characterAsset());
  assert.equal(failResult.status, 'fail');
});

test('an unreachable route fails within budget and a missing asset fails validation', () => {
  const scenario = createScenario({
    assetId: 'asset-courier',
    mechanic: 'patrol',
    speed: 0.2,
    duration: 2,
  });
  const result = simulateScenario(scenario, characterAsset());
  assert.equal(result.status, 'fail');
  assert.equal(result.checks.find((check) => check.id === 'time').pass, false);
  const invalid = validateScenario({ ...scenario, assetId: null, waypoints: [] });
  assert.equal(invalid.ok, false);
  const invalidResult = simulateScenario({ ...scenario, assetId: null, waypoints: [] }, characterAsset());
  assert.equal(invalidResult.status, 'fail');
  assert.equal(invalidResult.checks[0].id, 'scenario');
});

test('the game manifest records asset dependency, provenance, licence and playtest', () => {
  const scenario = createScenario({ assetId: 'asset-courier', mechanic: 'patrol' });
  const result = simulateScenario(scenario, characterAsset());
  const project = { id: 'project-1', name: 'Courier Patrol', brief: 'One NPC patrols a market corner.', activeVersion: 'version-2' };
  const playtest = { id: 'playtest-1', at: '2026-11-27T12:00:00.000Z', result };
  const manifest = createGameManifest({
    project,
    asset: characterAsset(),
    scenario,
    playtest,
    generatedAt: '2026-11-27T12:00:00.000Z',
  });
  assert.equal(manifest.format, 'tgg-forge-game');
  assert.equal(manifest.asset.license.name.includes('TGG'), true);
  assert.equal(manifest.asset.provenance.model, 'tgg-local-procedural');
  assert.equal(manifest.playtest.status, 'pass');
  assert.deepEqual(manifest.integration.verifiedTargets, ['tgg-browser']);
  assert.deepEqual(manifest.integration.unverifiedTargets, ['unreal', 'unity']);
  assert.equal(manifest.dependencies[0].required, true);
  assert.equal(manifest.dependencies[0].embeddedTextures, true);
});

test('scenario diff detects uncommitted stage changes', () => {
  const scenario = createScenario({ assetId: 'asset-courier' });
  assert.equal(scenarioDiff({ scenario, stagedScenario: scenario }).staged, false);
  const changed = { ...scenario, speed: 3 };
  assert.equal(scenarioDiff({ scenario, stagedScenario: changed }).staged, true);
});
