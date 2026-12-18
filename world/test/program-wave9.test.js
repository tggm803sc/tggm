/**
 * Wave 9 — pose library, clip blend layers and shared UI affordances.
 *
 * W3-05 pose library documents, W3-13 clip blend layers, W1-14 toast queue
 * dedupe and W1-15 modal focus trapping.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { app } from '../src/core/state.js';
import { POSE_FORMAT, POSE_VERSION } from '../src/core/contracts.js';
import { applyPoseDocument, createPoseDocument, validatePoseDocument } from '../src/character/pose.js';
import { LIBRARY_KINDS, validateLibraryItem } from '../src/assets/pack.js';
import {
  addClipLayer,
  blendValues,
  clipLayers,
  removeClipLayer,
  seek,
  setClipLayerMuted,
  setClipLayerWeight,
  validateClip,
} from '../src/anim/timeline.js';
import { toast } from '../src/ui/toast.js';
import { focusableElements, trapFocus } from '../src/ui/focus.js';

/* ------------------------------------------------------------------ *
 * W3-05 — pose library assets
 * ------------------------------------------------------------------ */

test('poses save bone rotations and expression, then reapply to the rig', () => {
  const studio = setupStudio();
  const char = studio.char;
  char.bones.ForearmR.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.6);
  char.setExpression({ smile: 0.8, jaw: 0.2 });

  const built = createPoseDocument(char, { name: 'Shrug' });
  assert.equal(built.ok, true, built.message);
  assert.equal(built.document.format, POSE_FORMAT);
  assert.equal(built.document.version, POSE_VERSION);
  assert.equal(built.document.expression.smile, 0.8);
  assert.deepEqual(validatePoseDocument(built.document), { ok: true, errors: [] });
  assert.ok(LIBRARY_KINDS.includes('pose'), 'poses are a known library kind');
  assert.equal(validateLibraryItem({ kind: 'pose', name: 'Shrug', payload: built.document }).ok, true);

  char.resetPose();
  char.setExpression({ smile: 0 });
  assert.notDeepEqual(char.capturePose().quat.ForearmR, built.document.quat.ForearmR);

  const applied = applyPoseDocument(char, built.document);
  assert.equal(applied.ok, true, applied.message);
  assert.equal(applied.applied, char.boneList.length);
  assert.equal(applied.skipped, 0);
  assert.deepEqual(char.capturePose().quat.ForearmR, built.document.quat.ForearmR);
  assert.equal(char.expression.smile, 0.8);
  assert.match(applied.message, /Applied “Shrug”/);

  const extraBone = { ...built.document, quat: { ...built.document.quat, Tail: [0, 0, 0, 1] } };
  const partial = applyPoseDocument(char, extraBone);
  assert.equal(partial.ok, true);
  assert.equal(partial.skipped, 1);
  assert.match(partial.message, /1 unknown bone skipped/);

  assert.equal(validatePoseDocument({ ...built.document, format: 'tgg-nope' }).ok, false);
  assert.match(validatePoseDocument({ ...built.document, version: 9 }).errors.join(' '), /supports version/);
  assert.match(validatePoseDocument({ ...built.document, quat: {} }).errors.join(' '), /no bones/);
  assert.match(validatePoseDocument({ ...built.document, quat: { Head: [0, 0, 1] } }).errors[0], /not a quaternion/);
  assert.match(validatePoseDocument({ ...built.document, expression: { smile: 'wide' } }).errors.join(' '), /not a number/);
  assert.match(validatePoseDocument({ ...built.document, name: ' ' }).errors[0], /needs a name/);
  assert.equal(validatePoseDocument(null).ok, false);
  assert.equal(applyPoseDocument(null, built.document).ok, false);

  const invalidEntry = validateLibraryItem({ kind: 'pose', name: 'Broken', payload: { format: POSE_FORMAT } });
  assert.equal(invalidEntry.ok, false);
});

/* ------------------------------------------------------------------ *
 * W3-13 — clip blend layers
 * ------------------------------------------------------------------ */

const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;

