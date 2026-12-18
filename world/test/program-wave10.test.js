/**
 * Wave 10 — additive clip layers, the keyboard shortcut registry and light-rig
 * version validation. Also pins the Wave 9 review fix: a blend layer now blends
 * against the base clip's sampled values, so repeating a time is idempotent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import {
  addClipLayer,
  blendValues,
  clipLayers,
  CLIP_LAYER_MODES,
  seek,
  setClipLayerMode,
  setClipLayerWeight,
  validateClip,
} from '../src/anim/timeline.js';
import {
  clearShortcuts,
  formatShortcut,
  hasShortcut,
  listShortcuts,
  matchShortcut,
  normalizeShortcut,
  registerShortcut,
  shortcutConflicts,
  shortcutForEvent,
  unregisterShortcut,
} from '../src/ui/shortcuts.js';
import { LIGHT_RIG_FORMAT, LIGHT_RIG_VERSION } from '../src/core/contracts.js';
import { createLightRigAsset, validateLightRig } from '../src/vfx/effect-assets.js';

const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;

function addSourceClip(base, tracks) {
  const clip = { id: 'clip_source', name: 'Source', duration: 2, fps: 30, loop: true, tracks };
  app.project.clips.push(clip);
  return clip;
}

/* ------------------------------------------------------------------ *
 * W3-14 — additive animation layer
 * ------------------------------------------------------------------ */

test('additive layers add the source motion on top of the base clip', () => {
  const studio = setupStudio();
  const base = studio.baseClip;
  const charId = studio.char.id;
  const quarterTurn = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
  base.tracks = [
    { targetId: charId, path: 'position', keys: [{ t: 0, v: [2, 0, 0] }, { t: 2, v: [2, 0, 0] }] },
    { targetId: charId, path: 'quaternion', keys: [{ t: 0, v: [0, 0, 0, 1] }, { t: 2, v: [0, 0, 0, 1] }] },
  ];
  addSourceClip(base, [
    { targetId: charId, path: 'position', keys: [{ t: 0, v: [0, 0, 0] }, { t: 2, v: [0, 0, 4] }] },
    { targetId: charId, path: 'quaternion', keys: [{ t: 0, v: [0, 0, 0, 1] }, { t: 2, v: quarterTurn }] },
  ]);
  assert.ok(CLIP_LAYER_MODES.includes('additive'));

  const added = addClipLayer(base, { clipId: 'clip_source', weight: 1, mode: 'additive' });
  assert.equal(added.ok, true, added.message);
  assert.equal(clipLayers(base)[0].mode, 'additive');

  seek(1);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 2], 'the source offset is added to the base pose');
  assert.ok(near(studio.char.group.quaternion.y, Math.sin(Math.PI / 8)), 'rotations add as a delta');

  const layer = clipLayers(base)[0];
  setClipLayerWeight(base, layer.id, 0.5);
  seek(1);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 1], 'weight scales the added motion');
  assert.ok(near(studio.char.group.quaternion.y, Math.sin(Math.PI / 16)));

  seek(1);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 1], 'additive layers are idempotent');

  const backToBlend = setClipLayerMode(base, layer.id, 'blend');
  assert.equal(backToBlend.ok, true, backToBlend.message);
  assert.equal('mode' in clipLayers(base)[0], false, 'blend is the default and is not stored');
  seek(1);
  assert.deepEqual(studio.char.group.position.toArray(), [1, 0, 1], 'blend mode mixes toward the source');

  setClipLayerMode(base, layer.id, 'additive');
  assert.equal(validateClip(base).ok, true);
  base.layers[0].mode = 'replace';
  assert.match(validateClip(base).errors.join(' '), /mode must be/);
  assert.match(setClipLayerMode(base, layer.id, 'replace').message, /Unknown layer mode/);
  app.project.clips.push({ id: 'clip_second', name: 'Second', duration: 1, fps: 30, loop: true, tracks: [] });
  assert.match(addClipLayer(base, { clipId: 'clip_second', mode: 'replace' }).message, /Unknown layer mode/);
  delete base.layers;
});

