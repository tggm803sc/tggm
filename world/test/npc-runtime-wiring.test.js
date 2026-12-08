/**
 * Runtime wiring for Human Reality and the motion engine.
 *
 * Both shipped as tested libraries that the running game never imported. These
 * tests are about the wiring, not the libraries: they assert that a crowd really
 * asks `buildNpcLook` for each person (counted, not assumed), that the same NPC
 * id produces the same appearance twice, that a motion change only happens when
 * the engine's transition table allows it, and that a lower quality profile
 * animates less often.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import {
  CROWD_COATS,
  CROWD_HAIRS,
  CROWD_SHOES,
  CROWD_SKINS,
  CROWD_TROUSERS,
  createCrowd,
} from '../src/world/game/crowd-figures.js';
// Side-effect import: this is the module that registers the Human Reality builder
// with the bridge, exactly as the game does.
import '../src/world/game/district-cast.js';
import {
  hairShapeIndex,
  hasNpcLookBuilder,
  npcBridgeStats,
  npcLook,
  npcMotionFor,
  npcScaleFor,
  npcShouldAnimate,
  resetNpcBridge,
  stepNpcMotion,
} from '../src/world/game/npc-look-bridge.js';
import { MOTION_STATES, detailTier } from '../src/character/motion-engine.js';

const dom = installDom();
after(() => dom.restore());

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the cast layer registers the Human Reality builder', () => {
  assert.equal(hasNpcLookBuilder(), true, 'district-cast must register buildNpcLook at load time');
});

test('an NPC id resolves to a stable, distinct Human Reality look', () => {
  resetNpcBridge();
  const first = npcLook('cast:walker:studio-808');
  const again = npcLook('cast:walker:studio-808');
  const other = npcLook('cast:walker:the-vault');

  assert.deepEqual(JSON.parse(JSON.stringify(first)), JSON.parse(JSON.stringify(again)), 'same id, same look');
  assert.equal(first.id, 'cast:walker:studio-808');
  assert.ok(first.palette.skin.startsWith('#'), 'a real skin colour');
  assert.ok(first.palette.hair.startsWith('#'), 'a real hair colour');
  assert.ok(Number.isFinite(first.palette.height) && first.palette.height > 1.3, 'a real height');
  const hairIndex = hairShapeIndex(first.palette.hairShape);
  assert.ok(hairIndex >= 0 && hairIndex < 3, `hair shape maps onto a built mesh (got ${hairIndex})`);

  const differ = ['skin', 'hair', 'coat', 'height', 'hairShape'].filter(
    (key) => JSON.stringify(first.palette[key]) !== JSON.stringify(other.palette[key]),
  );
  assert.ok(differ.length > 0, `two ids must not be the same person (differing: ${differ.join(',') || 'none'})`);
});

test('the crowd figures actually call buildNpcLook for each person', () => {
  resetNpcBridge();
  const before = npcBridgeStats().looks;
  const crowd = createCrowd({ count: 6, seed: 9 });
  const afterBuild = npcBridgeStats();

  assert.equal(afterBuild.looks - before, 6, 'one look build per figure');
  assert.equal(crowd.looks.length, 6);
  assert.deepEqual(
    crowd.looks.map((look) => look.id),
    ['9:0', '9:1', '9:2', '9:3', '9:4', '9:5'],
    'ids derive from the crowd seed and index, so they survive a reload',
  );
  // The colours on the instanced meshes are the bridge's colours, not a palette
  // cycle that happens to match.
  const debug = crowd.debugLooks();
  const look = npcLook('9:2');
  assert.equal(debug[2].skin, look.palette.skin);
  assert.equal(debug[2].hair, look.palette.hair);
  assert.equal(debug[2].coat, look.palette.coat);
  const scale = npcScaleFor(look);
  assert.equal(debug[2].height, Number(scale.height.toFixed(3)));
});

test('a single-figure proxy keeps the palette its owner passed', () => {
  resetNpcBridge();
  const proxy = createCrowd({
    count: 1,
    seed: 4,
    coats: ['#123456'],
    trousers: ['#101010'],
    skins: ['#abcdef'],
    hairs: ['#fedcba'],
    shoes: ['#0f0f0f'],
  });
  assert.equal(npcBridgeStats().looks, 0, 'a one-person proxy is not an NPC crowd');
  assert.equal(proxy.looks[0], null);
  const torso = proxy.meshes[2];
  assert.ok(torso.instanceColor, 'torso carries per-instance colour');
  // three stores instance colours in its working colour space.
  const expected = new THREE.Color('#123456');
  assert.ok(Math.abs(torso.instanceColor.array[0] - expected.r) < 0.01, 'coat colour came from the caller');
});

test('a uniform palette survives the wiring', () => {
  resetNpcBridge();
  const queue = createCrowd({ count: 4, seed: 3, coats: ['#2a2338'] });
  assert.ok(npcBridgeStats().looks >= 4, 'the people are still looked up');
  const torso = queue.meshes[2];
  const uniform = new THREE.Color('#2a2338');
  for (let index = 0; index < 4; index += 1) {
    const offset = index * 3;
    assert.ok(
      Math.abs(torso.instanceColor.array[offset] - uniform.r) < 0.01,
      `figure ${index} keeps the queue's uniform coat`,
    );
  }
  // …while skin and hair still come from the person, not the uniform.
  const debug = queue.debugLooks();
  assert.ok(new Set(debug.map((entry) => entry.skin)).size > 1, 'a queue is not one face repeated');
});

test('the public crowd contract is unchanged', () => {
  resetNpcBridge();
  const crowd = createCrowd({ count: 3, seed: 11 });
  assert.equal(typeof crowd.addTo, 'function');
  assert.equal(typeof crowd.place, 'function');
  assert.equal(typeof crowd.setVisible, 'function');
  assert.equal(typeof crowd.flush, 'function');
  assert.equal(crowd.count, 3);
  assert.equal(crowd.meshes.length, 8, 'legs, shoes, torso, head, three hair styles, face');
  assert.equal(CROWD_COATS.length, 7);
  assert.equal(CROWD_TROUSERS.length, 5);
  assert.equal(CROWD_SKINS.length, 6);
  assert.equal(CROWD_HAIRS.length, 7);
  assert.equal(CROWD_SHOES.length, 5);
  crowd.place(1, { x: 2, z: 3, heading: 0.4 });
  crowd.setVisible(2);
  crowd.flush();
});

test('motion changes go through the engine, and a veto is reported', () => {
  resetNpcBridge();
  const machine = npcMotionFor('cast:walker:studio-808', { state: MOTION_STATES.IDLE });
  assert.equal(machine.state, 'idle');

  const start = stepNpcMotion('cast:walker:studio-808', { desired: MOTION_STATES.WALK, speed: 0.2, dt: 0.016 });
  assert.equal(start.decision.allowed, true, 'walking from standstill is allowed');
  assert.equal(start.state, 'walk');

  const sitWhileWalking = stepNpcMotion('cast:walker:studio-808', { desired: 'sit', speed: 1.2, dt: 0.016 });
  assert.equal(sitWhileWalking.decision.allowed, false);
  assert.match(sitWhileWalking.decision.reason, /speed|no transition/);
  assert.equal(sitWhileWalking.state, 'walk', 'a vetoed transition leaves the state alone');

  const blocked = npcMotionFor('cast:walker:blocked', { state: MOTION_STATES.IDLE });
  assert.equal(blocked.state, 'idle');
  const wall = stepNpcMotion('cast:walker:blocked', { desired: MOTION_STATES.WALK, speed: 0.1, blockerDistance: 0.05 });
  assert.equal(wall.decision.allowed, false);
  assert.match(wall.decision.reason, /blocked/);
  assert.ok(npcBridgeStats().motionSteps >= 3);
});

test('a low quality profile animates less often', () => {
  assert.equal(detailTier('high').updateStride, 1);
  assert.equal(detailTier('low').updateStride, 3);
  let high = 0;
  let low = 0;
  let balanced = 0;
  for (let frame = 1; frame <= 30; frame += 1) {
    if (npcShouldAnimate('pc', frame)) high += 1;
    if (npcShouldAnimate('medium', frame)) balanced += 1;
    if (npcShouldAnimate('mobile', frame)) low += 1;
  }
  assert.equal(high, 30);
  assert.equal(balanced, 15);
  assert.equal(low, 10);
  assert.ok(low < high, 'mobile does strictly less animation work');
});

test('the running game imports the wired modules', () => {
  // The crowd and the district cast are the two layers the runtime actually
  // builds people from; both must reach the bridge, and session.js must reach
  // both of them.
  const bridge = source('../src/world/game/npc-look-bridge.js');
  assert.match(bridge, /buildNpcLook/);
  assert.match(bridge, /from '\.\.\/\.\.\/character\/motion-engine\.js'/);

  const crowd = source('../src/world/game/crowd-figures.js');
  assert.match(crowd, /from '\.\/npc-look-bridge\.js'/);
  assert.match(crowd, /npcLook\(/);

  const cast = source('../src/world/game/district-cast.js');
  assert.match(cast, /from '\.\/npc-look-bridge\.js'/);
  assert.match(cast, /stepNpcMotion\(/);
  assert.match(cast, /npcLook\(/);

  const session = source('../src/world/game/session.js');
  assert.ok(
    session.includes('district-cast') || session.includes('crowd-figures'),
    'session.js builds people through at least one of the wired modules',
  );
});
