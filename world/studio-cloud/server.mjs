import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import { ASSIGNMENT_TYPE, nextAssignment, normalizeAssignmentJob } from '../src/production/assignment-manifest.mjs';
import {pathToFileURL} from 'node:url';
import {createQueueStore,probeSlotUntil} from '../src/production/autopilot-store.mjs';
import {createWorkerStore} from '../src/production/autopilot-workers.mjs';
import {discoverModels,routeTable} from '../src/production/model-router.mjs';

import {createDemand,CLAIM_WAIT_MS,PROBE_STARTS_PER_MINUTE} from './worker-demand.mjs';

const MAX_BODY=64*1024;

async function body(req,wire=false){
  let size=0;const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>MAX_BODY)throw Object.assign(Error('Body too large'),{status:413});
    chunks.push(chunk);
  }
  if(wire)return Buffer.concat(chunks).toString('utf8');
  if(!chunks.length)return {};
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{throw Object.assign(Error('Invalid JSON'),{status:400});}
}

function sendJson(res,code,data){
  res.statusCode=code;
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.end(JSON.stringify(data));
}

/**
 * Tailscale Serve strips client-supplied Tailscale-User-Login headers and
 * replaces them with the identity of the tailnet peer. Requiring the header,
 * an exact operator allowlist, and Serve's X-Forwarded-For gate means a direct
 * unauthenticated request cannot become an operator, and Funnel cannot pass.
 */
function operatorLogin(req,allowlist){
  if(req.headers['tailscale-funnel-request'])return {login:null,reason:'Funnel is not permitted'};
  const login=String(req.headers['tailscale-user-login']||'').trim().toLowerCase();
  if(!login)return {login:null,reason:'Tailscale operator identity required'};
  if(!req.headers['x-forwarded-for'])return {login:null,reason:'Request did not come through Tailscale Serve'};
  if(!allowlist.has(login))return {login:null,reason:'Tailscale identity is not an authorized operator'};
  return {login,reason:null};
}

