import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEWPORTS, resolveViewportProfile, readPageViewport, sameViewport } from '../tools/tgg-browser/src/engine.mjs';

test('desktop and laptop stay deterministic unless opted into window sizing', () => {
  assert.deepEqual(resolveViewportProfile('desktop'), {profile: VIEWPORTS.desktop, label:'desktop'});
  assert.deepEqual(resolveViewportProfile('laptop'), {profile: VIEWPORTS.laptop, label:'laptop'});
});

test('native window profile drops the fixed viewport AND all emulated desktop metrics', () => {
  for (const viewport of ['desktop','laptop']) {
    assert.deepEqual(resolveViewportProfile(viewport,{windowViewport:true}), {profile:{viewport:null},label:'window'});
  }
  assert.deepEqual(resolveViewportProfile('window'), {profile:{viewport:null},label:'window'});
});

test('native desktop flag leaves mobile and explicit custom profiles unchanged', () => {
  for (const viewport of ['pixel7','iPhone13']) {
    assert.deepEqual(resolveViewportProfile(viewport,{windowViewport:true}), {profile:VIEWPORTS[viewport],label:viewport});
  }
  const custom={viewport:{width:800,height:500},deviceScaleFactor:1};
  assert.deepEqual(resolveViewportProfile(custom,{windowViewport:true}), {profile:custom,label:custom});
});

test('vision uses actual CSS client dimensions, not a stale or fixed profile', async () => {
  let viewport={width:1470,height:830};
  const page={evaluate:async()=>viewport};
  const captured=await readPageViewport(page);
  assert.deepEqual(captured,{width:1470,height:830});
  assert.equal(sameViewport(captured,await readPageViewport(page)),true);
  viewport={width:1900,height:1000};
  assert.equal(sameViewport(captured,await readPageViewport(page)),false);
  assert.equal(sameViewport(captured,{width:1470,height:0}),false);
  viewport={width:0,height:0};
  await assert.rejects(readPageViewport(page),/No input sent/);
});
