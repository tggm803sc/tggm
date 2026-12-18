/**
 * Phase 3 character, rig and animation regression coverage.
 *
 * These tests exercise the production character builder, skin-weight
 * inspection, project serialization, timeline edits and a real rigged GLB
 * animation round-trip. No mocked export payloads.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app, setSelection } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { createCharacter, rebuildCharacter } from '../src/character/humanoid.js';
import {
  describeRig,
  inspectSkinWeights,
  listDeformBones,
  validateRigDescriptor,
} from '../src/character/rig.js';
import { clearRigOverlays, rigOverlayVisible, showRigOverlay } from '../src/character/rig-visual.js';
import { applyAsset } from '../src/assets/library.js';
import {
  addTransformKeys,
  duplicateClip,
  pause,
  play,
  player,
  seek,
  stop,
  tick,
  validateClip,
} from '../src/anim/timeline.js';
import { buildClip } from '../src/anim/clips.js';
import { cameraErrorMessage, mocapCapabilities } from '../src/anim/mocap.js';
import {
  buildObjectGLB,
  characterAnimationClip,
  parseGLTFAsset,
} from '../src/assets/io.js';
import { validateGLBBuffer, validateGLTF } from '../src/assets/validate.js';
import {
  loadLocal,
  saveLocal,
  serializeObjectForLibrary,
  serializeWorld,
} from '../src/core/project.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

let studio;

beforeEach(() => {
  studio = setupStudio();
});

function accessoryIds(char) {
  const ids = [];
  char.bones.Head?.traverse((node) => {
    if (node.userData?.id) ids.push(node.userData.id);
  });
  char.bones.Chest?.traverse((node) => {
    if (node.userData?.id) ids.push(node.userData.id);
  });
  return ids;
}

test('character customization includes clothing, accessories and four facial blendshapes', () => {
  const char = createCharacter({
    name: 'Phase Three',
    height: 1.84,
    topStyle: 'long-sleeve',
    accessory: 'headphones',
    fabric: 'leather',
    accessoryColor: '#7dd3fc',
    hairStyle: 'bun',
    face: { jaw: 0.72, cheek: 0.31, eyeSize: 0.66 },
  });

  assert.equal(char.boneList.length, 19);
  assert.equal(char.params.topStyle, 'long-sleeve');
  assert.equal(char.params.accessory, 'headphones');
  assert.equal(char.params.fabric, 'leather');
  assert.equal(char.mesh.material[1].roughness, 0.38);
  assert.equal(char.mesh.material[1].metalness, 0.12);
  assert.equal(char.blendshapes.length, 4);
  assert.deepEqual(char.blendshapes.map((shape) => shape.name), ['smile', 'jaw', 'pucker', 'frown']);
  assert.equal(char.parts.mouth.geometry.morphAttributes.position.length, 4);

  const ids = accessoryIds(char);
  assert.ok(ids.some((id) => id.includes('headphoneBand')));
  assert.ok(ids.some((id) => id.includes('headphoneCupL')));
  assert.ok(char.parts.hair);
  assert.equal(char.params.face.jaw, 0.72);

  char.setExpression({ pucker: 0.8, frown: 0.45, smile: 0.6 });
  assert.equal(char.parts.mouth.morphTargetInfluences[0], 0.6);
  assert.equal(char.parts.mouth.morphTargetInfluences[2], 0.8);
  assert.equal(char.parts.mouth.morphTargetInfluences[3], 0.45);
});

test('rig hierarchy and generated skin weights are valid and serialize with the character', () => {
  const char = studio.char;
  const rig = describeRig(char);
  const validation = validateRigDescriptor(rig);

  assert.equal(validation.ok, true, validation.errors.join(' '));
  assert.equal(rig.boneCount, 19);
  assert.equal(rig.skin.stats.weightedVertices, rig.skin.stats.vertices);
  assert.equal(rig.skin.stats.unweightedVertices, 0);
  assert.equal(rig.skin.stats.invalidBoneReferences, 0);
  assert.equal(rig.skin.stats.maxInfluences, 2);
  assert.equal(rig.skin.stats.bonesUsed, 19);
  assert.equal(rig.blendshapes.length, 4);
  assert.equal(rig.bones.find((bone) => bone.name === 'Head').parent, 'Neck');
  assert.equal(rig.bones.find((bone) => bone.name === 'Hips').parent, null);

  const malformed = {
    ...rig,
    bones: [...rig.bones, { name: 'Ghost', parent: 'MissingBone', restPosition: [0, 0, 0], restQuaternion: [0, 0, 0, 1] }],
  };
  const bad = validateRigDescriptor(malformed);
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /missing parent/i);

  assert.equal(showRigOverlay(char, true), true);
  assert.equal(rigOverlayVisible(char), true);
  assert.ok(char.group.children.some((child) => child.userData.helper));
  assert.equal(describeRig(char).boneCount, 19);
  clearRigOverlays();
  assert.equal(rigOverlayVisible(char), false);

  const payload = serializeObjectForLibrary(char.group);
  assert.equal(payload.type, 'character');
  assert.ok(payload.rig);
  assert.equal(payload.rig.boneCount, 19);
  assert.equal(payload.rig.skin.ok, true);

  char.params.accessory = 'cap';
  char.params.accessoryColor = '#f472b6';
  char.setExpression({ pucker: 0.7 });
  const saved = saveLocal();
  assert.equal(saved.ok, true);

  const disk = loadLocal();
  assert.equal(disk.ok, true);
  const restored = app.characters.get(char.id);
  assert.ok(restored);
  assert.equal(restored.params.accessory, 'cap');
  assert.equal(restored.params.accessoryColor, '#f472b6');
  assert.equal(restored.expression.pucker, 0.7);
  assert.equal(restored.boneList.length, 19);
  assert.equal(describeRig(restored).skin.ok, true);
});

test('character rebuilds preserve the rig and expression while changing wardrobe', () => {
  const original = studio.char;
  const pose = original.capturePose();
  pose.quat.ForearmR = [0, 0.38268343, 0, 0.92387953];
  original.applyPose(pose);
  original.setExpression({ smile: 0.8, pucker: 0.35 });
  assert.equal(showRigOverlay(original, true), true);

  const next = rebuildCharacter(original, {
    topStyle: 'jacket',
    accessory: 'chain',
    fabric: 'satin',
    accessoryColor: '#d1d5db',
  });
  assert.equal(next.boneList.length, 19);
  assert.equal(next.params.topStyle, 'jacket');
  assert.equal(next.params.accessory, 'chain');
  assert.equal(next.mesh.material[1].roughness, 0.5);
  assert.equal(next.expression.smile, 0.8);
  assert.equal(next.expression.pucker, 0.35);
  assert.deepEqual(next.capturePose().quat.ForearmR, [0, 0.38268343, 0, 0.92387953]);
  assert.equal(describeRig(next).skin.stats.weightedVertices, describeRig(next).skin.stats.vertices);
  assert.ok(accessoryIds(next).some((id) => id.includes('chain')));
  assert.equal(showRigOverlay(next, true), true);
  assert.equal(rigOverlayVisible(next), true);
  assert.equal(rigOverlayVisible(original), false);
  clearRigOverlays();
});

test('animation tracks support position, rotation and scale keys, playback, stop and duplication', () => {
  const char = studio.char;
  setSelection([char.group]);
  const { x, y, z } = char.group.position;
  char.group.position.set(x + 0.4, y, z);
  player.time = 0.8;
  const keyed = addTransformKeys();
  assert.equal(keyed.ok, true, keyed.message);
  const paths = studio.baseClip.tracks.map((track) => track.path);
  assert.ok(paths.includes('position'));
  assert.ok(paths.includes('quaternion'));
  assert.ok(paths.includes('scale'));
  assert.equal(validateClip(studio.baseClip).ok, true);

  play();
  assert.equal(player.playing, true);
  const before = player.time;
  tick(0.25);
  assert.ok(player.time >= before);
  pause();
  assert.equal(player.playing, false);
  seek(1.25);
  assert.equal(player.time, 1.25);
  stop();
  assert.equal(player.time, 0);
  assert.equal(player.playing, false);

  const copy = duplicateClip(studio.baseClip.id);
  assert.ok(copy);
  assert.notEqual(copy.id, studio.baseClip.id);
  assert.equal(copy.name, 'Base Clip Copy');
  assert.equal(copy.tracks.length, studio.baseClip.tracks.length);
  assert.notEqual(copy.tracks[0], studio.baseClip.tracks[0]);
  assert.equal(player.clip.id, copy.id);

  const invalid = {
    ...copy,
    duration: 0,
    tracks: [
      { targetId: char.id, path: 'quaternion', keys: [{ t: -1, v: [0, 0, 0] }] },
      { targetId: char.id, bone: 'Head', keys: [{ t: 0, v: [0, 0, 0, 1] }] },
    ],
  };
  const bad = validateClip(invalid);
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(' '), /positive duration|non-quaternion|invalid time/i);
  assert.match(bad.errors.join(' '), /no path/i);
});

test('validated clips can be inserted from the shared library and invalid clips are refused', async () => {
  const clip = buildClip(studio.char, 'walk');
  const inserted = await applyAsset({
    kind: 'clip',
    name: 'Library Walk',
    payload: JSON.parse(JSON.stringify(clip)),
  });
  assert.equal(inserted.ok, true, inserted.message);
  const firstInsertedId = player.clip.id;
  assert.notEqual(firstInsertedId, clip.id);
  assert.equal(app.project.activeClipId, firstInsertedId);
  assert.equal(app.project.clips.filter((item) => item.id === firstInsertedId).length, 1);

  const insertedAgain = await applyAsset({
    kind: 'clip',
    name: 'Library Walk',
    payload: JSON.parse(JSON.stringify(clip)),
  });
  assert.equal(insertedAgain.ok, true, insertedAgain.message);
  assert.notEqual(player.clip.id, firstInsertedId);
  assert.equal(app.project.clips.filter((item) => item.id === player.clip.id).length, 1);

  const refused = await applyAsset({
    kind: 'clip',
    name: 'Broken Clip',
    payload: { id: 'bad', name: 'Broken', duration: 0, tracks: [] },
  });
  assert.equal(refused.ok, false);
  assert.match(refused.message, /invalid/i);
});

test('mocap capability reporting is honest and distinguishes unsupported camera access', () => {
  const unsupported = mocapCapabilities({}, { isSecureContext: true });
  assert.equal(unsupported.supported, false);
  assert.equal(unsupported.camera, false);
  assert.match(unsupported.reason, /camera capture/i);

  const insecure = mocapCapabilities({ mediaDevices: { getUserMedia() {} } }, { isSecureContext: false });
  assert.equal(insecure.supported, false);
  assert.match(insecure.reason, /HTTPS or localhost/i);

  const available = mocapCapabilities({ mediaDevices: { getUserMedia() {} } }, { isSecureContext: true });
  assert.equal(available.supported, true);
  assert.equal(available.reason, '');
  assert.match(cameraErrorMessage({ name: 'NotAllowedError' }), /permission was denied/i);
  assert.match(cameraErrorMessage({ name: 'NotFoundError' }), /No usable camera/i);
  assert.match(cameraErrorMessage({ name: 'NotReadableError' }), /busy/i);
});

test('a real rigged GLB carries skin, skeleton and animation through export and import', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'tgg-phase3-'));
  const filename = path.join(tmp, 'rigged-wave.glb');
  try {
    const char = studio.char;
    const clip = buildClip(char, 'wave');
    clip.tracks.push({
      targetId: char.id,
      path: 'position',
      keys: [{ t: 0, v: [0, 0, 0] }, { t: 1, v: [0.2, 0, 0] }],
    });
    const animation = characterAnimationClip(char, clip);
    assert.ok(animation);
    assert.ok(animation.tracks.length >= 2);

    const built = await buildObjectGLB({ objects: char.group, animations: [animation] });
    assert.equal(built.ok, true, built.message);
    assert.equal(built.validation.ok, true, built.validation.errors.join(' '));
    assert.equal(built.validation.stats.skins, 1);
    assert.equal(built.validation.stats.animations, 1);
    assert.ok(built.validation.stats.bones || built.objectValidation.stats.bones >= 19);

    await writeFile(filename, Buffer.from(built.data));
    const disk = await readFile(filename);
    const diskBuffer = disk.buffer.slice(disk.byteOffset, disk.byteOffset + disk.byteLength);
    const diskValidation = validateGLBBuffer(diskBuffer);
    assert.equal(diskValidation.ok, true, diskValidation.errors.join(' '));
    assert.equal(diskValidation.stats.animations, 1);
    assert.equal(diskValidation.stats.skins, 1);
    const channels = diskValidation.doc.animations[0].channels;
    assert.ok(channels.some((channel) => channel.target.path === 'weights'));
    assert.ok(channels.some((channel) => channel.target.path === 'translation'));
    const mouthMesh = diskValidation.doc.meshes.find((mesh) => mesh.extras?.targetNames?.includes('smile'));
    assert.ok(mouthMesh, 'the mouth mesh should carry named blendshape targets');
    assert.deepEqual(mouthMesh.extras.targetNames, ['smile', 'jaw', 'pucker', 'frown']);

    const imported = await parseGLTFAsset(diskBuffer, { name: 'rigged-wave.glb', attach: false });
    assert.equal(imported.ok, true, imported.message);
    assert.equal(imported.animations.length, 1);
    assert.equal(imported.animations[0].name, 'Wave');
    assert.equal(imported.animationInfo.count, 1);
    let skinned = 0;
    let skeletonBones = 0;
    imported.root.traverse((node) => {
      if (node.isSkinnedMesh) {
        skinned += 1;
        skeletonBones = Math.max(skeletonBones, node.skeleton?.bones?.length || 0);
      }
    });
    assert.ok(skinned >= 1);
    assert.equal(skeletonBones, 19);
    assert.equal(imported.objectValidation.ok, true, imported.objectValidation.errors.join(' '));
    assert.ok(imported.objectValidation.stats.bones >= 19);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('invalid glTF rig and animation references are rejected structurally', () => {
  const doc = {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }, { skin: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ count: 3, type: 'VEC3', componentType: 5126 }],
    buffers: [{ byteLength: 36 }],
    skins: [{ joints: [99], inverseBindMatrices: 0 }],
    animations: [{
      channels: [{ sampler: 0, target: { node: 99, path: 'rotation' } }],
      samplers: [{ input: 0, output: 99 }],
    }],
  };
  const result = validateGLTF(doc);
  assert.equal(result.ok, false);
  const errors = result.errors.join(' ');
  assert.match(errors, /missing joint node/i);
  assert.match(errors, /inverseBindMatrices/i);
  assert.match(errors, /missing node/i);
  assert.match(errors, /has no output accessor|missing output/i);
});

test('skin inspection reads interleaved skin attributes at their real stride', () => {
  const char = studio.char;
  const source = char.mesh.geometry;
  const position = source.getAttribute('position');
  const index = source.getAttribute('skinIndex');
  const weight = source.getAttribute('skinWeight');
  const count = position.count;
  // An exporter that shares one buffer across POSITION/JOINTS_0/WEIGHTS_0 hands
  // three.js an InterleavedBufferAttribute whose `.array` is the whole buffer.
  // Indexing it as if it were packed reads other vertices and invents bad bones.
  const stride = 3 + 4 + 4;
  const data = new Float32Array(count * stride);
  for (let v = 0; v < count; v += 1) {
    const base = v * stride;
    data[base] = position.getX(v);
    data[base + 1] = position.getY(v);
    data[base + 2] = position.getZ(v);
    const indices = [index.getX(v), index.getY(v), index.getZ(v), index.getW(v)];
    const weights = [weight.getX(v), weight.getY(v), weight.getZ(v), weight.getW(v)];
    for (let component = 0; component < 4; component += 1) {
      data[base + 3 + component] = indices[component];
      data[base + 7 + component] = weights[component];
    }
  }
  const buffer = new THREE.InterleavedBuffer(data, stride);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute('skinIndex', new THREE.InterleavedBufferAttribute(buffer, 4, 3));
  geometry.setAttribute('skinWeight', new THREE.InterleavedBufferAttribute(buffer, 4, 7));
  const mesh = new THREE.SkinnedMesh(geometry, char.mesh.material);
  mesh.skeleton = char.mesh.skeleton;

  const result = inspectSkinWeights(mesh, char.boneList.length);
  assert.equal(result.stats.invalidBoneReferences, 0);
  assert.equal(result.stats.unweightedVertices, 0);
  assert.equal(result.stats.nonNormalizedVertices, 0);
  assert.equal(result.ok, true, result.errors.join(' '));
});

test('skin inspection detects unweighted vertices and invalid bone references', () => {
  const char = studio.char;
  const mesh = new THREE.SkinnedMesh(char.mesh.geometry.clone(), char.mesh.material);
  mesh.skeleton = char.mesh.skeleton;
  const weights = mesh.geometry.getAttribute('skinWeight');
  const indices = mesh.geometry.getAttribute('skinIndex');
  weights.setX(0, 0);
  weights.setY(0, 0);
  weights.setZ(0, 0);
  weights.setW(0, 0);
  indices.setX(1, 999);
  weights.setX(1, 1);
  const result = inspectSkinWeights(mesh, char.boneList.length);
  assert.equal(result.ok, false);
  assert.ok(result.stats.unweightedVertices >= 1);
  assert.ok(result.stats.invalidBoneReferences >= 1);
  assert.equal(listDeformBones(char).length, 19);
  assert.equal(serializeWorld().objects.find((obj) => obj.id === char.id)?.rig?.boneCount, 19);
});
