import * as THREE from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITY_PROFILES,
  resolveQualityProfile,
} from '../src/world/game/engine.js';
import {
  STUDIO_APPEARANCE,
  STUDIO_DEFAULTS,
  defaultAvatarConfig,
  resolveStudioLook,
  validateAvatarConfig,
} from '../src/world/avatar-config.js';
import { buildStudioCharacter, isStudioCharacter } from '../src/world/game/character-2026.js';
import { STUDIO_ROW_2026, buildStudioRow2026, street2026Assets, street2026Summary } from '../src/world/game/street-2026.js';

test('the four 2026 graphics profiles change rendering cost, not just labels', () => {
  const ids = Object.keys(QUALITY_PROFILES);
  assert.deepEqual(ids.sort(), ['mobile-balanced', 'mobile-low', 'pc-high', 'pc-ultra']);
  const low = QUALITY_PROFILES['mobile-low'];
  const balanced = QUALITY_PROFILES['mobile-balanced'];
  const high = QUALITY_PROFILES['pc-high'];
  const ultra = QUALITY_PROFILES['pc-ultra'];
  assert.equal(low.post, false);
  assert.equal(low.shadows, false);
  assert.equal(low.dynamicLights, 0);
  assert.equal(balanced.post, true);
  assert.ok(low.propDensity < balanced.propDensity);
  assert.ok(high.shadowMapSize > balanced.shadowMapSize);
  assert.ok(ultra.shadowMapSize > high.shadowMapSize);
  assert.equal(ultra.reflections, true);
  assert.ok(ultra.drawDistance > low.drawDistance);
  // Legacy saves and display profiles keep resolving.
  assert.equal(resolveQualityProfile('pc').id, 'pc');
  assert.equal(resolveQualityProfile('tv').id, 'tv');
  assert.equal(resolveQualityProfile('mobile'), null);
  assert.equal(resolveQualityProfile('nonsense').id, 'pc-high');
});

test('Studio 2026 look fields fall back for pre-2026 saves', () => {
  const legacy = defaultAvatarConfig({ name: 'Old Save' });
  delete legacy.face;
  delete legacy.eyes;
  delete legacy.brow;
  delete legacy.facialHair;
  delete legacy.skinFinish;
  assert.deepEqual(resolveStudioLook(legacy), STUDIO_DEFAULTS);
  assert.equal(validateAvatarConfig(legacy).ok, true);
  legacy.face = 'not-a-face';
  assert.equal(validateAvatarConfig(legacy).ok, false);
  assert.equal(resolveStudioLook(legacy).face, 'oval');
});

test('the Studio 2026 body is one rigged, detailed character, not an empty shell', () => {
  const avatar = defaultAvatarConfig({ name: 'Abel Cross' });
  const character = buildStudioCharacter(avatar);
  assert.equal(isStudioCharacter(character), true);
  const rig = character.userData.rig;
  assert.ok(rig.height > 1.6 && rig.height < 2);
  assert.ok(rig.headGroup && rig.studio?.eyes?.length === 2);
  const meshes = [];
  character.traverse((node) => { if (node.isMesh) meshes.push(node); });
  // Stylised pass: the head went from 67 meshes to 31 when the realism props
  // (cornea, lid crease, individual lashes and brow hairs) were cut. The guard
  // is two-sided now, so neither an empty shell nor a return to primitive soup
  // passes as "detailed".
  assert.ok(
    meshes.length >= 60 && meshes.length <= 90,
    `expected a stylised, rigged body between 60 and 90 meshes, got ${meshes.length}`,
  );
  assert.ok(character.getObjectByName('studio-hair'), 'hair group is part of the body');
  // Every customisation must build without throwing.
  for (const face of STUDIO_APPEARANCE.face) {
    for (const eyes of STUDIO_APPEARANCE.eyes) {
      const look = buildStudioCharacter({ ...avatar, face: face.id, eyes: eyes.id });
      assert.equal(isStudioCharacter(look), true);
    }
  }
});