export function createStudioCloud({queuePath,workersPath,operatorLogins=[],ollamaUrl='http://127.0.0.1:11434',now=Date.now,probeStartsPerMinute=PROBE_STARTS_PER_MINUTE,allowProbeRevoke=false,probeRevokeGrant}){
  const allowlist=new Set(operatorLogins.map(login=>String(login).trim().toLowerCase()).filter(Boolean));
  if(!allowlist.size)throw Error('At least one Tailscale operator login is required');
  // Programmatic opt-in only: the embedding operator owns the ephemeral random
  // 32-byte grant. Neither the CLI, URLs, nor the public UI can configure it.
  const revokeGrant=allowProbeRevoke===true&&Buffer.isBuffer(probeRevokeGrant)&&probeRevokeGrant.length===32
    ?Buffer.from(probeRevokeGrant.toString('base64url'),'ascii'):null;
  const queue=createQueueStore(queuePath);
  const workers=createWorkerStore(workersPath);
  const demand=createDemand();
  if(!Number.isInteger(probeStartsPerMinute)||probeStartsPerMinute<1||probeStartsPerMinute>PROBE_STARTS_PER_MINUTE)throw Error('Invalid model start budget');

  async function status(){
    const snapshot=await queue.snapshot();
    const counts={};
    for(const job of snapshot.jobs)counts[job.status]=(counts[job.status]||0)+1;
    const registry=await workers.snapshot(now());
    return {
      schema:1,
      counts,
      total:snapshot.jobs.length,
      jobs:snapshot.jobs.map(j=>({id:j.id,type:j.type,status:j.status,priority:j.priority||0,worker:j.worker||null,attempt:j.attempt||0,leaseUntil:j.leaseUntil||null,lastError:j.lastError||null})),
      workers:registry,
      workerConnected:registry.some(w=>w.online),
      dispatcher:{
        type:'model-probe',maxActive:1,workerWaiters:demand.waiting,maxStartsPerMinute:probeStartsPerMinute,
        active:snapshot.jobs.filter(j=>probeSlotUntil(j,now())>0).length,
        draining:snapshot.jobs.filter(j=>j.status==='revoked'&&probeSlotUntil(j,now())>0).length,
        queued:snapshot.jobs.filter(j=>j.type==='model-probe'&&j.status==='queued').length,
      },
    };
  }

  async function handleOperator(req,res){
    const url=new URL(req.url,'http://studio.local');
    try{
      if(req.method==='GET'&&url.pathname==='/health'){
        const state=await status();
        return sendJson(res,200,{service:'tgg-studio-cloud',status:'ok',workerConnected:state.workerConnected,workers:state.workers.length,auth:'tailscale-identity'});
      }
      const identity=operatorLogin(req,allowlist);
      if(!identity.login)return sendJson(res,identity.reason==='Tailscale identity is not an authorized operator'||identity.reason==='Funnel is not permitted'?403:401,{error:identity.reason});
      if(req.method==='GET'&&url.pathname==='/assignments/next'){
        return sendJson(res,200,{assignment:nextAssignment((await queue.snapshot()).jobs,now())});
      }
      if(req.method==='POST'&&url.pathname==='/assignments/review'){
        const {id}=await body(req);
        if(typeof id!=='string'||!id)return sendJson(res,400,{error:'Assignment id required'});
        const assignment=await queue.takeAssignmentForReview(id,identity.login,now());
        return assignment?sendJson(res,200,{assignment}):sendJson(res,409,{error:'Assignment no longer next; refresh and review the new manifest'});
      }
      if(req.method==='GET'&&url.pathname==='/status')return sendJson(res,200,{...await status(),operator:identity.login});
      if(req.method==='GET'&&url.pathname==='/models'){
        try{return sendJson(res,200,{installed:await discoverModels(fetch,ollamaUrl),routes:routeTable(),operator:identity.login});}
        catch{return sendJson(res,503,{error:'Ollama model discovery unavailable'});}
      }
      if(req.method==='GET'&&url.pathname.startsWith('/jobs/')){
        const snapshot=await queue.snapshot();
        const job=snapshot.jobs.find(j=>j.id===decodeURIComponent(url.pathname.slice(6)));
        return job?sendJson(res,200,{job}):sendJson(res,404,{error:'Unknown job'});
      }
      if(req.method==='POST'&&url.pathname==='/jobs/revoke-probe'&&allowProbeRevoke===true){
        if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))
          return sendJson(res,403,{error:'Probe revoke requires local operator ingress'});
        const presented=req.headers['tgg-probe-revoke-grant'];
        if(!revokeGrant||typeof presented!=='string'||!(/^[A-Za-z0-9_-]{43}$/).test(presented)||
           !timingSafeEqual(revokeGrant,Buffer.from(presented,'ascii')))
          return sendJson(res,403,{error:'Probe revoke grant required'});
        if(!(/^application\/json(?:[ \t]*;[ \t]*charset=utf-8)?$/i).test(req.headers['content-type']||''))
          return sendJson(res,415,{error:'Probe revoke requires application/json'});
        // Accept only one literal JSON id. In particular, duplicate ids cannot
        // silently change the target by JSON.parse's last-wins behavior.
        const match=/^[\x20\t\r\n]*\{[\x20\t\r\n]*"id"[\x20\t\r\n]*:[\x20\t\r\n]*"([A-Za-z0-9][A-Za-z0-9._-]{0,127})"[\x20\t\r\n]*\}[\x20\t\r\n]*(?![\s\S])/.exec(await body(req,true));
        if(!match)return sendJson(res,400,{error:'Exact model probe ID required'});
        const id=match[1];
        const revoked=await queue.revokeProbe(id,now());
        if(revoked.result==='not-found')return sendJson(res,404,{error:'Model probe not found'});
        if(revoked.result==='not-revocable')return sendJson(res,409,{error:'Model probe cannot be revoked'});
        if(revoked.result==='revoked')demand.wake();
        return sendJson(res,200,{id,status:'revoked',alreadyRevoked:revoked.result==='already-revoked',
          draining:revoked.draining,physicalCancellation:false});
      }
      if(req.method==='POST'&&url.pathname==='/jobs/enqueue'){
        const data=await body(req);
        if(typeof data.id!=='string'||!data.id)return sendJson(res,400,{error:'Job id required'});
        if(data.type===ASSIGNMENT_TYPE){
          const assignment=normalizeAssignmentJob(data,identity.login);
          await queue.seed([assignment]);
          return sendJson(res,200,{queued:true,id:assignment.id,operator:identity.login});
        }
        await queue.seed([{id:data.id,type:data.type||'general',priority:Number(data.priority)||0,requires:Array.isArray(data.requires)?data.requires:[],payload:data.payload||{}}]);
        if(data.type==='model-probe')demand.wake();
        return sendJson(res,200,{queued:true,id:data.id,operator:identity.login});
      }
      return sendJson(res,405,{error:'Operator endpoint not allowed'});
    }catch(error){
      const code=error.status||500;
      return sendJson(res,code,{error:code===500?'Request failed':error.message});
    }
  }

  async function handleWorker(req,res){
    const url=new URL(req.url,'http://worker.local');
    try{
      if(req.method==='GET'&&url.pathname==='/health')return sendJson(res,200,{service:'tgg-studio-cloud-worker-api',status:'ok',internal:true});
      if(req.method!=='POST')return sendJson(res,404,{error:'Worker endpoint not found'});
      const data=await body(req);
      if(url.pathname==='/workers/register'){
        if(typeof data.id!=='string')return sendJson(res,400,{error:'Worker id required'});
        return sendJson(res,200,{worker:await workers.register(data.id,data.capabilities,now())});
      }
      if(url.pathname==='/workers/heartbeat'){
        const worker=await workers.heartbeat(String(data.id||''),now());
        return worker?sendJson(res,200,{worker}):sendJson(res,404,{error:'Unknown worker'});
      }
      if(url.pathname==='/jobs/claim'){
        const worker=String(data.worker||'');
        if(!worker)return sendJson(res,400,{error:'Worker required'});
        if(!await workers.heartbeat(worker,now()))await workers.register(worker,[],now());
        const requested=Number(data.waitMs)||0;
        const ttl=Math.max(60000,Math.min(Number(data.ttl)||300000,3600000));
        const deadline=performance.now()+Math.max(0,Math.min(requested,CLAIM_WAIT_MS));
        for(;;){
          const generation=demand.generation;
          if(res.destroyed)return;
          const result=await queue.claimProbe(worker,now(),ttl,probeStartsPerMinute);
          const remaining=deadline-performance.now();
          if(result.job||remaining<=0)return sendJson(res,200,{...result,waitSupported:true});
          const reason=await demand.wait(worker,generation,Math.min(remaining,result.retryAfterMs||remaining),res);
          if(reason==='closed')return;
          if(reason==='busy')return sendJson(res,429,{error:'Worker wait capacity reached'});
        }

      }
      if(url.pathname==='/jobs/lease')return sendJson(res,200,{job:await queue.lease(String(data.id||''),String(data.worker||''),Number(data.attempt),Math.min(Number(data.ttl)||900000,3600000),now())});
      if(url.pathname==='/jobs/log')return sendJson(res,200,{logs:await queue.log(String(data.id||''),String(data.worker||''),Number(data.attempt),String(data.line||''),now())});
      if(url.pathname==='/jobs/finish'||url.pathname==='/jobs/requeue'){
        const job=url.pathname==='/jobs/finish'?await queue.finish(String(data.id||''),String(data.worker||''),Number(data.attempt),data.evidence||{},now()):await queue.requeue(String(data.id||''),String(data.worker||''),Number(data.attempt),String(data.error||''),now());
        demand.wake();
        return sendJson(res,200,{job});
      }
      return sendJson(res,404,{error:'Worker endpoint not found'});
    }catch(error){
      const code=error.status||500;
      return sendJson(res,code,{error:code===500?'Request failed':error.message});
    }
  }

  return {operatorServer:createServer(handleOperator),workerServer:createServer(handleWorker),handleOperator,handleWorker,queue,workers,status};
}

function start(){
  const operatorLogins=(process.env.TGG_OPERATOR_LOGINS||'').split(',').map(v=>v.trim()).filter(Boolean);
  if(!operatorLogins.length){console.error('[studio-cloud] TGG_OPERATOR_LOGINS is required');process.exit(1);}
  const app=createStudioCloud({
    queuePath:process.env.TGG_QUEUE_PATH||'/data/queue.json',
    workersPath:process.env.TGG_WORKERS_PATH||'/data/workers.json',
    operatorLogins,
    ollamaUrl:process.env.TGG_OLLAMA_URL||'http://127.0.0.1:11434',
  });
  const port=Number(process.env.TGG_PORT||8789);
  const workerPort=Number(process.env.TGG_WORKER_PORT||8790);
  app.operatorServer.listen(port,'0.0.0.0',()=>console.log(`[studio-cloud] operator gateway on ${port}`));
  app.workerServer.listen(workerPort,'0.0.0.0',()=>console.log(`[studio-cloud] internal worker API on ${workerPort}`));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)start();
