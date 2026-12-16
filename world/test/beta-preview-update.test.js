import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLocalPreview, isNewerPreview, maySwitchPreview, previewCandidate, verifiedPreviewCommit } from '../game-studio/src/beta-preview-update.js';

test('preview updater only follows versioned localhost Builder paths', () => {
  const html = path => `<script>location.replace('${path}')</script>`;
  const current = '/beta-aabb/game-studio/index.html';
  assert.equal(previewCandidate(html('/beta-ccdd/game-studio/index.html'),current), '/beta-ccdd/game-studio/index.html');
  for (const variant of [current,'//other.example/beta-ccdd/game-studio/index.html','/beta-aa/../game-studio/index.html','/beta-driving-f76e1b6/game-studio/index.html','/beta-ccdd/game-studio/index.html?unknown=1']) assert.equal(previewCandidate(html(variant),current),null);
  assert.equal(isLocalPreview('127.0.0.1'),true);
  assert.equal(isLocalPreview('127.0.0.1.evil.example'),false);
});

test('automatic switching never downgrades the build or changes a moving or stale test', () => {
  const a = {commit:'a'.repeat(40),run:'1000'}, b = {commit:'b'.repeat(40),run:1020};
  assert.ok(isNewerPreview(a,b));
  assert.equal(isNewerPreview(b,a), false);
  assert.equal(isNewerPreview({},b), false);
  assert.equal(isNewerPreview(a,{...a,run:1020}), false);
  const safe = {visible:true,enabled:true,open:true,armed:false,unsaved:false,parkedSince:0,lastSceneAt:12900,now:13000};
  assert.ok(maySwitchPreview(safe));
  for (const override of [{parkedSince:null},{parkedSince:11000},{lastSceneAt:10000},{visible:false},{enabled:false},{armed:true},{unsaved:true}]) assert.equal(maySwitchPreview({...safe,...override}),false);
  assert.ok(maySwitchPreview({...safe,open:false,lastSceneAt:null,parkedSince:null}));
});

test('diagnostic build identity only uses a valid preview manifest, not URL fragments or candidates', () => {
  const commit = 'b'.repeat(40);
  assert.equal(verifiedPreviewCommit({commit, run:12, detail:'/private/path'}),commit);
  for (const manifest of [undefined, {}, {commit:commit.slice(0,7),run:12},
    {commit:[commit],run:12}, {commit,run:0}, {commit,run:'spoofed'}, {commit:'https://private',run:12}]) {
    assert.equal(verifiedPreviewCommit(manifest),null);
  }
});
