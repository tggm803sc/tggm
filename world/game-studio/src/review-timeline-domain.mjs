import {isSha} from './candidate-review-domain.mjs';
import {GAME_REPO} from './build-brief.mjs';
const API='https://api.github.com/repos/'+GAME_REPO;
const WEB='https://github.com/'+GAME_REPO;
const STATES=new Set(['queued','running','passed','failed','blocked','unverified']);
const KINDS=new Set(['work','build','test','walkthrough']);
const ID=/^[a-z0-9][a-z0-9._-]{0,95}$/;
const positive=v=>Number.isSafeInteger(v)&&v>0;
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const clean=(v,max)=>typeof v==='string'&&v.length<=max&&!v.includes('\u0000');
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const at=v=>Number.isFinite(Date.parse(v))?Date.parse(v):0;
export const REFERENCE_URL='https://www.youtube.com/watch?v=uKPGFfAUBFk';

export function parseReviewFeed(raw,now=Date.now()){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>64*1024)return null;
 let x;try{x=JSON.parse(raw)}catch{return null;}
 if(!exact(x,Object.hasOwn(x??{},'pr')?['schema','sha','pr','updatedAt','items']:['schema','sha','updatedAt','items'])||
    x.schema!=='tgg.game-studio.review-feed.v1'||!isSha(x.sha)||Object.hasOwn(x,'pr')&&!positive(x.pr)||
    !iso(x.updatedAt)||Date.parse(x.updatedAt)>now+60_000||!Array.isArray(x.items)||x.items.length>100)return null;
 const seen=new Set(),rows=[];
 for(const item of x.items){
  if(!exact(item,['id','kind','title','state','evidence','proof'])||!clean(item.id,96)||!ID.test(item.id)||seen.has(item.id)||
     !KINDS.has(item.kind)||!clean(item.title,160)||!item.title.trim()||!STATES.has(item.state)||!clean(item.evidence,600))return null;
  seen.add(item.id);
  let proof=null;
  if(item.proof!==null){
   if(item.kind!=='walkthrough'||!exact(item.proof,['renderedFrames','saveIsolation','route'])||
      !Number.isSafeInteger(item.proof.renderedFrames)||item.proof.renderedFrames<0||item.proof.renderedFrames>10000000||
      typeof item.proof.saveIsolation!=='boolean'||!clean(item.proof.route,300))return null;
   proof={...item.proof};
  }
  let state=item.state,reason='';
  if(['passed','failed'].includes(state)&&!item.evidence.trim()){state='unverified';reason='Missing observed evidence.';}
  if(item.kind==='walkthrough'&&item.state==='passed'&&(!proof||proof.renderedFrames<=0||!proof.saveIsolation||!proof.route.trim())){
   state='unverified';reason='Rendered-frame, route and save-isolation evidence required.';
  }
  rows.push({id:item.id,title:item.title,kind:item.kind,state,reportedState:item.state,evidence:item.evidence,proof,reason,source:'selected local receipt',sha:x.sha,at:x.updatedAt});
 }
 return {source:'selected local receipt',sha:x.sha,pr:x.pr??null,at:x.updatedAt,rows};
}

export function backlogRows(tasks){
 if(!Array.isArray(tasks))return [];
 const states=new Set(['Backlog','Ready','In progress','Blocked','In review','Done']);
 return tasks.slice(0,100).filter(t=>t&&clean(t.id,120)&&clean(t.title,160)&&states.has(t.status)).map(t=>({
  id:t.id,title:t.title,kind:'work',state:t.status,source:'local production backlog',evidence:'Recorded production status only; not a verified build or game receipt.',
 }));
}

