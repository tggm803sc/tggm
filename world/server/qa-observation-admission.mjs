/** Host-only admission boundary for planner #1433. No signing key, browser
 * endpoint, actuator, storage access or native Apply proof is supplied here.
 * Missing authoritative host instrumentation means no admission. */
import { createHash, randomBytes, verify } from 'node:crypto';
export const HOST_SCHEMA='tgg.world.host-observation.v1';
const OBS='tgg.world.qa-observation.v1',MAX_WINDOW_MS=30_000,FRESH_MS=700;
const sha40=/^[0-9a-f]{40}$/,sha64=/^[0-9a-f]{64}$/,identifier=/^[a-z0-9][a-z0-9._-]{0,95}$/i,scene=/^scene-[a-z0-9-]{1,80}$/;
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const id=x=>typeof x==='string'&&identifier.test(x);
const hash=x=>createHash('sha256').update(x).digest('hex');
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const copy=x=>JSON.parse(JSON.stringify(x));
const denied=reason=>Object.freeze({status:'blocked',reason,mutates:false});
const scopeKeys=['buildSha','sessionId','scopeId','scope','sceneId'];
const validScope=s=>exact(s,scopeKeys)&&sha40.test(s.buildSha)&&id(s.sessionId)&&id(s.scopeId)&&s.scope==='disposable-qa'&&scene.test(s.sceneId);
const sameScope=(a,b)=>scopeKeys.every(k=>a?.[k]===b?.[k]);
const noCodeActions=new Set(['walk','drive','interact','look','open-build-buy','save','continue','inspect']);
function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string'||typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(!plain(x))throw new TypeError('Non-JSON host evidence');
 return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
}
const frameKeys=['sequence','renderedAtMs','observedAtMs','sceneId','phase','engineRendered','hudOnly','drawCalls','position','frameMs','screenshotId','screenshotSha256'];
const guardKeys=['regularSaveUnchanged','economyUnchanged','protectedStateSha256','itemLedgerSha256','designSha256','cash'];
const obsKeys=['schema','receiptId',...scopeKeys,'repro','trace','frames','symptom','guard'];
const symptomKeys={
 'route-stuck':['kind','obstructionField','remainingMetres','expectedClear'],
 'collision-glitch':['kind','obstructionField','issue','observed'],
 'missing-action':['kind','expectedAction','observedAction'],
 'save-failure':['kind','expectedRevision','observedRevision'],
 performance:['kind','expectedFrameMs'],
 visual:['kind','issue','target','observed'],
 material:['kind','field','expectedPreset','observedPreset'],
 fixture:['kind','field','expectedPreset','observedPreset'],
 structure:['kind','field','expectedPreset','observedPreset']
};
const typed=x=>x===null||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x)||id(x);
function validObservation(r,s,start,now){
 if(!exact(r,obsKeys)||r.schema!==OBS||!id(r.receiptId)||!sameScope(r,s)||
 !exact(r.repro,['id','steps'])||!id(r.repro.id)||!Array.isArray(r.repro.steps)||r.repro.steps.length<1||r.repro.steps.length>12||
 !r.repro.steps.every(a=>exact(a,['action','target'])&&noCodeActions.has(a.action)&&(a.target===null||id(a.target)))||
 !exact(r.trace,['action','normalInput','acceptedCount','activeInputMs'])||!noCodeActions.has(r.trace.action)||r.trace.normalInput!==true||
 !int(r.trace.acceptedCount,1,1000)||!int(r.trace.activeInputMs,0,MAX_WINDOW_MS)||
 !r.repro.steps.some(a=>a.action===r.trace.action)||!Array.isArray(r.frames)||r.frames.length<2||r.frames.length>12||
 !Object.hasOwn(symptomKeys,r.symptom?.kind)||!exact(r.symptom,symptomKeys[r.symptom.kind])||!Object.values(r.symptom).every(typed)||
 !exact(r.guard,guardKeys)||typeof r.guard.regularSaveUnchanged!=='boolean'||typeof r.guard.economyUnchanged!=='boolean'||
 !sha64.test(r.guard.protectedStateSha256)||!sha64.test(r.guard.itemLedgerSha256)||!sha64.test(r.guard.designSha256)||
 !Number.isFinite(r.guard.cash)||r.guard.cash<0||r.guard.cash>1e12)return false;
 let sequence=-1,time=start-1;const ids=new Set();
 for(const f of r.frames){
  if(!exact(f,frameKeys)||!int(f.sequence,sequence+1,Number.MAX_SAFE_INTEGER)||!int(f.renderedAtMs,time+1,now)||
  !int(f.observedAtMs,f.renderedAtMs,Math.min(now,f.renderedAtMs+FRESH_MS))||f.phase!=='playing'||f.sceneId!==s.sceneId||
  f.engineRendered!==true||f.hudOnly!==false||!int(f.drawCalls,1,100000)||!exact(f.position,['x','y','z'])||
  !Object.values(f.position).every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6)||!Number.isFinite(f.frameMs)||f.frameMs<=0||f.frameMs>60000||
  !id(f.screenshotId)||ids.has(f.screenshotId)||!sha64.test(f.screenshotSha256))return false;
  ids.add(f.screenshotId);sequence=f.sequence;time=f.renderedAtMs;
 }
 return now-time<=FRESH_MS;
}
function validHostProof(p,r,start,now){
 if(!exact(p,['source','renderer','acceptedInputs','symptomSource','saveSource'])||
 p.source!=='isolated-game-host'||p.symptomSource!=='host-observed-typed-check'||p.saveSource!=='host-protected-state-check'||
 !Array.isArray(p.renderer)||p.renderer.length!==r.frames.length||
 !Array.isArray(p.acceptedInputs)||p.acceptedInputs.length!==r.trace.acceptedCount)return false;
 for(let i=0;i<p.renderer.length;i++){
  const a=p.renderer[i],f=r.frames[i];
  if(!exact(a,['sequence','completedAtMs','readbackAtMs','screenshotId','screenshotSha256','actualWebGLRender','sameTaskReadback','focused','visible'])||
  a.sequence!==f.sequence||a.completedAtMs!==f.renderedAtMs||a.readbackAtMs!==f.observedAtMs||
  a.screenshotId!==f.screenshotId||a.screenshotSha256!==f.screenshotSha256||
  a.actualWebGLRender!==true||a.sameTaskReadback!==true||a.focused!==true||a.visible!==true)return false;
 }
 let prev=-1,lastEnd=start,total=0;
 for(const a of p.acceptedInputs){
  if(!exact(a,['sequence','action','source','acceptedAtMs','releasedAtMs','gameplayAccepted','sceneId'])||
   !int(a.sequence,prev+1,Number.MAX_SAFE_INTEGER)||a.action!==r.trace.action||
   !['keyboard','touch','gamepad','game-native-test'].includes(a.source)||a.gameplayAccepted!==true||a.sceneId!==r.sceneId||
   !int(a.acceptedAtMs,lastEnd,now)||!int(a.releasedAtMs,a.acceptedAtMs,now))return false;
  // Accepted intervals must lie inside observed frame bracket, not just window.
  if(a.acceptedAtMs<r.frames[0].renderedAtMs||a.releasedAtMs>r.frames.at(-1).observedAtMs)return false;
  prev=a.sequence;lastEnd=a.releasedAtMs;total+=a.releasedAtMs-a.acceptedAtMs;
 }
 return total===r.trace.activeInputMs;
}
/** Host boot supplies a pinned public KeyObject from an independently trusted
 * local signer (NOT enumerated/imported from page/model data), a private active
 * lease reader, and a private screenshot evidence reader. The actual signer
 * must measure renderer/input/save in the same adopted disposable host;
 * a signer that blindly signs page JSON is explicitly not an admissible host.
 * This is not a cryptographic solution to a compromised trusted host. */
