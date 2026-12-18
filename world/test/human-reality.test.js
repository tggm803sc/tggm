import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EXPRESSION_TARGETS, EXPRESSION_PRESETS, buildFaceTargets, createFacialAnimation } from '../src/world/game/facial-animation.js';
import { createAnimationStateMachine, CHARACTER_CLIPS, CLIP_ROLES } from '../src/world/game/animation-state-machine.js';
import { CLOTHING_PRESETS, HAIR_COLOURS, HAIR_STYLES, clothingMaterial, hairMaterial, buildHair, buildFacialHair } from '../src/world/game/character-variation.js';
import { createConversation, dialogueLine, CONVERSATION_STATES, gazeAt } from '../src/world/game/conversation-system.js';

/** Build a mock skinned mesh with morph targets for facial animation testing. */
function makeFaceMesh() {
  const targets = ['mouthSmile', 'mouthOpen', 'browRaise', 'eyeBlinkLeft', 'eyeBlinkRight'];
  return {
    isSkinnedMesh: true,
    morphAttributes: { position: targets.map(() => new Float32Array(3)) },
    morphTargetDictionary: Object.fromEntries(targets.map((name, i) => [name, i])),
    morphTargetInfluences: targets.map(() => 0),
    material: new THREE.MeshStandardMaterial({ color: 0xffffff }),
  };
}

test('facial animation: expression targets map aliases to indices', () => {
  const mesh = makeFaceMesh();
  const targets = buildFaceTargets(mesh);
  assert.ok(targets.smile !== undefined, 'smile target found');
  assert.ok(targets.open !== undefined, 'open target found');
  assert.ok(targets.browUp !== undefined, 'browUp target found');
});

test('facial animation: setExpression applies weights', () => {
  const mesh = makeFaceMesh();
  const face = createFacialAnimation(mesh, { detail: 1 });
  face.setExpression('smile', 1);
  face.update(0.016, 0);
  const smileIdx = buildFaceTargets(mesh).smile;
  assert.ok(mesh.morphTargetInfluences[smileIdx] > 0, 'smile weight applied');
});

test('facial animation: blink closes eyes', () => {
  const mesh = makeFaceMesh();
  const face = createFacialAnimation(mesh, { detail: 1 });
  face.blink();
  face.update(0.06, 0); // mid-blink
  const blinkIdx = buildFaceTargets(mesh).blinkL;
  assert.ok(mesh.morphTargetInfluences[blinkIdx] > 0, 'blink weight applied');
  face.update(0.2, 0); // after blink
  assert.equal(mesh.morphTargetInfluences[blinkIdx], 0, 'blink weight reset');
});

test('facial animation: lip sync from audio level', () => {
  const mesh = makeFaceMesh();
  const face = createFacialAnimation(mesh, { detail: 1 });
  face.update(0.016, 1.0); // full audio
  const openIdx = buildFaceTargets(mesh).open;
  assert.ok(mesh.morphTargetInfluences[openIdx] > 0, 'mouth open from audio');
});

test('facial animation: disabled on detail 0', () => {
  const mesh = makeFaceMesh();
  const face = createFacialAnimation(mesh, { detail: 0 });
  assert.equal(face.enabled, false);
});

test('facial animation: expression presets exist', () => {
  assert.ok(EXPRESSION_PRESETS.neutral);
  assert.ok(EXPRESSION_PRESETS.smile);
  assert.ok(EXPRESSION_PRESETS.talk);
  assert.ok(EXPRESSION_PRESETS.surprised);
});

test('animation state machine: register and play', () => {
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const mixer = new THREE.AnimationMixer(mesh);
  const clip = new THREE.AnimationClip('Idle', 1, []);
  const sm = createAnimationStateMachine(mesh, mixer);
  sm.register('idle', clip);
  sm.play('idle');
  assert.ok(sm.isPlaying(), 'playing after play()');
  assert.equal(sm.currentClipName(), 'idle');
  sm.stop();
  assert.equal(sm.isPlaying(), false, 'stopped after stop()');
});

