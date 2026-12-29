import http from 'node:http';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {initCoreStore,listAdapters,registerAdapter,createTask,getTask,listTasks,approveTask,claimTask,heartbeatTask,transitionTask,auditRoutine,cancelRoutineTask,cancelOrphanRoutineTasks} from './core-store.mjs';
import {createSkyDrive,isSkyDrivePath} from './skydrive/routes.mjs';
import {createControlReview,isControlReviewPath} from './control-review/routes.mjs';
import {createRoutineGrants,isRoutinePath,routinePrincipal,routineTask} from './routine-grants.mjs';
import {createInputLabIpc,isInputLabIpcPath,inputLabPrincipal} from './input-lab-ipc.mjs';
import {initCredentialStore,createCredential,listCredentials,revokeCredential,authenticateToken,hasScope} from './credential-store.mjs';

const HOST=String(process.env.TGG_CONNECT_HOST||'127.0.0.1');
const PORT=Number(process.env.TGG_CONNECT_PORT||10050);
const TOKEN=String(process.env.TGG_CONNECT_TOKEN||'');
const DATA=path.resolve(process.env.TGG_CONNECT_DATA||path.join(process.env.HOME||process.cwd(),'.tgg','connect'));
const SOURCE_URL=String(process.env.TGG_SOURCE_URL||'http://127.0.0.1:10030').replace(/\/$/,'');
const PROJECTS_URL=String(process.env.TGG_PROJECTS_URL||'http://127.0.0.1:10020').replace(/\/$/,'');
const CHUNK_SIZE=4*1024*1024;
const MAX_CHUNK=8*1024*1024;
const MAX_FILE=4*1024*1024*1024;
const ID=/^[0-9a-f-]{36}$/i;
const PROJECT_ID=/^[a-z][a-z0-9._-]{1,79}$/;
const RATE_LIMIT=1200;
const RATE_WINDOW_MS=60_000;
const rateLimits=new Map();
const TRANSFERS=path.join(DATA,'transfers');
const OBJECTS=path.join(DATA,'objects');
const transferLocks=new Map();

if(!TOKEN||TOKEN.length<32)throw new Error('TGG_CONNECT_TOKEN_required_minimum_32_characters');
if(!Number.isInteger(PORT)||PORT<1||PORT>65535)throw new Error('invalid_TGG_CONNECT_PORT');
await fs.mkdir(TRANSFERS,{recursive:true,mode:0o700});
await fs.mkdir(OBJECTS,{recursive:true,mode:0o700});
await initCoreStore(DATA);
await initCredentialStore(DATA);

// SkyDrive is opt-in and runs only on explicit loopback. Its unlock
// credential cannot authorize any existing Connect master/adapter operation.
const skyDrive=await createSkyDrive({host:HOST,port:PORT,data:DATA,masterToken:TOKEN,
  password:process.env.TGG_SKYDRIVE_PASSWORD,
  maxFileBytes:process.env.TGG_SKYDRIVE_MAX_FILE_BYTES===undefined?undefined:Number(process.env.TGG_SKYDRIVE_MAX_FILE_BYTES),
  quotaBytes:process.env.TGG_SKYDRIVE_QUOTA_BYTES===undefined?undefined:Number(process.env.TGG_SKYDRIVE_QUOTA_BYTES)});

