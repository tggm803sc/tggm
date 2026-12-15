/**
 * Player identity acceptance tests.
 *
 * The identity is a real licensed file on disk. These tests pin its licence,
 * checksum and rig metadata, then exercise the loader with an injected scene so
 * the generated idle/talk/perform clips and the procedural fallback are tested
 * without a WebGL context or a network.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import {
  PLAYER_IDENTITY,
  PLAYER_IDENTITY_MOBILE,
  buildGeneratedClips,
  createPlayerIdentityFigure,
  identityAssetUrl,
  identityScale,
  loadPlayerIdentity,
  resetPlayerIdentityCache,
} from '../src/world/game/player-identity.js';
import {
  applyAvatarToSave,
  defaultAvatarConfig,
  validateAvatarConfig,
} from '../src/world/avatar-config.js';

const assetPath = fileURLToPath(identityAssetUrl());
const readAsset = () => readFileSync(assetPath);

test('the mobile body derives from the original rig and preserves its animation clips', () => {
  const mobile = readFileSync(fileURLToPath(identityAssetUrl(PLAYER_IDENTITY_MOBILE)));
  const documentOf = (file) => JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const original = documentOf(readAsset());
  const variant = documentOf(mobile);
  const joints = (gltf) => gltf.skins.map((skin) => skin.joints.map((id) => gltf.nodes[id].name));
  const triangles = variant.meshes.flatMap((mesh) => mesh.primitives)
    .reduce((count, primitive) => count + variant.accessors[primitive.indices].count / 3, 0);
  assert.deepEqual(joints(variant), joints(original));
  assert.deepEqual(variant.animations.map(({ name }) => name), original.animations.map(({ name }) => name));
  assert.ok(variant.images.every(({ mimeType }) => mimeType === 'image/webp'));
  assert.equal(triangles, PLAYER_IDENTITY_MOBILE.triangles);
  assert.equal(mobile.length, PLAYER_IDENTITY_MOBILE.bytes);
  assert.ok(mobile.length <= 2_782_656, 'surface refinement fits the previous phone download');
  assert.ok(triangles <= 39_080, 'surface refinement must not grow the triangle budget');
  const { NORMAL } = variant.meshes[0].primitives[0].attributes;
  const normal = variant.accessors[NORMAL];
  assert.ok(normal.count <= 39_000, 'compaction must remove duplicated full vertices');
  const view = variant.bufferViews[normal.bufferView];
  const start = 28 + mobile.readUInt32LE(12) + (view.byteOffset ?? 0) + (normal.byteOffset ?? 0);
  for (let vertex = 0; vertex < normal.count; vertex += 47) {
    const at = start + vertex * (view.byteStride ?? 12);
    const length = Math.hypot(...[0, 4, 8].map(offset => mobile.readFloatLE(at + offset)));
    assert.ok(Math.abs(length - 1) < 1e-4, 'each transferred normal is unit length');
  }
  assert.equal(createHash('sha256').update(mobile).digest('hex'), PLAYER_IDENTITY_MOBILE.sha256);
});

function fakeRig() {
  const armature = new THREE.Group();
  armature.name = 'Armature';
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.y = 0.95;
  const spine = new THREE.Bone();
  spine.name = 'Spine01';
  spine.position.y = 0.2;
  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.y = 0.5;
  const leftArm = new THREE.Bone();
  leftArm.name = 'LeftArm';
  const rightArm = new THREE.Bone();
  rightArm.name = 'RightArm';
  hips.add(spine);
  spine.add(head);
  spine.add(leftArm);
  spine.add(rightArm);
  armature.add(hips);
  const walk = new THREE.AnimationClip('walk', 1, [
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.95, 0, 0, 0.95, 0]),
    new THREE.QuaternionKeyframeTrack('Spine01.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    new THREE.QuaternionKeyframeTrack('RightArm.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  const run = new THREE.AnimationClip('run', 0.7, [
    new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 0.7], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  return { armature, walk, run };
}

test('the licensed player asset ships with a CC0 licence, checksum and honest gaps', () => {
  assert.equal(PLAYER_IDENTITY.license, 'CC0-1.0');
  assert.equal(PLAYER_IDENTITY.file, 'identity/casual-man-rigged.glb');
  assert.equal(PLAYER_IDENTITY.rig.joints, 54);
  assert.deepEqual([...PLAYER_IDENTITY.authoredClips], ['walk', 'run']);
  assert.equal(PLAYER_IDENTITY.features.skinned, true);
  assert.equal(PLAYER_IDENTITY.features.authoredClothing, true);
  assert.equal(PLAYER_IDENTITY.features.morphTargets, false);
  assert.ok(PLAYER_IDENTITY.gaps.some((gap) => /AI-assisted/.test(gap)));
  assert.ok(PLAYER_IDENTITY.gaps.some((gap) => /not photoreal/.test(gap)));
  assert.ok(!/photoreal/i.test(PLAYER_IDENTITY.label), 'the label does not claim photorealism');
  const bytes = readAsset();
  assert.equal(bytes.length, PLAYER_IDENTITY.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), PLAYER_IDENTITY.sha256);
  assert.ok(statSync(assetPath).size > 10_000_000);
});

test('the identity loads once and exposes authored plus generated clips', async () => {
  resetPlayerIdentityCache();
  const { armature, walk, run } = fakeRig();
  let calls = 0;
  const loadImpl = async () => {
    calls += 1;
    return { scene: armature, animations: [walk, run] };
  };
  const resource = await loadPlayerIdentity({ loadImpl });
  assert.equal(calls, 1);
  assert.equal(resource.id, PLAYER_IDENTITY.id);
  assert.equal(resource.roleClip('walk'), walk);
  assert.equal(resource.roleClip('jog'), run);
  for (const role of ['idle', 'talk', 'perform', 'sit']) {
    const clip = resource.roleClip(role);
    assert.ok(clip, `${role} must be generated from the walk pose`);
    assert.ok(clip.tracks.length > 0);
    assert.equal(clip.tracks.some((track) => /\.position$/.test(track.name) && track.name.includes('Hips')), true);
  }
  assert.equal(resource.clipNames().includes('idle'), true);
  assert.equal(resource.clipNames().includes('talk'), true);
  assert.equal(resource.clipNames().includes('perform'), true);
  assert.equal(resource.clipNames().includes('sit'), true);
  // A second call is the cached resource, not another download.
  const second = await loadPlayerIdentity();
  assert.equal(second, resource);
  assert.equal(calls, 1);
});

test('generated idle keeps the authored relaxed arms instead of A-pose arms', () => {
  const { armature, walk } = fakeRig();
  const clips = buildGeneratedClips(armature, new Map([['walk', walk]]));
  const idle = clips.get('idle');
  const leftArm = idle.tracks.find((track) => track.name === 'LeftArm.quaternion');
  assert.ok(leftArm);
  // The walk's first frame is held as the base for every bone, so an arm at
  // rest in the walk stays at rest in idle rather than snapping to the bind pose.
  assert.deepEqual(Array.from(leftArm.values.slice(0, 4)), [0, 0, 0, 1]);
  assert.equal(idle.duration, 4.8);
});

test('idle and talk plant both feet and keep quaternion bindings through crossfades', () => {
  const {armature,walk}=fakeRig();
  const hips=armature.getObjectByName('Hips');
  for (const side of ['Left','Right']) {
    const knee=new THREE.Bone(), foot=new THREE.Bone();
    knee.name=side+'Leg'; foot.name=side+'Foot'; hips.add(knee); knee.add(foot);
    for (const bone of [knee,foot]) walk.tracks.push(new THREE.QuaternionKeyframeTrack(
      bone.name+'.quaternion',[0,1],[0.5,0,0,Math.sqrt(0.75),0.5,0,0,Math.sqrt(0.75)]));
  }
  const clips=buildGeneratedClips(armature,new Map([['walk',walk]]));
  for (const name of ['idle','talk']) {
    for (const side of ['Left','Right']) {
      const knee=clips.get(name).tracks.find(track=>track.name===side+'Leg.quaternion');
      assert.ok(knee instanceof THREE.QuaternionKeyframeTrack);
      assert.deepEqual(Array.from(knee.values),[0,0,0,1,0,0,0,1]);
    }
    const root=clips.get(name).tracks.find(track=>track.name==='Hips.position');
    assert.ok(root instanceof THREE.VectorKeyframeTrack);
  }
  const mixer=new THREE.AnimationMixer(armature);
  const idle=mixer.clipAction(clips.get('idle')).play();
  const moving=mixer.clipAction(walk).play();
  idle.crossFadeTo(moving,0.22,false);
  for (let i=0;i<12;i++) {
    mixer.update(1/60);
    assert.ok(Math.abs(armature.getObjectByName('LeftLeg').quaternion.length()-1)<1e-6);
  }
});

test('a clone reports the licensed source and switches roles without rebuilding', async () => {
  resetPlayerIdentityCache();
  const { armature, walk, run } = fakeRig();
  const resource = await loadPlayerIdentity({
    loadImpl: async () => ({ scene: armature, animations: [walk, run] }),
  });
  const figure = createPlayerIdentityFigure({ resource, role: 'idle' });
  assert.equal(figure.source, 'licensed-asset');
  assert.equal(figure.identity, PLAYER_IDENTITY.id);
  assert.equal(figure.role, 'idle');
  assert.equal(figure.setRole('walk'), true);
  assert.equal(figure.role, 'walk');
  assert.equal(figure.setRole('walk'), false, 'the same role is a no-op');
  figure.dispose();
});

test('a failed identity load falls back instead of caching a broken resource', async () => {
  resetPlayerIdentityCache();
  await assert.rejects(
    loadPlayerIdentity({ loadImpl: async () => { throw new Error('404 identity'); } }),
    /404 identity/,
  );
  const { armature, walk, run } = fakeRig();
  const resource = await loadPlayerIdentity({
    loadImpl: async () => ({ scene: armature, animations: [walk, run] }),
  });
  assert.equal(resource.id, PLAYER_IDENTITY.id);
  resetPlayerIdentityCache();
});

test('identity scale trusts a human-scale file and corrects an obvious outlier', () => {
  const human = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.3));
  body.position.y = 0.9;
  human.add(body);
  assert.equal(identityScale(human), 1);
  const miniature = new THREE.Group();
  const small = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.1));
  small.position.y = 0.09;
  miniature.add(small);
  assert.ok(identityScale(miniature) > 1);
});

test('the world and the Avatar Studio both use the licensed identity with a procedural fallback', () => {
  const sessionSource = readFileSync(new URL('../src/world/game/session.js', import.meta.url), 'utf8');
  const studioSource = readFileSync(new URL('../src/world/ui/avatar-studio.js', import.meta.url), 'utf8');
  const viewerSource = readFileSync(new URL('../src/world/identity-viewer.js', import.meta.url), 'utf8');
  for (const source of [sessionSource, studioSource]) {
    assert.match(source, /loadIdentityFigure|loadPlayerIdentity/);
    assert.match(source, /resolvePlayerIdentity|createPlayerIdentityFigure/);
  }
  // Both paths must retain the procedural body; the licensed swap is additive.
  assert.match(sessionSource, /buildStudioCharacter/);
  assert.match(studioSource, /buildStudioCharacter/);
  assert.match(sessionSource, /resolvePlayerIdentity/);
  assert.match(studioSource, /resolvePlayerIdentity/);
  assert.match(sessionSource, /kind === 'procedural'/);
  assert.match(studioSource, /kind === 'procedural'|bodySource =/);
  // The evidence page renders the same loaded asset at the three required angles.
  assert.match(viewerSource, /front/);
  assert.match(viewerSource, /side/);
  assert.match(viewerSource, /three-quarter/);
  assert.match(viewerSource, /loadPlayerIdentity/);
});

test('body source is validated, saved and defaults to the licensed rig', () => {
  const avatar = defaultAvatarConfig({ name: 'Identity Runner' });
  assert.equal(avatar.bodySource, 'licensed');
  assert.equal(validateAvatarConfig(avatar).ok, true);
  assert.equal(validateAvatarConfig({ ...avatar, bodySource: 'procedural' }).ok, true);
  assert.equal(validateAvatarConfig({ ...avatar, bodySource: 'somewhere-else' }).ok, false);
  const save = { profile: { name: 'Identity Runner', avatar } };
  const applied = applyAvatarToSave(save, { ...avatar, bodySource: 'procedural' });
  assert.equal(applied.ok, true);
  assert.equal(applied.save.profile.avatar.bodySource, 'procedural');
  const legacy = applyAvatarToSave(save, { ...avatar, bodySource: undefined });
  assert.equal(legacy.save.profile.avatar.bodySource, 'licensed');
});