test('blend layers are deterministic and only touch properties the base animates', () => {
  const studio = setupStudio();
  const base = studio.baseClip;
  const charId = studio.char.id;
  base.tracks = [{ targetId: charId, path: 'position', keys: [{ t: 0, v: [2, 0, 0] }, { t: 2, v: [2, 0, 0] }] }];
  addSourceClip(base, [
    { targetId: charId, path: 'position', keys: [{ t: 0, v: [0, 0, 4] }, { t: 2, v: [0, 0, 4] }] },
    { targetId: charId, path: 'expr:smile', keys: [{ t: 0, v: 1 }, { t: 2, v: 1 }] },
  ]);
  studio.char.setExpression({ smile: 0.2 });
  addClipLayer(base, { clipId: 'clip_source', weight: 0.5 });

  seek(0);
  const first = studio.char.group.position.toArray();
  seek(0);
  const second = studio.char.group.position.toArray();
  seek(0);
  assert.deepEqual(second, first, 'repeating the time does not creep toward the source');
  assert.deepEqual(studio.char.group.position.toArray(), first);
  assert.deepEqual(first, [1, 0, 2]);
  assert.equal(studio.char.expression.smile, 0.2, 'a property only the layer animates is left alone');
  delete base.layers;
});

test('additive blending falls back to the base when it has no reference value', () => {
  assert.equal(blendValues(2, 4, 0.5, { additive: true }), 2);
  assert.equal(blendValues(2, 4, 0.5, { additive: true, reference: 1 }), 3.5);
  assert.equal(blendValues(2, 4, 0, { additive: true, reference: 1 }), 2);
  assert.equal(blendValues(2, 4, 1, { additive: true, reference: 1 }), 5);
});

/* ------------------------------------------------------------------ *
 * W1-16 / W1-17 — shortcut registry and conflict detection
 * ------------------------------------------------------------------ */

test('shortcut registry normalises, matches and detects conflicts', () => {
  clearShortcuts();
  assert.equal(normalizeShortcut('Cmd + Shift + K'), 'mod+shift+k');
  assert.equal(normalizeShortcut('ctrl+s'), 'mod+s');
  assert.equal(normalizeShortcut('option'), '', 'a modifier without a key is not a shortcut');
  assert.equal(normalizeShortcut(''), '');
  assert.equal(formatShortcut('mod+shift+/'), '⌘/Ctrl + ⇧ + /');
  assert.equal(formatShortcut('space'), 'Space');
  assert.equal(formatShortcut('escape'), 'Esc');

  assert.equal(shortcutForEvent({ key: 'J', shiftKey: true }), 'shift+j');
  assert.equal(shortcutForEvent({ key: '?', shiftKey: true }), 'shift+/');
  assert.equal(shortcutForEvent({ key: ' ', metaKey: true }), 'mod+space');
  assert.equal(shortcutForEvent({ key: 'z', ctrlKey: true }), 'mod+z');

  const calls = [];
  const alpha = registerShortcut({ id: 'test.alpha', keys: 'j', label: 'Alpha', scope: 'test', run: () => calls.push('alpha') });
  assert.equal(alpha.combo, 'j');
  assert.equal(hasShortcut('test.alpha'), true);
  registerShortcut({ id: 'test.question', keys: 'shift+/', label: 'Question', scope: 'test', run: () => calls.push('question') });
  registerShortcut({ id: 'test.other', keys: 'j', label: 'Other scope', scope: 'other', run: () => calls.push('other') });

  assert.equal(matchShortcut({ key: 'j' }, { scope: 'test' }).id, 'test.alpha');
  matchShortcut({ key: 'j' }, { scope: 'test' }).run();
  assert.deepEqual(calls, ['alpha'], 'scope selects one binding');
  assert.equal(matchShortcut({ key: 'j' }, { scope: 'missing' }), null);
  assert.equal(matchShortcut({ key: 'j', defaultPrevented: true }, { scope: 'test' }), null);
  assert.equal(matchShortcut({ key: 'j', ctrlKey: true }, { scope: 'test' }), null, 'modifiers are part of the match');
  assert.equal(matchShortcut({ key: '?', shiftKey: true }, { scope: 'test' }).id, 'test.question');

  const conflicts = shortcutConflicts();
  assert.equal(conflicts.length, 0, 'different scopes never conflict');
  registerShortcut({ id: 'test.alpha-copy', keys: 'J', label: 'Alpha copy', scope: 'test', run: () => {} });
  const [conflict] = shortcutConflicts();
  assert.deepEqual(conflict.ids, ['test.alpha', 'test.alpha-copy']);
  assert.equal(conflict.scope, 'test');
  assert.equal(conflict.label, 'J');

  assert.throws(() => registerShortcut({ id: 'test.alpha', keys: 'k', label: 'Dup', run: () => {} }), /already registered/);
  assert.throws(() => registerShortcut({ id: 'test.nokeys', keys: ' ', label: 'No keys', run: () => {} }), /needs a key/);
  assert.throws(() => registerShortcut({ id: 'test.norun', keys: 'k', label: 'No run' }), /needs a handler/);

  assert.equal(listShortcuts({ scope: 'test', listedOnly: true }).length, 3);
  unregisterShortcut('test.question');
  assert.equal(hasShortcut('test.question'), false);
  clearShortcuts();
  assert.deepEqual(listShortcuts(), []);
});

