import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';
import { createObservationAdmission } from '../server/qa-observation-admission.mjs';
import { classifyObservedDefect, planNativeRepair, approveNativePreview, assessNativeRetest, approveNativeRollback,
 OBSERVATION_SCHEMA, PREVIEW_SCHEMA, RETEST_SCHEMA } from '../src/world/game/qa-native-repair-planner.mjs';
// This file is a dev-only contract bridge. No exported signer, executable,
// endpoint, gameplay provider, fake frame admitted into an actual host or user
// career. The all-zero revision is deliberately NOT a real Git revision.
// All expected "real" booleans below are protocol test vectors only.
const scope={buildSha:'0'.repeat(40),sessionId:'fixture-session',scopeId:'fixture-only',scope:'disposable-qa',sceneId:'scene-family-home'};
const proposal={action:'native-fixture-preset',field:'coffeeTable',preset:'south'};
const original={fixture:{version:4,mirror:'original',coffeeTable:'west',sectional:'wall',livingPreset:'wide'},surfaces:{wall:'original',floor:'oak'}};
const replaced={...original,fixture:{...original.fixture,coffeeTable:'south'}};
const digest=x=>createHash('sha256').update(x).digest('hex');
const guard=(design=original)=>({regularSaveUnchanged:true,economyUnchanged:true,protectedStateSha256:'1'.repeat(64),
 itemLedgerSha256:'2'.repeat(64),designSha256:digest(JSON.stringify(design)),cash:1000});
