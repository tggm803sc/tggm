import assert from 'node:assert/strict';
import test from 'node:test';
import { beginIndoorSample, endIndoorSample, summarizeIndoorGaps } from '../scripts/indoor-frame-sample.mjs';

test('summarizes room frame gaps without dropping hitches', () => {
  const gaps = [180,100,75,50,...Array(16).fill(16.666),undefined,-2,Infinity,NaN];
  assert.deepEqual(summarizeIndoorGaps(gaps), {
    intervals: 20, capped:false, observedMs:671.66, p50Ms:16.67, p95Ms:100, maxMs:180,
    over50Ms:3, over100Ms:1,
  });
  assert.deepEqual(summarizeIndoorGaps([]), {
    intervals:0,capped:false, observedMs:0,p50Ms:null,p95Ms:null,maxMs:null,over50Ms:0,over100Ms:0,
  });
  assert.equal(summarizeIndoorGaps([10,20,30]).p95Ms,null);
  assert.equal(summarizeIndoorGaps(Array(4096).fill(16)).capped,true);
});

test('browser sampler drops cross-visibility deltas and cancels after the room', () => {
  const clock = new Map();
  let id = 0;
  let visibility;
  const page = {};
  const doc = {hidden:false,
    addEventListener: (type,run) => { assert.equal(type,'visibilitychange'); visibility=run; },
    removeEventListener: (type,run) => { assert.equal(type,'visibilitychange'); assert.equal(run,visibility); visibility=null; },
  };
  const stub = (fn) => Function('window','document','requestAnimationFrame','cancelAnimationFrame',
    'return ('+fn.toString()+')()')(
      page,doc, cb=>{clock.set(++id,cb);return id;}, n=>clock.delete(n));
  const frame = timestamp => {
    const [[key,cb]] = clock;
    assert.ok(clock.delete(key));
    cb(timestamp);
  };
  stub(beginIndoorSample);
  frame(100);
  frame(117);
  doc.hidden = true;
  visibility();
  frame(2400);
  doc.hidden = false;
  visibility();
  frame(4400);
  frame(4433);
  assert.deepEqual(stub(endIndoorSample),[17,33]);
  assert.equal(clock.size,0);
  assert.equal(visibility,null);
  assert.deepEqual(stub(endIndoorSample),[]);
});
