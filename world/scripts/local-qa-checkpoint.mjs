/** Owner-approved, fixed local Auto Next jobs. Inert until an owner caller invokes it. */
import { createHash, randomUUID } from 'node:crypto';
import { lstat, open, readFile, rename, unlink } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { parseArgs, runBatch, TASKS, verifyBuild } from './local-qa-auto-next.mjs';

const FORMAT='tgg-local-qa-checkpoint-v1';
const POLICY='fixed-local-world-qa-v1';
const NAMES=Object.freeze(TASKS.map(task=>task.id));
const FILES=Object.freeze(['local-qa-auto-next.mjs','local-qa-browser-guard.mjs',...new Set(TASKS.map(task=>task.script))]);
const recipeFiles=await Promise.all(FILES.map(async name=>{
 const source=await readFile(new URL(name,import.meta.url));
 return [name,createHash('sha256').update(source).digest('hex')];
}));
export const QUEUE_RECIPE=createHash('sha256').update(JSON.stringify([POLICY,TASKS,recipeFiles])).digest('hex');
const HASH=/^[a-f0-9]{64}$/;
const STATES=new Set(['pending','running','pass','fail','incomplete']);
const fixedKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const failure=(code,message)=>Object.assign(new Error(message),{code});

function checkedPins(pins){
 if(!fixedKeys(pins,['requestId','buildId','entrySha256','recipe','url'])||
   typeof pins.requestId!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(pins.requestId)||
   !HASH.test(pins.entrySha256||'')||pins.recipe!==QUEUE_RECIPE)throw failure('unapproved-pins','Exact owner request, build and recipe pins are required.');
 const checked=parseArgs(['--url',pins.url,'--expect-sha',pins.buildId]);
 return {requestId:pins.requestId,buildId:checked.sha,entrySha256:pins.entrySha256,recipe:pins.recipe,url:checked.url};
}

function counts(state){
 const rows=state.rows;
 const pending=rows.filter(r=>r.state==='pending').length;
 if(rows.some(r=>r.state==='running'||r.state==='incomplete'))return 'incomplete';
 if(pending)return 'pending';
 return rows.some(r=>r.state==='fail')?'fail':'pass';
}
const journalName=root=>join(root,'checkpoint.json');
const lockName=root=>join(root,'checkpoint.lock');

async function read(root,pins){
 const file=journalName(root);
 let stat;
 try{stat=await lstat(file);}catch(error){if(error.code==='ENOENT')return null;throw error;}
 if(!stat.isFile()||stat.size>32_768)throw failure('invalid-checkpoint','Checkpoint is not a bounded regular file.');
 let data;
 try{data=JSON.parse(await readFile(file,'utf8'));}catch{throw failure('invalid-checkpoint','Checkpoint cannot be read.');}
 if(!fixedKeys(data,['schema','request','rows'])||data.schema!==FORMAT||
   !Array.isArray(data.rows)||data.rows.length!==NAMES.length||
   !fixedKeys(data.request,Object.keys(pins)))throw failure('invalid-checkpoint','Checkpoint structure is invalid.');
 if(Object.keys(pins).some(key=>data.request[key]!==pins[key]))throw failure('stale-checkpoint','Request, build, entry, approved recipe or loopback address changed.');
 let unfinished=false;
 for(let i=0;i<data.rows.length;i++){
  const row=data.rows[i];
  if(!fixedKeys(row,['id','state','exitCode','reason'])||row.id!==NAMES[i]||!STATES.has(row.state)||
     (unfinished&&row.state!=='pending')||
     (row.reason!==null&&(typeof row.reason!=='string'||!/^[a-z0-9-]{1,64}$/.test(row.reason)))||
     ((row.state==='pass')?row.exitCode!==0:(row.state==='fail')?
      (!Number.isSafeInteger(row.exitCode)||row.exitCode<1||row.exitCode>255):row.exitCode!==null)||
     ((row.state==='incomplete')!==(row.reason!==null)))
   throw failure('invalid-checkpoint','Checkpoint task sequence or outcome is invalid.');
  if(!['pass','fail'].includes(row.state))unfinished=true;
 }
 return data;
}

async function write(root,data){
 const next=join(root,'checkpoint-'+randomUUID()+'.tmp');
 const fd=await open(next,'wx',0o600);
 let renamed=false;
 try{
  try{await fd.writeFile(JSON.stringify(data,null,2)+'\n','utf8');await fd.sync();}
  finally{await fd.close();}
  await rename(next,journalName(root));renamed=true;
  // Linux cloud proof includes a directory fsync. Physical Windows behavior
  // is not claimed; unsupported directory-flush errors fail closed.
  const directory=await open(root,'r');
  try{await directory.sync();}finally{await directory.close();}
 }finally{if(!renamed)await unlink(next).catch(()=>{});}
}

