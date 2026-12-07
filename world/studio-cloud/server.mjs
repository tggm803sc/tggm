import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {timingSafeEqual} from 'node:crypto';
import {createQueueStore} from '../src/production/autopilot-store.mjs';
import {createWorkerStore} from '../src/production/autopilot-workers.mjs';

const MAX_BODY=64*1024;

function tokenMatches(given,expected){
  if(typeof given!=='string'||typeof expected!=='string'||!expected)return false;
  const a=Buffer.from(given),b=Buffer.from(expected);
  return a.length===b.length&&timingSafeEqual(a,b);
}

async function body(req){
  let size=0;const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>MAX_BODY)throw Object.assign(Error('Body too large'),{status:413});
    chunks.push(chunk);
  }
  if(!chunks.length)return {};
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{throw Object.assign(Error('Invalid JSON'),{status:400});}
}

export function createStudioCloud({queuePath,workersPath,token,now=Date.now}){
  if(!token)throw Error('A studio token is required');
  const queue=createQueueStore(queuePath);
  const workers=createWorkerStore(workersPath);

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
    };
  }

  async function handle(req,res){
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    const send=(code,data)=>{res.statusCode=code;res.end(JSON.stringify(data));};
    const url=new URL(req.url,'http://studio.local');
    try{
      if(req.method==='GET'&&url.pathname==='/health'){
        const state=await status();
        return send(200,{service:'tgg-studio-cloud',status:'ok',workerConnected:state.workerConnected,workers:state.workers.length,auth:'bearer'});
      }
      const header=req.headers.authorization||'';
      if(!tokenMatches(header.startsWith('Bearer ')?header.slice(7):'',token))return send(401,{error:'Unauthorized'});
      if(req.method==='GET'&&url.pathname==='/status')return send(200,await status());
      if(req.method==='GET'&&url.pathname.startsWith('/jobs/')){
        const snapshot=await queue.snapshot();
        const job=snapshot.jobs.find(j=>j.id===decodeURIComponent(url.pathname.slice(6)));
        return job?send(200,{job}):send(404,{error:'Unknown job'});
      }
      if(req.method!=='POST')return send(405,{error:'Method not allowed'});
      const data=await body(req);
      if(url.pathname==='/workers/register'){
        if(typeof data.id!=='string')return send(400,{error:'Worker id required'});
        return send(200,{worker:await workers.register(data.id,data.capabilities,now())});
      }
      if(url.pathname==='/workers/heartbeat'){
        const worker=await workers.heartbeat(String(data.id||''),now());
        return worker?send(200,{worker}):send(404,{error:'Unknown worker'});
      }
      if(url.pathname==='/jobs/enqueue'){
        if(typeof data.id!=='string'||!data.id)return send(400,{error:'Job id required'});
        await queue.seed([{id:data.id,type:data.type||'general',priority:Number(data.priority)||0,requires:Array.isArray(data.requires)?data.requires:[],payload:data.payload||{}}]);
        return send(200,{queued:true,id:data.id});
      }
      if(url.pathname==='/jobs/claim'){
        const worker=String(data.worker||'');
        if(!worker)return send(400,{error:'Worker required'});
        // Claiming refreshes presence but must not erase the capabilities a
        // worker registered (Ollama, model-probe, future GPU/build roles).
        if(!await workers.heartbeat(worker,now()))await workers.register(worker,[],now());
        const job=await queue.claim(worker,now(),Math.min(Number(data.ttl)||900000,3600000));
        return send(200,{job});
      }
      if(url.pathname==='/jobs/lease'){
        const job=await queue.lease(String(data.id||''),String(data.worker||''),Number(data.attempt),Math.min(Number(data.ttl)||900000,3600000),now());
        return send(200,{job});
      }
      if(url.pathname==='/jobs/log'){
        const count=await queue.log(String(data.id||''),String(data.worker||''),Number(data.attempt),String(data.line||''),now());
        return send(200,{logs:count});
      }
      if(url.pathname==='/jobs/finish'){
        const job=await queue.finish(String(data.id||''),String(data.worker||''),Number(data.attempt),data.evidence||{},now());
        return send(200,{job});
      }
      if(url.pathname==='/jobs/requeue'){
        const job=await queue.requeue(String(data.id||''),String(data.worker||''),Number(data.attempt),String(data.error||''),now());
        return send(200,{job});
      }
      return send(404,{error:'Not found'});
    }catch(error){
      const code=error.status||(error.code==='EEXIST'?409:500);
      return send(code,{error:code===500?'Request failed':error.message});
    }
  }

  return {server:createServer(handle),handle,queue,workers,status};
}

function start(){
  const tokenPath=process.env.TGG_STUDIO_TOKEN_FILE;
  let token=process.env.TGG_STUDIO_TOKEN||'';
  if(tokenPath){try{token=readFileSync(tokenPath,'utf8').trim();}catch{console.error('[studio-cloud] token file unavailable');process.exit(1);}}
  if(!token){console.error('[studio-cloud] TGG_STUDIO_TOKEN_FILE or TGG_STUDIO_TOKEN is required');process.exit(1);}
  const app=createStudioCloud({
    queuePath:process.env.TGG_QUEUE_PATH||'/data/queue.json',
    workersPath:process.env.TGG_WORKERS_PATH||'/data/workers.json',
    token,
  });
  const port=Number(process.env.TGG_PORT||8789);
  app.server.listen(port,'0.0.0.0',()=>console.log(`[studio-cloud] listening on ${port}`));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)start();
