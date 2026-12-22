import http from 'node:http';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {initCoreStore,listAdapters,registerAdapter,createTask,getTask,listTasks,approveTask,claimTask,heartbeatTask,transitionTask,isCodeMutation} from './core-store.mjs';
import {initCredentialStore,createCredential,listCredentials,revokeCredential,authenticateToken,hasScope} from './credential-store.mjs';
import {requireMasterToken} from './master-token.mjs';
import {loadOperationWorkflowPolicy,requireTaskWorkflowPolicy,githubWorkflowRepository,assertPrivateSandboxIdentity,githubDraftReceiptIds,attestGithubDraftCreation,approvedDraftChange,attestGithubDraftArtifact} from './workflow-policy.mjs';

const HOST=String(process.env.TGG_CONNECT_HOST||'127.0.0.1');
const PORT=Number(process.env.TGG_CONNECT_PORT||10050);
const TOKEN=String(process.env.TGG_CONNECT_TOKEN||'');
const SAFE_RECOVERY_MODE=process.env.TGG_SAFE_RECOVERY_MODE!=='false';
const CONTAINER_BRIDGE=process.env.TGG_CONNECT_CONTAINER_BRIDGE==='1'&&HOST==='0.0.0.0';
// Container bridge is not proof of Docker/network isolation: require an independent explicit bind opt-in.
const ALLOW_REMOTE_BIND=process.env.TGG_CONNECT_ALLOW_NON_LOOPBACK==='1';
const DATA=path.resolve(process.env.TGG_CONNECT_DATA||path.join(process.env.HOME||process.cwd(),'.tgg','connect'));
const SOURCE_URL=String(process.env.TGG_SOURCE_URL||'http://127.0.0.1:10030').replace(/\/$/,'');
const PROJECTS_URL=String(process.env.TGG_PROJECTS_URL||'http://127.0.0.1:10020').replace(/\/$/,'');
const CHUNK_SIZE=4*1024*1024;
const MAX_CHUNK=8*1024*1024;
const MAX_FILE=4*1024*1024*1024;
const ID=/^[0-9a-f-]{36}$/i;
const SCOPE_ID=/^[a-z][a-z0-9._-]{1,79}$/;
const RATE_LIMIT=1200;
const RATE_WINDOW_MS=60_000;
const rateLimits=new Map();
const TRANSFERS=path.join(DATA,'transfers');
const OBJECTS=path.join(DATA,'objects');
const transferLocks=new Map();

if(!Number.isInteger(PORT)||PORT<1||PORT>65535)throw new Error('invalid_TGG_CONNECT_PORT');
const LOOPBACK_BINDS=new Set(['127.0.0.1','::1']);
if(!LOOPBACK_BINDS.has(HOST)&&(SAFE_RECOVERY_MODE||!ALLOW_REMOTE_BIND)){
  throw new Error('non_loopback_bind_forbidden');
}
const TOKEN_MODE=requireMasterToken(TOKEN,{allowLegacy:process.env.TGG_CONNECT_LEGACY_TOKEN_MIGRATION==='1'});
if(TOKEN_MODE==='legacy-migration'){
  process.stderr.write('TGG CONNECT WARNING: legacy master token migration is enabled; rotate privately to a generated tgm_ token.\n');
}
const ALLOWED_HOSTS=new Set(['127.0.0.1:'+PORT,'localhost:'+PORT,'[::1]:'+PORT]);
if(CONTAINER_BRIDGE)ALLOWED_HOSTS.add('tgg-connect:'+PORT);
else if(!LOOPBACK_BINDS.has(HOST))ALLOWED_HOSTS.add(HOST.toLowerCase()+':'+PORT);
await fs.mkdir(TRANSFERS,{recursive:true,mode:0o700});
await fs.mkdir(OBJECTS,{recursive:true,mode:0o700});
const OPERATION_WORKFLOW_POLICY=await loadOperationWorkflowPolicy(process.env.TGG_CONNECT_WORKFLOW_POLICY_FILE);
await initCoreStore(DATA,OPERATION_WORKFLOW_POLICY);
await initCredentialStore(DATA);