async function withLock(root,operation){
 if(typeof root!=='string'||!isAbsolute(root)||!(await lstat(root)).isDirectory())
  throw failure('invalid-root','Supply a trusted, dedicated local checkpoint directory.');
 let fd;
 try{fd=await open(lockName(root),'wx',0o600);}
 catch(error){if(error.code==='EEXIST')throw failure('checkpoint-locked','Another runner or a stale lock exists. Nothing ran.');throw error;}
 try{
  await fd.writeFile(JSON.stringify({pid:process.pid,marker:'tgg-fixed-checkpoint'})+'\n','utf8');await fd.sync();
  return await operation();
 }finally{await fd.close();await unlink(lockName(root));}
}
function readable(state){
 return {buildId:state.request.buildId,recipe:state.request.recipe,outcome:counts(state),rows:structuredClone(state.rows)};
}

/** Only creates the request. Existing request IDs are never overwritten. */
export async function prepareLocalQaRequest(root,rawPins,{ownerApproved=false}={}){
 if(ownerApproved!==true)throw failure('owner-approval-required','Owner approval is required for this fixed local queue.');
 const pins=checkedPins(rawPins);
 return withLock(root,async()=>{
  if(await read(root,pins))throw failure('request-exists','An approved request already exists. Do not reset it.');
  const state={schema:FORMAT,request:pins,rows:NAMES.map(id=>({id,state:'pending',exitCode:null,reason:null}))};
  await write(root,state);return readable(state);
 });
}

/**
 * Runs exactly one remaining bounded QA task; default executor is the same
 * fixed runner, not a command read from this file or any untrusted request.
 * A trusted caller owns explicit stop; the optional hooks are test seams,
 * not tools exposed by a CLI, network listener, or background service.
 */
export async function runNextLocalQa(root,rawPins,{signal=new AbortController().signal,verify=verifyBuild,execute,evidence=root}={}){
 const pins=checkedPins(rawPins);
 return withLock(root,async()=>{
  const state=await read(root,pins);
  if(!state)throw failure('no-request','No approved request exists.');
  if(counts(state)==='incomplete')throw failure('uncertain-prior-attempt','An earlier attempt has unknown or interrupted outcome. No automatic replay.');
  const row=state.rows.find(task=>task.state==='pending');
  if(!row)return readable(state);
  const verifyPinned=async(options,sig)=>{
   sig.throwIfAborted();
   const observed=await verify(options,sig);
   sig.throwIfAborted();
   if(observed!==pins.entrySha256)throw failure('stale-entry','The current loopback entry no longer matches the approved build.');
   return observed;
  };
  if(signal.aborted)return {...readable(state),stopped:true};
  const options={url:pins.url,sha:pins.buildId,evidence};
  if(row.id!==NAMES[0]){options.startAt=row.id;options.expectedEntryHash=pins.entrySha256;}
  await verifyPinned(options,signal);
  const index=state.rows.indexOf(row);
  row.state='running';
  await write(root,state);
  const receipt=await runBatch(options,{signal,verify:verifyPinned,...(execute?{execute}:{}),maxTasks:1});
  const result=receipt.tasks[index];
  if(receipt.buildId===pins.buildId&&receipt.entrySha256===pins.entrySha256&&result?.id===row.id&&
    ['pass','fail'].includes(result.outcome)&&Number.isSafeInteger(result.exitCode)&&result.exitCode>=0&&result.exitCode<=255){
   row.state=result.outcome;row.exitCode=result.exitCode;
  }else{
   row.state='incomplete';row.reason=/^[a-z0-9-]{1,64}$/.test(receipt.reasonCode||'')?receipt.reasonCode:'unverified-attempt';
  }
  await write(root,state);
  return readable(state);
 });
}

/** Continue the approved fixed queue after an owner starts a local process. */
export async function runApprovedLocalQueue(root,pins,options={}){
 for(let n=0;n<NAMES.length;n++){
  const result=await runNextLocalQa(root,pins,options);
  if(result.outcome!=='pending'||result.stopped)return result;
 }
 throw failure('queue-not-terminal','The fixed loop ended without a terminal receipt. Nothing was inferred.');
}
