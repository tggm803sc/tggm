import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POSITION_SCENES } from '../src/world/world-position.js';
import { VENUES } from '../src/world/venues.js';
import { CHECKS, SCENE_BANK, availableChecks, frameStats, loopbackPage, overlap, scorecardMarkdown } from '../scripts/lib/playtest-matrix.mjs';

test('every registered checkpoint and venue is represented with a unique check ID',()=>{
  assert.equal(new Set(SCENE_BANK).size,SCENE_BANK.length);
  assert.equal(new Set(CHECKS.map(c=>c.id)).size,CHECKS.length);
  for (const id of [...POSITION_SCENES,...VENUES.map(v=>'scene-venue-'+v.id)]) assert.ok(CHECKS.some(c=>c.scene===id),id);
  const rows=availableChecks(['xbox'],false);
  assert.ok(rows.filter(r=>r.profile==='xbox'&&r.tier==='scene-bank').every(r=>r.status==='untested'&&r.reason.includes('--all')));
  assert.ok(rows.filter(r=>r.profile==='mobile').every(r=>r.reason==='profile not selected'));
});
test('base must be an exact ordinary loopback World page, without credentials or debug flags',()=>{
  for (const url of ['https://127.0.0.1/world.html','http://localhost.example.org/world.html','http://localhost@evil.test/world.html',
    'http://me@localhost/world.html','http://localhost/world.html#debug','http://127.0.0.1/world.html?q=1','http://localhost/index.html'])
    assert.throws(()=>loopbackPage(url));
  assert.equal(loopbackPage('http://[::1]:8088/world/world.html').hostname,'[::1]');
});
test('measure only observed frames and calculate overlap by actual intersection',()=>{
  assert.equal(frameStats([]),null);
  assert.equal(frameStats([0,8,9]),null);
  assert.deepEqual(frameStats([10,20,30,40]),{intervals:4,sampleMs:100,meanObservedFps:40,p95FrameMs:40});
  const rect=(left,top,right,bottom)=>({left,top,right,bottom});
  assert.equal(overlap(rect(0,0,5,5),rect(3,-1,8,3)),6);
  assert.equal(overlap(rect(0,0,5,5),rect(5,0,8,3)),0);
});
test('scorecard never silently promotes skipped coverage or a browser measurement',()=>{
  const rows=availableChecks(['xbox'],false);
  const out=scorecardMarkdown({mode:'smoke',summary:{passed:0,failed:0,untested:rows.length},rows});
  assert.match(out,/not a physical device benchmark/);
  assert.match(out,/scene bank requires --all/);
  assert.match(out,/profile not selected/);
});
