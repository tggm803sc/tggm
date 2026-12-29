import test from 'node:test';
import assert from 'node:assert/strict';
import {OBSERVATION_SCHEMA,PREVIEW_SCHEMA,RETEST_SCHEMA,FRESH_FRAME_MS,classifyObservedDefect,planNativeRepair,approveNativePreview,assessNativeRetest,approveNativeRollback} from '../src/world/game/qa-native-repair-planner.mjs';
// ALL receipts here are synthetic contract fixtures. A host must replace the
// identity-verifier stubs with its real signed renderer/input receipt store;
// this test is not a gameplay capture or detection claim.
const buildSha='a'.repeat(40),sessionId='qa-session-1',scopeId='isolated-hall',sceneId='scene-family-home',scope='disposable-qa';
const dig=n=>String(n).repeat(64),now=10000;
const g=(design='3')=>({regularSaveUnchanged:true,economyUnchanged:true,protectedStateSha256:dig(1),itemLedgerSha256:dig(2),designSha256:dig(design),cash:1100});
const state={fixture:{version:4,mirror:'original',coffeeTable:'west',sectional:'wall',livingPreset:'wide'},surfaces:{wall:'original',floor:'oak'},guard:g()};
const repro={id:'living-walk',steps:[{action:'walk',target:'left-sofa'},{action:'walk',target:'right-sofa'}]};
const proposal={action:'native-fixture-preset',field:'coffeeTable',preset:'south'};
const frames=(end=now,phase='playing',start=1,count=3,step=1250)=>Array.from({length:count},(_,i)=>({sequence:start+i,renderedAtMs:end-(count-1-i)*step-50,observedAtMs:end-(count-1-i)*step,sceneId,phase,engineRendered:true,hudOnly:false,drawCalls:185,position:{x:-5,z:5.6,y:.03},frameMs:40,screenshotId:`frame-${start+i}`,screenshotSha256:dig((start+i)%10)}));
const receipt=(symptom={kind:'route-stuck',obstructionField:'coffeeTable',remainingMetres:1.8,expectedClear:true},action='walk')=>({schema:OBSERVATION_SCHEMA,receiptId:'r1',buildSha,sessionId,scopeId,scope,sceneId,repro:action==='walk'?structuredClone(repro):{id:'actual-repro',steps:[{action,target:'observed-object'}]},trace:{action,normalInput:true,acceptedCount:3,activeInputMs:['walk','drive'].includes(action)?2200:60},frames:frames(),symptom,guard:g()});
function setup(r=receipt(),p=proposal,nativeState=state,old='west'){
 const real=new WeakSet([r]),calls=[];
 const c={buildSha,sessionId,scopeId,scope,sceneId,nowMs:now,frameBudgetMs:16.7,nativeState:structuredClone(nativeState),legacyDefaults:{coffeeTable:'west',sectional:'wall',livingPreset:'wide'},authorization:{sessionId,scopeId,expiresAtMs:30000,actions:[structuredClone(p)]},nativeCapabilities:[{action:p.action,field:p.field,presets:[p.preset]},{action:'restore-native-design',field:p.field,presets:[old]}],verifyFrameReceipt:value=>real.has(value),verifyNativeReceipt:value=>real.has(value),validateNativeProposal:request=>{calls.push(request);return{ok:true,cost:0,safe:true,after:request.after};}};
 return {c,real,calls};
}
function preview(plan,end=now+1000,start=10,phase='native-preview',rollback=false,guard=g()){
 return{schema:PREVIEW_SCHEMA,planId:plan.id,buildSha,sessionId,scopeId,scope,sceneId,frames:frames(end,phase,start,2,200),guard,cost:0,nativeAccepted:true,persistedBefore:structuredClone(rollback?plan.after:plan.before),previewState:structuredClone(rollback?plan.before:plan.after),saved:false};
}
function retest(plan,end=now+2000,start=20,passed=true,rollback=false){return{schema:RETEST_SCHEMA,planId:plan.id,buildSha,sessionId,scopeId,scope,sceneId,frames:frames(end,'playing',start,2,200),guard:g(rollback?'3':'4'),cost:0,stage:rollback?'after-rollback':'after-apply',repro:structuredClone(plan.repro),normalInput:true,assertionsPassed:passed,persistedState:structuredClone(rollback?plan.before:plan.after),nativeAccepted:true};}
function approved(){const r=receipt(),s=setup(r),out=planNativeRepair(r,proposal,s.c);assert.equal(out.status,'eligible-awaiting-native-preview');return{...s,plan:out.plan,r};}
function applyApproval(s){const p=preview(s.plan);s.real.add(p);s.c.nowMs=11000;assert.equal(approveNativePreview(s.plan,p,s.c).status,'approved-native-apply-only');return p;}