export async function readExactWorkflowTimeline(input,{fetcher=globalThis.fetch,signal,now=Date.now}={}){
 const raw=String(input??'').trim();
 if(!/^[1-9][0-9]{0,8}$/.test(raw))throw Error('Choose a valid draft PR number.');
 const pr=Number(raw);
 const get=async route=>{
  const r=await fetcher(API+route,{credentials:'omit',cache:'no-store',redirect:'error',signal,headers:{Accept:'application/vnd.github+json'}});
  if(!r.ok)throw Error('Public GitHub receipt check unavailable or rate limited.');
  return r.json();
 };
 const exactPr=p=>p?.number===pr&&p.draft===true&&p.state==='open'&&isSha(p.head?.sha)&&typeof p.head?.ref==='string'&&
  p.head?.repo?.full_name?.toLowerCase()===GAME_REPO&&p.base?.repo?.full_name?.toLowerCase()===GAME_REPO;
 const first=await get('/pulls/'+pr);
 if(!exactPr(first))throw Error('Open exact draft required.');
 const sha=first.head.sha, branch=first.head.ref;
 const list=await get('/actions/runs?event=pull_request&head_sha='+sha+'&per_page=50');
 const latest=new Map();
 for(const run of Array.isArray(list?.workflow_runs)?list.workflow_runs:[]){
  const p=String(run?.path||'').split('@')[0];
  if(!positive(run?.id)||run.head_sha!==sha||run.head_branch!==branch||run.event!=='pull_request'||
    run.head_repository?.full_name?.toLowerCase()!==GAME_REPO||!/^\.github\/workflows\/[a-zA-Z0-9._-]+\.ya?ml$/.test(p)||
    (run.pull_requests?.length&&!run.pull_requests.some(r=>r?.number===pr)))continue;
  const previous=latest.get(p);
  if(!previous||at(run.created_at)>at(previous.created_at)||at(run.created_at)===at(previous.created_at)&&(run.id>previous.id||run.id===previous.id&&(run.run_attempt||0)>(previous.run_attempt||0)))latest.set(p,run);
 }
 const after=await get('/pulls/'+pr);
 if(!exactPr(after)||after.head.sha!==sha)throw Error('Draft moved during receipt check; retry against the new exact head.');
 const rows=[...latest.values()].map(run=>{
  let state='unverified';
  if(['queued','requested','waiting','pending'].includes(run.status))state='queued';
  else if(run.status==='in_progress')state='running';
  else if(run.status==='completed')state=run.conclusion==='success'?'passed':['failure','timed_out','action_required','startup_failure'].includes(run.conclusion)?'failed':['cancelled','stale'].includes(run.conclusion)?'blocked':'unverified';
  return {id:String(run.id),workflowPath:String(run.path).split('@')[0],kind:'build',title:String(run.name||'Workflow').slice(0,160),state,reportedState:String(run.status||'unknown'),evidence:'GitHub workflow '+run.id+' · '+String(run.status||'unknown')+(run.conclusion?' / '+String(run.conclusion):'')+'; not gameplay proof.',source:'GitHub exact workflow',sha,at:iso(run.updated_at)?run.updated_at:new Date(now()).toISOString(),url:WEB+'/actions/runs/'+run.id};
 }).sort((a,b)=>a.title.localeCompare(b.title));
 return {source:'GitHub exact workflow',sha,pr,at:new Date(now()).toISOString(),rows};
}

export function trackTimeline(previous,snapshot,max=60,now=Date.now()){
 // One bounded, in-memory observation history; no inventing progress between receipts.
 const old=previous||{events:[],signatures:{}},signatures={...old.signatures},events=[...old.events];
 const candidateKey=snapshot.source+':candidate';
 if(signatures[candidateKey]!==snapshot.sha){
  signatures[candidateKey]=snapshot.sha;events.push({key:candidateKey+':'+snapshot.sha+':'+now,at:new Date(now).toISOString(),title:snapshot.source+' · exact revision '+snapshot.sha,state:'observed'});
 }
 const changeRows=[];
 for(const r of snapshot.rows){
  const key=snapshot.source+':row:'+r.id;
  const sig=JSON.stringify([snapshot.sha,r.state,r.reportedState,r.evidence,r.proof]);
  if(signatures[key]!==sig){signatures[key]=sig;changeRows.push({key:key+':'+now,at:new Date(now).toISOString(),title:r.title+' · '+snapshot.sha.slice(0,12),state:r.state});}
 }
 // Keep only current-source row signatures plus the other source signatures.
 for(const k of Object.keys(signatures))if(k.startsWith(snapshot.source+':row:')&&!snapshot.rows.some(r=>k===snapshot.source+':row:'+r.id))delete signatures[k];
 events.push(...changeRows);
 return {events:events.slice(-max),signatures};
}
