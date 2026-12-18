import test from 'node:test';
import assert from 'node:assert/strict';
import {readyJobs,claimJob,finishJob} from '../src/production/autopilot-queue.js';
const seed=()=>[{id:'geo',status:'queued',priority:2},{id:'city',status:'queued',priority:5,requires:['geo']},{id:'story',status:'queued',priority:1}];
test('independent jobs continue while dependency blocked',()=>{const a=claimJob(seed(),'worker',0,10);assert.equal(a.job.id,'geo');assert.equal(readyJobs(a.jobs,1)[0].id,'story');});
test('expired lease can be reclaimed but stale worker cannot finish',()=>{const a=claimJob(seed(),'a',0,10),b=claimJob(a.jobs,'b',11,10);assert.equal(b.job.attempt,2);assert.throws(()=>finishJob(b.jobs,'geo','a',1,{},12));});
test('acceptance requires complete evidence',()=>{const a=claimJob(seed(),'a',0,10);assert.equal(finishJob(a.jobs,'geo','a',1,{},1)[0].status,'review');const b=finishJob(a.jobs,'geo','a',1,{commit:'a'.repeat(40),tests:'passed',build:'passed',review:'passed',acceptance:'passed'},1);assert.equal(readyJobs(b,2)[0].id,'city');});

test('claim policy may select only model probes without changing default queue order',()=>{
 const eligible=job=>job.type==='model-probe';
 const parked={id:'parked',type:'assignment-draft',priority:100,status:'queued'};
 const general={id:'general',type:'general',priority:99,status:'queued'};
 const probe={id:'probe',type:'model-probe',priority:1,status:'queued'};
 const blocked={...probe,id:'blocked',requires:['missing'],priority:110};
 const fixture=[parked,general,probe,blocked];
 assert.equal(claimJob(fixture,'legacy',0,10).job.id,'parked');
 const dispatch=claimJob(fixture,'model',0,10,eligible);
 assert.equal(dispatch.job.id,'probe');
 assert.equal(dispatch.jobs.find(job=>job.id==='parked').status,'queued');
 assert.equal(dispatch.jobs.find(job=>job.id==='general').status,'queued');
 assert.equal(claimJob([parked,general,blocked],'model',0,10,eligible).job,null);
});
