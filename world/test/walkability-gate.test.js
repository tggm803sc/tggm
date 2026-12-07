import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildWildKingdom } from '../src/world/game/wild-kingdom-3d.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { auditEnvironment, auditEnvironments } from '../src/world/game/walkability-gate.js';

const scenes = () => ({
  'family-home': buildFamilyHome({ settings: { dynamicLights: 0 } }),
  apartments: buildApartments({ settings: { dynamicLights: 0 } }),
  chester: buildNeighbourhood({ settings: { dynamicLights: 0 } }),
  'wild-kingdom': buildWildKingdom({ settings: { dynamicLights: 0 } }),
  'i77-corridor': buildCorridor({ settings: { dynamicLights: 0 } }),
});

test('every shipping environment passes the walkability gate', () => {
  const built = scenes();
  const gate = auditEnvironments(Object.entries(built).map(([name, scene]) => ({ name, scene })));
  assert.deepEqual(gate.results.flatMap((result) => result.findings.map((finding) => `${result.name}: ${finding}`)), []);
  assert.equal(gate.ok, true);
});

test('the gate rejects a doorway that is too narrow for the capsule', () => {
  const scene = buildFamilyHome({ settings: { dynamicLights: 0 } });
  // Fill part of the 1.8 m bedroom opening until only 0.6 m is left.
  scene.colliders = [...scene.colliders, { minX: -3.2, maxX: -2.8, minZ: -3.9, maxZ: -2.7, tag: 'narrowing' }];
  const result = auditEnvironment('narrow', scene);
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((finding) => /doorway|cannot walk|walk back/.test(finding)));
});

test('the gate rejects a spawn standing inside furniture', () => {
  const scene = buildFamilyHome({ settings: { dynamicLights: 0 } });
  scene.spawn = { x: -6, z: -5.3, heading: 0 }; // inside the bed
  const result = auditEnvironment('blocked-spawn', scene);
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((finding) => /spawn is blocked|not a safe|surface index/.test(finding)));
});

test('the gate rejects a floating spawn with no floor beneath it', () => {
  const scene = buildFamilyHome({ settings: { dynamicLights: 0 } });
  // The continuous slab used to cover the bedroom, so both must go.
  scene.grounds = scene.grounds.filter((surface) => surface.tag !== 'bedroom' && surface.tag !== 'continuous-home-floor');
  scene.spawn = { x: -6.2, z: -3, heading: 0 };
  const result = auditEnvironment('no-floor', scene);
  assert.equal(result.ok, false);
  assert.ok(result.findings.some((finding) => /floor|grounded/.test(finding)));
});

test('the gate rejects an NPC standing on the spawn', () => {
  const scene = buildFamilyHome({ settings: { dynamicLights: 0 } });
  scene.npcs = [{ id: 'test-npc', position: { x: scene.spawn.x, z: scene.spawn.z } }];
  const result = auditEnvironment('npc-block', scene);
  assert.equal(result.ok, false);
  assert.ok(result.findings.includes('NPC test-npc stands on the spawn'));
});
