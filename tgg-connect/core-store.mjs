import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {CODE_MUTATION_OPERATIONS,requireTaskWorkflowPolicy,approvedDraftChange} from './workflow-policy.mjs';

const ID=/^[a-z][a-z0-9._-]{1,79}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Source-control mutations require a trusted target adapter and isolated branch.
// No protected release branch may be submitted as a target.
const READ_ONLY_GIT_OPERATIONS=new Set(['git.clone','git.fetch','git.bundle.export','git.bundle.verify','git.repository.read','git.checks']);
const MUTATING_CODE_OPERATIONS=new Set(CODE_MUTATION_OPERATIONS);
export function isCodeMutation(operation){
  if(MUTATING_CODE_OPERATIONS.has(operation))return true;
  if(READ_ONLY_GIT_OPERATIONS.has(operation))return false;
  if(operation.startsWith('git.')||operation.startsWith('repository.')||operation.startsWith('repo.'))
    throw new Error('unclassified_repository_operation');
  return false;
}
const BRANCH_PREFIXES=Object.freeze({freebuff:'freebuff/',kilo:'kilo/',star:'star/'});
export function enforceBranchOwnership(input){
  if(!isCodeMutation(input.operation))return;
  const prefix=BRANCH_PREFIXES[input.target_adapter];
  const targetBranch=input.inputs?.target_branch;
  const declaredBranch=input.inputs?.branch;
  // Multiple branch selectors must never disagree: downstream adapters may
  // interpret "branch" even when the relay verified "target_branch".
  if(targetBranch!==undefined&&declaredBranch!==undefined&&targetBranch!==declaredBranch)
    throw new Error('branch_ownership_violation');
  const branch=targetBranch??declaredBranch;
  if(!prefix||typeof branch!=='string'||!/^[-a-z0-9_./]+$/i.test(branch)
    ||branch.includes('..')||branch.startsWith('/')||branch.endsWith('/')
    ||!branch.startsWith(prefix)||!branch.slice(prefix.length)
    ||['main','master','dot/world-private-device-candidate','dot/world-tv-static-creator-comparison'].includes(branch)){
    throw new Error('branch_ownership_violation');
  }
}
const TASK_STATES=new Set(['queued','running','succeeded','failed','blocked','cancelled']);
const TRANSITIONS={
  queued:new Set(['running','blocked','cancelled']),
  running:new Set(['succeeded','failed','blocked','cancelled']),
  blocked:new Set(['queued','cancelled']),
  failed:new Set(['queued','cancelled']),
  succeeded:new Set(),
  cancelled:new Set()
};
let ROOT,ADAPTERS,TASKS,INDEX,AUDIT;
let OPERATION_WORKFLOW_POLICY=Object.freeze(Object.create(null));
let createQueue=Promise.resolve();
const taskLocks=new Map();
const builtins=[
  {schema:'tgg.connect.adapter.v1',adapter_id:'tgg-relay',display_name:'TGG Artifact Relay',version:'1.0.0',runtime:'node',capabilities:['artifact.upload','artifact.download','artifact.verify'],auth_modes:['tgg-connect-token'],scopes:['artifact:*'],limits:{max_artifact_bytes:4294967296},status:'active',built_in:true},
  {schema:'tgg.connect.adapter.v1',adapter_id:'tgg-source',display_name:'TGG Source',version:'1.0.0',runtime:'http',capabilities:['git.clone','git.fetch','git.push','git.bundle'],auth_modes:['tgg-source-token'],scopes:['repository:*'],limits:{},status:'external',built_in:true},
  {schema:'tgg.connect.adapter.v1',adapter_id:'tgg-projects',display_name:'TGG Projects',version:'1.0.0',runtime:'http',capabilities:['project.registry','project.snapshot','project.asset'],auth_modes:['tgg-projects-auth'],scopes:['project:*'],limits:{},status:'external',built_in:true},
  {schema:'tgg.connect.adapter.v1',adapter_id:'freebuff',display_name:'FreeBuff Workspace',version:'1.0.0',runtime:'node-cli',capabilities:['artifact.upload','artifact.download','git.bundle.export','git.bundle.verify','git.bundle.import'],auth_modes:['scoped-adapter-token'],scopes:['project:*'],limits:{max_artifact_bytes:4294967296},status:'external',built_in:true},
  {schema:'tgg.connect.adapter.v1',adapter_id:'kilo',display_name:'Kilo Workspace',version:'1.0.0',runtime:'node-cli',capabilities:['artifact.upload','artifact.download','git.bundle.export','git.bundle.import'],auth_modes:['scoped-adapter-token'],scopes:['project:*'],limits:{max_artifact_bytes:4294967296},status:'external',built_in:true},
  {schema:'tgg.connect.adapter.v1',adapter_id:'github',display_name:'GitHub',version:'1.0.0',runtime:'api',capabilities:['git.repository.read','git.pull-request','git.checks'],auth_modes:['github-app-or-token'],scopes:['repository:*'],limits:{},status:'external',built_in:true},
  {schema:'tgg.connect.adapter.v1',adapter_id:'google-ai-studio',display_name:'Google AI Studio',version:'1.0.0',runtime:'api',capabilities:['ai.generate','ai.analyze'],auth_modes:['google-oauth-or-api'],scopes:['ai:project'],limits:{},status:'external',built_in:true}
];
const read=async(file,fallback)=>{try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
const write=async(file,data)=>{const tmp=file+'.tmp';await fs.writeFile(tmp,JSON.stringify(data,null,2),{mode:0o600});await fs.rename(tmp,file);};
async function withTaskLock(id,fn){
  const previous=taskLocks.get(id)||Promise.resolve();let release;
  const current=new Promise(resolve=>{release=resolve;});taskLocks.set(id,current);await previous;
  try{return await fn();}finally{release();if(taskLocks.get(id)===current)taskLocks.delete(id);}
}
async function audit(event){await fs.appendFile(AUDIT,JSON.stringify({event_id:crypto.randomUUID(),at:new Date().toISOString(),...event})+'\n',{mode:0o600});}
export async function initCoreStore(dataRoot,policy=Object.freeze(Object.create(null))){
  OPERATION_WORKFLOW_POLICY=policy;
  ROOT=path.join(dataRoot,'core');ADAPTERS=path.join(ROOT,'adapters.json');TASKS=path.join(ROOT,'tasks');INDEX=path.join(ROOT,'idempotency.json');AUDIT=path.join(ROOT,'audit.jsonl');
  await fs.mkdir(TASKS,{recursive:true,mode:0o700});
  await fs.mkdir(ROOT,{recursive:true,mode:0o700});
}
export async function listAdapters(){
  const saved=await read(ADAPTERS,[]);
  const map=new Map(builtins.map(item=>[item.adapter_id,item]));
  for(const item of saved)map.set(item.adapter_id,{...item,status:'registered',built_in:false});
  return [...map.values()].sort((a,b)=>a.adapter_id.localeCompare(b.adapter_id));
}
export async function registerAdapter(input){
  if(!input||input.schema!=='tgg.connect.adapter.v1'||!ID.test(String(input.adapter_id||'')))throw new Error('invalid_adapter_manifest');
  if(builtins.some(item=>item.adapter_id===input.adapter_id))throw new Error('built_in_adapter_cannot_be_overridden');
  for(const key of ['display_name','version','runtime'])if(typeof input[key]!=='string'||!input[key].trim())throw new Error('adapter_'+key+'_required');
  if(!Array.isArray(input.capabilities)||!input.capabilities.length||input.capabilities.some(x=>typeof x!=='string'||!x.trim()))throw new Error('adapter_capabilities_required');
  if(!Array.isArray(input.auth_modes)||!Array.isArray(input.scopes)||!input.limits||typeof input.limits!=='object')throw new Error('invalid_adapter_contract');
  if(JSON.stringify(input).match(/(token|password|secret|private[_-]?key)\s*["']?\s*:/i))throw new Error('adapter_manifest_must_not_contain_secret_values');
  const saved=await read(ADAPTERS,[]);
  const existing=saved.findIndex(item=>item.adapter_id===input.adapter_id);
  const manifest={...input,registered_at:existing>=0?saved[existing].registered_at:new Date().toISOString(),updated_at:new Date().toISOString()};
  if(existing>=0)saved[existing]=manifest;else saved.push(manifest);
  await write(ADAPTERS,saved);
  await audit({type:'adapter.registered',adapter_id:manifest.adapter_id,version:manifest.version});
  return manifest;
}
export async function createTask(input){
  const previous=createQueue;let release;
  createQueue=new Promise(resolve=>{release=resolve;});
  await previous;
  try{return await createTaskUnlocked(input);}
  finally{release();}
}
async function createTaskUnlocked(input){
  if(!input||input.schema!=='tgg.connect.task.v1'||!UUID.test(String(input.task_id||'')))throw new Error('invalid_task_envelope');
  for(const key of ['created_at','requested_by','project_id','operation','target_adapter','idempotency_key'])if(typeof input[key]!=='string'||!input[key].trim())throw new Error('task_'+key+'_required');
  if(!ID.test(input.project_id)||!ID.test(input.target_adapter)||!/^[a-z][a-z0-9._-]{1,99}$/.test(input.operation))throw new Error('invalid_task_scope_or_operation');
  if(input.idempotency_key.length>200||input.requested_by.length>160||!Number.isFinite(Date.parse(input.created_at)))throw new Error('invalid_task_metadata');
  if(!input.inputs||typeof input.inputs!=='object'||Array.isArray(input.inputs))throw new Error('task_inputs_must_be_object');
  enforceBranchOwnership(input);
  if(Object.hasOwn(input,'workflow_policy'))throw new Error('workflow_policy_violation');
  if(isCodeMutation(input.operation)){
    // A caller can supply a GitHub run ID, but cannot select the workflow policy.
    if(['expected_workflow_id','expected_workflow_file','expected_event','workflow_id','workflow_path','event']
      .some(key=>Object.hasOwn(input.inputs,key)))throw new Error('workflow_policy_violation');
    const policy=OPERATION_WORKFLOW_POLICY[input.operation];
    if(!policy)throw new Error('workflow_policy_violation');
    if(policy.sandbox_repository&&['repository','repository_id','repo','repo_full_name','owner','target_repository',
      'sandbox_target','sandbox_repository','sandbox_repository_id','visibility','api_url']
      .some(key=>Object.hasOwn(input.inputs,key)||Object.hasOwn(input,key)))throw new Error('workflow_policy_violation');
  }
  if(input.operation==='git.pull-request.create'&&input.approval?.required===true)approvedDraftChange(input.inputs);
  if(!input.approval||typeof input.approval.required!=='boolean'||typeof input.approval.policy!=='string'||!input.approval.policy.trim())throw new Error('task_approval_policy_required');
  const sensitive=/(push|merge|deploy|publish|delete|permission|credential|release|restore|import|export)/i.test(input.operation);
  if((sensitive||isCodeMutation(input.operation))&&!input.approval.required)
    throw new Error('approval_required_by_policy');
  const credentialRefs=Array.isArray(input.credential_refs)?input.credential_refs:[];
  if(credentialRefs.some(ref=>typeof ref!=='string'||! /^(secret|oauth):\/\/[A-Za-z0-9._/-]{1,220}$/.test(ref)))throw new Error('invalid_credential_reference');
  const inspect=(value)=>{if(Array.isArray(value)){for(const item of value)inspect(item);return;}if(value&&typeof value==='object'){for(const [key,item] of Object.entries(value)){if(/^(authorization|access[_-]?token|refresh[_-]?token|api[_-]?key|password|private[_-]?key)$/i.test(key))throw new Error('secret_values_must_use_credential_refs');inspect(item);}}};
  inspect(input.inputs);
  if(!UUID.test(input.task_id)||!ID.test(input.target_adapter))throw new Error('invalid_task_identifier');
  const adapters=await listAdapters();
  const targetAdapter=adapters.find(item=>item.adapter_id===input.target_adapter);
  if(!targetAdapter)throw new Error('target_adapter_not_registered');
  if(!targetAdapter.capabilities.includes(input.operation))throw new Error('adapter_capability_not_supported');
  const index=await read(INDEX,{});
  const indexKey=input.project_id+':'+input.idempotency_key;
  if(index[indexKey]){
    const existing=await getTask(index[indexKey]);
    if(existing.project_id!==input.project_id||existing.target_adapter!==input.target_adapter||
      existing.operation!==input.operation)throw new Error('task_idempotency_conflict');
    return existing;
  }
  const task={
    ...input,
    workflow_policy:isCodeMutation(input.operation)?{...OPERATION_WORKFLOW_POLICY[input.operation]}:null,
    credential_refs:credentialRefs,
    status:input.approval.required?'blocked':'queued',
    approval:{...input.approval,approved:false,approved_by:null,approved_at:null},
    created_at:input.created_at||new Date().toISOString(),
    updated_at:new Date().toISOString(),
    outputs:{},
    evidence:[],
    attempts:0,
    claimed_by:null,
    claim_id:null,
    claimed_at:null,
    lease_expires_at:null,
    error:null
  };
  const file=path.join(TASKS,task.task_id+'.json');
  try{await fs.writeFile(file,JSON.stringify(task,null,2),{flag:'wx',mode:0o600});}
  catch(e){if(e.code!=='EEXIST')throw e;throw new Error('task_id_already_exists');}
  index[indexKey]=task.task_id;await write(INDEX,index);
  await audit({type:'task.created',task_id:task.task_id,project_id:task.project_id,adapter_id:task.target_adapter,status:task.status});
  return task;
}
export async function getTask(id){
  if(!UUID.test(String(id||'')))throw new Error('invalid_task_id');
  try{return JSON.parse(await fs.readFile(path.join(TASKS,id+'.json'),'utf8'));}
  catch(e){if(e.code==='ENOENT')throw new Error('task_not_found');throw e;}
}
export async function listTasks(limit=50,status=null,matches=()=>true){
  const requested=limit===null||limit===undefined?50:Number(limit);
  const count=Math.max(1,Math.min(100,Number.isFinite(requested)?requested:50));
  const names=(await fs.readdir(TASKS)).filter(name=>name.endsWith('.json'));
  const items=[];
  for(const name of names){
    const id=name.slice(0,-5);
    const task=await withTaskLock(id,async()=>{
      const file=path.join(TASKS,name),current=JSON.parse(await fs.readFile(file,'utf8'));
      if(!matches(current))return null;
      if(current.status==='running'&&current.lease_expires_at&&Date.parse(current.lease_expires_at)<=Date.now()){
        current.status='queued';current.claimed_by=null;current.claim_id=null;current.claimed_at=null;current.lease_expires_at=null;current.updated_at=new Date().toISOString();
        await write(file,current);await audit({type:'task.lease_expired',task_id:current.task_id});
      }
      return current;
    });
    if(task&&(!status||task.status===status))items.push(task);
  }
  return items.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).slice(0,count);
}
export async function claimTask(id,adapterId,leaseMs=10*60*1000){
  return withTaskLock(id,async()=>{
    const task=await getTask(id);
    if(task.target_adapter!==adapterId)throw new Error('adapter_task_scope_forbidden');
    if(task.status==='running'&&task.lease_expires_at&&Date.parse(task.lease_expires_at)<=Date.now()){
      task.status='queued';task.claimed_by=null;task.claim_id=null;task.claimed_at=null;task.lease_expires_at=null;
    }
    if(task.status!=='queued')throw new Error('task_not_claimable');
    if(isCodeMutation(task.operation))requireTaskWorkflowPolicy(task,OPERATION_WORKFLOW_POLICY);
    if(task.approval.required&&!task.approval.approved)throw new Error('task_approval_required');
    const now=Date.now();
    task.status='running';task.claimed_by=adapterId;task.claim_id=crypto.randomUUID();task.claimed_at=new Date(now).toISOString();
    task.lease_expires_at=new Date(now+leaseMs).toISOString();task.attempts=(task.attempts||0)+1;task.updated_at=new Date(now).toISOString();
    await write(path.join(TASKS,id+'.json'),task);
    await audit({type:'task.claimed',task_id:id,adapter_id:adapterId,attempt:task.attempts});
    return task;
  });
}
export async function heartbeatTask(id,adapterId,claimId,leaseMs=10*60*1000){
  return withTaskLock(id,async()=>{
    const task=await getTask(id);
    if(task.status!=='running'||task.claimed_by!==adapterId||task.claim_id!==claimId)throw new Error('task_claim_mismatch');
    if(Date.parse(task.lease_expires_at)<=Date.now())throw new Error('task_lease_expired');
    task.lease_expires_at=new Date(Date.now()+leaseMs).toISOString();
    task.updated_at=new Date().toISOString();
    await write(path.join(TASKS,id+'.json'),task);
    return task;
  });
}
export async function approveTask(id,actor){
  return withTaskLock(id,async()=>{
  const task=await getTask(id);
  if(task.status!=='blocked'||task.approval.approved)throw new Error('task_not_awaiting_approval');
  if(isCodeMutation(task.operation))requireTaskWorkflowPolicy(task,OPERATION_WORKFLOW_POLICY);
  task.approval={...task.approval,approved:true,approved_by:String(actor||'authorized-user').slice(0,160),approved_at:new Date().toISOString()};
  task.status='queued';task.updated_at=new Date().toISOString();
  await write(path.join(TASKS,id+'.json'),task);
  await audit({type:'task.approved',task_id:id,actor:task.approval.approved_by});
  return task;
  });
}
export async function transitionTask(id,input){
  return withTaskLock(id,async()=>{
  const task=await getTask(id);
  const next=String(input.status||'');
  if(!TASK_STATES.has(next)||!TRANSITIONS[task.status]?.has(next))throw new Error('invalid_task_state_transition');
  if(task.approval.required&&!task.approval.approved&&next==='running')throw new Error('task_approval_required');
  if(next==='running'&&!task.claimed_by)throw new Error('task_claim_required');
  if(task.status==='running'&&input.claim_id!==task.claim_id)throw new Error('task_claim_mismatch');
  if(task.status==='running'&&Date.parse(task.lease_expires_at)<=Date.now())throw new Error('task_lease_expired');
  if(next==='succeeded'&&(!Array.isArray(input.evidence)||input.evidence.length===0))throw new Error('success_evidence_required');
  if(next==='succeeded'&&isCodeMutation(task.operation))requireTaskWorkflowPolicy(task,OPERATION_WORKFLOW_POLICY);
  if(next==='succeeded'&&isCodeMutation(task.operation)&&!input.evidence.some(item=>
    item?.source==='server-github-actions-api'&&item?.verification_id===task.task_id&&item?.conclusion==='success'
    &&item?.operation===task.operation&&item?.outcome==='draft_pull_request'
    &&Number.isSafeInteger(item?.artifact_id)&&typeof item?.changed_file_sha256==='string'))throw new Error('unverified_github_workflow_evidence');
  // Do not let workers insert synthetic server verification values anywhere in results.
  const reserved=/^(verified_|server_|github_run_)/i;
  const rejectReserved=(value)=>{
    if(Array.isArray(value)){value.forEach(rejectReserved);return;}
    if(value&&typeof value==='object')for(const [key,entry] of Object.entries(value)){
      if(reserved.test(key))throw new Error('reserved_verification_field');
      rejectReserved(entry);
    }
  };
  if(input.outputs!==undefined)rejectReserved(input.outputs);
  if(Array.isArray(input.evidence)){
    for(const item of input.evidence){
      // Server attestations are injected by server.mjs only after authoritative lookup.
      if(item?.source!=='server-github-actions-api')rejectReserved(item);
    }
  }else if(input.evidence!==undefined)rejectReserved(input.evidence);
  task.status=next;task.updated_at=new Date().toISOString();
  if(next!=='running'){task.claimed_by=null;task.claim_id=null;task.claimed_at=null;task.lease_expires_at=null;}
  if(input.outputs&&typeof input.outputs==='object')task.outputs=input.outputs;
  if(Array.isArray(input.evidence))task.evidence=input.evidence;
  task.error=input.error??(next==='failed'?task.error:null);
  await write(path.join(TASKS,id+'.json'),task);
  await audit({type:'task.status_changed',task_id:id,status:next});
  return task;
  });
}
