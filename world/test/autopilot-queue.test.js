import test from 'node:test';
import assert from 'node:assert/strict';
import {readyJobs,claimJob,finishJob} from '../src/production/autopilot-queue.js';
const seed=()=>[{id:'geo',status:'queued',priority:2},{id:'city',status:'queued',priority:5,requires:['geo']},{id:'story',status:'queued',priority:1}];
test('independent jobs continue while dependency blocked',()=>{const a=claimJob(seed(),'worker',0,10);assert.equal(a.job.id,'geo');assert.equal(readyJobs(a.jobs,1)[0].id,'story');});
test('expired lease can be reclaimed but stale worker cannot finish',()=>{const a=claimJob(seed(),'a',0,10),b=claimJob(a.jobs,'b',11,10);assert.equal(b.job.attempt,2);assert.throws(()=>finishJob(b.jobs,'geo','a',1,{},12));});
test('acceptance requires complete evidence',()=>{const a=claimJob(seed(),'a',0,10);assert.equal(finishJob(a.jobs,'geo','a',1,{},1)[0].status,'review');const b=finishJob(a.jobs,'geo','a',1,{commit:'a'.repeat(40),tests:'passed',build:'passed',review:'passed',acceptance:'passed'},1);assert.equal(readyJobs(b,2)[0].id,'city');});
