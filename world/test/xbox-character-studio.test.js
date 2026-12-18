import test from 'node:test';
import assert from 'node:assert/strict';
import { installController, PAD } from '../src/world/game/controller.js';

function fixture() {
  let frame;
  let ticks = 0;
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
  const pad = { connected: true, buttons, axes: [0, 0, 0, 0] };
  let creator = null;
  const doc = { body: { classList: { add() {}, remove() {} } }, activeElement: null,
    querySelector: (selector) => {
      if (selector === '.w-create-2027[data-step]') return creator;
      if (selector === '.w-avatar-studio') return null;
      return creator;
    } };
  function el(name) {
    return { name, count: 0, disabled: false, focus() { doc.activeElement = this; }, click() { this.count++; },
      getAttribute() { return null; }, closest() { return null; },
      matches(selector) { return selector.includes(name); } };
  }
  const field = el('field'), editor = el('studio-last'), back = el('studio-back'), next = el('studio-next');
  const studio = { querySelectorAll: () => [field, editor, back, next],
    querySelector: selector => selector.includes('next') ? (selector.includes(':not') && next.disabled ? null : next) :
      selector.includes('studio-back') ? back : field };
  const win = { navigator: { getGamepads: () => [pad] },
    requestAnimationFrame: cb => { frame = cb; return 1; }, cancelAnimationFrame() {} };
  const actions = { photo: 0, map: 0, interact: 0 };
  installController({ doc, win, onPhoto: () => actions.photo++, onMap: () => actions.map++, onInteract: () => actions.interact++ });
  const advance = () => { ticks += 75; frame(ticks); };
  const tap = index => { buttons[index].pressed = true; advance(); buttons[index].pressed = false; advance(); };
  return { showCreator: () => { creator = studio; }, doc, tap, advance, pad, field, editor, back, next, actions };
}

test('D-pad down past Advanced Editor reaches the gold action; stick right reaches it from a field', () => {
  const f = fixture(); f.showCreator();
  f.editor.focus(); f.tap(PAD.DOWN); assert.equal(f.doc.activeElement, f.next);
  f.tap(PAD.A); assert.equal(f.next.count, 1);
  f.field.focus(); f.pad.axes[0] = 0.8; f.advance(); f.pad.axes[0] = 0; f.advance();
  assert.equal(f.doc.activeElement, f.next);
});

test('Studio shortcuts respect validation and do not pass through to gameplay', () => {
  const f = fixture(); f.showCreator(); f.editor.focus();
  f.next.disabled = true; f.tap(PAD.RB); assert.equal(f.next.count, 0); assert.equal(f.doc.activeElement, f.field);
  f.next.disabled = false; f.tap(PAD.START); f.tap(PAD.RB);
  assert.equal(f.next.count, 2);
  f.tap(PAD.LB); assert.equal(f.back.count, 1);
  f.tap(PAD.Y); f.tap(PAD.BACK); f.tap(PAD.X);
  assert.deepEqual(f.actions, { photo: 0, map: 0, interact: 0 });
});

test('Existing Photo, map and interaction callbacks stay live outside Studio', () => {
  const f = fixture();
  f.tap(PAD.Y); f.tap(PAD.BACK); f.tap(PAD.X);
  assert.deepEqual(f.actions, { photo: 1, map: 1, interact: 1 });
});