test('plain letter bindings still fire while Shift is held', () => {
  clearShortcuts();
  const calls = [];
  registerShortcut({ id: 'test.frame', keys: 'f', label: 'Frame', scope: 'test', run: () => calls.push('frame') });
  registerShortcut({ id: 'test.duplicate', keys: 'shift+d', label: 'Duplicate', scope: 'test', run: () => calls.push('duplicate') });
  registerShortcut({ id: 'test.delete', keys: 'delete', label: 'Delete', scope: 'test', run: () => calls.push('delete') });

  assert.equal(matchShortcut({ key: 'F', shiftKey: true }, { scope: 'test' }).id, 'test.frame');
  assert.equal(matchShortcut({ key: 'f' }, { scope: 'test' }).id, 'test.frame');
  assert.equal(matchShortcut({ key: 'D', shiftKey: true }, { scope: 'test' }).id, 'test.duplicate', 'an explicit Shift binding wins');
  assert.equal(matchShortcut({ key: 'd', shiftKey: true }, { scope: 'test' }).id, 'test.duplicate');
  assert.equal(matchShortcut({ key: 'd' }, { scope: 'test' }), null, 'a Shift-only binding does not fire without Shift');
  assert.equal(matchShortcut({ key: 'Delete', shiftKey: true }, { scope: 'test' }).id, 'test.delete');
  assert.equal(matchShortcut({ key: 'F', shiftKey: true, ctrlKey: true }, { scope: 'test' }), null, 'the fallback keeps other modifiers');

  matchShortcut({ key: 'F', shiftKey: true }, { scope: 'test' }).run();
  assert.deepEqual(calls, ['frame']);
  clearShortcuts();
});

/* ------------------------------------------------------------------ *
 * W2-30 — light-rig version validation
 * ------------------------------------------------------------------ */

test('light rigs carry a version and reject newer documents', () => {
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(1, 3, 2);
  const built = createLightRigAsset([light], { name: 'Key rig' });
  assert.equal(built.ok, true, built.message);
  assert.equal(built.payload.format, LIGHT_RIG_FORMAT);
  assert.equal(built.payload.version, LIGHT_RIG_VERSION);
  assert.deepEqual(validateLightRig(built.payload), { ok: true, errors: [] });
  assert.equal(validateLightRig({ ...built.payload, version: undefined }).ok, true, 'a missing version is version 1');
  assert.match(validateLightRig({ ...built.payload, version: 9 }).errors.join(' '), /supports version/);
  assert.match(validateLightRig({ ...built.payload, version: 'one' }).errors.join(' '), /Unsupported light-rig version/);
  assert.match(validateLightRig({ ...built.payload, version: 0 }).errors.join(' '), /Unsupported light-rig version/);
  assert.match(validateLightRig({ ...built.payload, format: 'tgg-nope' }).errors[0], /not a TGG light rig/);
  assert.equal(validateLightRig({ lights: [] }).ok, false);
});
