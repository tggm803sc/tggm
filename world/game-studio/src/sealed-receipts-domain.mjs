import {isSha,isLocalReviewOrigin} from './candidate-review-domain.mjs';
import {parseReviewFeed} from './review-timeline-domain.mjs';
export const SEALED_ROUTE='/__tgg/review-receipts';
export const SEALED_HEADER='X-TGG-Review-Receipts';
export const SEALED_VALUE='manual-watch';
export const SEALED_MANIFEST='tgg.game-studio.sealed-receipts-manifest.v1';
export const SEALED_RESPONSE='tgg.game-studio.sealed-receipts.v1';
export const SEALED_SLOTS=Object.freeze(['upper','lower']);
export const SEALED_FILES=Object.freeze({upper:'upper-partial-review-feed.json',lower:'lower-verified-review-feed.json'});
export const SEALED_LIMIT=300*1024;
const maxFeed=64*1024;
const bytes=x=>Number.isSafeInteger(x)&&x>0&&x<=maxFeed;
export const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const utc=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x;
const safeText=x=>typeof x==='string'&&!/[\u0000-\u001f\u007f]|(?:https?|file):\/\/|[a-z]:[\\/]|\\\\|libfile_[a-z0-9]+/i.test(x);
export function parseSealedManifest(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>8192)return null;
 let v;try{v=JSON.parse(raw)}catch{return null;}
 if(!exact(v,['schema','packageCommit','runtimeBuiltFrom','packageSha256','buildSha256','buildBytes','sourcePR','receipts'])||v.schema!==SEALED_MANIFEST||
  !isSha(v.packageCommit)||!isSha(v.runtimeBuiltFrom)||!digest(v.packageSha256)||!digest(v.buildSha256)||!bytes(v.buildBytes)||!Number.isSafeInteger(v.sourcePR)||v.sourcePR<=0||
  !Array.isArray(v.receipts)||v.receipts.length!==2)return null;
 const seen=new Set();
 for(const item of v.receipts){
  if(!exact(item,['id','sha','sha256','bytes'])||!SEALED_SLOTS.includes(item.id)||seen.has(item.id)||!isSha(item.sha)||!digest(item.sha256)||!bytes(item.bytes))return null;
  seen.add(item.id);
 }
 return v;
}
export function validateSealedFeed(raw,{sha,sourcePR},now=Date.now()){
 const snap=parseReviewFeed(raw,now);
 if(!snap||snap.sha!==sha||snap.pr!==sourcePR||!snap.rows.length||snap.rows.some(r=>!safeText(r.title)||!safeText(r.evidence)||r.proof&&!safeText(r.proof.route)))return null;
 return snap;
}
export function parseSealedResponse(raw,now=Date.now()){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>SEALED_LIMIT)return null;
 let v;try{v=JSON.parse(raw)}catch{return null;}
 if(!exact(v,['schema','manifestSha256','packageCommit','runtimeBuiltFrom','packageSha256','sourcePR','checkedAt','receipts'])||
   v.schema!==SEALED_RESPONSE||!digest(v.manifestSha256)||!isSha(v.packageCommit)||!isSha(v.runtimeBuiltFrom)||!digest(v.packageSha256)||
   !Number.isSafeInteger(v.sourcePR)||v.sourcePR<=0||!utc(v.checkedAt)||Date.parse(v.checkedAt)>now+60000||now-Date.parse(v.checkedAt)>120000||
   !Array.isArray(v.receipts)||v.receipts.length!==2)return null;
 const seen=new Set(),snapshots=[];
 for(const item of v.receipts){
  if(!exact(item,['id','sha','sha256','bytes','raw'])||!SEALED_SLOTS.includes(item.id)||seen.has(item.id)||!isSha(item.sha)||!digest(item.sha256)||!bytes(item.bytes)||
   typeof item.raw!=='string'||new TextEncoder().encode(item.raw).length!==item.bytes)return null;
  const snap=validateSealedFeed(item.raw,{sha:item.sha,sourcePR:v.sourcePR},now);
  if(!snap)return null;
  seen.add(item.id);
  snapshots.push({...snap,source:'sealed package '+item.id,slot:item.id,receiptSha256:item.sha256,rows:snap.rows.map(r=>({...r,source:'sealed package '+item.id}))});
 }
 return {...v,snapshots};
}
export async function readSealedReceipts(origin,{fetcher=globalThis.fetch,subtle=globalThis.crypto?.subtle,signal,now=Date.now}={}){
 if(!isLocalReviewOrigin(origin)||new URL(origin).hostname!=='127.0.0.1'||!subtle)throw Error('Explicit local review required.');
 const r=await fetcher(SEALED_ROUTE,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',headers:{[SEALED_HEADER]:SEALED_VALUE},signal});
 if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json'))throw Error('Sealed receipt provider unavailable.');
 const length=Number(r.headers.get('content-length'));if(!Number.isInteger(length)||length<=0||length>SEALED_LIMIT)throw Error('Bounded receipt response required.');
 const raw=await r.text();if(new TextEncoder().encode(raw).length!==length)throw Error('Receipt length mismatch.');
 const parsed=parseSealedResponse(raw,now());if(!parsed)throw Error('Invalid sealed receipt response.');
 for(const item of parsed.receipts){
  const actual=Array.from(new Uint8Array(await subtle.digest('SHA-256',new TextEncoder().encode(item.raw)))).map(b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==item.sha256)throw Error('Receipt digest mismatch.');
 }
 return parsed;
}
