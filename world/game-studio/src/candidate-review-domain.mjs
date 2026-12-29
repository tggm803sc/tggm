// Local comparison metadata only. Never infer device/live state from a PR,
// a port or a user-provided URL; never read or write game save storage.
const SHA=/^[a-f0-9]{40}$/;
const QA_SAVE='tgg-world:qa:family-house:saves:v1';
export const REVIEW_KEY='tgg-game-studio-candidate-review-v1';
const schema='tgg.game-studio.candidate-review.v1';
export const REVIEW_CHECKS=Object.freeze([
 {id:'gameplay',title:'Gameplay',prompt:'Walk the actual route, use the controls and complete the changed interaction.'},
 {id:'visual',title:'Visual quality',prompt:'Inspect the intended camera views, materials, lighting and before/after details.'},
 {id:'performance',title:'Performance',prompt:'Measure actual frame rate/frame timing on the named device and note any stutter.'},
 {id:'saves',title:'Save isolation',prompt:'Verify disposable career/Continue and that the ordinary save remained untouched.'},
]);
const statuses=new Set(['not-run','pass','fail','hold']);
const knownBuildStates=new Set(['not-found','running','not-passing','moved','no-artifact','artifact-found']);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export const isSha=x=>typeof x==='string'&&x.length===40&&SHA.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const cleanText=(x,max)=>typeof x==='string'&&x.length<=max&&!/\u0000/.test(x);
export function isLocalReviewOrigin(origin){
 try{const u=new URL(origin);return u.origin===origin&&u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&!!u.port&&Number(u.port)>=1024&&Number(u.port)<=65535&&!u.username&&!u.password;}catch{return false;}
}
export function draftBuildEvidence(value){
 if(!value||!isSha(value.head)||!positive(value.pr)||!knownBuildStates.has(value.state))return null;
 const confirmed=value.state==='artifact-found'&&positive(value.run)&&typeof value.artifactUrl==='string'&&
  new RegExp('^https://github\\.com/tggm803sc/tggm/actions/runs/'+value.run+'/artifacts/[1-9][0-9]*$').test(value.artifactUrl);
 return {sha:value.head,pr:value.pr,state:confirmed?'artifact-found':value.state==='artifact-found'?'not-found':value.state};
}
const packetFields=['commit','tree','sourcePR','mode','origin','saveKey','normalSaveKeyUntouched','viewport','server','noInstall'];
export function privatePackageEvidence(input,{origin,pathname,checkout,saveKey,production,qaMode}={}){
 // Actual compiled build identity and save namespace, not guessed from port.
 // Only the SAME local package, never an arbitrary user-provided URL.
 if(!isLocalReviewOrigin(origin)||!origin.startsWith('http://127.0.0.1:')||
    !['/game-studio/index.html','/game-studio/'].includes(pathname)||production!==true||qaMode!==true||saveKey!==QA_SAVE||
    !checkout||checkout.dirty!==false||!isSha(checkout.sha)||!exact(input,packetFields)||
    input.commit!==checkout.sha||!isSha(input.tree)||!positive(input.sourcePR)||input.mode!=='family-house-qa'||
    input.origin!==origin||input.saveKey!==QA_SAVE||input.normalSaveKeyUntouched!=='tgg-world:saves:v1'||
    input.viewport!=='actual TGG World game'||input.server!=='repository scripts/slice5-localhost.mjs --solo'||input.noInstall!==true)return null;
 // A matching package record is identity evidence, not proof of frame rate,
 // live monitor state, actual gameplay or the ordinary save sentinel.
 return {sha:input.commit,pr:input.sourcePR,qa:true,href:new URL('/world.html',origin).href};
}
export function confirmServedWorld(packageEvidence,html){
 if(!packageEvidence?.qa||typeof html!=='string'||new TextEncoder().encode(html).length>256*1024)return null;
 const rev=[...html.matchAll(/<meta\s+name="tgg-private-review-sha"\s+content="([a-f0-9]{40})"\s*\/?\s*>/g)];
 const scope=[...html.matchAll(/<meta\s+name="tgg-private-review-save-scope"\s+content="([^"]+)"\s*\/?\s*>/g)];
 if(rev.length!==1||scope.length!==1||rev[0][1]!==packageEvidence.sha||scope[0][1]!==QA_SAVE)return null;
 return {...packageEvidence,servedWorld:true};
}
export function safeReviewLaunch(packageEvidence,buildEvidence){
 if(!packageEvidence?.qa||packageEvidence.servedWorld!==true||!isSha(packageEvidence.sha)||!positive(packageEvidence.pr))return null;
 if(buildEvidence&&(buildEvidence.sha!==packageEvidence.sha||buildEvidence.pr!==packageEvidence.pr||buildEvidence.state!=='artifact-found'))return null;
 try{const u=new URL(packageEvidence.href);return isLocalReviewOrigin(u.origin)&&u.hostname==='127.0.0.1'&&u.pathname==='/world.html'&&!u.search&&!u.hash&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
export const emptyChecks=()=>Object.fromEntries(REVIEW_CHECKS.map(c=>[c.id,{status:'not-run',evidence:''}]));
export function blankReview(){return {schema,candidate:null,current:null,changes:'',checks:emptyChecks(),feedback:''};}
export function readReview(value){
 try{
  if(typeof value!=='string'||value.length>12000)return null;
  const x=JSON.parse(value);
  if(!exact(x,['schema','candidate','current','changes','checks','feedback'])||x.schema!==schema||
    (x.candidate!==null&&(!exact(x.candidate,['sha','pr'])||!isSha(x.candidate.sha)||!positive(x.candidate.pr)))||
    (x.current!==null&&!isSha(x.current))||!cleanText(x.changes,700)||!cleanText(x.feedback,1200)||
    !exact(x.checks,REVIEW_CHECKS.map(c=>c.id)))return null;
  for(const c of REVIEW_CHECKS){const row=x.checks[c.id];if(!exact(row,['status','evidence'])||!statuses.has(row.status)||!cleanText(row.evidence,500))return null;}
  return x;
 }catch{return null;}
}
export function reviewSummary(review){
 const valid=readReview(JSON.stringify(review));if(!valid)return null;
 // A selection without actual evidence cannot be recorded as a pass/fail.
 const checks=Object.fromEntries(REVIEW_CHECKS.map(({id})=>{
  const {status,evidence}=valid.checks[id];return [id,{status:(['pass','fail'].includes(status)&&!evidence.trim())?'hold':status,evidence:evidence.trim()}];
 }));
 return {...valid,checks};
}
export function comparePair(review,candidate,current){
 const change=review.candidate?.sha!==candidate?.sha||review.candidate?.pr!==candidate?.pr||review.current!==current;
 return change?{...blankReview(),candidate,current}:review;
}