const repro={id:'fixture-route',steps:[{action:'walk',target:'coffee-table'}]};
function canonical(x){if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
function harness(){
 const signing=generateKeyPairSync('ed25519'),clock={now:1000},images=new Map();let active={...scope};
 const observation=createObservationAdmission({hostPublicKey:signing.publicKey,readActiveScope:()=>active,
  readScreenshot:({screenshotId})=>images.get(screenshotId),now:()=>clock.now});
 const issue=observation.begin(scope);assert.equal(issue.status,'challenge-issued');
 const frame=(seq,renderedAtMs,phase='playing')=>{
  const screenshotId='fixture-frame-'+seq,bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(16,seq)]);
  images.set(screenshotId,bytes);
  return {sequence:seq,renderedAtMs,observedAtMs:renderedAtMs+5,sceneId:scope.sceneId,phase,engineRendered:true,hudOnly:false,
   drawCalls:185,position:{x:-5,y:0,z:5.6},frameMs:16,screenshotId,screenshotSha256:digest(bytes)};
 };
 const frames=[frame(1,1100),frame(2,3200)];
 const receipt={schema:OBSERVATION_SCHEMA,receiptId:'fixture-001',...scope,repro,trace:{action:'walk',normalInput:true,acceptedCount:1,activeInputMs:2000},
  frames,symptom:{kind:'route-stuck',obstructionField:'coffeeTable',remainingMetres:3,expectedClear:true},guard:guard()};
 const proof={source:'isolated-game-host',symptomSource:'host-observed-typed-check',saveSource:'host-protected-state-check',
  renderer:frames.map(f=>({sequence:f.sequence,completedAtMs:f.renderedAtMs,readbackAtMs:f.observedAtMs,screenshotId:f.screenshotId,
   screenshotSha256:f.screenshotSha256,actualWebGLRender:true,sameTaskReadback:true,focused:true,visible:true})),
  acceptedInputs:[{sequence:1,action:'walk',source:'touch',acceptedAtMs:1150,releasedAtMs:3150,gameplayAccepted:true,sceneId:scope.sceneId}]};
 const payload={...issue.challenge,receipt,proof};
 const envelope={payload,signature:sign(null,Buffer.from(canonical(payload)),signing.privateKey).toString('base64')};
 clock.now=3250;
 const v=observation.admit(envelope);assert.equal(v.status,'admitted-host-observation');
 // Independent ephemeral key for synthetic native receipt domain. This is
 // only a test verifier, not #1440's missing real native receipt provider.
 const fixtureKey=generateKeyPairSync('ed25519'),nativeFixtureRecords=new WeakMap();
 const c={...scope,nowMs:clock.now,nativeState:{...structuredClone(original),guard:guard()},
   authorization:{scopeId:scope.scopeId,sessionId:scope.sessionId,expiresAtMs:30_000,actions:[proposal]},
   nativeCapabilities:[{action:proposal.action,field:proposal.field,presets:['south']},{action:'restore-native-design',field:'coffeeTable',presets:['west']}],
   verifyFrameReceipt:observation.verifyFrameReceipt,
   validateNativeProposal:({after})=>({ok:true,safe:true,cost:0,after})};
 const sync=t=>{clock.now=t;c.nowMs=t;};
 const nativeReceipt=(r)=>{
  // Domain prefix prevents test native signatures being host observation envelopes.
  const msg=Buffer.from('TGG-DEV-FIXTURE-ONLY\n'+canonical(r));
  const frozen=Object.freeze(structuredClone(r));
  nativeFixtureRecords.set(frozen,sign(null,msg,fixtureKey.privateKey));return frozen;
 };
 const enableFixtureVerification=()=>{c.verifyNativeReceipt=r=>{
  const sig=nativeFixtureRecords.get(r);return scope.buildSha==='0'.repeat(40)&&active?.scopeId==='fixture-only'&&!!sig&&
   verify(null,Buffer.from('TGG-DEV-FIXTURE-ONLY\n'+canonical(r)),fixtureKey.publicKey,sig);
 };};
 const preview=(plan,rollback=false)=>{
  const t=rollback?6200:4200,n=rollback?30:10;sync(t);
  return nativeReceipt({schema:PREVIEW_SCHEMA,planId:plan.id,...scope,frames:[frame(n,t-200,'native-preview'),frame(n+1,t-10,'native-preview')],
   guard:guard(rollback?replaced:original),cost:0,nativeAccepted:true,persistedBefore:rollback?replaced:original,previewState:rollback?original:replaced,saved:false});
 };
 const retest=(plan,passed,rollback=false)=>{
  const t=rollback?7200:5200,n=rollback?40:20;sync(t);
  return nativeReceipt({schema:RETEST_SCHEMA,planId:plan.id,...scope,frames:[frame(n,t-200),frame(n+1,t-10)],guard:guard(rollback?original:replaced),
   cost:0,stage:rollback?'after-rollback':'after-apply',repro,normalInput:true,assertionsPassed:passed,persistedState:rollback?original:replaced,nativeAccepted:true});
 };
 return {observation,v,c,sync,preview,retest,enableFixtureVerification,revoke:()=>{active=null;observation.revoke();}};
}
test('dev only: admitted object flows to planner; serialized Model receipt, missing native proof, stale observation fail closed',()=>{
 const h=harness(),r=h.v.receipt;
 assert.equal(classifyObservedDefect(r,h.c).status,'observed-defect');
 assert.equal(classifyObservedDefect(structuredClone(r),h.c).status,'blocked');
 const out=planNativeRepair(r,proposal,h.c);assert.equal(out.status,'eligible-awaiting-native-preview');assert.equal(out.mutates,false);
 assert.equal(approveNativePreview(out.plan,h.preview(out.plan),h.c).status,'blocked','no real native receipt provider');
 h.sync(3901);assert.equal(planNativeRepair(r,proposal,h.c).status,'blocked');
});
test('dev only: unauthorized, paid, and unsupported native routes never get even a fixture plan',()=>{
 for(const change of [c=>c.authorization.actions=[],c=>c.nativeCapabilities=[],c=>c.validateNativeProposal=({after})=>({ok:true,safe:true,cost:1,after}),
  c=>c.nativeState.guard.regularSaveUnchanged=false,c=>c.nativeState.guard.economyUnchanged=false]){
  const h=harness();change(h.c);assert.equal(planNativeRepair(h.v.receipt,proposal,h.c).status,'report-only');
 }
 const h=harness();assert.equal(planNativeRepair(h.v.receipt,{action:'exec',field:'coffeeTable',preset:'south'},h.c).status,'report-only');
});
test('dev only: exact fixture lifecycle, failed retest, verified synthetic rollback and unchanged sentinel',()=>{
 const h=harness();h.enableFixtureVerification();
 const out=planNativeRepair(h.v.receipt,proposal,h.c);assert.equal(out.status,'eligible-awaiting-native-preview');const p=out.plan;
 const pre=h.preview(p);assert.equal(approveNativePreview(p,structuredClone(pre),h.c).status,'blocked','copied native fixture not identity-owned');
 assert.equal(approveNativePreview(p,pre,h.c).status,'approved-native-apply-only');
 assert.equal(approveNativePreview(p,pre,h.c).status,'blocked','no replay');
 const after=h.retest(p,false);assert.equal(assessNativeRetest(p,after,h.c).status,'rollback-required');
 h.c.nativeState={...structuredClone(replaced),guard:guard(replaced)};
 assert.equal(approveNativeRollback(p,h.preview(p,true),h.c).status,'approved-native-rollback-only');
 assert.equal(assessNativeRetest(p,h.retest(p,true,true),h.c).status,'rolled-back-verified');
 assert.deepEqual(p.before,original);assert.equal(p.guard.protectedStateSha256,guard().protectedStateSha256);assert.equal(p.guard.cash,1000);
});
test('dev only: revocation during native preview or after apply prevents further authority',()=>{
 const h=harness();h.enableFixtureVerification();const p=planNativeRepair(h.v.receipt,proposal,h.c).plan;
 const pre=h.preview(p);h.revoke();assert.equal(approveNativePreview(p,pre,h.c).status,'blocked');
 const k=harness();k.enableFixtureVerification();const q=planNativeRepair(k.v.receipt,proposal,k.c).plan;
 assert.equal(approveNativePreview(q,k.preview(q),k.c).status,'approved-native-apply-only');
 const end=k.retest(q,true);k.revoke();assert.equal(assessNativeRetest(q,end,k.c).status,'blocked');
});