export function createObservationAdmission({hostPublicKey,readActiveScope,readScreenshot,now=Date.now}={}){
 if(hostPublicKey?.type!=='public'||hostPublicKey.asymmetricKeyType!=='ed25519'||
 typeof readActiveScope!=='function'||typeof readScreenshot!=='function'||typeof now!=='function')
  return Object.freeze({begin:()=>denied('No authenticated host evidence provider.'),admit:()=>denied('No authenticated host evidence provider.'),verifyFrameReceipt:()=>false,revoke:()=>{}});
 let challenge=null,admitted=null;
 function current(s){try{const active=readActiveScope();return validScope(active)&&sameScope(active,s);}catch{return false;}}
 function live(){return !!challenge&&current(challenge.scope)&&int(now(),challenge.startedAtMs,challenge.expiresAtMs);}
 function revoke(){challenge=null;admitted=null;}
 function begin(scope){
  revoke();
  const t=now();if(!validScope(scope)||!int(t,0,Number.MAX_SAFE_INTEGER-MAX_WINDOW_MS)||!current(scope))return denied('No current adopted disposable host scope.');
  challenge=freeze({schema:HOST_SCHEMA,nonce:randomBytes(32).toString('hex'),scope:copy(scope),startedAtMs:t,expiresAtMs:t+MAX_WINDOW_MS});
  return Object.freeze({status:'challenge-issued',challenge,mutates:false});
 }
 function admit(envelope){
  if(!live()){revoke();return denied('Host observation lease missing, stale or revoked.');}
  const lease=challenge;challenge=null;admitted=null; // single use even on error
  try{
   if(!exact(envelope,['payload','signature'])||typeof envelope.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature))
    return denied('Malformed signed host envelope.');
   const p=envelope.payload,t=now();
   if(!exact(p,['schema','nonce','scope','startedAtMs','expiresAtMs','receipt','proof'])||p.schema!==HOST_SCHEMA||
   p.nonce!==lease.nonce||!validScope(p.scope)||!sameScope(p.scope,lease.scope)||p.startedAtMs!==lease.startedAtMs||p.expiresAtMs!==lease.expiresAtMs||
   !int(t,lease.startedAtMs,lease.expiresAtMs)||!current(p.scope)||
   !validObservation(p.receipt,p.scope,lease.startedAtMs,t)||!validHostProof(p.proof,p.receipt,lease.startedAtMs,t))
    return denied('Host observation does not match exact scope, frame/input bracket or typed proof.');
   const signed=Buffer.from(canonical(p),'utf8');
   if(signed.length>256*1024||!verify(null,signed,hostPublicKey,Buffer.from(envelope.signature,'base64')))return denied('Host signature not verified.');
   for(const f of p.receipt.frames){
    const bytes=readScreenshot({scope:copy(lease.scope),screenshotId:f.screenshotId});
    if(!Buffer.isBuffer(bytes)||bytes.length<16||bytes.length>2*1024*1024||
      !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||hash(bytes)!==f.screenshotSha256)
     return denied('Independent renderer screenshot bytes unavailable or mismatched.');
   }
   if(!current(p.scope)||!int(now(),p.receipt.frames.at(-1).renderedAtMs,Math.min(lease.expiresAtMs,p.receipt.frames.at(-1).renderedAtMs+FRESH_MS)))return denied('Observation expired during evidence read.');
   const receipt=freeze(copy(p.receipt));admitted={receipt,scope:p.scope,expiresAtMs:Math.min(lease.expiresAtMs,receipt.frames.at(-1).renderedAtMs+FRESH_MS)};
   // Only sanitized fixed-format receipt summary leaves the host. No screenshot
   // bytes, session IDs, save contents/digests, input logs or raw notes.
   const summary=freeze({schema:'tgg.world.sanitized-bug.v1',buildSha:receipt.buildSha,sceneId:receipt.sceneId,receiptId:receipt.receiptId,
     kind:receipt.symptom.kind,repro:copy(receipt.repro),position:copy(receipt.frames.at(-1).position),
     renderedFrames:receipt.frames.length,evidence:receipt.frames.map(f=>({sequence:f.sequence,screenshotId:f.screenshotId,screenshotSha256:f.screenshotSha256})),
     regularSaveUnchanged:receipt.guard.regularSaveUnchanged,economyUnchanged:receipt.guard.economyUnchanged,authority:'report-only-until-native-gates'});
   return Object.freeze({status:'admitted-host-observation',receipt,summary,mutates:false});
  }catch{return denied('Host observation verification failed.');}
 }
 function verifyFrameReceipt(receipt){return !!admitted&&receipt===admitted.receipt&&current(admitted.scope)&&int(now(),receipt.frames.at(-1).renderedAtMs,admitted.expiresAtMs);}
 return Object.freeze({begin,admit,verifyFrameReceipt,revoke});
}
