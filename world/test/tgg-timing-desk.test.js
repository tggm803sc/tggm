import test from 'node:test';
import assert from 'node:assert/strict';
import { timingDesk } from '../game-studio/scripts/timing-desk.mjs';

const r=(events=[], observedAtMs=100)=>({schema:'tgg-timing-receipt-1',clock:'local-monotonic', observedAtMs,events});
const e=(type, atMs, fields={})=>({type,atMs,...fields});
const active=[e('ready',0),e('handoff',1),e('feed',2)];
const drive=[...active,e('input',3,{seq:1}),e('motion',21,{seq:1,distanceCm:16})];

test('startup and no-handoff are different from a fresh feed',()=>{
  assert.equal(timingDesk(r()).state,'startup-not-ready');
  assert.equal(timingDesk(r([e('ready',0),e('feed',4)])).state,'no-handoff');
  assert.equal(timingDesk(r(active)).state,'feed-fresh');
  assert.equal(timingDesk(r(active)).motion,'unverified');
});
test('observed output correlates, and revoke clears proof for the active window',()=>{
  assert.equal(timingDesk(r(drive)).motion,'observed-and-correlated');
  const stopped=timingDesk(r([...drive,e('revoke',26),e('feed',30)]));
  assert.equal(stopped.state,'handoff-revoked');
  assert.equal(stopped.motion,'unverified');
  assert.equal(stopped.completedMotionChecks,1);
});
test('expired feed, explicit stale and reconnect never imply replayed motion',()=>{
  assert.equal(timingDesk(r(drive,1510)).state,'feed-stale');
  const reconnect=[...active,e('input',3,{seq:8}),e('stale',4),e('feed',8),e('motion',12,{seq:8,distanceCm:20})];
  assert.equal(timingDesk(r(reconnect)).motion,'unverified');
  const ambiguous=[...active,e('input',3,{seq:8}),e('input',4,{seq:8}),e('motion',12,{seq:8,distanceCm:20})];
  assert.equal(timingDesk(r(ambiguous)).motion,'unverified');
});
test('reports separate percentile thresholds without combining subjects or clocks',()=>{
  const measurements=Array.from({length:20},(_,i)=>e('measurement',40+i,{metric:'frame-gap',startMs:39}));
  const report=timingDesk(r([...drive,...measurements,e('measurement',71,{metric:'edit-to-preview',startMs:66})]));
  assert.deepEqual(report.metrics['frame-gap'],{count:20,p50Ms:10,p95Ms:19});
  assert.deepEqual(report.metrics['input-to-observed-motion'],{count:1,p50Ms:null,p95Ms:null});
  assert.deepEqual(report.metrics['edit-to-preview'],{count:1,p50Ms:null,p95Ms:null});
  assert.throws(()=>timingDesk({...r(),clock:'device-wall-clock'}));
});
test('bounded schema rejects unknown enums, time drift, and excess events',()=>{
  assert.throws(()=>timingDesk(r([e('unexpected',2)])));
  assert.throws(()=>timingDesk(r([e('ready',12),e('handoff',11)])));
  assert.throws(()=>timingDesk(r([e('ready',101)])));
  assert.throws(()=>timingDesk(r(Array.from({length:1025},()=>e('ready',0)))));
  assert.throws(()=>timingDesk(r([e('handoff',10)])));
});
test('output is allowlisted and never echoes secrets, logs, names, or event IDs',()=>{
  const receipt={...r(drive),token:'private-token',log:'private-log'};
  receipt.events=receipt.events.map(x=>({...x,name:'private-name',uri:'private-uri'}));
  assert.doesNotMatch(JSON.stringify(timingDesk(receipt)),/private-|seq/);
});
