/**
 * Character Identity 2.0 acceptance.
 *
 * These tests pin the real library contents, the SHA-256 of every shipped
 * licensed file, old-save resolution, the generated seated pose for the shared
 * cast rig, and the procedural face rig. They do not load a WebGL context; the
 * real asset load is exercised in the browser acceptance run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { createPlayerIdentityFigure } from '../src/world/game/player-identity.js';

import {
  CAST_CLIP_LIBRARY_META,
  PLAYER_IDENTITIES,
  PLAYER_IDENTITY_IDS,
  buildSeatedCastClip,
  identityById,
  resolvePlayerIdentity,
} from '../src/world/game/identity-library.js';
import {
  FACE_EXPRESSIONS,
  applyAvatarToSave,
  defaultAvatarConfig,
  resolveFaceRig,
  validateAvatarConfig,
} from '../src/world/avatar-config.js';
import {
  buildStudioCharacter,
  setStudioExpression,
  setStudioFace,
  updateStudioFace,
} from '../src/world/game/character-2026.js';

const assetPath = (file) => fileURLToPath(new URL(`../src/world/assets/characters/${file}`, import.meta.url));

test('the library has distinct male and female bodies with provenance and pinned checksums', () => {
  assert.equal(PLAYER_IDENTITIES.length, 4);
  assert.deepEqual(PLAYER_IDENTITY_IDS, [
    'casual-man-cc0',
    'quaternius-male',
    'quaternius-female',
    'studio-2026',
  ]);
  const male = identityById('quaternius-male');
  const female = identityById('quaternius-female');
  assert.equal(male.gender, 'male');
  assert.equal(female.gender, 'female');
  assert.notEqual(male.defaultOutfit, female.defaultOutfit);
  assert.notDeepEqual(male.outfits.map((entry) => entry.id), female.outfits.map((entry) => entry.id));

  for (const identity of PLAYER_IDENTITIES) {
    assert.ok(identity.license, `${identity.id} has a licence`);
    assert.ok(identity.credit, `${identity.id} has a credit`);
    assert.ok(identity.source, `${identity.id} has a source`);
    if (identity.kind !== 'procedural') {
      assert.ok(identity.sha256 || identity.outfits?.every((entry) => entry.sha256), `${identity.id} has a checksum`);
    }
  }
  const seen = new Set();
  male.outfits.forEach((outfit) => {
    assert.ok(!seen.has(outfit.id), 'male and female files are not aliases of the same asset');
    seen.add(outfit.id);
    const bytes = readFileSync(assetPath(`cast/${outfit.id}.glb`));
    assert.equal(bytes.length, outfit.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), outfit.sha256);
  });
  female.outfits.forEach((outfit) => {
    assert.ok(!seen.has(outfit.id), 'male and female files are not aliases of the same asset');
    seen.add(outfit.id);
    const bytes = readFileSync(assetPath(`cast/${outfit.id}.glb`));
    assert.equal(bytes.length, outfit.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), outfit.sha256);
  });
  const shared = readFileSync(assetPath(CAST_CLIP_LIBRARY_META.file));
  assert.equal(shared.length, CAST_CLIP_LIBRARY_META.bytes);
  assert.equal(createHash('sha256').update(shared).digest('hex'), CAST_CLIP_LIBRARY_META.sha256);
});

test('old saves still resolve to Casual Man, while a procedural save keeps the fallback', () => {
  assert.equal(resolvePlayerIdentity({}).id, 'casual-man-cc0');
  assert.equal(resolvePlayerIdentity({ bodySource: 'licensed', name: 'Old Save' }).id, 'casual-man-cc0');
  assert.equal(resolvePlayerIdentity({ bodySource: 'procedural' }).id, 'studio-2026');
  assert.equal(resolvePlayerIdentity({ identityId: 'quaternius-female' }).id, 'quaternius-female');
  assert.equal(resolvePlayerIdentity({ identityId: 'not-real' }).id, 'casual-man-cc0');
  const femalePunk = resolvePlayerIdentity({ identityId: 'quaternius-female', castOutfit: 'female-punk' });
  assert.equal(femalePunk.kind, 'authored');
  assert.equal(femalePunk.assetId, 'female-punk');
  assert.equal(identityById(femalePunk.id).defaultOutfit, 'female-suit');
});

test('the licensed player swaps to a palette-matched crowd proxy at distance', () => {
  const figure = createPlayerIdentityFigure({
    resource: {
      id: 'lod-test-player',
      scene: new THREE.Group(),
      scale: 1,
      roleClip: () => null,
    },
    avatar: defaultAvatarConfig({ name: 'LOD Player' }),
  });
  assert.equal(figure.lod.isLOD, true);
  assert.deepEqual(figure.lod.levels.map((level) => level.distance), [0, 16, 42]);
  assert.equal(figure.model.visible, true);

  const camera = new THREE.PerspectiveCamera();
  camera.position.set(20, 0, 0);
  camera.updateMatrixWorld(true);
  figure.lod.updateMatrixWorld(true);
  figure.lod.update(camera);
  assert.equal(figure.model.visible, false, 'full-resolution player is hidden beyond 16 m');
  assert.equal(figure.proxy.visible, true, 'lightweight proxy takes over at distance');

  camera.position.set(43, 0, 0);
  camera.updateMatrixWorld(true);
  figure.lod.update(camera);
  assert.equal(figure.proxy.visible, false, 'proxy is hidden beyond the 42 m population range');

  camera.position.set(8, 0, 0);
  camera.updateMatrixWorld(true);
  figure.lod.update(camera);
  assert.equal(figure.model.visible, true, 'full-resolution player returns near the camera');
  figure.dispose();
});

test('the shared cast rig gets a generated seated clip without pretending it is authored', () => {
  const base = new THREE.AnimationClip('Idle', 1.67, [
    new THREE.QuaternionKeyframeTrack('UpperLegL.quaternion', [0, 1.67], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('UpperLegR.quaternion', [0, 1.67], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('LowerLegL.quaternion', [0, 1.67], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('LowerLegR.quaternion', [0, 1.67], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('Chest.quaternion', [0, 1.67], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  const resource = {
    clips: new Map([['Idle', base]]),
    entry: { clipRoles: { idle: 'Idle' } },
  };
  const sit = buildSeatedCastClip(resource);
  assert.ok(sit);
  assert.equal(sit.name, 'sit');
  assert.equal(sit.duration, 1);
  const leg = sit.tracks.find((track) => track.name === 'UpperLegL.quaternion');
  assert.ok(leg);
  assert.notDeepEqual(Array.from(leg.values.slice(0, 4)), [0, 0, 0, 1], 'the generated pose is not the standing idle');
});

test('Studio 2026 has a real pivot face rig with expressions and continuous shape controls', () => {
  const avatar = defaultAvatarConfig({
    name: 'Face Tester',
    faceExpression: 'neutral',
    faceRig: { eyeSpacing: 1.12, eyeSize: 0.92, jawWidth: 1.08, mouthWidth: 1.04, hairline: 0.4 },
  });
  const character = buildStudioCharacter(avatar);
  const face = character.userData.rig.studio.face;
  assert.ok(face?.jawPivot);
  assert.equal(face.eyes.length, 2);
  assert.equal(face.brows.length, 2);
  assert.equal(face.lids.length, 2);
  assert.ok(face.mouth?.upperLip);
  const restLid = face.lids[0].upper.scale.y;
  assert.equal(setStudioFace(character, { expression: 'surprised', blink: 1, lookX: 1, lookY: -1 }), true);
  assert.notEqual(face.jawPivot.rotation.x, 0, 'jaw opens');
  // The Studio 2026 lid closes by height inside the eye aperture instead of
  // rotating a shell around the eyeball.
  assert.ok(restLid < 0.01, 'the lid is open at rest');
  assert.ok(face.lids[0].upper.scale.y > restLid, 'eyelid closes');
  assert.notEqual(face.eyes[0].rotation.y, 0, 'gaze turns');
  setStudioExpression(character, 'smile');
  assert.equal(character.userData.rig.studio.expression, 'smile');
  assert.equal(updateStudioFace(character, { time: 4, talking: true }), true);
  assert.notEqual(face.jawPivot.rotation.x, 0, 'talking moves the jaw');
  assert.equal(resolveFaceRig(avatar).eyeSpacing, 1.12);
  assert.ok(FACE_EXPRESSIONS.some((entry) => entry.id === 'surprised'));
  const narrow = buildStudioCharacter(defaultAvatarConfig({ name: 'Narrow', faceRig: { eyeSpacing: 0.88 } }));
  const wide = buildStudioCharacter(defaultAvatarConfig({ name: 'Wide', faceRig: { eyeSpacing: 1.14 } }));
  assert.notEqual(
    narrow.userData.rig.studio.face.eyes[0].position.x,
    wide.userData.rig.studio.face.eyes[0].position.x,
    'eye-spacing changes the actual eye geometry, not only a saved number',
  );
});

test('identity, outfit and face controls are validated and saved without touching career state', () => {
  const avatar = defaultAvatarConfig({
    name: 'Library Runner',
    identityId: 'quaternius-female',
    castOutfit: 'female-punk',
    faceExpression: 'smile',
    faceRig: { eyeSpacing: 1.08, jawWidth: 0.94 },
  });
  assert.equal(validateAvatarConfig(avatar).ok, true);
  assert.equal(validateAvatarConfig({ ...avatar, identityId: 'not-real' }).ok, false);
  assert.equal(validateAvatarConfig({ ...avatar, castOutfit: 'male-suit' }).ok, false);
  const save = { profile: { name: 'Library Runner', avatar: defaultAvatarConfig(), cash: 42, xp: 9 } };
  const applied = applyAvatarToSave(save, avatar);
  assert.equal(applied.ok, true);
  assert.equal(applied.save.profile.avatar.identityId, 'quaternius-female');
  assert.equal(applied.save.profile.avatar.castOutfit, 'female-punk');
  assert.equal(applied.save.profile.avatar.faceExpression, 'smile');
  assert.equal(applied.save.profile.cash, 42);
  assert.equal(applied.save.profile.xp, 9);
});
