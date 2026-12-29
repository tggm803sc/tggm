import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {getTransfer,downloadTransfer} from './client.mjs';

const BASE_URL=String(process.env.TGG_CONNECT_URL||'').trim();
const TOKEN=String(process.env.TGG_CONNECT_TOKEN||'').trim();
const ADAPTER=String(process.env.TGG_CONNECT_WORKER_ADAPTER||'').trim();
const POLL_MS=Math.max(500,Math.min(30000,Number(process.env.TGG_CONNECT_POLL_MS)||2500));
const GIT_BRIDGE=path.join(path.dirname(fileURLToPath(import.meta.url)),'git-bridge.mjs');
const ROUTINE=process.argv.includes('--routine-only');
const ONCE=process.argv.includes('--once')||process.env.TGG_CONNECT_WORKER_ONCE==='1';
const MAX_PER_CYCLE=Math.max(1,Math.min(20,Number(process.env.TGG_CONNECT_WORKER_MAX_PER_CYCLE)||4));
const SUPPORTED_OPERATIONS=new Set(['artifact.verify','git.bundle.verify','git.bundle.import']);
const ALLOWED_OPERATIONS=new Set(String(process.env.TGG_CONNECT_WORKER_OPERATIONS||'artifact.verify').split(',').map(value=>value.trim()).filter(value=>SUPPORTED_OPERATIONS.has(value)));
const COMMAND_TIMEOUT_MS=Math.max(1000,Math.min(300000,Number(process.env.TGG_CONNECT_WORKER_COMMAND_TIMEOUT_MS)||60000));
const MAX_OUTPUT_BYTES=1024*1024;
let stopped=false;

