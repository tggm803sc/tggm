import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyDraftCheck as check,nextVerifiedTask} from './test-failure-triage.mjs';

const sha='1'.repeat(40), older='2'.repeat(40);
const p={repo:'tggm803sc/tggm',number:682,branch:'dot/tgg-house-to-studio-808-qa',head:sha,isDraft:true};
const run={head:sha,status:'completed',conclusion:'failure',workflow:'TGG combined house-to-city acceptance'};
const job={id:1,name:'touch',failedStep:'Exercise real career route',complete:true,log:'timestamp FAIL apartment:studio recording corner did not set up\nRESULT FAIL 45 steps'};
const pilotEvidence={keyboardPassed:true,actualStudioTap:true,immediateFlagWasFalse:true,
  beforeBlob:'e872883670e04c01481e3b5e3befacbc9a98ae9b',
  unchangedWorkflowVerifiedFrom:'d499a34a416bc02d02d9658baf3ca8f4c03001d5'};
const call=(extra={})=>check({pr:p,run,failedJobs:[job],pilotEvidence,...extra});

test('exact known pilot only; stale, protected, extra failure or duplicate attempt stops',()=>{
 assert.equal(call().kind,'known-repair');
 assert.equal(call().recipe.path,'world/scripts/acceptance-continuous.mjs');
 assert.equal(call().publish,false);
 assert.equal(call({pr:{...p,isDraft:false}}).kind,'hold');
 assert.equal(call({run:{...run,head:older}}).kind,'hold');
 assert.equal(call({prior:{pilotAttempt:true}}).kind,'review');
 assert.equal(call({pilotEvidence:{...pilotEvidence,beforeBlob:older}}).kind,'review');
 assert.equal(call({failedJobs:[{...job,log:job.log+'\nFAIL another assertion'}]}).kind,'review');
 assert.equal(call({failedJobs:[{...job,complete:false}]}).kind,'review');
});

test('artifact quota stops; known temporary apt setup gets one targeted job retry',()=>{
 const quota={...job,failedStep:'Run actions/upload-artifact@v4',log:'Failed to CreateArtifact: Artifact storage quota has been hit.'};
 assert.equal(call({failedJobs:[quota]}).kind,'infrastructure-hold');
 const apt={...job,failedStep:'Run npx playwright install --with-deps chromium',log:'E: Failed to fetch https://packages.microsoft.com/ubuntu/24.04/prod/dists/noble/InRelease  403  Forbidden'};
 assert.equal(call({failedJobs:[apt]}).kind,'retry-failed-job-once');
 assert.equal(call({failedJobs:[apt],prior:{sameJobRetry:true}}).kind,'infrastructure-hold');
 assert.equal(call({failedJobs:[{...apt,failedStep:'Play actual game'}]}).kind,'review');
});

test('pending waits, skipped never counts, pass does not get rewritten',()=>{
 assert.equal(call({run:{...run,status:'in_progress'}}).kind,'wait');
 assert.equal(call({run:{...run,conclusion:'skipped'}}).kind,'review');
 assert.equal(call({run:{...run,conclusion:'success'}}).kind,'next');
});

test('dependent task advances only after exact head with required checks and evidence',()=>{
 const tasks=[{id:'first',head:sha,status:'queued'},{id:'second',head:older,status:'queued',dependsOn:['first']}];
 const ok={id:'first',head:sha,requiredChecks:'success',requiredEvidence:'present'};
 assert.equal(nextVerifiedTask(tasks,[{...ok,head:older}]),'first');
 assert.equal(nextVerifiedTask(tasks,[{...ok,requiredEvidence:'missing'}]),'first');
 assert.equal(nextVerifiedTask(tasks,[ok]),'second');
});