test('blend layers ease a second clip over the active clip by weight', () => {
  const studio = setupStudio();
  const base = studio.baseClip;
  const charId = studio.char.id;
  const quarterTurn = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
  base.tracks = [
    { targetId: charId, path: 'position', keys: [{ t: 0, v: [2, 0, 0] }, { t: 2, v: [2, 0, 0] }] },
    { targetId: charId, path: 'quaternion', keys: [{ t: 0, v: [0, 0, 0, 1] }, { t: 2, v: [0, 0, 0, 1] }] },
  ];
  app.project.clips.push({
    id: 'clip_wave',
    name: 'Wave',
    duration: 2,
    fps: 30,
    loop: true,
    tracks: [
      { targetId: charId, path: 'position', keys: [{ t: 0, v: [0, 0, 4] }, { t: 2, v: [0, 0, 4] }] },
      { targetId: charId, path: 'quaternion', keys: [{ t: 0, v: quarterTurn }, { t: 2, v: quarterTurn }] },
    ],
  });
  assert.ok(app.clips.some((clip) => clip.id === 'clip_wave'));

  assert.equal(clipLayers(base).length, 0);
  const added = addClipLayer(base, { clipId: 'clip_wave', weight: 0.5 });
  assert.equal(added.ok, true, added.message);
  assert.equal(clipLayers(base).length, 1);
  assert.match(added.message, /Blending “Wave” at 50%/);

  const layer = clipLayers(base)[0];
  seek(0);
  assert.deepEqual(studio.char.group.position.toArray(), [1, 0, 2], 'half the layer offset is blended in');
  assert.ok(near(studio.char.group.quaternion.y, Math.sin(Math.PI / 8)));
  assert.ok(near(studio.char.group.quaternion.w, Math.cos(Math.PI / 8)));

  setClipLayerWeight(base, layer.id, 1);
  seek(0);
  assert.deepEqual(studio.char.group.position.toArray(), [0, 0, 4], 'weight 1 takes the layer clip');
  assert.ok(near(studio.char.group.quaternion.y, Math.SQRT1_2));

  setClipLayerWeight(base, layer.id, 0);
  seek(0);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 0], 'weight 0 keeps the base clip');

  setClipLayerWeight(base, layer.id, 1);
  setClipLayerMuted(base, layer.id, true);
  seek(0);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 0], 'a muted layer is ignored');
  assert.equal(clipLayers(base)[0].muted, true);

  assert.equal(addClipLayer(base, { clipId: 'clip_wave' }).ok, false, 'the same source cannot be added twice');
  assert.match(addClipLayer(base, { clipId: 'clip_wave' }).message, /already blended/);
  assert.match(addClipLayer(base, { clipId: base.id }).message, /cannot blend with itself/);
  assert.match(addClipLayer(base, { clipId: 'clip_missing' }).message, /Choose another clip/);
  assert.match(setClipLayerWeight(base, layer.id, 'half').message, /must be a number/);
  assert.match(setClipLayerWeight(base, 'layer_missing', 0.5).message, /gone/);

  const removed = removeClipLayer(base, layer.id);
  assert.equal(removed.ok, true);
  seek(0);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 0]);

  base.layers = [{ id: 'layer_ghost', name: 'Ghost', clipId: 'clip_missing', weight: 1 }];
  seek(0);
  assert.deepEqual(studio.char.group.position.toArray(), [2, 0, 0], 'a missing source clip is skipped');
  assert.equal(validateClip(base).ok, true, 'a dangling source clip is a runtime, not structural, failure');

  base.layers = [{ id: 'layer_a', name: 'A', clipId: 'clip_wave', weight: 1.5 }];
  assert.match(validateClip(base).errors.join(' '), /weight must be between 0 and 1/);

  base.layers = [{ id: 'layer_a', name: ' ', clipId: base.id, weight: 0.5 }];
  const selfErrors = validateClip(base).errors.join(' ');
  assert.match(selfErrors, /needs a name/);
  assert.match(selfErrors, /cannot blend the clip with itself/);

  base.layers = [
    { id: 'layer_a', name: 'A', clipId: 'clip_wave', weight: 0.5 },
    { id: 'layer_a', name: 'B', clipId: 'clip_wave', weight: 0.5 },
  ];
  assert.match(validateClip(base).errors.join(' '), /repeated/);
  base.layers = [{ id: 'layer_a', name: 'A', clipId: 'clip_wave', weight: 0.5, muted: 'yes' }];
  assert.match(validateClip(base).errors.join(' '), /mute flag/);
  delete base.layers;
});

test('blend values lerp numbers and vectors and slerp quaternions', () => {
  assert.deepEqual(blendValues([2, 0, 0], [0, 0, 4], 0.25), [1.5, 0, 1]);
  assert.equal(blendValues(2, 4, 0.5), 3);
  assert.equal(blendValues(2, 4, 0), 2);
  assert.equal(blendValues(2, 4, 1), 4);
  assert.equal(blendValues(null, 5, 0.5), 5);
  assert.equal(blendValues(5, null, 0.5), 5);
  const half = blendValues([0, 0, 0, 1], [0, 1, 0, 0], 0.5, { quaternion: true });
  assert.ok(Math.abs(half[1] - Math.SQRT1_2) < 1e-7);
  assert.ok(near(half[3], Math.SQRT1_2));
});

/* ------------------------------------------------------------------ *
 * W1-14 — shared toast queue dedupe
 * ------------------------------------------------------------------ */

