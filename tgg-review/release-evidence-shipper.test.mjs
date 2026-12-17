import assert from 'node:assert/strict';
import test from 'node:test';
import {shipperStatus} from './release-evidence-shipper.mjs';

const head='2a4b0c7cfcb257f8a8695d99147adc6f859efea6',base='99f889ef8bc4efad054c135c2e055f2579e131e0';
const integration='1'.repeat(40),mergeCommit='2'.repeat(40);
const repository='tggm803sc/tggm',number=720,target='main';
const key={repository,number,target,head,base};
const approved=()=>({reviewer:'independent-maintainer',source:'github',eventOrder:2,
  state:'APPROVED',commit:head,human:true,authorityVerified:true});
function snapshot(){
  return {repository,number,currentMain:base,releaseHold:false,
    ship:{...key,explicit:true,current:true,ownerVerified:true},
    evidence:{profile:'public-world',head,base,integration,target,
      readyForReview:true,intendedPublic:true,publicScopeVerified:true,prAuthor:'owner',
      requiredChecks:['World App Check'],
      checks:[{name:'World App Check',head,status:'completed',conclusion:'success',testedMerge:integration}],
      proof:[{kind:'integration',commit:head,base,testedMerge:integration,confirmed:true}],
      reviews:[]}};
}
test('Studio 808 synthetic fixture is tested but holds without independent approval',()=>{
  const r=shipperStatus(snapshot());
  assert.equal(r.state,'tested-on-hold');
  assert.equal(r.evidence.tested,true);assert.equal(r.evidence.ownerShipInstruction,true);
  assert.equal(r.evidence.independentApproval,false);
  assert.ok(r.blockers.includes('independent-approval-missing'));
  assert.ok(Object.values(r.did).every(x=>x===false));
});
test('approval is separate from owner instruction and release hold',()=>{
  const p=snapshot();p.evidence.reviews.push(approved());
  assert.equal(shipperStatus(p).state,'ready-for-protected-review');
  p.ship.head='a'.repeat(40);
  assert.equal(shipperStatus(p).state,'tested-on-hold');
  p.ship.head=head;p.releaseHold=true;
  assert.ok(shipperStatus(p).blockers.includes('release-hold-active-or-unknown'));
});
test('stale revision, stale base and stale tested integration hold',()=>{
  const p=snapshot();p.evidence.reviews.push({...approved(),commit:'a'.repeat(40)});
  p.evidence.checks[0].testedMerge='3'.repeat(40); p.currentMain='4'.repeat(40);
  const r=shipperStatus(p);
  assert.equal(r.evidence.tested,false);
  for(const b of ['check-stale-integration','independent-approval-missing','main-base-changed-or-unknown'])
    assert.ok(r.blockers.includes(b));
});
test('approved and merged is not live until smoke matches actual deployed merge SHA',()=>{
  const p=snapshot();p.evidence.reviews.push(approved());
  p.merge={...key,commit:mergeCommit,testedMerge:integration,verified:true};
  p.currentMain=mergeCommit;
  assert.equal(shipperStatus(p).state,'merged-not-live');
  p.deployment={...key,commit:integration,channel:'github-pages',verified:true,publicSmokePassed:true};
  assert.equal(shipperStatus(p).state,'merged-not-live');
  p.deployment.commit=mergeCommit;
  const r=shipperStatus(p);
  assert.equal(r.state,'live-verified');assert.equal(r.evidence.liveVerified,true);
  assert.equal(r.did.deployed,false);
});
test('live badge requires verified merge subject, channel and public smoke',()=>{
  const p=snapshot();p.merge={...key,commit:mergeCommit,testedMerge:integration,verified:true};
  p.deployment={...key,commit:mergeCommit,channel:'private-preview',verified:true,publicSmokePassed:true};
  assert.equal(shipperStatus(p).state,'merged-not-live');
  p.deployment.channel='github-pages'; p.deployment.publicSmokePassed=false;
  assert.equal(shipperStatus(p).state,'merged-not-live');
  p.deployment.publicSmokePassed=true;p.merge.number=721;
  const r=shipperStatus(p);assert.equal(r.evidence.liveVerified,false);
  assert.ok(r.blockers.includes('deployment-without-verified-merge'));
});
test('same GitHub review sequence cannot decide an ambiguous approval',()=>{
  const p=snapshot();p.evidence.reviews=[approved(),{...approved(),state:'DISMISSED'}];
  const r=shipperStatus(p);
  assert.equal(r.evidence.independentApproval,false);
  assert.ok(r.blockers.includes('review-order-ambiguous'));
});
test('limits first pilot to public World, does not special-case private build',()=>{
  const p=snapshot();p.evidence.profile='android-preview';
  assert.equal(shipperStatus(p).state,'hold');
});