const json=(res,status,data,headers={})=>{
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...headers});
  res.end(JSON.stringify(data));
};
const safeLabel=value=>String(value||'').trim().replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,80);
const safeFilename=value=>path.basename(String(value||'artifact.bin')).replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,160)||'artifact.bin';
const transferDir=id=>path.join(TRANSFERS,id);
const metadataPath=id=>path.join(transferDir(id),'metadata.json');
const objectPath=id=>path.join(OBJECTS,id+'.blob');

async function withTransferLock(id,fn){
  const previous=transferLocks.get(id)||Promise.resolve();
  let release;
  const current=new Promise(resolve=>{release=resolve;});
  transferLocks.set(id,current);
  await previous;
  try{return await fn();}
  finally{release();if(transferLocks.get(id)===current)transferLocks.delete(id);}
}
async function readJson(req,max=64*1024){
  const parts=[];let size=0;
  for await(const part of req){
    size+=part.length;
    if(size>max)throw new Error('request_body_too_large');
    parts.push(part);
  }
  if(!size)return {};
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
async function loadTransfer(id){
  if(!ID.test(id))throw new Error('invalid_transfer_id');
  try{return JSON.parse(await fs.readFile(metadataPath(id),'utf8'));}
  catch(error){if(error.code==='ENOENT')throw new Error('transfer_not_found');throw error;}
}
async function saveTransfer(meta){
  const file=metadataPath(meta.id),tmp=file+'.tmp';
  await fs.writeFile(tmp,JSON.stringify(meta,null,2),{mode:0o600});
  await fs.rename(tmp,file);
}
async function serviceHealth(baseUrl){
  try{
    const response=await fetch(baseUrl+'/health',{signal:AbortSignal.timeout(1200)});
    const data=await response.json().catch(()=>({}));
    return {ok:response.ok&&data.ok!==false,url:baseUrl,service:data.service||data.app||null};
  }catch(error){return {ok:false,url:baseUrl,error:String(error.message||error)};}
}
async function principalFor(req){
  const header=String(req.headers.authorization||'');
  const token=header.startsWith('Bearer ')?header.slice(7):'';
  return authenticateToken(token,TOKEN);
}
function requireScope(principal,scope,projectId=null){
  if(!hasScope(principal,scope,projectId))throw new Error('scope_forbidden');
}
function withinRateLimit(req){
  const now=Date.now();
  const bearer=String(req.headers.authorization||'').replace(/^Bearer /,'');
  const key=crypto.createHash('sha256').update(bearer+'|'+String(req.socket.remoteAddress||'unknown')).digest('hex');
  let state=rateLimits.get(key);
  if(!state||now-state.started>=RATE_WINDOW_MS){state={started:now,count:0};rateLimits.set(key,state);}
  state.count++;
  if(rateLimits.size>10000){for(const [entry,value] of rateLimits)if(now-value.started>=RATE_WINDOW_MS)rateLimits.delete(entry);}
  return state.count<=RATE_LIMIT;
}
async function verifyGithubOutcome(task,outputs){
  const policy=requireTaskWorkflowPolicy(task,OPERATION_WORKFLOW_POLICY);
  // A remote workflow cannot certify a local bundle import, push attribution,
  // or which fields were changed by a PR update. Those remain unverified.
  if(task.operation!=='git.pull-request.create')throw new Error('github_outcome_not_supported');
  const ids=githubDraftReceiptIds(outputs);
  const expected=approvedDraftChange(task.inputs);
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),5000);
  try{
    const headers={'accept':'application/vnd.github+json','user-agent':'tgg-connect-verifier'};
    if(process.env.TGG_CONNECT_GITHUB_VERIFY_TOKEN)headers.authorization='Bearer '+process.env.TGG_CONNECT_GITHUB_VERIFY_TOKEN;
    const apiRoot='https://api.github.com/repos/'+githubWorkflowRepository(policy).split('/').map(encodeURIComponent).join('/');
    const lookup=async route=>{
      const response=await fetch(apiRoot+route,{headers,signal:controller.signal,redirect:'error'});
      if(!response.ok)throw new Error('github_evidence_lookup_failed');
      return response.json();
    };
    if(policy.sandbox_repository)assertPrivateSandboxIdentity(policy,await lookup(''));
    const [run,pr]=await Promise.all([lookup('/actions/runs/'+ids.run),lookup('/pulls/'+ids.number)]);
    const verified=attestGithubDraftCreation(task,policy,run,pr,ids);
    // List only the approved run's artifacts and fetch the approved one-file
    // outcome at the immutable head. No artifact download or archive execution.
    const encodedPath=expected.path.split('/').map(encodeURIComponent).join('/');
    const [artifacts,files,content]=await Promise.all([
      lookup('/actions/runs/'+ids.run+'/artifacts?per_page=100'),
      lookup('/pulls/'+ids.number+'/files?per_page=2'),
      lookup('/contents/'+encodedPath+'?ref='+verified.output.head_sha),
    ]);
    return attestGithubDraftArtifact(task,verified,ids,artifacts,files,content);
  }finally{clearTimeout(timeout);}
}
// Only the successful claimant receives the live lease ticket.
function taskView(task){return {...task,claim_id:null};}
function requireMaster(principal){
  if(principal?.kind!=='master')throw new Error('master_credential_required');
}
function validateHostAndOrigin(req){
  const host=String(req.headers.host||'').toLowerCase();
  if(!ALLOWED_HOSTS.has(host))throw new Error('host_header_forbidden');
  // Browsers must identify the exact origin serving the console. Non-browser
  // clients without an Origin header still require a scoped bearer token.
  if(req.headers.origin!==undefined){
    let parsed;
    try{parsed=new URL(String(req.headers.origin));}catch{throw new Error('origin_header_forbidden');}
    if(parsed.origin!==String(req.headers.origin)||parsed.origin!=='http://'+host){
      throw new Error('origin_header_forbidden');
    }
  }
}
function expectedChunkBytes(meta,index){
  return Math.max(0,Math.min(meta.chunk_size,meta.size-index*meta.chunk_size));
}
async function readChunk(req,expected){
  const parts=[];let size=0;
  for await(const part of req){
    size+=part.length;
    if(size>MAX_CHUNK||size>expected)throw new Error('chunk_too_large');
    parts.push(part);
  }
  if(size!==expected)throw new Error('chunk_size_mismatch');
  return Buffer.concat(parts);
}

