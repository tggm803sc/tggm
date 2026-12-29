/** Opt-in, same existing Connect listener. Owner-created finite metadata/verify scope only.
 * No general task execution, file paths supplied by caller, native control or mutating operation.
 * Grants are deliberately in-memory and cannot resume across server restarts.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NAME=/^[a-z][a-z0-9._-]{1,79}$/;
const MAX_BYTES=64*1024*1024,MAX_GRANTS=32,MAX_ACTIONS=5,MAX_MINUTES=15,CLAIM_MS=60_000;
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export const isRoutinePath=p=>p==='/v1/routine'||p.startsWith('/v1/routine/');
export const routinePrincipal=p=>p?.kind==='adapter'&&p.scopes?.includes('routine:run');
export const routineTask=t=>Object.hasOwn(t??{},'routine_grant_id');
const local=a=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(a);
class Hold extends Error{constructor(code,status=403){super(code);this.status=status;}}
const need=(condition,code,status)=>{if(!condition)throw new Hold(code,status);};
export function createRoutineGrants({enabled=false,host,port,loadTransfer,objectPath,objectsRoot,listAdapters,listCredentials,createTask,getTask,claimTask,transitionTask,cancelRoutineTask,audit,now=Date.now,mono=()=>performance.now()}={}){
 if(enabled&&!['127.0.0.1','::1'].includes(host))throw Error('TGG_ROUTINE_GRANTS_requires_explicit_loopback');
 const grants=new Map(),tasks=new Map(),hosts=new Set(['127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port]);
 let serial=Promise.resolve();
 async function lock(fn){const previous=serial;let release;serial=new Promise(r=>release=r);await previous;try{return await fn();}finally{release();}}
 const owner=p=>need(p?.kind==='master','routine_owner_required');
 function bound(p,g){
  need(routinePrincipal(p)&&p.scopes.length===1&&p.projects?.length===1&&p.projects[0]===g.project_id&&
    p.credential_id===g.credential_id&&p.adapter_id===g.adapter_id,'routine_scope_forbidden');
 }
 const live=g=>!!g&&!g.revoked&&now()<g.expires_at_ms&&mono()<g.deadlineMono;
 function current(g){need(live(g),'routine_revoked_or_expired');}
 function claimCurrent(g,t,claim){current(g);need(t&&g.active===t.id&&t.claim===claim&&typeof claim==='string'&&now()<t.claimExpires&&mono()<t.claimDeadlineMono,'routine_claim_expired_or_mismatch');}
 async function credentialCurrent(g){
  const entry=(await listCredentials()).find(c=>c.id===g.credential_id);
  need(entry&&!entry.revoked_at&&Date.parse(entry.expires_at)>now()&&entry.adapter_id===g.adapter_id&&entry.scopes?.length===1&&entry.scopes[0]==='routine:run'&&entry.projects?.length===1&&entry.projects[0]===g.project_id,'routine_credential_unavailable');
 }
 async function nominated(g,id){
  need(g.artifacts.has(id),'routine_artifact_not_nominated');
  const expected=g.artifacts.get(id),actual=await loadTransfer(id);
  need(actual.id===id&&actual.project_id===g.project_id&&actual.status==='complete'&&actual.sha256===expected.sha256&&actual.size===expected.size,'routine_artifact_scope_or_metadata_changed');
  return expected;
 }
 const publicGrant=g=>({id:g.id,project_id:g.project_id,adapter_id:g.adapter_id,credential_id:g.credential_id,operation:'artifact.verify',artifact_ids:[...g.artifacts.keys()],expires_at_ms:g.expires_at_ms,max_actions:g.max_actions,used:g.taskIds.size,queued_artifact_ids:[...g.taskIds.keys()],revoked:g.revoked,active:live(g)});
 const publicTask=(g,t)=>({id:t.id,grant_id:g.id,project_id:g.project_id,adapter_id:g.adapter_id,operation:'artifact.verify',artifact_id:t.artifact,sha256:g.artifacts.get(t.artifact).sha256,bytes:g.artifacts.get(t.artifact).size,state:t.state});
 async function revoke(g,reason){
  if(g.revoked)return;g.revoked=true;g.active=null;
  for(const id of g.taskIds.values()){const t=tasks.get(id);if(t&&['queued','claimed','preflight','running'].includes(t.state)){t.state='cancelled';await cancelRoutineTask(t.id,reason);}}
  await audit({type:'routine.revoked',grant_id:g.id,project_id:g.project_id,adapter_id:g.adapter_id,reason});
 }
 async function expire(){for(const g of grants.values()){
  if(g.revoked)continue;
  if(!live(g)){await revoke(g,'expired');continue;}
  const t=g.active?tasks.get(g.active):null;
  if(t&&(now()>=t.claimExpires||mono()>=t.claimDeadlineMono))await revoke(g,'claim_expired');
 }}
 async function openGrant(input){
  need(exact(input,['project_id','adapter_id','credential_id','artifact_ids','minutes','max_actions']),'routine_invalid_grant',400);
  need(NAME.test(input.project_id)&&NAME.test(input.adapter_id)&&UUID.test(input.credential_id)&&typeof input.project_id==='string'&&typeof input.adapter_id==='string'&&typeof input.credential_id==='string','routine_invalid_scope',400);
  const ids=input.artifact_ids;
  need(Array.isArray(ids)&&ids.length>0&&ids.length<=MAX_ACTIONS&&ids.every(id=>typeof id==='string'&&UUID.test(id))&&new Set(ids).size===ids.length&&Number.isInteger(input.minutes)&&input.minutes>=1&&input.minutes<=MAX_MINUTES&&Number.isInteger(input.max_actions)&&input.max_actions>=1&&input.max_actions<=ids.length,'routine_invalid_limits',400);
  need(grants.size<MAX_GRANTS,'routine_session_limit',409);
  const g={id:crypto.randomUUID(),project_id:input.project_id,adapter_id:input.adapter_id,credential_id:input.credential_id,expires_at_ms:now()+input.minutes*60_000,deadlineMono:mono()+input.minutes*60_000,max_actions:input.max_actions,artifacts:new Map(),taskIds:new Map(),revoked:false,active:null};
  need(![...grants.values()].some(x=>live(x)&&(x.credential_id===g.credential_id||x.project_id===g.project_id&&x.adapter_id===g.adapter_id)),'routine_active_grant_exists',409);
  await credentialCurrent(g);
  const cred=(await listCredentials()).find(c=>c.id===g.credential_id);
  need(cred&&Date.parse(cred.expires_at)>=g.expires_at_ms,'routine_credential_expires_first');
  need((await listAdapters()).some(a=>a.adapter_id===g.adapter_id&&a.capabilities.includes('artifact.verify')),'routine_adapter_not_approved');
  for(const id of ids){
   const m=await loadTransfer(id);
   need(m.id===id&&m.project_id===g.project_id&&m.status==='complete'&&/^[a-f0-9]{64}$/.test(m.sha256)&&Number.isSafeInteger(m.size)&&m.size>0&&m.size<=MAX_BYTES,'routine_artifact_scope_or_limit');
   g.artifacts.set(id,{sha256:m.sha256,size:m.size});
  }
  await audit({type:'routine.created',grant_id:g.id,project_id:g.project_id,adapter_id:g.adapter_id,credential_id:g.credential_id,artifact_ids:ids,expires_at_ms:g.expires_at_ms,max_actions:g.max_actions,operation:'artifact.verify'});
  grants.set(g.id,g);return publicGrant(g);
 }
 async function queueTask(p,g,body){
  bound(p,g);current(g);await credentialCurrent(g);
  need(exact(body,['artifact_id'])&&typeof body.artifact_id==='string'&&UUID.test(body.artifact_id),'routine_invalid_request',400);
  const artifact=body.artifact_id;await nominated(g,artifact);
  if(g.taskIds.has(artifact))return publicTask(g,tasks.get(g.taskIds.get(artifact)));
  need(g.taskIds.size<g.max_actions,'routine_action_limit');
  const id=crypto.randomUUID(),t={id,artifact,state:'queued',claim:null,claimExpires:0,claimDeadlineMono:0};
  // Reserve before persistent write; failure holds the grant instead of retrying ambiguously.
  tasks.set(id,t);g.taskIds.set(artifact,id);
  try{
   const created=await createTask({schema:'tgg.connect.task.v1',task_id:id,created_at:new Date(now()).toISOString(),requested_by:'routine:'+g.adapter_id,project_id:g.project_id,operation:'artifact.verify',target_adapter:g.adapter_id,inputs:{transfer_id:artifact},approval:{required:false,policy:'owner-created-routine-grant'},idempotency_key:'routine-'+g.id+'-'+artifact,routine_grant_id:g.id});
   need(created.task_id===id&&created.routine_grant_id===g.id,'routine_task_identity_mismatch',409);
   await audit({type:'routine.task_queued',grant_id:g.id,task_id:id,project_id:g.project_id,artifact_id:artifact});
   return publicTask(g,t);
  }catch{await revoke(g,'queue_failed');throw new Hold('routine_queue_failed',409);}
 }
 async function claim(p,g,t,body){
  bound(p,g);current(g);await credentialCurrent(g);
  need(exact(body,[])&&t.state==='queued'&&!g.active,'routine_task_not_claimable',409);
  await nominated(g,t.artifact);
  const lease=Math.floor(Math.min(CLAIM_MS,g.expires_at_ms-now(),g.deadlineMono-mono()));
  need(lease>=1000,'routine_lease_too_short');
  const actual=await getTask(t.id);
  need(actual.routine_grant_id===g.id&&actual.project_id===g.project_id&&actual.target_adapter===g.adapter_id&&actual.operation==='artifact.verify'&&actual.inputs.transfer_id===t.artifact,'routine_task_identity_mismatch');
  current(g);
  const claimed=await claimTask(t.id,g.adapter_id,lease);
  g.active=t.id;t.claim=claimed.claim_id;t.claimExpires=Date.parse(claimed.lease_expires_at);t.claimDeadlineMono=mono()+lease;t.state='claimed';
  return {...publicTask(g,t),claim_id:t.claim};
 }
 async function preflight(p,g,t,body){
  bound(p,g);claimCurrent(g,t,body.claim_id);await credentialCurrent(g);
  need(exact(body,['claim_id'])&&t.state==='claimed','routine_preflight_refused',409);
  await nominated(g,t.artifact);claimCurrent(g,t,body.claim_id);
  t.state='preflight';await audit({type:'routine.preflight',grant_id:g.id,task_id:t.id,project_id:g.project_id,artifact_id:t.artifact});
  return {...publicTask(g,t),claim_id:t.claim};
 }
 async function verifyBytes(g,t,claimId){
  const expected=await nominated(g,t.artifact);
  await credentialCurrent(g);claimCurrent(g,t,claimId);
  const file=objectPath(t.artifact),root=await fs.realpath(objectsRoot),real=await fs.realpath(file),stat=await fs.lstat(file);
  need(stat.isFile()&&!stat.isSymbolicLink()&&path.relative(root,real)===t.artifact+'.blob'&&stat.size===expected.size,'routine_object_identity_refused');
  claimCurrent(g,t,claimId);
  const handle=await fs.open(real,'r');
  try{
   const opened=await handle.stat();need(opened.isFile()&&opened.size===expected.size,'routine_object_changed');
   const buf=Buffer.alloc(256*1024),hash=crypto.createHash('sha256');let bytes=0;
   for(;;){
    claimCurrent(g,t,claimId);const {bytesRead}=await handle.read(buf,0,buf.length,null);
    if(!bytesRead)break;bytes+=bytesRead;need(bytes<=expected.size&&bytes<=MAX_BYTES,'routine_object_size_changed');hash.update(buf.subarray(0,bytesRead));
   }
   claimCurrent(g,t,claimId);
   const sha256=hash.digest('hex');need(bytes===expected.size&&sha256===expected.sha256,'routine_integrity_check_failed',409);
   await nominated(g,t.artifact);await credentialCurrent(g);
   return {verified:true,grant_id:g.id,project_id:g.project_id,transfer_id:t.artifact,sha256,bytes};
  }finally{await handle.close();}
 }
 async function run(p,g,t,body){
  await lock(async()=>{bound(p,g);need(exact(body,['claim_id'])&&t.state==='preflight','routine_run_refused',409);claimCurrent(g,t,body.claim_id);await credentialCurrent(g);claimCurrent(g,t,body.claim_id);t.state='running';});
  try{
   const result=await verifyBytes(g,t,body.claim_id);
   return await lock(async()=>{
    claimCurrent(g,t,body.claim_id);await credentialCurrent(g);claimCurrent(g,t,body.claim_id);
    await transitionTask(t.id,{status:'succeeded',claim_id:t.claim,outputs:result,evidence:[{type:'artifact.sha256',...result}]});
    t.state='succeeded';g.active=null;
    await audit({type:'routine.verified',grant_id:g.id,task_id:t.id,project_id:g.project_id,artifact_id:t.artifact,sha256:result.sha256,bytes:result.bytes});
    return {task:publicTask(g,t),receipt:result};
   });
  }catch(e){
   await lock(async()=>{await revoke(g,'verification_held');});throw e instanceof Hold?e:new Hold('routine_verification_held',409);
  }
 }
 async function route(req,res,url,{principal,json,readJson}){
  try{
   need(enabled,'routine_disabled',404);
   need(local(req.socket.remoteAddress)&&hosts.has(req.headers.host)&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host)&&req.headers['sec-fetch-site']!=='cross-site'&&!url.search,'routine_loopback_only');
   const route=url.pathname,method=req.method;
   if(route==='/v1/routine/grants'&&method==='GET')return json(res,200,{ok:true,grants:await lock(async()=>{await expire();need(principal.kind==='master'||routinePrincipal(principal),'routine_scope_forbidden');return [...grants.values()].filter(g=>principal.kind==='master'||g.credential_id===principal.credential_id).map(publicGrant);})});
   if(route==='/v1/routine/grants'&&method==='POST'){
    owner(principal);const input=await readJson(req,4096);
    return json(res,201,{ok:true,grant:await lock(async()=>{await expire();return openGrant(input);})});
   }
   if(route==='/v1/routine/tasks'&&method==='GET'){
    need(routinePrincipal(principal),'routine_scope_forbidden');
    return json(res,200,{ok:true,tasks:await lock(async()=>{await expire();return [...grants.values()].filter(g=>g.credential_id===principal.credential_id&&live(g)).flatMap(g=>[...g.taskIds.values()].map(id=>tasks.get(id)).filter(t=>t.state==='queued').map(t=>publicTask(g,t)));})});
   }
   const gm=route.match(/^\/v1\/routine\/grants\/([0-9a-f-]{36})(?:\/(queue|revoke))?$/);
   if(gm&&method==='POST'){
    const g=grants.get(gm[1]);need(g,'routine_grant_not_found',404);const body=await readJson(req,4096);
    if(gm[2]==='revoke'){owner(principal);need(exact(body,[]),'routine_invalid_request',400);await lock(()=>revoke(g,'owner_take_back'));return json(res,200,{ok:true,grant:publicGrant(g)});}
    if(gm[2]==='queue')return json(res,201,{ok:true,task:await lock(async()=>{await expire();return queueTask(principal,g,body);})});
   }
   const tm=route.match(/^\/v1\/routine\/tasks\/([0-9a-f-]{36})\/(claim|preflight|run)$/);
   if(tm&&method==='POST'){
    const t=tasks.get(tm[1]);need(t,'routine_task_not_found',404);
    const g=[...grants.values()].find(x=>[...x.taskIds.values()].includes(t.id));need(g,'routine_grant_not_found',404);
    const body=await readJson(req,4096);
    if(tm[2]==='run')return json(res,200,{ok:true,...await run(principal,g,t,body)});
    return json(res,200,{ok:true,task:await lock(async()=>{await expire();return tm[2]==='claim'?claim(principal,g,t,body):preflight(principal,g,t,body);})});
   }
   throw new Hold('routine_route_not_found',404);
  }catch(e){return json(res,e instanceof Hold?e.status:409,{ok:false,error:e instanceof Hold?e.message:'routine_request_held'});}
 }
 return {route};
}
