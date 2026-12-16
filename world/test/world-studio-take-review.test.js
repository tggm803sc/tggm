import test from 'node:test';
import assert from 'node:assert/strict';
import { mountStudioTake } from '../src/world/game/studio-take-ui.js';
import { installDom } from './fixtures/headless-dom.js';

function reviewFixture(t) {
  const dom = installDom();
  t.after(() => dom.restore());
  const root = dom.createElement('div');
  const keys = new Set();
  window.addEventListener = (type, handler) => { if (type === 'keydown') keys.add(handler); };
  window.removeEventListener = (type, handler) => { if (type === 'keydown') keys.delete(handler); };

  let now = 700;
  let frame = null;
  let nextFrame = 0;
  t.mock.method(globalThis.performance, 'now', () => now);
  function setTimer(name, ready) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value: ready });
    t.after(() => prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name]);
  }
  setTimer('requestAnimationFrame', (callback) => {
    frame = { id: ++nextFrame, callback };
    return frame.id;
  });
  setTimer('cancelAnimationFrame', (id) => { if (frame?.id === id) frame = null; });

  function button(label) {
    const match = root.querySelectorAll('button').find((node) => node.textContent === label);
    assert.ok(match, `missing button “${label}”`);
    return match;
  }

  function runToReview() {
    button('Start the take ▸').click();
    assert.equal(keys.size, 1, 'Space is captured only to play the lane');
    const lane = root.querySelector('.w-take-lane');
    const start = Number(lane.dataset.startAt);
    const step = Number(lane.dataset.stepMs);
    let consumed = 0;
    for (let hit = 0; hit < 12; hit += 1) {
      now = start + hit * step;
      for (const handler of keys) {
        handler({ code: 'Space', preventDefault() { consumed += 1; }, stopPropagation() {} });
      }
    }
    assert.equal(consumed, 12);
    now = start + step * 12 + 2000;
    const { callback } = frame;
    frame = null;
    callback();
    assert.equal(keys.size, 0, 'the timing pass must not steal keyboard Space from Mix or Review');
    button('Print the mix ▸').click();
    assert.equal(root.querySelector('.w-take-heading').textContent, 'Review the take');
    assert.match(root.textContent, /Nothing is uploaded or released here/);
    assert.equal(keys.size, 0);
  }
  return { root, runToReview, button };
}

test('the scored take waits for an explicit Keep decision and reports one result', async (t) => {
  const { root, runToReview, button } = reviewFixture(t);
  const results = [];
  const task = mountStudioTake({ root }).then((take) => results.push(take));
  runToReview();
  await Promise.resolve();
  assert.deepEqual(results, [], 'scoring and opening Review must not submit a take');
  const keep = button('Keep this take');
  keep.click();
  keep.click();
  await task;
  assert.equal(results.length, 1);
  assert.equal(results[0].perfect, 12);
  assert.equal(results[0].grade, 'S');
  assert.equal(root.querySelector('.w-take'), null);
});

test('discarding a reviewed take returns no settlement payload', async (t) => {
  const { root, runToReview, button } = reviewFixture(t);
  const task = mountStudioTake({ root });
  runToReview();
  button('Discard this take').click();
  assert.equal(await task, null);
  assert.equal(root.querySelector('.w-take'), null);
});
