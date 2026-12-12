import test from 'node:test';
import assert from 'node:assert/strict';
import { resizePostChain, disposePostChain, inspectWebGlRenderer, createWebGlSupportProbe } from '../src/world/game/render-resources.js';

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

test('device tuning reads the gameplay context, not a probe context', () => {
  const params = [];
  const ext = [];
  const context = {
    RENDERER: 1,
    getExtension(name) {
      ext.push(name);
      return { UNMASKED_RENDERER_WEBGL: 2 };
    },
    getParameter(id) { params.push(id); return 'Adreno (TM) 506'; },
  };
  let calls = 0;
  const renderer = { getContext: () => { calls++; return context; } };
  assert.equal(inspectWebGlRenderer(renderer), 'Adreno (TM) 506');
  assert.equal(calls, 1);
  assert.deepEqual(params, [2]);
  assert.deepEqual(ext, ['WEBGL_debug_renderer_info']);
});

test('privacy-masked or unavailable device identity does not block startup', () => {
  const gl = { RENDERER: 1, getExtension: () => null, getParameter: id => id === 1 ? 'WebKit WebGL' : null };
  assert.equal(inspectWebGlRenderer({ getContext: () => gl }), 'WebKit WebGL');
  assert.equal(inspectWebGlRenderer({ getContext() { throw new Error('unavailable'); } }), null);
});

test('boot checks capability once per document and releases its scratch context', () => {
  let losses = 0;
  const apis = [];
  const gl = {
    getExtension: key => key === 'WEBGL_lose_context' ? { loseContext: () => losses++ } : null,
  };
  let ready = false;
  const createElement = () => ({
    getContext(api) { apis.push(api); return ready ? gl : null; },
  });
  let doc = { createElement };
  const check = createWebGlSupportProbe(() => doc);
  assert.equal(check(), false, 'a failed probe is not cached');
  ready = true;
  assert.equal(check(), true);
  assert.equal(check(), true);
  assert.deepEqual(apis, ['webgl2', 'webgl', 'webgl2']);
  assert.equal(losses, 1);
  doc = { createElement };
  assert.equal(check(), true);
  assert.equal(losses, 2, 'a new document gets its own capability check');
  doc = undefined;
  assert.equal(check(), false);
});

test('a replacement context can resize after the previous post chain is disposed', () => {
  const changes = [];
  const old = { passes: [], dispose() { changes.push('disposed'); } };
  const fresh = { setPixelRatio(r) { changes.push(r); }, setSize(w,h) { changes.push([w,h]); } };
  disposePostChain(old);
  for (const ratio of [NaN, 0.625, 1]) {
    resizePostChain(fresh, { getPixelRatio: () => ratio }, 390, 844);
  }
  assert.deepEqual(changes, ['disposed', 1, [390,844], 0.625, [390,844], 1, [390,844]]);
});