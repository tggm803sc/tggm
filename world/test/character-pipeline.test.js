/**
 * Character pipeline contract.
 *
 * The point of these tests is the failure path: a character that cannot be
 * loaded or does not validate must resolve to the procedural fallback and say
 * so, never throw and never claim to be authored art.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CHARACTER_CLIPS,
  EXPRESSION_PRESETS,
  REQUIRED_SLOTS,
  createClipPlayer,
  createExpressionDriver,
  createLodController,
  describeCharacterPath,
  inferHumanoidBones,
  loadCharacter,
  validateCharacter,
  validateClips,
} from '../src/world/game/character-pipeline.js';

const BONE_NAMES = [
  'Hips', 'Spine', 'Chest', 'Neck', 'Head',
  'LeftShoulder', 'LeftUpperArm', 'LeftLowerArm', 'LeftHand',
  'RightShoulder', 'RightUpperArm', 'RightLowerArm', 'RightHand',
  'LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot',
  'RightUpperLeg', 'RightLowerLeg', 'RightFoot',
];

/** A minimal but genuinely skinned rig: real bones, real weights, real binder. */
function makeSkinnedCharacter({ weights = null, bones = BONE_NAMES } = {}) {
  const root = new THREE.Group();
  const instances = bones.map((name) => {
    const bone = new THREE.Bone();
    bone.name = name;
    return bone;
  });
  // Chain every bone under hips so the hierarchy is a real skeleton.
  for (let i = 1; i < instances.length; i += 1) instances[0].add(instances[i]);
  root.add(instances[0]);

  const geometry = new THREE.BufferGeometry();
  const count = 6;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const index = new Uint16Array(count * 4);
  const weight = new Float32Array(count * 4);
  for (let v = 0; v < count; v += 1) {
    const custom = weights ? weights(v) : null;
    if (custom) {
      index.set(custom.index, v * 4);
      weight.set(custom.weight, v * 4);
    } else {
      index.set([0, 1, 0, 0], v * 4);
      weight.set([0.6, 0.4, 0, 0], v * 4);
    }
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));

  const skeleton = new THREE.Skeleton(instances);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  mesh.name = 'body';
  root.add(mesh);
  mesh.bind(skeleton);
  return { root, mesh, skeleton, bones: instances };
}

test('the humanoid contract covers the slots a clip will drive', () => {
  assert.equal(REQUIRED_SLOTS.length, 17);
  assert.deepEqual(CHARACTER_CLIPS.slice(0, 3), ['idle', 'walk', 'run']);
  const { slots, missing } = inferHumanoidBones(makeSkinnedCharacter().root);
  assert.equal(missing.length, 0);
  for (const slot of REQUIRED_SLOTS) assert.ok(slots[slot], `${slot} did not map`);
});

test('Mixamo shin names map onto the lower-leg slots', () => {
  const mixamo = BONE_NAMES.map((name) => ({ LeftLowerLeg: 'LeftLeg', RightLowerLeg: 'RightLeg' }[name] || name));
  const { slots, missing } = inferHumanoidBones(makeSkinnedCharacter({ bones: mixamo }).root);
  assert.equal(missing.length, 0);
  assert.equal(slots.lowerLegL?.name, 'LeftLeg');
  assert.equal(slots.lowerLegR?.name, 'RightLeg');
});

test('a valid skinned character passes validation with real weights', () => {
  const { root } = makeSkinnedCharacter();
  const verdict = validateCharacter(root);
  assert.equal(verdict.ok, true, verdict.errors.join('; '));
  assert.equal(verdict.errors.length, 0);
  assert.equal(verdict.stats.meshCount, 1);
  assert.equal(verdict.stats.boneCount, BONE_NAMES.length);
  assert.equal(verdict.stats.unweightedVertices, 0);
});

test('unweighted vertices and stray bone references are rejected', () => {
  const { root } = makeSkinnedCharacter({
    weights: (v) => (v === 0
      ? { index: [0, 0, 0, 0], weight: [0, 0, 0, 0] }
      : { index: [0, 1, 999, 0], weight: [0.4, 0.3, 0.3, 0] }),
  });
  const verdict = validateCharacter(root);
  assert.equal(verdict.ok, false);
  assert.match(verdict.errors.join(' '), /no skin influence/);
  assert.match(verdict.errors.join(' '), /missing bones/);
});

test('a rig with no skinned mesh or no humanoid bones is rejected, not thrown', () => {
  const empty = new THREE.Group();
  empty.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
  const verdict = validateCharacter(empty);
  assert.equal(verdict.ok, false);
  assert.match(verdict.errors.join(' '), /no SkinnedMesh/);
  assert.match(verdict.errors.join(' '), /missing required humanoid bones/);
  assert.equal(validateCharacter(null).ok, false);
});

