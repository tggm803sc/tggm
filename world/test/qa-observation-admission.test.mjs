import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createObservationAdmission,HOST_SCHEMA } from '../server/qa-observation-admission.mjs';
// In-memory cryptographic unit fixtures only. These are NOT a real host,
// renderer, device, accepted input, bug report or authorization proof.
const scope={buildSha:'a'.repeat(40),sessionId:'qa-session',scopeId:'qa-scope',scope:'disposable-qa',sceneId:'scene-family-home'};
const hex=x=>createHash('sha256').update(x).digest('hex');
function canonical(x){if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
function fixture(){
 const keys=generateKeyPairSync('ed25519'),images=new Map(),state={now:1000,scope:{...scope}};
 const provider=createObservationAdmission({hostPublicKey:keys.publicKey,readActiveScope:()=>state.scope,
   readScreenshot:({screenshotId})=>images.get(screenshotId),now:()=>state.now});
 const issued=provider.begin(scope);assert.equal(issued.status,'challenge-issued');
 const frame=(i,t)=>{
  const image=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(16,i)]),screenshotId='fixture-'+i;
  images.set(screenshotId,image);
  return {sequence:i,renderedAtMs:t,observedAtMs:t+5,sceneId:scope.sceneId,phase:'playing',engineRendered:true,hudOnly:false,drawCalls:100,
   position:{x:0,y:0,z:0},frameMs:16,screenshotId,screenshotSha256:hex(image)};
 };
 const frames=[frame(1,1100),frame(2,3200)];
 const receipt={schema:'tgg.world.qa-observation.v1',receiptId:'fixture-observation',...scope,
  repro:{id:'route-repro',steps:[{action:'walk',target:'hall'}]},trace:{action:'walk',normalInput:true,acceptedCount:1,activeInputMs:2000},frames,
  symptom:{kind:'route-stuck',obstructionField:'coffeeTable',remainingMetres:3,expectedClear:true},
  guard:{regularSaveUnchanged:true,economyUnchanged:true,protectedStateSha256:'b'.repeat(64),itemLedgerSha256:'c'.repeat(64),designSha256:'d'.repeat(64),cash:100}};
 const proof={source:'isolated-game-host',symptomSource:'host-observed-typed-check',saveSource:'host-protected-state-check',
  renderer:frames.map(f=>({sequence:f.sequence,completedAtMs:f.renderedAtMs,readbackAtMs:f.observedAtMs,screenshotId:f.screenshotId,screenshotSha256:f.screenshotSha256,
  actualWebGLRender:true,sameTaskReadback:true,focused:true,visible:true})),
  acceptedInputs:[{sequence:1,action:'walk',source:'touch',acceptedAtMs:1150,releasedAtMs:3150,gameplayAccepted:true,sceneId:scope.sceneId}]};
 const payload={...issued.challenge,receipt,proof};state.now=3250;
 return {provider,state,images,payload,signed:()=>({payload,signature:sign(null,Buffer.from(canonical(payload)),keys.privateKey).toString('base64')})};
}
test('default missing provider blocks; forged report cannot authenticate',()=>{
 const a=createObservationAdmission();assert.equal(a.begin(scope).status,'blocked');assert.equal(a.admit({}).status,'blocked');assert.equal(a.verifyFrameReceipt({}),false);
});
test('test-only signed fixture admitted identity, sanitized report only, never a copied receipt',()=>{
 const f=fixture(),v=f.provider.admit(f.signed());assert.equal(v.status,'admitted-host-observation');
 assert.equal(f.provider.verifyFrameReceipt(v.receipt),true);assert.equal(f.provider.verifyFrameReceipt(JSON.parse(JSON.stringify(v.receipt))),false);
 assert.ok(Object.isFrozen(v.receipt.frames[0].position));assert.equal(v.summary.authority,'report-only-until-native-gates');
 assert.equal(v.summary.renderedFrames,2);for(const field of ['sessionId','scopeId','guard','trace','signature','payload'])assert.equal(Object.hasOwn(v.summary,field),false);
});
test('tamper, wrong key and replay never become admissible',()=>{
 const f=fixture(),env=f.signed();env.payload.receipt.guard.cash=22;assert.equal(f.provider.admit(env).status,'blocked');
 assert.equal(f.provider.admit(f.signed()).status,'blocked');
 const g=fixture(),e=g.signed();e.signature=sign(null,Buffer.from(canonical(e.payload)),generateKeyPairSync('ed25519').privateKey).toString('base64');
 assert.equal(g.provider.admit(e).status,'blocked');
 const h=fixture(),v=h.provider.admit(h.signed());assert.equal(v.status,'admitted-host-observation');assert.equal(h.provider.admit(h.signed()).status,'blocked');
});
test('wrong build, scope, expired lease, revocation',()=>{
 for(const change of [f=>f.payload.receipt.buildSha='e'.repeat(40),f=>f.payload.nonce='e'.repeat(64),f=>f.state.scope={...scope,scope:'regular'},f=>f.state.now=32001]){
  const f=fixture();change(f);assert.equal(f.provider.admit(f.signed()).status,'blocked');
 }
 const f=fixture(),v=f.provider.admit(f.signed());f.state.scope=null;assert.equal(f.provider.verifyFrameReceipt(v.receipt),false);
});
test('stale renderer, HUD-only, duplicate frame or fake focus reject even signed',()=>{
 for(const change of [p=>p.receipt.frames[1].observedAtMs=2500,p=>p.receipt.frames[0].hudOnly=true,
  p=>p.receipt.frames[1].sequence=1,p=>p.proof.renderer[0].actualWebGLRender=false,p=>p.proof.renderer[0].sameTaskReadback=false,
  p=>p.proof.renderer[0].focused=false,p=>p.proof.renderer[0].visible=false]){
  const f=fixture();change(f.payload);assert.equal(f.provider.admit(f.signed()).status,'blocked');
 }
 const f=fixture();f.state.now=3901;assert.equal(f.provider.admit(f.signed()).status,'blocked');
});
test('raw input and overlapping or inflated accepted intervals rejected',()=>{
 for(const change of [p=>p.proof.acceptedInputs[0].gameplayAccepted=false,p=>p.proof.acceptedInputs[0].source='debug',
  p=>p.proof.acceptedInputs[0].acceptedAtMs=1001,p=>p.receipt.trace.activeInputMs=2200,p=>p.receipt.trace.action='drive',
  p=>{p.proof.acceptedInputs.push({...p.proof.acceptedInputs[0],sequence:2});p.receipt.trace.acceptedCount=2;p.receipt.trace.activeInputMs=4000;}]){
  const f=fixture();change(f.payload);assert.equal(f.provider.admit(f.signed()).status,'blocked');
 }
});
test('independent screenshot bytes missing or changed reject',()=>{
 for(const change of [f=>f.images.delete('fixture-1'),f=>f.images.set('fixture-1',Buffer.alloc(32)),f=>f.payload.proof.renderer[1].screenshotSha256='b'.repeat(64)]){
  const f=fixture();change(f);assert.equal(f.provider.admit(f.signed()).status,'blocked');
 }
});
test('raw notes/code and extra save fields fail closed',()=>{
 for(const change of [p=>p.receipt.notes='private',p=>p.receipt.repro.steps[0].action='exec',p=>p.receipt.guard.rawSave='secret',
  p=>p.receipt.symptom={kind:'unknown'},p=>p.proof.symptomSource='model-label',p=>p.proof.saveSource='page-assertion']){
  const f=fixture();change(f.payload);assert.equal(f.provider.admit(f.signed()).status,'blocked');
 }
});
test('freshness maintained for planner; revoke and new challenge invalidate identity',()=>{
 for(const change of [f=>f.state.now=3901,f=>f.provider.revoke(),f=>f.provider.begin(scope)]){
  const f=fixture(),v=f.provider.admit(f.signed());assert.equal(f.provider.verifyFrameReceipt(v.receipt),true);change(f);
  assert.equal(f.provider.verifyFrameReceipt(v.receipt),false);
 }
});
