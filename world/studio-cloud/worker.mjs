import {hostname} from 'node:os';
import {discoverModels,selectModels} from '../src/production/model-router.mjs';

// This endpoint is published only on the internal Docker worker network.
const base=process.env.TGG_STUDIO_URL||'http://autopilot:8790';
const id=process.env.TGG_WORKER_ID||`studio-${hostname().toLowerCase().replace(/[^a-z0-9.-]/g,'-')}`;
const preferredModel=process.env.TGG_WORKER_MODEL||'';
const ollama=process.env.TGG_OLLAMA_URL||'http://host.docker.internal:11434';
const maxModelBytes=Number(process.env.TGG_MAX_MODEL_BYTES)||8000000000;
const maxAttempts=Math.max(1,Math.min(5,Math.trunc(Number(process.env.TGG_MAX_ATTEMPTS))||3));
const cpuSetting=process.env.TGG_WORKER_CPU_ONLY||'0';
if(!['0','1'].includes(cpuSetting))throw Error('TGG_WORKER_CPU_ONLY must be 0 or 1');
const cpuOnly=cpuSetting==='1';
if(cpuOnly&&!preferredModel.trim())throw Error('CPU-only probes require a pinned TGG_WORKER_MODEL');
const once=process.argv.includes('--once');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function call(path,data){
  const response=await fetch(base+path,{
    method:data===undefined?'GET':'POST',
    signal:AbortSignal.timeout(path==='/jobs/claim'?27000:10000),
    headers:{'Content-Type':'application/json'},
    body:data===undefined?undefined:JSON.stringify(data),
  });
  const json=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(`${path}: ${response.status} ${json.error||''}`.trim());
  return json;
}

async function chooseModels(job){
  const installed=await discoverModels((url)=>fetch(url,{signal:AbortSignal.timeout(10000)}),ollama);
  const requested=job.payload?.model||preferredModel;
  if(cpuOnly){
    if(requested!==preferredModel)throw Error('CPU-only worker rejects a different requested model');
    const pinned=installed.find(model=>model.name===preferredModel);
    // Missing or nonpositive size cannot be counted as fitting an operator's CPU budget.
    if(!pinned||!Number.isSafeInteger(pinned.size)||pinned.size<=0||
      pinned.size>Math.min(maxModelBytes,800000000)){
      throw Error('Pinned CPU probe model unavailable or exceeds the 800 MB size ceiling');
    }
    return [preferredModel];
  }
  if(requested&&!installed.some(model=>model.name===requested))throw Error(`Requested model is not installed: ${requested}`);
  return selectModels(job.payload?.task||'quick-code',installed,{maxBytes:maxModelBytes,prefer:requested});
}

async function probe(job,models){
  const prompt=String(job.payload?.prompt||'Reply with one sentence confirming the TGG Studio Cloud model worker is operational.');
  const errors=[];
  const signal=AbortSignal.timeout(180000); // One wall-clock allowance for all fallbacks.
  const maxTokens=Math.max(1,Math.min(256,Math.trunc(Number(job.payload?.maxTokens))||120));
  for(const model of models){
    if(signal.aborted)break;
    const started=Date.now();
    try{
      const response=await fetch(ollama+'/api/generate',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({model,prompt,stream:false,...(cpuOnly?{keep_alive:0}:{}),
          options:cpuOnly?{num_gpu:0,num_ctx:512,num_thread:2,num_predict:Math.min(maxTokens,32)}:{num_predict:maxTokens}}),
        signal,
      });
      if(!response.ok)throw Error(`${model}: Ollama ${response.status}`);
      const result=await response.json();
      return {
        kind:'model-probe',model,prompt,
        output:String(result.response||'').slice(0,4000),
        durationMs:Date.now()-started,
        evalCount:result.eval_count||0,
        fallbacks:errors,
        tests:'not-applicable',build:'not-applicable',review:'passed',acceptance:'pending',
      };
    }catch(error){errors.push(error.message);}
  }
  throw Error(`All routed models failed: ${errors.join('; ')}`);
}

async function processJob(job){
  console.log(`[worker] claimed ${job.id} (${job.type}) attempt ${job.attempt}`);
  await call('/jobs/log',{id:job.id,worker:id,attempt:job.attempt,line:`worker ${id} started ${job.type}`});
  try{
    if(job.type!=='model-probe')throw Error(`Unsupported job type: ${job.type}`);
    const models=await chooseModels(job);
    await call('/jobs/log',{id:job.id,worker:id,attempt:job.attempt,line:`router selected ${models.join(' → ')}`});
    const evidence=await probe(job,models);
    await call('/jobs/log',{id:job.id,worker:id,attempt:job.attempt,line:`model ${evidence.model} returned ${evidence.evalCount} tokens in ${evidence.durationMs} ms`});
    const result=await call('/jobs/finish',{id:job.id,worker:id,attempt:job.attempt,evidence});
    console.log(`[worker] finished ${job.id} → ${result.job.status}`);
  }catch(error){
    await call('/jobs/log',{id:job.id,worker:id,attempt:job.attempt,line:`attempt ${job.attempt} failed: ${error.message}`}).catch(()=>{});
    if(job.attempt>=maxAttempts){
      const result=await call('/jobs/finish',{id:job.id,worker:id,attempt:job.attempt,evidence:{kind:'worker-error',error:error.message,tests:'failed',build:'failed',review:'failed',acceptance:'failed'}}).catch(()=>null);
      console.error(`[worker] failed ${job.id} after ${job.attempt} attempts → ${result?.job?.status||'unrecorded'}`);
      return;
    }
    await call('/jobs/requeue',{id:job.id,worker:id,attempt:job.attempt,error:error.message});
    console.error(`[worker] requeued ${job.id}: ${error.message}`);
    await sleep(5000);
  }
}

async function registerWhenReady(){
  for(;;){
    try{
      await call('/workers/register',{id,capabilities:['ollama','model-router','model-probe']});
      console.log(`[worker] registered ${id}`);
      return;
    }catch(error){
      console.error(`[worker] waiting for internal API: ${error.message}`);
      await sleep(2000);
    }
  }
}

await registerWhenReady();
const heartbeat=setInterval(()=>call('/workers/heartbeat',{id}).catch(error=>console.error('[worker] heartbeat',error.message)),15000);

try{
  if(once){
    const {job}=await call('/jobs/claim',{worker:id,ttl:300000});
    if(job)await processJob(job);else console.log('[worker] no ready jobs');
  }else{
    let backoff=1000;
    for(;;){
      try{
        const {job,waitSupported}=await call('/jobs/claim',{worker:id,ttl:300000,waitMs:20000});
        backoff=1000;
        if(job)await processJob(job);
        else if(!waitSupported)await sleep(5000); // Compatible with the old internal API.
      }catch(error){
        console.error('[worker] internal API unavailable, retrying: '+error.message);
        await sleep(backoff);
        backoff=Math.min(backoff*2,20000);
      }
    }
  }
}finally{
  clearInterval(heartbeat);
}
