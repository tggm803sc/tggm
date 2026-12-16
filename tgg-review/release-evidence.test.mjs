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

const signed={kind:'signed-apk',commit:h,confirmed:true,signatureVerified:true,sha256:hash};
const downloaded={kind:'verified-download',commit:h,confirmed:true,bytesVerified:true,sha256:hash,actualSha256:hash};
const emulated={kind:'emulator-offline-launch',commit:h,confirmed:true,emulatorVerified:true,offline:true,menuPassed:true,sha256:hash};
const phone={kind:'physical-android',commit:h,confirmed:true,physicalDeviceVerified:true,gameplayPassed:true,sha256:hash};
const apk={...good,profile:'android-public',proof:[...good.proof,signed,downloaded,
  {kind:'permissions-audit',commit:h,confirmed:true,noUnexpectedPermissions:true}],reviews:[approval]};

test('operator summary keeps signed, downloadable, emulator menu and physical gameplay separate',()=>{
  const s={...apk,proof:[...apk.proof,emulated]};
  const a=review(s);
  assert.deepEqual(a.operatorSummary.android,{signedApk:'verified',checksumVerifiedDownload:'verified-on-signed-apk',
    offlineEmulatorMenu:'verified-on-signed-apk',physicalGameplay:'missing'});
  assert(a.findings.some(x=>x.code==='evidence-missing'&&x.subject==='physical-android'));
  assert.equal(a.operatorSummary.publicReview.independent,'verified-on-exact-revision');
  const b=review({...s,proof:[...s.proof,phone]});
  assert.equal(b.operatorSummary.android.physicalGameplay,'verified-on-signed-apk');
  assert.equal(b.authorizesRelease,false);
});
test('old, mismatched, incomplete and ambiguous Android proofs cannot clear the summary',()=>{
  const other='e'.repeat(64);
  for(const [proof,state] of [
    [[{...phone,sha256:other}],'different-apk'],[[{...phone,sha256:undefined}],'unbound-to-signed-apk'],
    [[{...phone,commit:b}],'missing'],[[phone,phone],'ambiguous'],
  ]){
    const v=review({...apk,proof:[...apk.proof,...proof]});
    assert.equal(v.operatorSummary.android.physicalGameplay,state);
    assert.equal(v.state,'hold');
  }
  const v=review({...apk,proof:[...apk.proof,{...emulated,offline:false},phone]});
  assert.equal(v.operatorSummary.android.offlineEmulatorMenu,'missing');
  assert.equal(v.operatorSummary.android.physicalGameplay,'verified-on-signed-apk');
});
test('owner-readable status exports no paths, hashes, names or raw review details',()=>{
  const val=review({...apk,proof:[...apk.proof,{...emulated,deviceName:'private-handset',url:'https://private.invalid'}],
    reviews:[{...approval,commit:b,reviewer:'private-reviewer'}]});
  assert.equal(val.operatorSummary.publicReview.independent,'missing-on-exact-revision');
  assert.doesNotMatch(JSON.stringify(val.operatorSummary),/private-|private\.invalid|d{64}/);
  assert.equal(review({...good,head:'invalid'}).operatorSummary,null);
});

test('real GitHub check names with commas and parentheses are accepted',()=>{
  const names=['Test, build and prove the bundle','Beta routes (keyboard)','Beta routes (touch)'];
  const s={...good,requiredChecks:names,reviews:[approval],
    checks:names.map(name=>({name,head:h,testedMerge:m,status:'completed',conclusion:'success'}))};
  assert.deepEqual(labels(s),[]);
  assert.deepEqual(labels({...s,checks:s.checks.slice(1)}),['check-missing-on-head:Test, build and prove the bundle']);
  assert.deepEqual(labels({...s,checks:s.checks.map(x=>x.name==='Beta routes (keyboard)'?{...x,testedMerge:b}:x)}),['check-stale-integration:Beta routes (keyboard)']);
  assert.deepEqual(labels({...s,checks:[...s.checks,s.checks[0]]}),['check-attempt-ambiguous:Test, build and prove the bundle']);
  assert.deepEqual(labels({...good,requiredChecks:['Bad<check>']}),['snapshot-incomplete:']);
});