if(!BASE_URL||!TOKEN||!ADAPTER)throw new Error('TGG_CONNECT_URL_TOKEN_AND_WORKER_ADAPTER_required');
if(ROUTINE){const u=new URL(BASE_URL);if(u.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw Error('routine_worker_loopback_only');}

async function api(route,options={}){
  const response=await fetch(new URL(route,BASE_URL),{
    ...options,...(ROUTINE?{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(70_000)}:{}),headers:{authorization:'Bearer '+TOKEN,...(options.headers||{})}
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'connect_http_'+response.status);
  return data;
}
function run(command,args,cwd){
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{cwd,stdio:['ignore','pipe','pipe'],shell:false,windowsHide:true});
    let stdout='',stderr='',outputBytes=0,settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);};
    const collect=(target,chunk)=>{
      outputBytes+=chunk.length;
      if(outputBytes>MAX_OUTPUT_BYTES){child.kill('SIGKILL');finish(new Error('worker_command_output_limit_exceeded'));return;}
      if(target==='stdout')stdout+=chunk;else stderr+=chunk;
    };
    child.stdout.on('data',chunk=>collect('stdout',chunk));
    child.stderr.on('data',chunk=>collect('stderr',chunk));
    child.on('error',error=>finish(error));
    child.on('close',code=>code===0?finish(null,stdout.trim()):finish(new Error((stderr||stdout||command+' failed').trim())));
    const timer=setTimeout(()=>{child.kill('SIGKILL');finish(new Error('worker_command_timeout'));},COMMAND_TIMEOUT_MS);
    timer.unref?.();
  });
}
async function getBundle(task,tempDir){
  const transferId=String(task.inputs.transfer_id||'');
  if(!transferId)throw new Error('task_transfer_id_required');
  const transfer=await getTransfer({baseUrl:BASE_URL,token:TOKEN,id:transferId});
  if(transfer.project_id!==task.project_id)throw new Error('task_artifact_project_mismatch');
  if(transfer.status!=='complete')throw new Error('task_artifact_not_complete');
  const local=path.join(tempDir,path.basename(transfer.filename||'artifact.bundle'));
  const result=await downloadTransfer({baseUrl:BASE_URL,token:TOKEN,id:transferId,destinationPath:local,expectedSha256:transfer.sha256});
  return {transfer,path:local,download:result};
}
async function allowedRepository(inputPath){
  const configured=String(process.env.TGG_CONNECT_ALLOWED_REPOS||'').split(',').map(value=>value.trim()).filter(Boolean);
  if(!configured.length)throw new Error('TGG_CONNECT_ALLOWED_REPOS_not_configured');
  const repo=await fs.realpath(inputPath);
  const roots=await Promise.all(configured.map(value=>fs.realpath(value)));
  if(!roots.some(root=>repo===root||repo.startsWith(root+path.sep)))throw new Error('repository_outside_worker_allowlist');
  const stat=await fs.stat(repo);
  if(!stat.isDirectory())throw new Error('repository_path_not_directory');
  await run('git',['rev-parse','--git-dir'],repo);
  return repo;
}
async function execute(task){
  if(!ALLOWED_OPERATIONS.has(task.operation))throw new Error('worker_operation_not_allowlisted: '+task.operation);
  const tempDir=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-connect-worker-'));
  try{
    const {transfer,path:bundlePath,download}=await getBundle(task,tempDir);
    if(task.operation==='artifact.verify'){
      return {
        outputs:{verified:true,transfer_id:transfer.id,filename:transfer.filename,bytes:download.bytes,sha256:download.sha256},
        evidence:[{type:'artifact.sha256',transfer_id:transfer.id,sha256:download.sha256,bytes:download.bytes}]
      };
    }
    if(task.operation==='git.bundle.verify'){
      const stdout=await run(process.execPath,[GIT_BRIDGE,'verify',bundlePath,transfer.sha256],process.cwd());
      const report=JSON.parse(stdout);
      return {
        outputs:{verified:true,transfer_id:transfer.id,sha256:report.sha256,refs:report.refs},
        evidence:[{type:'git.bundle.verified',transfer_id:transfer.id,sha256:report.sha256,refs:report.refs}]
      };
    }
    if(task.operation==='git.bundle.import'){
      const repo=await allowedRepository(String(task.inputs.repo_path||''));
      const sourceBranch=String(task.inputs.source_branch||'');
      const targetBranch=String(task.inputs.target_branch||'');
      const stdout=await run(process.execPath,[GIT_BRIDGE,'import',bundlePath,repo,sourceBranch,targetBranch,transfer.sha256],process.cwd());
      const report=JSON.parse(stdout);
      return {
        outputs:{imported:true,repository:repo,source_branch:sourceBranch,target_branch:targetBranch,commit:report.commit,sha256:report.sha256,pushed:false},
        evidence:[{type:'git.branch.imported',commit:report.commit,sha256:report.sha256,fast_forward_only:true}]
      };
    }
    throw new Error('unsupported_worker_operation: '+task.operation);
  }finally{
    await fs.rm(tempDir,{recursive:true,force:true});
  }
}
async function pollRoutine(){
  // The operator explicitly nominated these exact artifacts and action budget.
  // No per-item approval or AI-generated path is needed inside that grant.
  const grants=await api('/v1/routine/grants');
  for(const g of grants.grants||[]){
    if(stopped||!g.active)continue;
    if(g.adapter_id!==ADAPTER||g.operation!=='artifact.verify'||!/^[0-9a-f-]{36}$/.test(g.id)||!Array.isArray(g.artifact_ids)||g.artifact_ids.length>5||!Array.isArray(g.queued_artifact_ids)||!Number.isInteger(g.max_actions)||g.max_actions<1||g.max_actions>5||!Number.isInteger(g.used)||g.used<0||g.used>g.max_actions)throw Error('routine_worker_scope_mismatch');
    let remaining=g.max_actions-g.used;
    for(const artifact of g.artifact_ids){
      if(stopped||remaining<=0)break;
      if(!/^[0-9a-f-]{36}$/.test(artifact))throw Error('routine_worker_wrong_artifact');
      if(g.queued_artifact_ids.includes(artifact))continue;
      const {task}=await api('/v1/routine/grants/'+g.id+'/queue',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({artifact_id:artifact})});
      if(task.grant_id!==g.id||task.project_id!==g.project_id||task.adapter_id!==g.adapter_id||task.operation!=='artifact.verify'||task.artifact_id!==artifact)throw Error('routine_worker_queue_mismatch');
      remaining--;
    }
  }
  const result=await api('/v1/routine/tasks');let processed=0;
  const post=(task,stage,body)=>api('/v1/routine/tasks/'+task.id+'/'+stage,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const same=(a,b)=>a.id===b.id&&a.grant_id===b.grant_id&&a.project_id===b.project_id&&a.adapter_id===b.adapter_id&&a.operation==='artifact.verify'&&b.operation==='artifact.verify'&&a.artifact_id===b.artifact_id&&a.sha256===b.sha256&&a.bytes===b.bytes;
  for(const task of result.tasks||[]){
    if(stopped||processed>=MAX_PER_CYCLE)break;
    if(task.adapter_id!==ADAPTER||task.operation!=='artifact.verify'||!/^[0-9a-f-]{36}$/.test(task.id)||!/^[0-9a-f-]{36}$/.test(task.artifact_id)||!/^[a-f0-9]{64}$/.test(task.sha256)||!Number.isSafeInteger(task.bytes)||task.bytes<=0||task.bytes>64*1024*1024)throw Error('routine_worker_unexpected_task');
    const {task:claimed}=await post(task,'claim',{});processed++;
    if(!same(task,claimed)||typeof claimed.claim_id!=='string'||stopped)throw Error('routine_worker_claim_mismatch');
    const {task:checked}=await post(task,'preflight',{claim_id:claimed.claim_id});
    if(!same(claimed,checked)||checked.claim_id!==claimed.claim_id||stopped)throw Error('routine_worker_preflight_mismatch');
    const {task:done,receipt}=await post(task,'run',{claim_id:claimed.claim_id});
    if(!same(task,done)||done.state!=='succeeded'||receipt?.verified!==true||receipt.grant_id!==task.grant_id||receipt.project_id!==task.project_id||receipt.transfer_id!==task.artifact_id||receipt.sha256!==task.sha256||receipt.bytes!==task.bytes)throw Error('routine_worker_receipt_mismatch');
    process.stdout.write('TGG CONNECT routine artifact verified: '+task.id+'\n');
  }
}
async function poll(){
  const result=await api('/v1/tasks?status=queued&limit=100');
  let processed=0;
  for(const task of result.tasks||[]){
    if(stopped||processed>=MAX_PER_CYCLE)break;
    if(!ALLOWED_OPERATIONS.has(task.operation))continue;
    let claimed;
    try{
      const response=await api('/v1/tasks/'+task.task_id+'/claim',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({adapter_id:ADAPTER})
      });
      claimed=response.task;
      processed++;
    }catch(error){
      if(/not_claimable|scope_forbidden/.test(error.message))continue;
      throw error;
    }
    let heartbeatError=null;
    const heartbeat=setInterval(()=>{
      api('/v1/tasks/'+task.task_id+'/heartbeat',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({claim_id:claimed.claim_id})
      }).catch(error=>{heartbeatError=error;});
    },120000);
    heartbeat.unref?.();
    try{
      const result=await execute(claimed);
      if(heartbeatError)throw heartbeatError;
      await api('/v1/tasks/'+task.task_id+'/status',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({status:'succeeded',claim_id:claimed.claim_id,outputs:result.outputs,evidence:result.evidence})
      });
      process.stdout.write('TGG CONNECT task succeeded: '+task.task_id+'\n');
    }catch(error){
      await api('/v1/tasks/'+task.task_id+'/status',{
        method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({status:'failed',claim_id:claimed.claim_id,error:String(error.message||error).slice(0,1000)})
      }).catch(()=>{});
      process.stderr.write('TGG CONNECT task failed: '+task.task_id+' — '+String(error.message||error)+'\n');
    }finally{clearInterval(heartbeat);}
  }
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
process.once('SIGINT',()=>{stopped=true;});
process.once('SIGTERM',()=>{stopped=true;});
process.stdout.write('TGG CONNECT worker online: '+ADAPTER+'\n');
do{
  try{if(ROUTINE)await pollRoutine();else await poll();}catch(error){process.stderr.write('TGG CONNECT worker poll error: '+String(error.message||error)+'\n');if(ROUTINE){stopped=true;process.exitCode=1;}}
  if(!stopped&&!ONCE)await delay(POLL_MS);
}while(!stopped&&!ONCE);
process.stdout.write('TGG CONNECT worker stopped: '+ADAPTER+'\n');
