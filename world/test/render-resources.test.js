import test from 'node:test';
import assert from 'node:assert/strict';
import { resizePostChain, disposePostChain } from '../src/world/game/render-resources.js';

test('post targets follow the renderer through adaptive resolution changes', () => {
  const calls = [];
  let ratio = 2;
  const renderer = { getPixelRatio: () => ratio };
  const composer = { setPixelRatio: v => calls.push(['ratio', v]), setSize: (w,h) => calls.push(['size',w,h]) };
  assert.equal(resizePostChain(composer, renderer, 390, 844), true);
  ratio = 0.75;
  resizePostChain(composer, renderer, 390, 844);
  assert.deepEqual(calls, [['ratio',2],['size',390,844],['ratio',0.75],['size',390,844]]);
});

test('zero-sized viewport is safe and disabled post is a no-op', () => {
  const calls = [];
  const composer = { setPixelRatio: v => calls.push(v), setSize: (w,h) => calls.push(w,h) };
  assert.equal(resizePostChain(null, null, 0, 0), false);
  resizePostChain(composer, { getPixelRatio: () => NaN }, 0, 0);
  assert.deepEqual(calls, [1,1,1]);
});

test('all owned passes and composer targets are released exactly once per teardown', () => {
  const calls = [];
  const bloom = { dispose: () => calls.push('bloom') };
  const ao = { dispose: () => calls.push('ao') };
  assert.equal(disposePostChain(null), false);
  assert.equal(disposePostChain({ passes: [bloom,ao,bloom,{}], dispose: () => calls.push('composer') }), true);
  assert.deepEqual(calls, ['bloom','ao','composer']);
});
