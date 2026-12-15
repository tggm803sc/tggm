import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewReleaseEvidence as review } from './release-evidence.mjs';
const h='a'.repeat(40),b='b'.repeat(40),m='c'.repeat(40),hash='d'.repeat(64);
const good={ profile:'public-world',head:h,base:b,integration:m,target:'main',prAuthor:'author',
  requiredChecks:['App Check'],readyForReview:true,intendedPublic:true,publicScopeVerified:true,
  checks:[{name:'App Check',head:h,testedMerge:m,status:'completed',conclusion:'success'}],
  proof:[{kind:'integration',commit:h,base:b,testedMerge:m,confirmed:true}], reviews:[] };
const approval={source:'github',reviewer:'independent',state:'APPROVED',commit:h,human:true,authorityVerified:true,eventOrder:1};
const labels=x=>review(x).findings.map(y=>y.code+':'+(y.subject??''));
test('green code still needs a verified independent review',()=>{
  assert.deepEqual(labels(good),['independent-approval-missing:']);
  assert.equal(review({...good,reviews:[approval]}).state,'complete-for-independent-gate');
  assert.equal(review({...good,reviews:[approval]}).createsApproval,false);
  assert.equal(review({...good,reviews:[approval]}).authorizesRelease,false);
  assert.deepEqual(labels({...good,reviews:[{...approval,reviewer:'AUTHOR'}]}),['independent-approval-missing:']);
});
test('old source, old integration and ambiguous attempts do not pass',()=>{
  assert(labels({...good,checks:[{...good.checks[0],head:b}]}).includes('check-missing-on-head:App Check'));
  assert(labels({...good,checks:[{...good.checks[0],testedMerge:b}]}).includes('check-stale-integration:App Check'));
  assert(labels({...good,checks:[...good.checks,...good.checks]}).includes('check-attempt-ambiguous:App Check'));
});
test('a nonblank image receipt is separate from a successful playtest',()=>{
  const s={...good,profile:'public-world-visual',reviews:[approval]};
  assert.deepEqual(labels(s),['evidence-missing:nonblank-visuals']);
  assert.deepEqual(labels({...s,proof:[...s.proof,{kind:'nonblank-visuals',commit:h,testedMerge:m,confirmed:true,
    inspected:true,scenes:['bedroom','street','studio'],mobileFallback:true}]}),[]);
});
test('a signed build and clean permissions do not prove a downloadable APK',()=>{
  const s={...good,profile:'android-preview',checks:[{...good.checks[0]}],proof:[
    {kind:'signed-apk',commit:h,confirmed:true,signatureVerified:true,sha256:hash},
    {kind:'permissions-audit',commit:h,confirmed:true,noUnexpectedPermissions:true}]};
  assert.deepEqual(labels(s),['evidence-missing:verified-download']);
  const dl={kind:'verified-download',commit:h,confirmed:true,bytesVerified:true,sha256:hash,actualSha256:hash};
  assert.deepEqual(labels({...s,proof:[...s.proof,dl]}),[]);
  assert.deepEqual(labels({...s,proof:[...s.proof,{...dl,sha256:'e'.repeat(64),actualSha256:'e'.repeat(64)}]}),['download-differs-from-signed-apk:']);
});
test('dismissal, changes requested, private scope and physical-device gaps are hard holds',()=>{
  assert(labels({...good,reviews:[approval,{...approval,state:'DISMISSED',eventOrder:2}]}).includes('independent-approval-missing:'));
  assert(labels({...good,reviews:[approval,{...approval,reviewer:'other',state:'CHANGES_REQUESTED'}]}).includes('changes-requested:'));
  assert(labels({...good,includesPrivate:true}).includes('scope-unverified-or-private:'));
  assert(labels({...good,profile:'android-public'}).includes('evidence-missing:physical-android'));
});