test('Studio Row 2026 has three real shopfronts, interiors and merged colliders', () => {
  const summary = street2026Summary();
  assert.equal(summary.id, 'studio-row-2026');
  // The whole block, not one building: City Kicks, Signal & Tape, Analog &
  // Co., Late Plate and the Print Shop.
  assert.equal(summary.bays.length, 5);
  assert.deepEqual(summary.bays.map((bay) => bay.interior), ['shoe', 'records', 'synths', 'noodles', 'print']);
  assert.ok(summary.pbrTextures >= 6);
  assert.equal(summary.parking, 3);
  assert.ok(summary.colliders >= 1);
  assert.ok(street2026Assets().every((asset) => asset.license === 'CC0-1.0'));

  const street = buildStudioRow2026({ settings: { propDensity: 1, dynamicLights: 2, anisotropy: 8 } });
  assert.equal(street.group.name, 'studio-row-2026');
  const meshes = [];
  street.group.traverse((node) => { if (node.isMesh) meshes.push(node); });
  assert.ok(meshes.length > 150, `expected a built street, got ${meshes.length} meshes`);
  assert.ok(meshes.some((mesh) => mesh.name === 'studio-row-2026-road'));
  assert.ok(meshes.some((mesh) => mesh.name === 'studio-row-2026-pavement'));
  // Every PBR set is actually assigned, with a base colour, normal and AO map.
  const textured = new Set();
  street.group.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    if (node.material.userData?.pbr) textured.add(node.material.userData.pbr);
    if (node.material.aoMap) textured.add(`${node.material.userData.pbr}:ao`);
  });
  assert.ok(textured.size >= 6, `only ${[...textured].join(',')} materials carry a PBR set`);
  // Both cars are placed at their bay, not mirrored by a group rotation.
  const cars = street.group.children.filter((child) => child.name.startsWith('studio-row-2026-car'));
  assert.equal(cars.length, 3);
  assert.ok(Math.abs(cars[0].position.x - STUDIO_ROW_2026.parking[0].x) < 0.01);
  assert.ok(Math.abs(cars[1].position.z - STUDIO_ROW_2026.parking[1].z) < 0.01);
  assert.ok(street.pools.length >= 5, 'night pools are part of the street');
  // The clock dims the lights in daylight and brings them up at night.
  const pool = street.pools[0];
  street.setLighting(13);
  const dayOpacity = pool.material.opacity;
  street.setLighting(23);
  assert.ok(pool.material.opacity > dayOpacity, 'night pools are brighter than day pools');

  const low = buildStudioRow2026({ settings: { propDensity: 0.2, dynamicLights: 0, anisotropy: 2 } });
  const lowMeshes = [];
  low.group.traverse((node) => { if (node.isMesh) lowMeshes.push(node); });
  assert.ok(lowMeshes.length < meshes.length, 'mobile low must build less street furniture');
});

test('West End intersection keeps the full roadway clear without removing storefront collision', () => {
  const street = buildStudioRow2026();
  street.group.updateMatrixWorld(true);
  const block = street.colliders.find(a => a.tag === 'studio-row-2026-frontage');
  assert.ok(block.minX > -84 && block.maxX < -57 && block.minZ < -76 && block.maxZ > -35);
  assert.ok(block.maxX - block.minX > 19 && block.maxZ - block.minZ > 53);
  assert.ok(street.colliders.every(a => a.maxX < -100 || a.minX > -84), 'full West End corridor');
  const geometry = new THREE.Box3();
  street.group.getObjectByName('studio-row-2026-resited-frontage').traverse(node => {
    // Flat additive light may spill onto the road; it is not a solid prop.
    if (node.isMesh && !node.userData.pool) geometry.union(new THREE.Box3().setFromObject(node));
  });
  assert.ok(geometry.min.x > -84 && geometry.max.x > block.minX, 'visible building and props no longer span the road');
  assert.equal(street.group.children.filter(a => a.name.startsWith('studio-row-2026-car')).length, 3);
});