test('verified actual adapter observation captures scene, position, screenshot/repro; measured stuck only with normal input and no motion',()=>{
 const r=receipt(),{c}=setup(r),a=classifyObservedDefect(r,c);assert.equal(a.status,'observed-defect');assert.equal(a.defect.kind,'route-stuck');assert.equal(a.defect.measured.durationMs,2500);assert.equal(a.defect.measured.displacementMetres,0);assert.deepEqual(a.defect.position,{x:-5,z:5.6,y:.03});assert.equal(a.defect.evidence.length,3);assert.deepEqual(a.defect.repro,repro);assert.equal(a.mutates,false);
 r.frames[1].position.x+=.25;assert.equal(classifyObservedDefect(r,c).status,'blocked');
});
test('forged, stale, HUD-only, wrong-build, repeated frames, unsafe paths and non-disposable observations fail closed',()=>{
 const mutations=[r=>r.frames[2].observedAtMs-=FRESH_FRAME_MS+1,r=>{r.frames[2].renderedAtMs-=1000;},r=>r.frames[2].hudOnly=true,r=>r.frames[2].engineRendered=false,r=>r.frames[2].drawCalls=0,r=>r.frames[2].sequence=r.frames[1].sequence,r=>r.frames[2].screenshotId=r.frames[1].screenshotId,r=>r.frames[2].renderedAtMs=now-701,r=>r.trace.activeInputMs=100,r=>r.frames[2].screenshotId='../token',r=>r.frames[2].sceneId='scene-neighborhood',r=>r.trace.normalInput=false,r=>r.repro.steps=[{action:'look',target:'different'}],r=>r.buildSha='b'.repeat(40),r=>r.scope='live',r=>r.repro.steps[0].action='execute-code',r=>r.symptom.command='powershell'];
 for(const mutate of mutations){const r=receipt();mutate(r);const{c}=setup(r);assert.equal(classifyObservedDefect(r,c).status,'blocked');}
 const r=receipt(),{c}=setup(r);assert.equal(classifyObservedDefect(structuredClone(r),c).status,'blocked','unverified receipt from model is not trusted');delete c.verifyFrameReceipt;assert.equal(classifyObservedDefect(r,c).status,'blocked');
});
test('missing actions, save failures, repeated performance failures, visual/camera/body/glitch observations report exact evidence but never authorize build repair',()=>{
 const symptoms=[
  [{kind:'missing-action',expectedAction:'stand',observedAction:'talk'},'interact'],
  [{kind:'save-failure',expectedRevision:'new-layout',observedRevision:'old-layout'},'save'],
  [{kind:'performance',expectedFrameMs:16.7},'walk'],
  [{kind:'visual',issue:'floating-object',target:'mug',observed:true},'look'],
  [{kind:'collision-glitch',obstructionField:'coffeeTable',issue:'camera-clipping',observed:true},'walk'],
  [{kind:'collision-glitch',obstructionField:'sectional',issue:'body-penetration',observed:true},'walk']];
 for(const [symptom,action] of symptoms){const r=receipt(symptom,action),{c,calls}=setup(r);assert.equal(classifyObservedDefect(r,c).status,'observed-defect');const p=planNativeRepair(r,proposal,c);assert.equal(p.status,'report-only');assert.equal(p.mutates,false);assert.equal(calls.length,0);assert.equal(p.defect.sceneId,sceneId);assert.ok(p.defect.evidence.at(-1).screenshotId);}
});
test('wall/floor, mirror, couch and v4 width only use known presets and actual dry-run for both directions; exact observed before/after design',()=>{
 const entries=[
  ['material','wall','original','sage','native-surface-preset'],['material','floor','oak','tile','native-surface-preset'],['fixture','mirror','original','higher','native-fixture-preset'],['fixture','sectional','wall','original','native-fixture-preset'],['structure','livingPreset','wide','medium','native-fixture-preset']];
 for(const [kind,field,old,preset,action] of entries){const r=receipt({kind,field,expectedPreset:preset,observedPreset:old},'inspect'),p={action,field,preset},{c,calls}=setup(r,p,state,old),out=planNativeRepair(r,p,c);assert.equal(out.status,'eligible-awaiting-native-preview');assert.equal(out.plan.cost,0);assert.equal(out.mutates,false);assert.equal(calls.length,2);assert.equal(calls[1].proposal.action,'restore-native-design');assert.deepEqual(calls[1].after,out.plan.before);assert.equal(action==='native-surface-preset'?out.plan.after.surfaces[field]:out.plan.after.fixture[field],preset);}
 const r=receipt({kind:'structure',field:'livingPreset',expectedPreset:'huge',observedPreset:'wide'},'inspect'),{c}=setup(r);assert.equal(classifyObservedDefect(r,c).status,'blocked');
});
test('known v4 width preset must still pass actual native room/wing validator; typed combination alone is insufficient',()=>{
 const r=receipt({kind:'structure',field:'livingPreset',expectedPreset:'medium',observedPreset:'wide'},'inspect'),p={action:'native-fixture-preset',field:'livingPreset',preset:'medium'},s=setup(r,p,state,'wide');s.c.validateNativeProposal=()=>({ok:false,cost:0,safe:false,after:null});assert.equal(planNativeRepair(r,p,s.c).status,'report-only');
});
test('legacy plans preserve schema when possible and upgrade only with trusted authored defaults and exact rollback capability',()=>{
 const old={...state,fixture:{version:1,mirror:'higher'}},r=receipt(),s=setup(r,proposal,old,'west');const p=planNativeRepair(r,proposal,s.c).plan;assert.deepEqual(p.before.fixture,{version:1,mirror:'higher'});assert.deepEqual(p.after.fixture,{version:2,mirror:'higher',coffeeTable:'south'});assert.deepEqual(p.rollback.state.fixture,p.before.fixture);
 delete s.c.legacyDefaults;assert.equal(planNativeRepair(r,proposal,s.c).status,'report-only');
});
test('authorization cannot be broadened, no arbitrary code or money, rollback must be supported and safe, actual save snapshot must match',()=>{
 const changes=[c=>c.authorization.actions=[],c=>c.authorization.scopeId='other',c=>c.authorization.expiresAtMs=now-1,c=>c.nativeCapabilities=[],c=>c.nativeCapabilities.pop(),c=>delete c.validateNativeProposal,c=>c.validateNativeProposal=req=>({ok:true,cost:1,safe:true,after:req.after}),c=>c.validateNativeProposal=req=>({ok:true,cost:0,safe:req.proposal.action!=='restore-native-design',after:req.after}),c=>c.nativeState.guard.cash++,c=>c.nativeState.guard.itemLedgerSha256=dig(9),c=>c.nativeState.guard.regularSaveUnchanged=false];
 for(const mutate of changes){const r=receipt(),{c}=setup(r);mutate(c);assert.equal(planNativeRepair(r,proposal,c).status,'report-only');}
 const r=receipt(),{c}=setup(r);for(const p of [{...proposal,command:'eval'}, {...proposal,preset:'center'},{...proposal,field:'livingPreset',preset:'medium'}])assert.equal(planNativeRepair(r,p,c).status,'report-only');
 r.guard.economyUnchanged=false;assert.equal(planNativeRepair(r,proposal,c).status,'report-only');
});
test('a real blocked-passage observation may plan scoped fixture repair but a different or unsupported obstruction cannot',()=>{
 const r=receipt({kind:'collision-glitch',obstructionField:'coffeeTable',issue:'blocked-passage',observed:true}),{c}=setup(r);assert.equal(planNativeRepair(r,proposal,c).status,'eligible-awaiting-native-preview');r.symptom.obstructionField=null;assert.equal(planNativeRepair(r,proposal,c).status,'report-only');
});
test('driving obstruction and other scene defects remain observation-only even with a valid family preset proposal',()=>{
 const r=receipt({kind:'route-stuck',obstructionField:'coffeeTable',remainingMetres:1.8,expectedClear:true},'drive'),s=setup(r);assert.equal(classifyObservedDefect(r,s.c).status,'observed-defect');assert.equal(planNativeRepair(r,proposal,s.c).status,'report-only');
 const other=receipt();other.sceneId='scene-apartments';other.frames.forEach(f=>f.sceneId=other.sceneId);const t=setup(other);t.c.sceneId=other.sceneId;assert.equal(classifyObservedDefect(other,t.c).status,'observed-defect');assert.equal(planNativeRepair(other,proposal,t.c).status,'report-only');
});
test('preview requires actual native no-save result and current exact input scope, cannot replay or import plans',()=>{
 const s=approved(),p=preview(s.plan);s.real.add(p);s.c.nowMs=11000;
 assert.equal(approveNativePreview(structuredClone(s.plan),p,s.c).status,'blocked');assert.equal(approveNativePreview(s.plan,structuredClone(p),s.c).status,'blocked');
 p.saved=true;assert.equal(approveNativePreview(s.plan,p,s.c).status,'blocked');p.saved=false;
 p.cost=1;assert.equal(approveNativePreview(s.plan,p,s.c).status,'blocked');p.cost=0;
 p.previewState.fixture.coffeeTable='west';assert.equal(approveNativePreview(s.plan,p,s.c).status,'blocked');p.previewState=structuredClone(s.plan.after);
 assert.equal(approveNativePreview(s.plan,p,s.c).status,'approved-native-apply-only');assert.equal(approveNativePreview(s.plan,p,s.c).status,'blocked');
});
test('only same build/repro, post-preview fresh real engine frame and exact saved design can verify repair',()=>{
 const s=approved(),r=retest(s.plan);s.real.add(r);s.c.nowMs=12000;assert.equal(assessNativeRetest(s.plan,r,s.c).status,'blocked','no Apply permission until actual preview');s.c.nowMs=10000;applyApproval(s);s.c.nowMs=12000;
 r.frames[0].sequence=10;assert.equal(assessNativeRetest(s.plan,r,s.c).status,'blocked');r.frames[0].sequence=20;
 r.repro.id='different';assert.equal(assessNativeRetest(s.plan,r,s.c).status,'blocked');r.repro=structuredClone(s.plan.repro);
 r.normalInput=false;assert.equal(assessNativeRetest(s.plan,r,s.c).status,'blocked');r.normalInput=true;
 assert.equal(assessNativeRetest(s.plan,r,s.c).status,'repair-verified');assert.equal(assessNativeRetest(s.plan,r,s.c).status,'blocked','one-time transaction');
});
test('failed actual retest requires native rollback preview, exact original state and normal-input evidence; stale preview or wrong state never writes',()=>{
 const s=approved();applyApproval(s);const failed=retest(s.plan,12000,20,false);s.real.add(failed);s.c.nowMs=12000;
 const result=assessNativeRetest(s.plan,failed,s.c);assert.equal(result.status,'rollback-required');assert.deepEqual(result.rollback.state,s.plan.before);assert.equal(result.mutates,false);
 const roll=preview(s.plan,13000,30,'native-preview',true,g('4'));s.real.add(roll);s.c.nowMs=13000;s.c.nativeState={fixture:structuredClone(s.plan.after.fixture),surfaces:structuredClone(s.plan.after.surfaces),guard:g('4')};
 roll.frames[0].observedAtMs-=800;assert.equal(approveNativeRollback(s.plan,roll,s.c).status,'blocked');roll.frames=frames(13000,'native-preview',30,2,200);
 assert.equal(approveNativeRollback(s.plan,roll,s.c).status,'approved-native-rollback-only');
 const final=retest(s.plan,14000,40,true,true);s.real.add(final);s.c.nowMs=14000;assert.equal(assessNativeRetest(s.plan,final,s.c).status,'rolled-back-verified');
});
test('guard failure or unexpected design halts instead of overwriting; failed rollback proof cannot claim restored',()=>{
 const s=approved();applyApproval(s);const failure=retest(s.plan,12000,20,true);failure.guard.cash++;s.real.add(failure);s.c.nowMs=12000;assert.equal(assessNativeRetest(s.plan,failure,s.c).status,'halt-protected-state');
 const t=approved();applyApproval(t);const wrong=retest(t.plan,12000,20,false);wrong.persistedState.fixture.coffeeTable='west';t.real.add(wrong);t.c.nowMs=12000;assert.equal(assessNativeRetest(t.plan,wrong,t.c).status,'blocked');assert.equal(assessNativeRetest(t.plan,wrong,t.c).status,'blocked');
 const u=approved();applyApproval(u);const fail=retest(u.plan,12000,20,false);u.real.add(fail);u.c.nowMs=12000;assert.equal(assessNativeRetest(u.plan,fail,u.c).status,'rollback-required');const roll=preview(u.plan,13000,30,'native-preview',true,g('4'));u.real.add(roll);u.c.nowMs=13000;u.c.nativeState={fixture:structuredClone(u.plan.after.fixture),surfaces:structuredClone(u.plan.after.surfaces),guard:g('4')};assert.equal(approveNativeRollback(u.plan,roll,u.c).status,'approved-native-rollback-only');
 const final=retest(u.plan,14000,40,false,true);u.real.add(final);u.c.nowMs=14000;assert.equal(assessNativeRetest(u.plan,final,u.c).status,'halt-rollback-incomplete');
});
