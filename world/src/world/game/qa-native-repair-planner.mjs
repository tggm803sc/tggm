/** TGG actual-play QA planning boundary. This is a data-only planner, not a
 * browser/operator or permission issuer. The caller must supply authoritative
 * frame-gate verification and the real native design dry-run validator; model
 * strings, UI screenshots alone, ordinary beta reports and GitHub test summaries
 * cannot authorize editing. No code, keys, storage operations or charges here. */
export const OBSERVATION_SCHEMA='tgg.world.qa-observation.v1';
export const PLAN_SCHEMA='tgg.world.qa-native-repair-plan.v1';
export const PREVIEW_SCHEMA='tgg.world.qa-native-repair-preview.v1';
export const RETEST_SCHEMA='tgg.world.qa-native-repair-retest.v1';
export const FRESH_FRAME_MS=700;
const SHA40=/^[0-9a-f]{40}$/,SHA64=/^[0-9a-f]{64}$/,ID=/^[a-z0-9][a-z0-9._-]{0,95}$/i;
const SCENE=/^scene-[a-z0-9-]{1,80}$/;
const ACTIONS=new Set(['walk','drive','interact','look','open-build-buy','save','continue','inspect']);
// Correspond to native family-fixtures v1-4 and furniture-room WALL/FLOOR_FINISHES.
// A live native capability and successful REAL validation are required too.
const presets=Object.freeze({mirror:['original','lower','higher'],coffeeTable:['west','south'],sectional:['original','wall'],livingPreset:['medium','wide'],wall:['original','limestone','sage','brick','plum','warm-white'],floor:['original','oak','carpet','tile','charcoal-carpet','pattern-tile']});
const fixtureFields=new Set(['mirror','coffeeTable','sectional','livingPreset']);
const surfaceFields=new Set(['wall','floor']);
const issued=new WeakMap(); // serialized/imported plans never grant authority
const direction=(field)=>fixtureFields.has(field)?'native-fixture-preset':surfaceFields.has(field)?'native-surface-preset':null;
const validPreset=(field,preset)=>Object.hasOwn(presets,field)&&presets[field].includes(preset);
const plain=v=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const num=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const id=v=>typeof v==='string'&&ID.test(v);
const sha=(v,re)=>typeof v==='string'&&re.test(v);
const equal=(a,b)=>{
 if(a===b)return true;if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 return plain(a)&&plain(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const copy=v=>JSON.parse(JSON.stringify(v));
const deny=reason=>({status:'blocked',reason,mutates:false});
const report=(reason,defect)=>({status:'report-only',reason,mutates:false,defect});
const matched=(r,c)=>plain(c)&&sha(c.buildSha,SHA40)&&id(c.sessionId)&&id(c.scopeId)&&
 r?.buildSha===c.buildSha&&r?.sessionId===c.sessionId&&r?.scopeId===c.scopeId&&c.scope==='disposable-qa'&&r?.scope==='disposable-qa';
const verify=(fn,receipt)=>{try{return typeof fn==='function'&&fn(receipt)===true;}catch{return false;}};
const posOk=p=>exact(p,['x','y','z'])&&Object.values(p).every(v=>num(v,-1000000,1000000));
function freshFrames(frames,c,{min=2,phase='playing'}={}){
 if(!Array.isArray(frames)||frames.length<min||frames.length>12||!int(c.nowMs,0,Number.MAX_SAFE_INTEGER))return false;
 let priorSeq=-1,priorTime=-1;const screenshotIds=new Set();
 for(const f of frames){
  if(!exact(f,['sequence','renderedAtMs','observedAtMs','sceneId','phase','engineRendered','hudOnly','drawCalls','position','frameMs','screenshotId','screenshotSha256'])||
     !int(f.sequence,0,Number.MAX_SAFE_INTEGER)||f.sequence<=priorSeq||
     !int(f.renderedAtMs,0,c.nowMs)||f.renderedAtMs<=priorTime||!int(f.observedAtMs,f.renderedAtMs,c.nowMs)||
     f.observedAtMs-f.renderedAtMs>FRESH_FRAME_MS||!SCENE.test(f.sceneId)||f.sceneId!==c.sceneId||f.phase!==phase||
     f.engineRendered!==true||f.hudOnly!==false||!int(f.drawCalls,1,100000)||!posOk(f.position)||
     !num(f.frameMs,.01,60000)||!id(f.screenshotId)||screenshotIds.has(f.screenshotId)||!sha(f.screenshotSha256,SHA64))return false;
  screenshotIds.add(f.screenshotId);priorSeq=f.sequence;priorTime=f.renderedAtMs;
 }
 return c.nowMs-frames.at(-1).renderedAtMs<=FRESH_FRAME_MS;
}
function reproOk(r){return exact(r,['id','steps'])&&id(r.id)&&Array.isArray(r.steps)&&r.steps.length>=1&&r.steps.length<=12&&r.steps.every(s=>exact(s,['action','target'])&&ACTIONS.has(s.action)&&(s.target===null||id(s.target)));}
function traceOk(t){return exact(t,['action','normalInput','acceptedCount','activeInputMs'])&&ACTIONS.has(t.action)&&t.normalInput===true&&int(t.acceptedCount,1,1000)&&int(t.activeInputMs,0,60000);}
function guardOk(g){return exact(g,['regularSaveUnchanged','economyUnchanged','protectedStateSha256','itemLedgerSha256','designSha256','cash'])&&typeof g.regularSaveUnchanged==='boolean'&&typeof g.economyUnchanged==='boolean'&&sha(g.protectedStateSha256,SHA64)&&sha(g.itemLedgerSha256,SHA64)&&sha(g.designSha256,SHA64)&&num(g.cash,0,1e12);}
function guardSafe(g){return guardOk(g)&&g.regularSaveUnchanged&&g.economyUnchanged;}
function unchanged(a,b,{design=false}={}){return guardSafe(a)&&guardSafe(b)&&a.protectedStateSha256===b.protectedStateSha256&&a.itemLedgerSha256===b.itemLedgerSha256&&a.cash===b.cash&&(!design||a.designSha256===b.designSha256);}
function validateSymptom(s,frames,trace,c){
 if(!plain(s)||typeof s.kind!=='string')return null;
 const fields=s.kind==='route-stuck'?['kind','obstructionField','remainingMetres','expectedClear']:
  s.kind==='collision-glitch'?['kind','obstructionField','issue','observed']:
  s.kind==='missing-action'?['kind','expectedAction','observedAction']:
  s.kind==='save-failure'?['kind','expectedRevision','observedRevision']:
  s.kind==='performance'?['kind','expectedFrameMs']:
  s.kind==='visual'?['kind','issue','target','observed']:
  ['material','fixture','structure'].includes(s.kind)?['kind','field','expectedPreset','observedPreset']:null;
 if(!fields||!exact(s,fields))return null;
 const last=frames.at(-1),first=frames[0];
 if(s.kind==='route-stuck'){
  const spread=Math.max(...frames.map(f=>Math.hypot(f.position.x-first.position.x,f.position.y-first.position.y,f.position.z-first.position.z)));
  if(!['walk','drive'].includes(trace.action)||last.observedAtMs-first.observedAtMs<2000||trace.activeInputMs<1500||trace.activeInputMs>last.observedAtMs-first.observedAtMs+FRESH_FRAME_MS||spread>.15||!num(s.remainingMetres,.5,100000)||s.expectedClear!==true||!(s.obstructionField===null||['coffeeTable','sectional','livingPreset'].includes(s.obstructionField)))return null;
  return {kind:s.kind,target:s.obstructionField,measured:{durationMs:last.observedAtMs-first.observedAtMs,activeInputMs:trace.activeInputMs,displacementMetres:spread,remainingMetres:s.remainingMetres}};
 }
 if(s.kind==='collision-glitch'){
  if(!['blocked-passage','body-penetration','camera-clipping','render-artifact'].includes(s.issue)||s.observed!==true||!(s.obstructionField===null||['coffeeTable','sectional','livingPreset'].includes(s.obstructionField)))return null;
  return {kind:s.kind,target:s.obstructionField,issue:s.issue};
 }
 if(s.kind==='missing-action')return trace.action==='interact'&&id(s.expectedAction)&&(s.observedAction===null||id(s.observedAction))&&s.expectedAction!==s.observedAction?{kind:s.kind,expected:s.expectedAction,observed:s.observedAction}:null;
 if(s.kind==='save-failure')return ['save','continue'].includes(trace.action)&&id(s.expectedRevision)&&(s.observedRevision===null||id(s.observedRevision))&&s.expectedRevision!==s.observedRevision?{kind:s.kind,expected:s.expectedRevision,observed:s.observedRevision}:null;
 if(s.kind==='performance')return num(c.frameBudgetMs,1,1000)&&s.expectedFrameMs===c.frameBudgetMs&&frames.length>=3&&frames.every(f=>f.frameMs>c.frameBudgetMs)?{kind:s.kind,measured:{samples:frames.length,meanFrameMs:frames.reduce((a,f)=>a+f.frameMs,0)/frames.length,budgetMs:c.frameBudgetMs}}:null;
 if(s.kind==='visual')return ['bad-lighting','missing-material','clipping','floating-object','appearance-mismatch'].includes(s.issue)&&id(s.target)&&s.observed===true?{kind:s.kind,target:s.target,issue:s.issue}:null;
 const matching=s.kind==='material'?surfaceFields.has(s.field):s.kind==='structure'?s.field==='livingPreset':fixtureFields.has(s.field)&&s.field!=='livingPreset';
 return matching&&validPreset(s.field,s.expectedPreset)&&validPreset(s.field,s.observedPreset)&&s.expectedPreset!==s.observedPreset?{kind:s.kind,target:s.field,expected:s.expectedPreset,observed:s.observedPreset}:null;
}
/** c.verifyFrameReceipt must be the host's authoritative frame-gate verifier,
 * independent of the model and raw receipt. This module does not authenticate
 * external JSON or infer a visual issue from a label. */
export function classifyObservedDefect(receipt,c){
 if(!exact(receipt,['schema','receiptId','buildSha','sessionId','scopeId','scope','sceneId','repro','trace','frames','symptom','guard'])||receipt.schema!==OBSERVATION_SCHEMA||!id(receipt.receiptId)||!matched(receipt,c)||receipt.sceneId!==c.sceneId||!SCENE.test(receipt.sceneId)||!reproOk(receipt.repro)||!traceOk(receipt.trace)||!receipt.repro.steps.some(step=>step.action===receipt.trace.action)||!guardOk(receipt.guard)||!freshFrames(receipt.frames,c)||!verify(c.verifyFrameReceipt,receipt))return deny('Actual current engine frame, normal-input and verified adapter receipt required.');
 const finding=validateSymptom(receipt.symptom,receipt.frames,receipt.trace,c);if(!finding)return deny('The typed symptom is not supported by the observed measurements.');
 const last=receipt.frames.at(-1);
 return {status:'observed-defect',defect:freeze({...finding,receiptId:receipt.receiptId,buildSha:receipt.buildSha,sessionId:receipt.sessionId,scopeId:receipt.scopeId,sceneId:receipt.sceneId,repro:copy(receipt.repro),position:copy(last.position),evidence:receipt.frames.map(f=>({sequence:f.sequence,screenshotId:f.screenshotId,screenshotSha256:f.screenshotSha256})),saveGuard:copy(receipt.guard)}),mutates:false};
}
function validDesign(d){
 if(!plain(d)||!int(d.version,1,4))return false;
 const fields=['version','mirror',...(d.version>=2?['coffeeTable']:[]),...(d.version>=3?['sectional']:[]),...(d.version>=4?['livingPreset']:[])];
 return exact(d,fields)&&fields.filter(k=>k!=='version').every(k=>validPreset(k,d[k]));
}
function validNativeState(s){return exact(s,['fixture','surfaces','guard'])&&validDesign(s.fixture)&&exact(s.surfaces,['wall','floor'])&&validPreset('wall',s.surfaces.wall)&&validPreset('floor',s.surfaces.floor)&&guardSafe(s.guard);}
function exactProposal(p){return exact(p,['action','field','preset'])&&p.action===direction(p.field)&&validPreset(p.field,p.preset);}
function authorized(p,c){
 const a=c.authorization;
 return exact(a,['scopeId','sessionId','expiresAtMs','actions'])&&a.scopeId===c.scopeId&&a.sessionId===c.sessionId&&int(a.expiresAtMs,c.nowMs,Number.MAX_SAFE_INTEGER)&&Array.isArray(a.actions)&&a.actions.length<=20&&a.actions.some(x=>equal(x,p))&&Array.isArray(c.nativeCapabilities)&&c.nativeCapabilities.some(x=>exact(x,['action','field','presets'])&&x.action===p.action&&x.field===p.field&&Array.isArray(x.presets)&&x.presets.includes(p.preset));
}
function nextState(p,b,c){
 const state={fixture:copy(b.fixture),surfaces:copy(b.surfaces)};
 if(p.action==='native-surface-preset')state.surfaces[p.field]=p.preset;
 else {
  const f=state.fixture;
  const need=p.field==='livingPreset'?4:p.field==='sectional'?3:p.field==='coffeeTable'?2:1;
  f.version=Math.max(f.version,need);
  if(f.version>=2)f.coffeeTable??=c.legacyDefaults?.coffeeTable;
  if(f.version>=3)f.sectional??=c.legacyDefaults?.sectional;
  if(f.version>=4)f.livingPreset??=c.legacyDefaults?.livingPreset;
  f[p.field]=p.preset;
 }
 return validDesign(state.fixture)&&validPreset('wall',state.surfaces.wall)&&validPreset('floor',state.surfaces.floor)?state:null;
}
function offersRollback(c,p,oldValue){return Array.isArray(c.nativeCapabilities)&&c.nativeCapabilities.some(x=>exact(x,['action','field','presets'])&&x.action==='restore-native-design'&&x.field===p.field&&Array.isArray(x.presets)&&x.presets.includes(oldValue));}
function nativeDryRun(c,p,b,a){
 try{const result=c.validateNativeProposal?.({proposal:copy(p),before:copy(b),after:copy(a),scopeId:c.scopeId,sessionId:c.sessionId});return exact(result,['ok','cost','safe','after'])&&result.ok===true&&result.safe===true&&result.cost===0&&equal(result.after,a);}catch{return false;}
}
export function planNativeRepair(receipt,proposal,c){
 const observed=classifyObservedDefect(receipt,c);if(observed.status!=='observed-defect')return observed;
 const d=observed.defect;
 // A protected-save or economy failure halts, regardless of symptom.
 if(!guardSafe(d.saveGuard)||['missing-action','save-failure','performance','visual'].includes(d.kind)||d.kind==='collision-glitch'&&d.issue!=='blocked-passage')return report('Unsupported gameplay/code defect or protected-state risk; capture evidence and stop. No build mutation.',d);
 if(!['scene-family-home','scene-neighborhood'].includes(d.sceneId)||(['route-stuck','collision-glitch'].includes(d.kind)&&receipt.trace.action!=='walk'))return report('Only the authored family-house editor and on-foot furnishing obstruction are currently repairable; report this gameplay defect.',d);
 if(!exactProposal(proposal)||proposal.field!==d.target||(['material','fixture','structure'].includes(d.kind)&&proposal.preset!==d.expected))return report('No exact eligible authored zero-cost preset for this observed target.',d);
 if(!authorized(proposal,c))return report('Native preset not explicitly authorized and exposed for this adopted QA session.',d);
 const s=c.nativeState;
 if(!validNativeState(s)||!unchanged(d.saveGuard,s.guard,{design:true}))return report('Current native design and protected state do not match the observed frame.',d);
 const before={fixture:copy(s.fixture),surfaces:copy(s.surfaces)},after=nextState(proposal,s,c);
 const effective=proposal.action==='native-fixture-preset'?(before.fixture[proposal.field]??c.legacyDefaults?.[proposal.field]):before.surfaces[proposal.field];
 if(!after||effective===proposal.preset||d.observed!==undefined&&effective!==d.observed||!nativeDryRun(c,proposal,before,after))return report('Real native validator did not confirm a different, safe, free preset and exact target state.',d);
 const reverse={action:'restore-native-design',field:proposal.field,preset:effective};
 if(!offersRollback(c,proposal,effective)||!nativeDryRun(c,reverse,after,before))return report('Exact original design cannot yet be restored through a real supported zero-cost native action.',d);
 const plan=freeze({schema:PLAN_SCHEMA,id:`${d.receiptId}:${proposal.field}:${proposal.preset}`,buildSha:d.buildSha,sessionId:d.sessionId,scopeId:d.scopeId,scope:'disposable-qa',sceneId:d.sceneId,repro:copy(d.repro),observation:copy(d),proposal:copy(proposal),before,after,guard:copy(s.guard),cost:0,
  steps:['open-native-build-buy','preview-approved-preset','confirm-preview-no-save-or-cost','apply-through-native-editor','repeat-original-normal-input-repro','verify-save-guard-and-design','restore-before-via-native-editor-if-failed'],
  rollback:{action:copy(reverse),state:copy(before),cost:0,requiresActualNativePreview:true},status:'eligible-awaiting-native-preview'});
 issued.set(plan,{stage:'planned',lastSequence:receipt.frames.at(-1).sequence,lastRenderedAtMs:receipt.frames.at(-1).renderedAtMs});return {status:plan.status,plan,mutates:false};
}
function commonResult(plan,r,c,schema,phase){return issued.has(plan)&&r?.schema===schema&&r.planId===plan.id&&matched(r,c)&&r.sceneId===plan.sceneId&&freshFrames(r.frames,c,{phase})&&r.frames[0].sequence>issued.get(plan).lastSequence&&r.frames[0].renderedAtMs>issued.get(plan).lastRenderedAtMs&&verify(c.verifyNativeReceipt,r)&&guardOk(r.guard)&&int(r.cost,0,0);}
/** Gate native Apply only after actual same-session preview and the same
 * authoritative validation. Imported plans and self-reported screenshots fail. */
export function approveNativePreview(plan,r,c){
 if(issued.get(plan)?.stage!=='planned'||!exact(r,['schema','planId','buildSha','sessionId','scopeId','scope','sceneId','frames','guard','cost','nativeAccepted','persistedBefore','previewState','saved'])||!commonResult(plan,r,c,PREVIEW_SCHEMA,'native-preview')||!authorized(plan.proposal,c)||r.nativeAccepted!==true||r.saved!==false||!equal(r.persistedBefore,plan.before)||!equal(r.previewState,plan.after)||!unchanged(plan.guard,r.guard,{design:true})||!validNativeState(c.nativeState)||!unchanged(plan.guard,c.nativeState.guard,{design:true})||!equal(c.nativeState.fixture,plan.before.fixture)||!equal(c.nativeState.surfaces,plan.before.surfaces)||!nativeDryRun(c,plan.proposal,plan.before,plan.after)||!offersRollback(c,plan.proposal,plan.rollback.action.preset)||!nativeDryRun(c,plan.rollback.action,plan.after,plan.before))return deny('Real safe, free and unsaved native preview required before Apply.');
 issued.set(plan,{stage:'apply-authorized',lastSequence:r.frames.at(-1).sequence,lastRenderedAtMs:r.frames.at(-1).renderedAtMs});
 return {status:'approved-native-apply-only',planId:plan.id,action:copy(plan.proposal),expected:copy(plan.after),cost:0,requiresNormalRetest:true,mutates:false};
}
/** Assess observed retest or rollback. Caller must supply the already approved
 * plan object, exact real input replay, current verified render and persisted
 * design/regular-save/economy evidence. Never invokes a rollback itself. */
export function assessNativeRetest(plan,r,c){
 const transaction=issued.get(plan);
 if(!transaction||!['apply-authorized','rollback-authorized'].includes(transaction.stage))return deny('No active, native-preview-authorized repair or rollback.');
 if(!exact(r,['schema','planId','buildSha','sessionId','scopeId','scope','sceneId','frames','guard','cost','stage','repro','normalInput','assertionsPassed','persistedState','nativeAccepted'])||!commonResult(plan,r,c,RETEST_SCHEMA,'playing')||r.stage!==(transaction.stage==='apply-authorized'?'after-apply':'after-rollback')||!equal(r.repro,plan.repro)||r.normalInput!==true||typeof r.assertionsPassed!=='boolean'||!plain(r.persistedState)||r.nativeAccepted!==true)return deny('Missing fresh exact same-repro actual retest evidence; hold without another mutation.');
 const sequence=r.frames.at(-1).sequence,lastRenderedAtMs=r.frames.at(-1).renderedAtMs;
 if(!unchanged(plan.guard,r.guard)){issued.set(plan,{stage:'halted',lastSequence:sequence,lastRenderedAtMs});return {status:'halt-protected-state',reason:'Regular-save, economy or protected-state guard changed; stop and report. Do not overwrite a save.',mutates:false};}
 if(r.stage==='after-rollback'){
  // At rollback the assertions concern restoration of the original design,
  // route/interaction evidence and isolation, not a claim the defect vanished.
  if(equal(r.persistedState,plan.before)&&r.guard.designSha256===plan.guard.designSha256&&r.assertionsPassed){issued.set(plan,{stage:'finished',lastSequence:sequence,lastRenderedAtMs});return {status:'rolled-back-verified',planId:plan.id,mutates:false,evidence:r.frames.map(f=>f.screenshotId)};}
  issued.set(plan,{stage:'halted',lastSequence:sequence,lastRenderedAtMs});return {status:'halt-rollback-incomplete',reason:'Original state or actual rollback retest was incomplete; do not repeat writes.',mutates:false};
 }
 if(r.assertionsPassed&&equal(r.persistedState,plan.after)&&r.guard.designSha256!==plan.guard.designSha256){issued.set(plan,{stage:'finished',lastSequence:sequence,lastRenderedAtMs});return {status:'repair-verified',planId:plan.id,mutates:false,evidence:r.frames.map(f=>f.screenshotId)};}
 if(!equal(r.persistedState,plan.after)){issued.set(plan,{stage:'halted',lastSequence:sequence,lastRenderedAtMs});return deny('Unexpected persisted design; do not overwrite it with a guessed rollback.');}
 issued.set(plan,{stage:'rollback-required',lastSequence:sequence,lastRenderedAtMs,appliedDesignSha256:r.guard.designSha256});
 return {status:'rollback-required',reason:'Exact native repair did not pass the original normal input repro; verify a rollback preview before restoring.',rollback:copy(plan.rollback),mutates:false};
}
/** Rollback is another native editor preview, not a raw save restore. The
 * original exact design (including schema version and unrelated fields) must
 * still be supported, free, isolated and verifiable; no blind retry. */
export function approveNativeRollback(plan,r,c){
 const transaction=issued.get(plan);
 if(transaction?.stage!=='rollback-required'||!exact(r,['schema','planId','buildSha','sessionId','scopeId','scope','sceneId','frames','guard','cost','nativeAccepted','persistedBefore','previewState','saved'])||!commonResult(plan,r,c,PREVIEW_SCHEMA,'native-preview')||!authorized(plan.proposal,c)||!offersRollback(c,plan.proposal,plan.rollback.action.preset)||r.nativeAccepted!==true||r.saved!==false||!equal(r.persistedBefore,plan.after)||!equal(r.previewState,plan.before)||!unchanged(plan.guard,r.guard)||r.guard.designSha256!==transaction.appliedDesignSha256||!validNativeState(c.nativeState)||!unchanged(r.guard,c.nativeState.guard,{design:true})||!equal(c.nativeState.fixture,plan.after.fixture)||!equal(c.nativeState.surfaces,plan.after.surfaces)||!nativeDryRun(c,plan.rollback.action,plan.after,plan.before))return deny('Rollback requires current verified safe zero-cost native preview of the exact original design.');
 issued.set(plan,{stage:'rollback-authorized',lastSequence:r.frames.at(-1).sequence,lastRenderedAtMs:r.frames.at(-1).renderedAtMs});
 return {status:'approved-native-rollback-only',planId:plan.id,action:copy(plan.rollback.action),expected:copy(plan.before),cost:0,requiresNormalRetest:true,mutates:false};
}