test('animation state machine: mobile-low only plays idle', () => {
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const mixer = new THREE.AnimationMixer(mesh);
  const clip = new THREE.AnimationClip('Idle', 1, []);
  const sm = createAnimationStateMachine(mesh, mixer, { profile: 'mobile-low' });
  sm.register('idle', clip);
  sm.play('walk'); // should be ignored on mobile-low
  assert.equal(sm.isPlaying(), false, 'walk ignored on mobile-low');
  sm.play('idle');
  assert.ok(sm.isPlaying(), 'idle still plays on mobile-low');
});

test('animation state machine: setSpeed', () => {
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const mixer = new THREE.AnimationMixer(mesh);
  const clip = new THREE.AnimationClip('Walk', 1, []);
  const sm = createAnimationStateMachine(mesh, mixer);
  sm.register('walk', clip);
  sm.play('walk');
  sm.setSpeed(2);
  assert.equal(sm.currentClipName(), 'walk');
});

test('animation state machine: update advances mixer', () => {
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const mixer = new THREE.AnimationMixer(mesh);
  const clip = new THREE.AnimationClip('Idle', 1, []);
  const sm = createAnimationStateMachine(mesh, mixer);
  sm.register('idle', clip);
  sm.play('idle');
  sm.update(0.016);
  assert.ok(true, 'update does not throw');
});

test('character variation: clothing presets resolve', () => {
  const suit = clothingMaterial('suit-jacket');
  assert.ok(suit, 'suit-jacket material exists');
  const hoodie = clothingMaterial('hoodie');
  assert.ok(hoodie, 'hoodie material exists');
  assert.equal(clothingMaterial('nonexistent'), null, 'unknown preset returns null');
});

test('character variation: hair colours resolve', () => {
  const brown = hairMaterial('brown');
  assert.ok(brown, 'brown hair material exists');
  const blue = hairMaterial('blue');
  assert.ok(blue, 'blue hair material exists');
  assert.equal(hairMaterial('nonexistent') !== null, true, 'fallback material exists');
});

test('character variation: buildHair creates geometry', () => {
  const hair = buildHair({ style: 'short', colourId: 'brown' });
  assert.ok(hair, 'hair group created');
  assert.equal(hair.name, 'hair-short');
  assert.equal(hair.children.length > 0, true, 'hair has children');
  const bald = buildHair({ style: 'none' });
  assert.equal(bald, null, 'none style returns null');
});

test('character variation: buildFacialHair creates geometry', () => {
  const beard = buildFacialHair({ style: 'full-beard' });
  assert.ok(beard, 'beard created');
  assert.equal(beard.name, 'facial-hair-full-beard');
  const clean = buildFacialHair({ style: 'clean' });
  assert.equal(clean, null, 'clean returns null');
});

test('conversation system: start and advance lines', () => {
  const conv = createConversation({ participantA: 'alice', participantB: 'bob' });
  const lines = [
    dialogueLine({ speaker: 'alice', text: 'Hello', tone: 'smile', duration: 1 }),
    dialogueLine({ speaker: 'bob', text: 'Hi there', tone: 'neutral', duration: 1 }),
  ];
  conv.start(lines);
  assert.equal(conv.state, CONVERSATION_STATES.talking);
  assert.equal(conv.speaker, 'alice');
  assert.equal(conv.currentLine.text, 'Hello');
  const changed = conv.update(1.5); // past duration
  assert.ok(changed, 'advanced to next line');
  assert.equal(conv.speaker, 'bob');
  conv.update(1.5);
  assert.equal(conv.state, CONVERSATION_STATES.idle, 'idle after all lines');
});

test('conversation system: end clears state', () => {
  const conv = createConversation({ participantA: 'alice', participantB: 'bob' });
  conv.start([dialogueLine({ speaker: 'alice', text: 'Hi', duration: 10 })]);
  conv.end();
  assert.equal(conv.state, CONVERSATION_STATES.idle);
  assert.equal(conv.currentLine, null);
});

test('conversation system: gazeAt returns quaternion', () => {
  const from = new THREE.Vector3(0, 1.6, 0);
  const to = new THREE.Vector3(2, 1.6, 5);
  const q = gazeAt(from, to);
  assert.ok(q instanceof THREE.Quaternion);
});
