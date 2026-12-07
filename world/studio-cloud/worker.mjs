import {readFileSync} from 'node:fs';
import {hostname} from 'node:os';

const base=process.env.TGG_STUDIO_URL||'http://127.0.0.1:8789';
const tokenPath=process.env.TGG_STUDIO_TOKEN_FILE;
const token=tokenPath?readFileSync(tokenPath,'utf8').trim():process.env.TGG_STUDIO_TOKEN||'';
const id=process.env.TGG_WORKER_ID||`studio-${hostname().toLowerCase().replace(/[^a-z0-9.-]/g,'-')}`;
const model=process.env.TGG_WORKER_MODEL||'qwen2.5-coder:3b';
const ollama=process.env.TGG_OLLAMA_URL||'http://127.0.0.1:11434';
const once=process.argv.includes('--once');

if(!token){console.error('[worker] TGG_STUDIO_TOKEN_FILE or TGG_STUDIO_TOKEN is required');process.exit(1);}

async function call(path,data){
  const response=await fetch(base+path,{
    method:data===undefined?'GET':'POST',
    headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
    body:data===undefined?undefined:JSON.stringify(data),
  });
  const json=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(`${path}: ${response.status} ${json.error||''}`.trim());
  return json;
}

async function probe(job){
  const prompt=String(job.payload?.prompt||'Reply with one sentence confirming the TGG Studio Cloud model worker is operational.');
  const started=Date.now();
  const response=await fetch(ollama+'/api/generate',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({model,prompt,stream:false,options:{num_predict:Number(job.payload?.maxTokens)||120}}),
  });
  if(!response.ok)throw Error(`Ollama ${response.status}`);
  const result=await response.json();
  return {
    kind:'model-probe',
    model,
    prompt,
    output:String(result.response||'').slice(0,4000),
    durationMs:Date.now()-started,
    evalCount:result.eval_count||0,
    tests:'not-applicable',
    build:'not-applicable',
    review:'passed',
    acceptance:'pending',
  };
}

async function processJob(job){
  console.log(`[worker] claimed ${job.id} (${job.type}) attempt ${job.attempt}`);
  await call('/jobs/log',{id:job.id,worker:id,attempt:job.attempt,line:`worker ${id} started ${job.type}`});
  try{
    if(job.type!=='model-probe')throw Error(`Unsupported job type: ${job.type}`);
    const evidence=await probe(job);
    await call('/jobs/log',{id:job.id,worker:id,attempt:job.attempt,line:`model ${evidence.model} returned ${evidence.evalCount} tokens in ${evidence.durationMs} ms`});
    const result=await call('/jobs/finish',{id:job.id,worker:id,attempt:job.attempt,evidence});
    console.log(`[worker] finished ${job.id} → ${result.job.status}`);
  }catch(error){
    await call('/jobs/requeue',{id:job.id,worker:id,attempt:job.attempt,error:error.message});
    console.error(`[worker] requeued ${job.id}: ${error.message}`);
  }
}

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function registerWhenReady(){
  for(;;){
    try{
      await call('/workers/register',{id,capabilities:['ollama',model,'model-probe']});
      console.log(`[worker] registered ${id} model=${model}`);
      return;
    }catch(error){
      console.error(`[worker] waiting for studio API: ${error.message}`);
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
    for(;;){
      try{
        const {job}=await call('/jobs/claim',{worker:id,ttl:300000});
        if(job)await processJob(job);else await sleep(5000);
      }catch(error){
        console.error(`[worker] API unavailable, retrying: ${error.message}`);
        await sleep(5000);
      }
    }
  }
}finally{
  clearInterval(heartbeat);
}
