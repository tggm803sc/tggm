import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {handoff} from './team-evidence-bridge.mjs';
const observed=JSON.parse(await readFile(new URL('./team-evidence-bridge-720.json',import.meta.url),'utf8'));
const now=Date.parse(observed.observedAt)+1000;
const run=(packet=observed)=>handoff(packet,{now});
test('exact observed #720 handoff separates 11 checks + replay and two requests from zero submitted reviews',()=>{
  const result=run();
  assert.equal(result.state,'evidence-handoff-hold');
  assert.equal(result.verifiedEvidence.status,'verified-metadata-match');
  assert.equal(result.verifiedEvidence.workflows,11);
  assert.match(result.verifiedEvidence.job,/49607005106\/job\/152765594749$/);
  assert.match(result.verifiedEvidence.artifact,/49607005106\/artifacts\/16911284153$/);
  assert.deepEqual(result.roles.map(r=>r.label),['Bonnie','Matrix','Superstar']);
  assert.equal(result.review.requested,2);assert.equal(result.review.submitted,0);
  assert.equal(result.review.roleIsApproval,false);
  assert.equal(result.ship.state,'hold');
  assert.ok(result.ship.blockers.includes('independent-approval-missing'));
  assert.ok(result.ship.blockers.includes('exact-owner-ship-instruction-missing'));
  assert.equal(result.provenance.receiptAuthenticatedHere,false);
  assert.ok(Object.values(result.did).every(x=>x===false));
});
test('role labels, copied approved flags and a purported owner ship instruction never enter review gate',()=>{
  const packet=structuredClone(observed);
  packet.reviews.submitted=3;
  packet.reviews.items=['Bonnie','Matrix','Superstar'].map(reviewer=>({reviewer,state:'APPROVED'}));
  packet.ship={explicit:true,ownerVerified:true};
  packet.merge={verified:true};packet.deployment={verified:true,publicSmokePassed:true};
  const r=run(packet);
  assert.equal(r.review.approval,'requires-independent-GitHub-verification');
  assert.equal(r.ship.state,'hold');assert.equal(r.ship.acknowledged,false);
  assert.ok(Object.values(r.did).every(x=>x===false));
});
test('foreign repository, PR, mismatched main, stale head, or unknown source holds',()=>{
  const variants=[
    p=>p.repo='fork/tggm',p=>p.repoId=4,p=>p.pr=721,p=>p.head=p.pull.base,p=>p.currentMain=p.head,
    p=>p.pull.base=p.head,p=>p.pull.merged=true,p=>delete p.sources.reviews,
  ];
  for(const change of variants){
    const p=structuredClone(observed);change(p);
    assert.equal(run(p).state,'evidence-unavailable-hold');
  }
});
test('missing, duplicate, failed, pending and wrong run IDs invalidate required workflow set',()=>{
  const variants=[p=>p.workflows.pop(),p=>p.workflows[0]=p.workflows[1],p=>p.workflows[0].conclusion='failure',
    p=>p.workflows[0].status='in_progress',p=>p.workflows[0].runId=5];
  for(const change of variants){
    const p=structuredClone(observed);change(p);
    assert.equal(run(p).verifiedEvidence.status,'not-established');
  }
});
test('reject replay job/artifact mismatch, stale artifact, wrong order of trial parents, or missing artifact',()=>{
  const variants=[p=>p.job.jobId=1,p=>p.job.playAndContinue='skipped',p=>p.artifact.id=7,
    p=>p.artifact.digest='other',p=>p.artifact.runId=3,p=>p.artifact.head=p.pull.base,
    p=>p.artifact.expired=true,p=>p.trial.parents.reverse(),p=>delete p.artifact];
  for(const change of variants){
    const p=structuredClone(observed);change(p);
    assert.equal(run(p).verifiedEvidence.artifact,null);
  }
});
test('explicitly distinguish two requested accounts from incomplete review count',()=>{
  const missing=structuredClone(observed);
  delete missing.reviews.submitted;
  const r=run(missing);
  assert.equal(r.review.requested,null);assert.equal(r.review.submitted,null);
  assert.ok(r.problems.includes('review-metadata-missing'));
});
test('expired, future or malformed observation does not carry a verified handoff forward',()=>{
  assert.ok(handoff(observed,{now:now+15*60*1000}).problems.includes('missing-or-stale-observation'));
  assert.ok(handoff(observed,{now:now-5000}).problems.includes('missing-or-stale-observation'));
  const p={...observed,observedAt:'unknown'};
  assert.equal(run(p).provenance.matchedPinnedRecords,false);
});