// Owner-visible simulation only. A new native/remote route is not mounted.
const controlReview=createControlReview({enabled:process.env.TGG_CONTROL_REVIEW==='1',host:HOST,port:PORT});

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
function requireMaster(principal){
  if(principal?.kind!=='master')throw new Error('master_credential_required');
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

if(process.env.TGG_ROUTINE_GRANTS==='1'){if(!['127.0.0.1','::1'].includes(HOST))throw Error('TGG_ROUTINE_GRANTS_requires_explicit_loopback');await cancelOrphanRoutineTasks();}
const labIpc=createInputLabIpc({enabled:process.env.TGG_INPUT_LAB_IPC==='1',host:HOST,port:PORT,listAdapters,listCredentials});
const routine=createRoutineGrants({enabled:process.env.TGG_ROUTINE_GRANTS==='1',host:HOST,port:PORT,loadTransfer,objectPath,objectsRoot:OBJECTS,listAdapters,listCredentials,createTask,getTask,claimTask,transitionTask,cancelRoutineTask,audit:auditRoutine});

async function route(req,res){
  const url=new URL(req.url,'http://127.0.0.1');
  if(isSkyDrivePath(url.pathname))return skyDrive(req,res,url);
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
  if(isRoutinePath(url.pathname))return routine.route(req,res,url,{principal,json,readJson});
  if(isInputLabIpcPath(url.pathname))return labIpc.route(req,res,url,{principal,json,readJson});
  if(inputLabPrincipal(principal))return json(res,403,{ok:false,error:'input_lab_request_only_scope'});
  if(routinePrincipal(principal))return json(res,403,{ok:false,error:'routine_only_scope'});
  if(isControlReviewPath(url.pathname))return controlReview.route(req,res,url,{json,readJson,principal});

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
    labIpc.cancelCredential(credentialMatch[1]);
    return json(res,200,{ok:true,credential:await revokeCredential(credentialMatch[1])});
  }

  if(req.method==='GET'&&url.pathname==='/v1/tasks'){
    requireScope(principal,'tasks:read');
    const all=await listTasks(url.searchParams.get('limit'),url.searchParams.get('status'));
    const tasks=all.filter(task=>(principal.kind==='master'||!routineTask(task))&&hasScope(principal,'tasks:read',task.project_id)&&(principal.kind==='master'||task.target_adapter===principal.adapter_id));
    return json(res,200,{ok:true,tasks});
  }
  if(req.method==='POST'&&url.pathname==='/v1/tasks'){
    const input=await readJson(req);
    if(routineTask(input))return json(res,403,{ok:false,error:'routine_grant_requires_owner_lane'});
    requireScope(principal,'tasks:write',input.project_id);
    if(principal.kind!=='master'&&input.target_adapter!==principal.adapter_id)throw new Error('adapter_task_scope_forbidden');
    return json(res,201,{ok:true,task:await createTask(input)});
  }
  const taskParts=url.pathname.split('/').filter(Boolean);
  if(taskParts[0]==='v1'&&taskParts[1]==='tasks'&&ID.test(taskParts[2]||'')){
    const taskId=taskParts[2],action=taskParts[3]||'';
    const task=await getTask(taskId);
    if(routineTask(task)&&!(principal.kind==='master'&&req.method==='GET'&&!action))return json(res,403,{ok:false,error:'routine_task_requires_owner_lane'});
    if(req.method==='GET'&&!action){
      requireScope(principal,'tasks:read',task.project_id);
      if(principal.kind!=='master'&&task.target_adapter!==principal.adapter_id)throw new Error('adapter_task_scope_forbidden');
      return json(res,200,{ok:true,task});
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
      return json(res,200,{ok:true,task:await heartbeatTask(taskId,adapterId,input.claim_id)});
    }
    if(req.method==='POST'&&action==='approve'){
      requireScope(principal,'tasks:approve',task.project_id);
      const input=await readJson(req);
      return json(res,200,{ok:true,task:await approveTask(taskId,input.actor||principal.adapter_id)});
    }
    if(req.method==='POST'&&action==='status'){
      requireScope(principal,'tasks:write',task.project_id);
      if(principal.kind!=='master'&&(task.target_adapter!==principal.adapter_id||task.claimed_by!==principal.adapter_id))throw new Error('adapter_task_scope_forbidden');
      return json(res,200,{ok:true,task:await transitionTask(taskId,await readJson(req))});
    }
  }

  if(req.method==='POST'&&url.pathname==='/v1/transfers'){
    const input=await readJson(req);
    const projectId=String(input.project_id||'tgg-shared');
    if(!PROJECT_ID.test(projectId))throw new Error('invalid_project_id');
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
      const status=/not_found/.test(message)?404:/auth/.test(message)?401:/scope_forbidden|adapter_task_scope_forbidden|master_credential_required|approval_required|approval_required_by_policy|task_approval_required/.test(message)?403:/incomplete|conflict|not_uploading|not_complete|integrity|not_registered|awaiting_approval|state_transition|success_evidence_required|built_in_adapter_cannot_be_overridden|task_claim_mismatch|task_not_claimable|task_claim_required|task_lease_expired|adapter_capability_not_supported/.test(message)?409:/invalid|mismatch|too_large|must_not_contain|request_body|credential_reference|secret_values/.test(message)?400:500;
      json(res,status,{ok:false,error:message});
    }else res.destroy(error);
  });
});
server.on('close',()=>labIpc.stop());
server.listen(PORT,HOST,()=>process.stdout.write('TGG CONNECT listening on http://'+HOST+':'+PORT+'\n'));
