import assert from 'node:assert/strict';
import test from 'node:test';
import {sampleChesterParkTrail,CHESTER_STATE_PARK_SPAWN} from '../src/world/game/chester-state-park.js';
import {createChesterParkRun,advanceChesterParkRun} from '../src/world/game/chester-park-run.js';

test('training lap clock only starts at the trailhead and completes the fictional 5K',()=>{
  assert.equal(createChesterParkRun('marathon',sampleChesterParkTrail(80)),null);
  assert.equal(createChesterParkRun('marathon',CHESTER_STATE_PARK_SPAWN).targetMeters,42195);
  let run=createChesterParkRun('fiveK',CHESTER_STATE_PARK_SPAWN);
  for(let m=.5;m<=5000.5;m+=.5)run=advanceChesterParkRun(run,sampleChesterParkTrail(m),.12);
  assert.equal(run.status,'finished');
  assert.equal(run.meters,5000);
  assert.equal(run.laps,4);
  assert.ok(run.elapsed>1000);
});

test('teleporting, leaving the course, and retracing cannot add net distance',()=>{
  let run=createChesterParkRun('fiveK',CHESTER_STATE_PARK_SPAWN);
  run=advanceChesterParkRun(run,sampleChesterParkTrail(1),.24);
  const earned=run.meters;
  run=advanceChesterParkRun(run,sampleChesterParkTrail(100),.24);
  run=advanceChesterParkRun(run,sampleChesterParkTrail(102),.24);
  run=advanceChesterParkRun(run,{x:15,z:0},.24);
  assert.equal(run.meters,earned);
  run=advanceChesterParkRun(run,sampleChesterParkTrail(1),.24);
  run=advanceChesterParkRun(run,sampleChesterParkTrail(.5),.24);
  run=advanceChesterParkRun(run,sampleChesterParkTrail(1),.24);
  assert.ok(Math.abs(run.meters-earned)<1e-8);
});