function fakeElement(tag = 'div') {
  const el = {
    tag,
    children: [],
    parent: null,
    className: '',
    _text: '',
    title: '',
    classList: {
      _set: new Set(),
      add(...names) {
        names.forEach((name) => this._set.add(name));
      },
      remove(...names) {
        names.forEach((name) => this._set.delete(name));
      },
      contains(name) {
        return this._set.has(name);
      },
      toggle(name, force) {
        const on = force ?? !this._set.has(name);
        if (on) this._set.add(name);
        else this._set.delete(name);
      },
    },
    setAttribute() {},
    append(...nodes) {
      nodes.forEach((node) => node && el.appendChild(node));
    },
    appendChild(node) {
      node.parent = el;
      el.children.push(node);
      return node;
    },
    remove() {
      if (!el.parent) return;
      el.parent.children = el.parent.children.filter((child) => child !== el);
      el.parent = null;
    },
    addEventListener() {},
    focus() {},
  };
  Object.defineProperty(el, 'textContent', {
    get: () => el._text,
    set: (value) => {
      el._text = String(value);
      el.children = [];
    },
  });
  return el;
}

function installToastDom() {
  const body = fakeElement('body');
  globalThis.document = { createElement: (tag) => fakeElement(tag), body };
  globalThis.requestAnimationFrame = (fn) => {
    fn(0);
    return 1;
  };
  return body;
}

async function waitUntil(predicate, timeout = 5000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return predicate();
}

test('identical toasts collapse into one live entry with a repeat count', async () => {
  const body = installToastDom();
  const first = toast('Pose saved.', 'success', 120);
  const stack = body.children[0];
  assert.equal(stack?.className, 'toast-stack');

  const again = toast('Pose saved.', 'success', 120);
  assert.equal(again, first, 'the live toast is reused instead of stacked');
  assert.equal(stack.children.length, 1);
  const badge = first.children.find((child) => child.className === 'toast-count');
  assert.equal(badge.textContent, '×2');
  assert.match(badge.title, /2 identical messages/);

  toast('Pose saved.', 'error', 120);
  assert.equal(stack.children.length, 2, 'a different kind is a separate toast');

  toast('Pose saved.', 'success', 120);
  assert.equal(badge.textContent, '×3');
  assert.equal(stack.children.filter((child) => child.className === 'toast success').length, 1);

  // Dismissal is two timers deep (the toast's own ms, then the 220 ms fade
  // before the node is removed). A fixed 400 ms sleep only left 60 ms of slack,
  // so a loaded full-suite run failed this on timer latency rather than on the
  // behaviour. Poll for the dismissal instead; the assertion is unchanged.
  assert.equal(
    await waitUntil(() => stack.children.length === 0, 5000),
    true,
    'dismissed toasts leave the stack',
  );

  const fresh = toast('Pose saved.', 'success', 120);
  assert.notEqual(fresh, first, 'a message repeated after dismissal starts a fresh toast');
  assert.equal(fresh.children.some((child) => child.className === 'toast-count'), false);
});

/* ------------------------------------------------------------------ *
 * W1-15 — shared modal focus trap
 * ------------------------------------------------------------------ */

function fakeFocusable(name, overrides = {}) {
  return {
    name,
    tabIndex: 0,
    hasAttribute: () => false,
    focus() {},
    ...overrides,
  };
}

test('modal focus trap wraps at the edges and recovers escaped focus', () => {
  const close = fakeFocusable('close');
  const input = fakeFocusable('input');
  const apply = fakeFocusable('apply');
  const root = { querySelectorAll: () => [close, input, apply], focus() {} };
  assert.deepEqual(focusableElements(root).map((el) => el.name), ['close', 'input', 'apply']);
  assert.deepEqual(focusableElements(null), []);
  assert.equal(
    focusableElements({
      querySelectorAll: () => [
        fakeFocusable('off', { tabIndex: -1 }),
        fakeFocusable('dead', { hasAttribute: (name) => name === 'disabled' }),
      ],
    }).length,
    0,
  );

  const focusCalls = [];
  [close, input, apply].forEach((el) => {
    el.focus = () => focusCalls.push(el.name);
  });
  const keyEvent = (shiftKey = false) => ({
    shiftKey,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  });

  const forward = keyEvent();
  assert.equal(trapFocus(forward, root, { doc: { activeElement: apply } }), true);
  assert.equal(forward.prevented, true);
  assert.deepEqual(focusCalls, ['close'], 'Tab on the last control wraps to the first');

  const backward = keyEvent(true);
  assert.equal(trapFocus(backward, root, { doc: { activeElement: close } }), true);
  assert.deepEqual(focusCalls, ['close', 'apply'], 'Shift+Tab on the first control wraps to the last');

  const middle = keyEvent();
  assert.equal(trapFocus(middle, root, { doc: { activeElement: input } }), false);
  assert.equal(middle.prevented, false, 'middle tabs keep the browser’s natural order');

  const escaped = keyEvent(true);
  assert.equal(trapFocus(escaped, root, { doc: { activeElement: null } }), true);
  assert.deepEqual(focusCalls.at(-1), 'apply', 'focus outside the dialog comes back to the last control');

  const empty = keyEvent();
  assert.equal(trapFocus(empty, { querySelectorAll: () => [], focus() {} }, { doc: { activeElement: null } }), true);
  assert.equal(empty.prevented, true, 'a dialog with no controls keeps focus itself');
});