async function route(req,res){
  validateHostAndOrigin(req);
  const url=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET'&&url.pathname==='/health')return json(res,200,{ok:true,service:'tgg-connect',owner:'TGG',auth_required:true,host:HOST,port:PORT});
  if(req.method==='GET'&&url.pathname==='/console'){
    const html=await fs.readFile(new URL('./console.html',import.meta.url),'utf8');
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
    res.end(html);return;
  }
  if(!withinRateLimit(req))return json(res,429,{ok:false,error:'rate_limit_exceeded'},{'retry-after':'60'});
  if(req.method==='GET'&&url.pathname==='/openapi.json')return json(res,200,JSON.parse(await fs.readFile(new URL('./openapi.json',import.meta.url),'utf8')));
  if(req.method==='GET'&&url.pathname==='/.well-known/tgg-connect.json')return json(res,200,{
    ok:true,owner:'TGG',service:'tgg-connect',version:'1.0.0',
    capabilities:['adapter.registry','adapter.credentials','scoped.authorization','task.queue','task.approval','artifact.upload','artifact.download','artifact.sha256','git.bundle.verify','git.bundle.import','git.push.explicit'],
    openapi:'/openapi.json',health:'/health',auth:'master-and-scoped-adapter-bearer-tokens'
  });
  const principal=await principalFor(req);
  if(!principal)return json(res,401,{ok:false,error:'connect_auth_required'},{'www-authenticate':'Bearer realm="TGG CONNECT"'});

  if(req.method==='GET'&&url.pathname==='/v1/adapters'){
    requireScope(principal,'registry:read');
    const [adapters,source,projects]=await Promise.all([listAdapters(),serviceHealth(SOURCE_URL),serviceHealth(PROJECTS_URL)]);
    const connected=adapters.map(adapter=>{
      if(adapter.adapter_id==='tgg-source')return {...adapter,status:source.ok?'active':'offline',connected:source.ok,health:source};
      if(adapter.adapter_id==='tgg-projects')return {...adapter,status:projects.ok?'active':'offline',connected:projects.ok,health:projects};
      return adapter;
    });
    return json(res,200,{ok:true,adapters:connected,services:{source,projects}});
  }
  if(req.method==='POST'&&url.pathname==='/v1/adapters'){
    requireMaster(principal);
    return json(res,201,{ok:true,adapter:await registerAdapter(await readJson(req))});
  }

  if(url.pathname==='/v1/credentials'&&req.method==='GET'){
    requireMaster(principal);
    return json(res,200,{ok:true,credentials:await listCredentials()});
  }
  if(url.pathname==='/v1/credentials'&&req.method==='POST'){
    requireMaster(principal);
    const result=await createCredential(await readJson(req),await listAdapters());
    return json(res,201,{ok:true,...result});
  }
  const credentialMatch=url.pathname.match(/^\/v1\/credentials\/([0-9a-f-]{36})$/i);
  if(credentialMatch&&req.method==='DELETE'){
    requireMaster(principal);
    return json(res,200,{ok:true,credential:await revokeCredential(credentialMatch[1])});
  }

  if(req.method==='GET'&&url.pathname==='/v1/tasks'){
    requireScope(principal,'tasks:read');
    const targetAdapter=url.searchParams.get('target_adapter');
    const operations=new Set(url.searchParams.getAll('operation'));
    if(targetAdapter!==null&&!SCOPE_ID.test(targetAdapter))throw new Error('invalid_target_adapter');
    if([...operations].some(operation=>!/^[a-z][a-z0-9._-]{1,99}$/.test(operation)))throw new Error('invalid_task_operation');
    const tasks=await listTasks(url.searchParams.get('limit'),url.searchParams.get('status'),task=>
      hasScope(principal,'tasks:read',task.project_id)&&
      (principal.kind==='master'||task.target_adapter===principal.adapter_id)&&
      (!targetAdapter||task.target_adapter===targetAdapter)&&
      (!operations.size||operations.has(task.operation))
    );
    return json(res,200,{ok:true,tasks:tasks.map(taskView)});
  }
  if(req.method==='POST'&&url.pathname==='/v1/tasks'){
    const input=await readJson(req);
    requireScope(principal,'tasks:write',input.project_id);
    if(principal.kind!=='master'&&input.target_adapter!==principal.adapter_id)throw new Error('adapter_task_scope_forbidden');
    return json(res,201,{ok:true,task:taskView(await createTask(input))});
  }
  const taskParts=url.pathname.split('/').filter(Boolean);
  if(taskParts[0]==='v1'&&taskParts[1]==='tasks'&&ID.test(taskParts[2]||'')){
    const taskId=taskParts[2],action=taskParts[3]||'';
    const task=await getTask(taskId);
    if(req.method==='GET'&&!action){
      requireScope(principal,'tasks:read',task.project_id);
      if(principal.kind!=='master'&&task.target_adapter!==principal.adapter_id)throw new Error('adapter_task_scope_forbidden');
      return json(res,200,{ok:true,task:taskView(task)});
    }
    if(req.method==='POST'&&action==='claim'){
      const input=await readJson(req);
      requireScope(principal,'tasks:write',task.project_id);
      const adapterId=principal.kind==='master'?String(input.adapter_id||''):principal.adapter_id;
      if(principal.kind!=='master'&&input.adapter_id&&input.adapter_id!==principal.adapter_id)throw new Error('adapter_task_scope_forbidden');
      return json(res,200,{ok:true,task:await claimTask(taskId,adapterId)});
    }
    if(req.method==='POST'&&action==='heartbeat'){
      const input=await readJson(req);
      requireScope(principal,'tasks:write',task.project_id);
      const adapterId=principal.kind==='master'?String(input.adapter_id||task.target_adapter):principal.adapter_id;
      if(principal.kind!=='master'&&(task.target_adapter!==principal.adapter_id||task.claimed_by!==principal.adapter_id))throw new Error('adapter_task_scope_forbidden');
      return json(res,200,{ok:true,task:taskView(await heartbeatTask(taskId,adapterId,input.claim_id))});
    }
    if(req.method==='POST'&&action==='approve'){
      requireMaster(principal);
      const input=await readJson(req);
      return json(res,200,{ok:true,task:taskView(await approveTask(taskId,principal.id))});
    }
    if(req.method==='POST'&&action==='status'){
      requireScope(principal,'tasks:write',task.project_id);
      if(principal.kind!=='master'&&(task.target_adapter!==principal.adapter_id||task.claimed_by!==principal.adapter_id))throw new Error('adapter_task_scope_forbidden');
      const input=await readJson(req);
      // Verification metadata is never accepted from an adapter or caller.
      if(Array.isArray(input.evidence))input.evidence=input.evidence.filter(item=>item?.source!=='server-github-actions-api');
      if(input.status==='succeeded'&&isCodeMutation(task.operation)){
        try{
          const verified=await verifyGithubOutcome(task,input.outputs);
          input.outputs=verified.output;
          input.evidence=[verified.attestation];
        }catch(error){
          // Failing closed releases the claim, but does not mark a code task successful.
          const blocked=await transitionTask(taskId,{status:'blocked',claim_id:input.claim_id,error:'github_evidence_unverified'});
          return json(res,409,{ok:false,error:'github_evidence_unverified',task:taskView(blocked)});
        }
      }
      return json(res,200,{ok:true,task:taskView(await transitionTask(taskId,input))});
    }
  }

  if(req.method==='POST'&&url.pathname==='/v1/transfers'){
    const input=await readJson(req);
    const projectId=String(input.project_id||'tgg-shared');
    if(!SCOPE_ID.test(projectId))throw new Error('invalid_project_id');
    requireScope(principal,'artifacts:write',projectId);
    const size=Number(input.size),sha256=String(input.sha256||'').toLowerCase();
    if(!Number.isSafeInteger(size)||size<1||size>MAX_FILE)throw new Error('invalid_artifact_size');
    if(!/^[a-f0-9]{64}$/.test(sha256))throw new Error('invalid_sha256');
    const id=crypto.randomUUID(),dir=transferDir(id);
    await fs.mkdir(path.join(dir,'chunks'),{recursive:true,mode:0o700});
    const meta={
      schema:'tgg.connect.transfer.v1',id,project_id:projectId,filename:safeFilename(input.filename),size,sha256,
      chunk_size:CHUNK_SIZE,chunks:Math.ceil(size/CHUNK_SIZE),received:[],
      source:safeLabel(input.source||principal.adapter_id),destination:safeLabel(input.destination),
      status:'uploading',created_at:new Date().toISOString(),completed_at:null
    };
    await saveTransfer(meta);
    return json(res,201,{ok:true,transfer:meta});
  }

  const match=url.pathname.match(/^\/v1\/transfers\/([0-9a-f-]{36})(?:\/chunks\/(\d+)|\/(finalize|download))?$/i);
  if(!match)return json(res,404,{ok:false,error:'route_not_found'});
  const [,id,indexText,action]=match;
  const meta=await loadTransfer(id);
  if(req.method==='GET'&&!indexText&&!action){
    requireScope(principal,'artifacts:read',meta.project_id);
    return json(res,200,{ok:true,transfer:meta});
  }
  if(req.method==='PUT'&&indexText!==undefined){
    requireScope(principal,'artifacts:write',meta.project_id);
    return withTransferLock(id,async()=>{
      const current=await loadTransfer(id);
      if(current.status!=='uploading')throw new Error('transfer_not_uploading');
      const index=Number(indexText);
      if(!Number.isSafeInteger(index)||index<0||index>=current.chunks)throw new Error('invalid_chunk_index');
      const chunk=await readChunk(req,expectedChunkBytes(current,index));
      const target=path.join(transferDir(id),'chunks',String(index).padStart(8,'0')+'.part');
      try{await fs.writeFile(target,chunk,{flag:'wx',mode:0o600});}
      catch(error){
        if(error.code!=='EEXIST')throw error;
        const existing=await fs.readFile(target);
        const oldHash=crypto.createHash('sha256').update(existing).digest();
        const newHash=crypto.createHash('sha256').update(chunk).digest();
        if(!crypto.timingSafeEqual(oldHash,newHash))throw new Error('chunk_conflict');
      }
      if(!current.received.includes(index)){
        current.received.push(index);current.received.sort((a,b)=>a-b);
        await saveTransfer(current);
      }
      return json(res,200,{ok:true,id,index,received:current.received.length,total:current.chunks});
    });
  }
  if(req.method==='POST'&&action==='finalize'){
    requireScope(principal,'artifacts:write',meta.project_id);
    return withTransferLock(id,async()=>{
      const current=await loadTransfer(id);
      if(current.status==='complete')return json(res,200,{ok:true,transfer:current});
      if(current.received.length!==current.chunks)throw new Error('transfer_incomplete');
      const tmp=objectPath(id)+'.tmp';
      const handle=await fs.open(tmp,'w',0o600);
      const hash=crypto.createHash('sha256');let total=0;
      try{
        for(let index=0;index<current.chunks;index++){
          const chunkPath=path.join(transferDir(id),'chunks',String(index).padStart(8,'0')+'.part');
          const chunk=await fs.readFile(chunkPath);
          if(chunk.length!==expectedChunkBytes(current,index))throw new Error('stored_chunk_size_mismatch');
          hash.update(chunk);total+=chunk.length;await handle.writeFile(chunk);
        }
        await handle.sync();
      }catch(error){await fs.rm(tmp,{force:true});throw error;}
      finally{await handle.close();}
      const actual=hash.digest('hex');
      if(total!==current.size||actual!==current.sha256){await fs.rm(tmp,{force:true});throw new Error('artifact_integrity_check_failed');}
      await fs.rename(tmp,objectPath(id));
      current.status='complete';current.completed_at=new Date().toISOString();current.received_bytes=total;
      await saveTransfer(current);
      return json(res,200,{ok:true,transfer:current});
    });
  }
  if(req.method==='GET'&&action==='download'){
    requireScope(principal,'artifacts:read',meta.project_id);
    if(meta.status!=='complete')throw new Error('transfer_not_complete');
    res.writeHead(200,{'content-type':'application/octet-stream','content-length':String(meta.size),'content-disposition':'attachment; filename="'+meta.filename+'"','cache-control':'no-store','x-tgg-sha256':meta.sha256,'x-content-type-options':'nosniff'});
    await pipeline(createReadStream(objectPath(id)),res);
    return;
  }
  return json(res,405,{ok:false,error:'method_not_allowed'});
}

const server=http.createServer((req,res)=>{
  route(req,res).catch(error=>{
    if(!res.headersSent){
      const message=String(error.message||error);
      const status=/not_found/.test(message)?404:/auth/.test(message)?401:/scope_forbidden|adapter_task_scope_forbidden|master_credential_required|host_header_forbidden|origin_header_forbidden|branch_ownership_violation|unclassified_repository_operation|workflow_policy_violation|approval_required|approval_required_by_policy|task_approval_required/.test(message)?403:/incomplete|conflict|not_uploading|not_complete|integrity|not_registered|awaiting_approval|state_transition|success_evidence_required|built_in_adapter_cannot_be_overridden|task_claim_mismatch|task_not_claimable|task_claim_required|task_lease_expired|adapter_capability_not_supported/.test(message)?409:/invalid|mismatch|too_large|must_not_contain|request_body|credential_reference|secret_values|expected_github_workflow_policy_required|reserved_verification_field/.test(message)?400:500;
      json(res,status,{ok:false,error:message});
    }else res.destroy(error);
  });
});
server.listen(PORT,HOST,()=>process.stdout.write('TGG CONNECT listening on http://'+HOST+':'+PORT+'\n'));
