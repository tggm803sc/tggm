import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { POSITION_SCENES } from '../src/world/world-position.js';
import { VENUES } from '../src/world/venues.js';
import { CHECKS, PROFILES, SCENE_BANK, availableChecks, frameStats, loopbackPage, overlap, scorecardMarkdown } from '../scripts/lib/playtest-matrix.mjs';

test('every registered checkpoint and venue is represented with a unique check ID',()=>{
  assert.equal(new Set(SCENE_BANK).size,SCENE_BANK.length);
  assert.equal(new Set(CHECKS.map(c=>c.id)).size,CHECKS.length);
  for (const id of [...POSITION_SCENES,...VENUES.map(v=>'scene-venue-'+v.id)]) assert.ok(CHECKS.some(c=>c.scene===id),id);
  const rows=availableChecks(['xbox'],false);
  assert.ok(rows.filter(r=>r.profile==='xbox'&&r.tier==='scene-bank').every(r=>r.status==='untested'&&r.reason.includes('--all')));
  assert.ok(rows.filter(r=>r.profile==='mobile').every(r=>r.reason==='profile not selected'));
});
test('software profiles use a valid low-detail preset without reducing the CSS viewport',()=>{
  const sizes={'tv-1080p':[1920,1080],'desktop-720p':[1280,720],xbox:[1280,720],mobile:[390,844]};
  for (const [key,profile] of Object.entries(PROFILES)) {
    assert.deepEqual([profile.width,profile.height],sizes[key]);
    assert.equal(profile.displayProfile,'performance');
    assert.equal(profile.quality,'low');
    assert.equal(profile.deviceScaleFactor,key==='mobile'?1:.75);
  }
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

const finalizer = fileURLToPath(new URL('../scripts/finalize-playtest-matrix.mjs', import.meta.url));
const fixture = t => {
  const dir = mkdtempSync(join(tmpdir(), 'tgg-finalize-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  return dir;
};
const read = dir => JSON.parse(readFileSync(join(dir, 'scorecard.json'), 'utf8'));

test('skipped browser step creates both scorecards even if the output directory did not exist',t=>{
  const dir=join(fixture(t),'world','.proof','playtest-matrix');
  execFileSync(process.execPath,[finalizer,dir,'skipped','Chromium installation did not complete.']);
  const report=read(dir);
  assert.deepEqual(report.summary,{passed:0,failed:0,untested:12});
  assert.equal(report.inProgress,false);
  assert.match(report.setupError,/Chromium installation/);
  assert.ok(report.rows.every(row=>row.status==='untested'));
  assert.match(readFileSync(join(dir,'scorecard.md'),'utf8'),/12 untested/);
});

test('failed matrix preserves completed checks and classifies unfinished rows without claiming success',t=>{
  const dir=fixture(t), rows=availableChecks(['xbox'],false).slice(-1);
  rows[0]={...rows[0],status:'passed',reason:'',frames:{meanObservedFps:23}};
  rows.push({profile:'xbox',scene:'scene-family-home',id:'house',status:'untested',reason:'setup not completed'});
  writeFileSync(join(dir,'scorecard.json'),JSON.stringify({version:1,mode:'smoke',inProgress:true,rows}));
  execFileSync(process.execPath,[finalizer,dir,'failure','Interrupted browser check.']);
  const report=read(dir);
  assert.deepEqual(report.summary,{passed:1,failed:0,untested:1});
  assert.equal(report.rows[0].frames.meanObservedFps,23);
  assert.equal(report.rows[1].reason,'Interrupted browser check.');
  assert.match(readFileSync(join(dir,'scorecard.md'),'utf8'),/Interrupted browser check/);
});

test('success preserves the real scorecard, but success without one is a failing exit',t=>{
  const good=fixture(t), missing=fixture(t);
  const expected={version:1,mode:'smoke',inProgress:false,summary:{passed:0,failed:1,untested:0},
    rows:[{id:'house',profile:'xbox',status:'failed',reason:'Frame did not render.'}]};
  writeFileSync(join(good,'scorecard.json'),JSON.stringify(expected));
  execFileSync(process.execPath,[finalizer,good,'failure']);
  assert.deepEqual(read(good),expected);
  assert.match(readFileSync(join(good,'scorecard.md'),'utf8'),/Frame did not render/);
  assert.equal(spawnSync(process.execPath,[finalizer,missing,'success']).status,1);
  assert.equal(read(missing).summary.passed,0);
});