test('a missing or failing GLB resolves to the procedural fallback', async () => {
  const none = await loadCharacter({ avatar: {} });
  assert.equal(none.isAuthored, false);
  assert.ok(none.node);
  assert.equal(describeCharacterPath(none), 'procedural fallback');
  assert.match(none.errors.join(' '), /no authored character supplied/);

  const broken = await loadCharacter({
    url: 'assets/world/missing-character.glb',
    avatar: {},
    load: async () => {
      throw new Error('404');
    },
  });
  assert.equal(broken.isAuthored, false);
  assert.ok(broken.node);
  assert.match(broken.errors.join(' '), /load failed: 404/);
  assert.equal(broken.stats().isAuthored, false);

  const invalid = await loadCharacter({
    url: 'assets/world/bad-rig.glb',
    load: async () => ({ scene: new THREE.Group(), animations: [] }),
  });
  assert.equal(invalid.isAuthored, false);
  assert.match(invalid.errors.join(' '), /no SkinnedMesh/);
});

test('a validated GLB drives the authored path with clips and LOD stats', async () => {
  const built = makeSkinnedCharacter();
  const clip = new THREE.AnimationClip('Walk', 1, [
    new THREE.VectorKeyframeTrack('.position', [0, 1], [0, 0, 0, 0, 0, 0]),
  ]);
  const character = await loadCharacter({
    url: 'assets/world/authored.glb',
    load: async () => ({ scene: built.root, animations: [clip] }),
  });
  assert.equal(character.isAuthored, true);
  assert.equal(describeCharacterPath(character), 'authored (skinned GLB)');
  assert.ok(character.clips.has('walk'));
  assert.deepEqual(character.clips.clipNames, ['Walk']);
  assert.equal(character.stats().bones, BONE_NAMES.length);
  assert.equal(character.stats().lod.of, 1);
});

test('clip playback crossfades and advances the mixer', () => {
  const root = new THREE.Object3D();
  const child = new THREE.Object3D();
  child.name = 'hips';
  root.add(child);
  const make = (name) => new THREE.AnimationClip(name, 1, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 1], [0, 0, 0, 1, 0, 0]),
  ]);
  const mixer = new THREE.AnimationMixer(root);
  const clips = createClipPlayer({ mixer, animations: [make('Idle'), make('Walk')] });

  assert.equal(clips.play('idle').ok, true);
  assert.equal(clips.current, 'idle');
  const faded = clips.play('walk', { fade: 0.3 });
  assert.equal(faded.ok, true);
  assert.equal(clips.current, 'walk');
  const before = mixer.time;
  const delta = clips.update(0.25);
  assert.equal(delta, 0.25);
  assert.ok(mixer.time > before, 'mixer did not advance');
  assert.equal(clips.play('sit').ok, false);
  assert.equal(clips.stats().clips, 2);
});

test('expressions clamp, apply to morph targets and degrade to the sculpted face', async () => {
  const root = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  head.morphTargetDictionary = { mouthSmile: 0, mouthOpen: 1, eyeBlinkLeft: 2, eyeBlinkRight: 3 };
  head.morphTargetInfluences = [0, 0, 0, 0];
  root.add(head);

  const driver = createExpressionDriver({ root });
  assert.equal(driver.available, true);
  const smile = driver.setExpression('smile', 2);
  assert.equal(smile.applied, true);
  assert.equal(head.morphTargetInfluences[0], 0.85, 'weight was not clamped to the preset');
  driver.setExpression('blink');
  assert.equal(head.morphTargetInfluences[2], 1);
  assert.equal(driver.setExpression('nonsense').ok, false);
  driver.reset();
  assert.equal(head.morphTargetInfluences[0], 0);

  const fallback = await loadCharacter({ avatar: {} });
  const degraded = fallback.expressions.setExpression('smile');
  assert.equal(degraded.morphs, false);
  assert.equal(degraded.ok, true);
  assert.equal(fallback.expressions.stats().fallback, true);
  assert.deepEqual(EXPRESSION_PRESETS.surprised.open, 0.55);
});

test('LOD swaps on distance and holds inside the hysteresis band', () => {
  const near = new THREE.Object3D();
  const mid = new THREE.Object3D();
  const far = new THREE.Object3D();
  const lod = createLodController({ levels: [near, mid, far], distances: [9, 22], hysteresis: 1.5 });

  assert.equal(lod.index, 0);
  assert.equal(near.visible, true);

  lod.update(8.9);
  assert.equal(lod.index, 0, 'swapped inside the near band');
  lod.update(10.6);
  assert.equal(lod.index, 1);
  assert.equal(mid.visible, true);
  assert.equal(near.visible, false);

  lod.update(20.4);
  assert.equal(lod.index, 1, 'dropped back inside the band');
  lod.update(23.6);
  assert.equal(lod.index, 2);
  assert.equal(far.visible, true);
  lod.update(21);
  assert.equal(lod.index, 2, 'still outside the band that would bring it back');
  lod.update(20);
  assert.equal(lod.index, 1);
  const single = createLodController({ levels: [near] });
  single.update(500);
  assert.equal(single.index, 0, 'a single level must never swap');
  assert.throws(() => createLodController({ levels: [] }), /at least one level/);
});

test('clip coverage reports which game states a rig can actually play', () => {
  const coverage = validateClips([
    { name: 'Idle' }, { name: 'Walk' }, { name: 'Talk' }, { name: 'GetIn' },
  ]);
  assert.deepEqual(coverage.names.sort(), ['enter_vehicle', 'idle', 'talk', 'walk'].sort());
  assert.ok(coverage.missing.includes('run'));
  assert.equal(coverage.count, 4);
});
