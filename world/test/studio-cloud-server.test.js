import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {createStudioCloud} from '../studio-cloud/server.mjs';

const OPERATOR='operator@example.com';

async function start(dir,options={}){
  const app=createStudioCloud({queuePath:join(dir,'queue.json'),workersPath:join(dir,'workers.json'),operatorLogins:[OPERATOR],...options});
  await new Promise(resolve=>app.operatorServer.listen(0,'127.0.0.1',resolve));
  await new Promise(resolve=>app.workerServer.listen(0,'127.0.0.1',resolve));
  return {
    app,
    operator:`http://127.0.0.1:${app.operatorServer.address().port}`,
    worker:`http://127.0.0.1:${app.workerServer.address().port}`,
  };
}

async function call(base,path,{method='GET',body,login=OPERATOR,xff='100.64.0.10',funnel=false}={}){
  const headers={'Content-Type':'application/json'};
  if(login)headers['Tailscale-User-Login']=login;
  if(xff)headers['X-Forwarded-For']=xff;
  if(funnel)headers['Tailscale-Funnel-Request']='?1';
  const response=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined});
  return {status:response.status,json:await response.json()};
}

test('Tailscale identity is required, allowlisted and separated from worker mutations',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-studio-id-'));
  try{
    const {app,operator,worker}=await start(dir);
    try{
      const health=await call(operator,'/health',{login:null,xff:null});
      assert.equal(health.status,200);
      assert.equal(health.json.auth,'tailscale-identity');
      assert.equal(health.json.workerConnected,false);

      assert.equal((await call(operator,'/status',{login:null})).status,401,'missing identity is rejected');
      assert.equal((await call(operator,'/status',{xff:null})).status,401,'identity without Serve provenance is rejected');
      assert.equal((await call(operator,'/status',{login:'attacker@example.com'})).status,403,'non-operator is rejected');
      assert.equal((await call(operator,'/status',{funnel:true})).status,403,'Funnel cannot become operator');

      const status=await call(operator,'/status');
      assert.equal(status.status,200);
      assert.equal(status.json.operator,OPERATOR);
      assert.equal((await call(operator,'/jobs/claim',{method:'POST',body:{worker:'studio-test'}})).status,405,'operator gateway has no worker mutation');

      assert.equal((await call(operator,'/jobs/enqueue',{method:'POST',body:{id:'probe',type:'model-probe',priority:5,payload:{prompt:'hello'}}})).status,200);
      assert.equal((await call(operator,'/jobs/enqueue',{method:'POST',body:{id:'probe',type:'model-probe'}})).status,200);

      assert.equal((await call(worker,'/status',{login:null,xff:null})).status,404,'worker API does not expose operator status');
      assert.equal((await call(worker,'/health',{login:null,xff:null})).json.internal,true);

      const registered=await call(worker,'/workers/register',{login:null,xff:null,method:'POST',body:{id:'studio-test',capabilities:['ollama','model-probe']}});
      assert.equal(registered.status,200);
      assert.equal(registered.json.worker.online,true);

      const claimed=await call(worker,'/jobs/claim',{login:null,xff:null,method:'POST',body:{worker:'studio-test',ttl:60000}});
      assert.equal(claimed.json.job.id,'probe');
      assert.equal(claimed.json.job.attempt,1);
      const afterClaim=await call(operator,'/status');
      assert.deepEqual(afterClaim.json.workers[0].capabilities,['ollama','model-probe'],'claiming preserves registered capabilities');

      assert.equal((await call(worker,'/jobs/log',{login:null,xff:null,method:'POST',body:{id:'probe',worker:'studio-test',attempt:1,line:'model started'}})).json.logs,1);
      const finished=await call(worker,'/jobs/finish',{login:null,xff:null,method:'POST',body:{id:'probe',worker:'studio-test',attempt:1,evidence:{kind:'model-probe',tests:'not-applicable',build:'not-applicable',review:'passed'}}});
      assert.equal(finished.json.job.status,'review');

      const finalStatus=await call(operator,'/status');
      assert.equal(finalStatus.json.total,1,'duplicate enqueue did not create a second job');
      assert.equal(finalStatus.json.counts.review,1);
      assert.equal(finalStatus.json.workerConnected,true);
      const detail=await call(operator,'/jobs/probe');
      assert.equal(detail.json.job.evidence.review,'passed');
      assert.equal(detail.json.job.logs[0].line,'model started');
    }finally{
      await new Promise(resolve=>app.operatorServer.close(resolve));
      await new Promise(resolve=>app.workerServer.close(resolve));
    }

    const second=await start(dir);
    try{
      const status=await call(second.operator,'/status');
      assert.equal(status.json.total,1,'queue survives restart');
      assert.equal(status.json.jobs[0].status,'review');
      assert.equal(status.json.workers[0].id,'studio-test','worker registry survives restart');
    }finally{
      await new Promise(resolve=>second.app.operatorServer.close(resolve));
      await new Promise(resolve=>second.app.workerServer.close(resolve));
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('a failed worker job can be requeued and reclaimed',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-studio-retry-'));
  try{
    const {app,operator,worker}=await start(dir);
    try{
      await call(worker,'/workers/register',{login:null,xff:null,method:'POST',body:{id:'studio-test'}});
      await call(operator,'/jobs/enqueue',{method:'POST',body:{id:'retry-me',type:'model-probe'}});
      const first=await call(worker,'/jobs/claim',{login:null,xff:null,method:'POST',body:{worker:'studio-test',ttl:60000}});
      assert.equal(first.json.job.attempt,1);
      const requeued=await call(worker,'/jobs/requeue',{login:null,xff:null,method:'POST',body:{id:'retry-me',worker:'studio-test',attempt:1,error:'probe failed'}});
      assert.equal(requeued.json.job.status,'queued');
      assert.equal(requeued.json.job.lastError,'probe failed');
      const second=await call(worker,'/jobs/claim',{login:null,xff:null,method:'POST',body:{worker:'studio-test',ttl:60000}});
      assert.equal(second.json.job.attempt,2);
    }finally{
      await new Promise(resolve=>app.operatorServer.close(resolve));
      await new Promise(resolve=>app.workerServer.close(resolve));
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('operator-only assignment preview respects priority, scope and lease isolation',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-studio-assignment-'));
  try{
    const {app,operator,worker}=await start(dir);
    const payload={
      repo:'tggm803sc/tggm',branch:'builder/apartment-door',baseCommit:'a'.repeat(40),
      paths:['world/test/apartment.test.js','world/src/world/game/apartment-scene.js'],
      acceptance:['Walk through the 721 East doors using touch controls.'],
    };
    const enqueue=(id,overrides={})=>call(operator,'/jobs/enqueue',{method:'POST',body:{id,type:'assignment-draft',payload,...overrides}});
    try{
      assert.equal((await call(operator,'/assignments/next',{login:null})).status,401);
      assert.equal((await call(worker,'/assignments/next')).status,404);
      assert.equal((await enqueue('bad-main',{payload:{...payload,branch:'main'}})).status,400);
      assert.equal((await enqueue('bad-repo',{payload:{...payload,repo:'outside/targets'}})).status,400);
      assert.equal((await enqueue('bad-path',{payload:{...payload,paths:['world/src/../.github/build.yml']}})).status,400);
      assert.equal((await enqueue('bad-extra',{payload:{...payload,command:'rm x'}})).status,400);
      assert.equal((await enqueue('normal')).status,200);
      assert.equal((await enqueue('winner',{priority:20})).status,200);
      assert.equal((await enqueue('blocked',{priority:100,requires:['unaccepted']})).status,200);
      const preview=(await call(operator,'/assignments/next')).json.assignment;
      assert.equal(preview.id,'winner');
      assert.deepEqual(preview.paths,[...payload.paths].sort());
      assert.deepEqual(preview.actions,{execute:false,write:false,merge:false,release:false});
      assert.equal((await call(worker,'/jobs/claim',{method:'POST',body:{worker:'studio-demo'}})).json.job,null);
      assert.equal((await call(operator,'/assignments/review',{method:'POST',body:{id:'normal'}})).status,409);
      assert.equal((await call(operator,'/assignments/review',{method:'POST',body:{id:'winner'}})).json.assignment.status,'operator-review-started');
      assert.equal((await call(operator,'/assignments/review',{method:'POST',body:{id:'winner'}})).status,409);
      assert.equal((await call(operator,'/assignments/next')).json.assignment.id,'normal');
      assert.equal((await call(operator,'/jobs/winner')).json.job.reviewedBy,OPERATOR);
    }finally{
      await new Promise(resolve=>app.operatorServer.close(resolve));
      await new Promise(resolve=>app.workerServer.close(resolve));
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});

const post=(base,path,body)=>call(base,path,{method:'POST',body});
const enqueueProbe=(base,id,extra={})=>post(base,'/jobs/enqueue',{id,type:'model-probe',...extra});
const close=server=>new Promise(resolve=>server.close(resolve));
async function until(read,predicate,ms=5000){
  const stop=performance.now()+ms;
  for(;;){
    const value=await read();
    if(predicate(value))return value;
    if(performance.now()>stop)throw Error('Timed out waiting for Studio Cloud fixture');
    await sleep(30);
  }
}

test('private waiter wakes on operator enqueue, skips parked assignment and general jobs, and respects a single model slot',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-worker-demand-'));
  const {app,operator,worker}=await start(dir);
  try{
    const payload={
      repo:'tggm803sc/tggm',branch:'builder/apartment-door',baseCommit:'a'.repeat(40),
      paths:['world/test/apartment.test.js','world/src/world/game/apartment-scene.js'],
      acceptance:['Walk through the 721 East doors using touch controls.'],
    };
    assert.equal((await post(operator,'/jobs/enqueue',{id:'parked',type:'assignment-draft',payload,priority:100})).status,200);
    assert.equal((await post(operator,'/jobs/enqueue',{id:'general',type:'general',priority:99})).status,200);
    const waiting=post(worker,'/jobs/claim',{worker:'worker-one',waitMs:8000,ttl:60000});
    await until(()=>app.status(),s=>s.dispatcher.workerWaiters===1);
    assert.equal((await post(worker,'/jobs/claim',{worker:'worker-one',waitMs:8000})).status,429);
    assert.equal((await enqueueProbe(operator,'first')).status,200);
    const first=await Promise.race([waiting,sleep(3000).then(()=>null)]);
    assert.equal(first?.json?.job?.id,'first');
    await enqueueProbe(operator,'second');
    const claim=await post(worker,'/jobs/claim',{worker:'worker-two'});
    assert.equal(claim.json.job,null);
    const follow=post(worker,'/jobs/claim',{worker:'worker-two',waitMs:8000});
    await until(()=>app.status(),s=>s.dispatcher.workerWaiters===1);
    const finished=await post(worker,'/jobs/finish',{id:'first',worker:'worker-one',attempt:1,evidence:{kind:'model-probe'}});
    assert.equal(finished.json.job.status,'review');
    assert.equal((await Promise.race([follow,sleep(3000).then(()=>null)]))?.json?.job?.id,'second');
    assert.equal((await call(operator,'/jobs/parked')).json.job.status,'queued');
    assert.equal((await call(operator,'/jobs/general')).json.job.status,'queued');
  }finally{await Promise.all([close(app.operatorServer),close(app.workerServer)]);await rm(dir,{recursive:true,force:true});}
});

test('rolling starts budget persists after restart and reopens at the sixty-second boundary',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-worker-budget-'));
  let time=100000;const options={now:()=>time,probeStartsPerMinute:1};
  let stack=await start(dir,options);
  try{
    const first=stack;
    await enqueueProbe(first.operator,'first');
    await enqueueProbe(first.operator,'second');
    assert.equal((await post(first.worker,'/jobs/claim',{worker:'worker-one'})).json.job.id,'first');
    await post(first.worker,'/jobs/finish',{id:'first',worker:'worker-one',attempt:1,evidence:{}});
    await Promise.all([close(first.app.operatorServer),close(first.app.workerServer)]);
    stack=await start(dir,options);
    time+=59999;
    assert.equal((await post(stack.worker,'/jobs/claim',{worker:'worker-two'})).json.job,null);
    time++;
    assert.equal((await post(stack.worker,'/jobs/claim',{worker:'worker-two'})).json.job.id,'second');
  }finally{await Promise.all([close(stack.app.operatorServer),close(stack.app.workerServer)]);await rm(dir,{recursive:true,force:true});}
});

test('the continuous worker drains two locally approved probes without an external scheduler',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-worker-continuous-'));
  const {app,operator,worker}=await start(dir);
  const calls=[];
  const ollama=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/api/tags')return res.end(JSON.stringify({models:[{name:'qwen2.5-coder:3b',size:100}]}));
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const request=JSON.parse(Buffer.concat(chunks).toString());
    calls.push(request);
    return res.end(JSON.stringify({response:'fixture result',eval_count:3}));
  });
  await new Promise(resolve=>ollama.listen(0,'127.0.0.1',resolve));
  const child=spawn(process.execPath,[fileURLToPath(new URL('../studio-cloud/worker.mjs',import.meta.url))],{
    env:{...process.env,TGG_STUDIO_URL:worker,TGG_OLLAMA_URL:'http://127.0.0.1:'+ollama.address().port,
      TGG_WORKER_ID:'studio-fixture',TGG_WORKER_MODEL:'qwen2.5-coder:3b'},stdio:'ignore',
  });
  const exited=once(child,'exit');
  try{
    await until(()=>app.status(),s=>s.dispatcher.workerWaiters===1);
    await enqueueProbe(operator,'first',{payload:{prompt:'first',maxTokens:9999}});
    await enqueueProbe(operator,'second',{payload:{prompt:'second'}});
    await until(()=>app.status(),s=>s.counts.review===2,4500);
    assert.deepEqual(calls.map(c=>c.prompt),['first','second']);
    assert.equal(calls[0].options.num_predict,256);
    assert.equal(calls[1].options.num_predict,120);
    assert.equal((await call(operator,'/jobs/first')).json.job.evidence.acceptance,'pending');
  }finally{
    if(child.exitCode===null)child.kill();
    await exited;
    await Promise.all([close(ollama),close(app.operatorServer),close(app.workerServer)]);
    await rm(dir,{recursive:true,force:true});
  }
});

test('operator reads do not create state, acquire writer locks, or rewrite committed history',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-studio-readonly-'));
  const {app,operator,worker}=await start(dir,{now:()=>1000});
  try{
    assert.equal((await call(operator,'/health',{login:null,xff:null})).status,200);
    assert.equal((await call(operator,'/status')).json.total,0);
    assert.equal((await call(operator,'/assignments/next')).status,200);
    assert.equal((await call(operator,'/jobs/read-only-test')).status,404);
    assert.deepEqual(await readdir(dir),[]);

    assert.equal((await call(operator,'/jobs/enqueue',{method:'POST',body:{id:'read-only-test',type:'model-probe'}})).status,200);
    assert.equal((await call(worker,'/workers/register',{method:'POST',body:{id:'fixture-worker',capabilities:['model-probe']}})).status,200);
    const paths=['queue.json','workers.json'].map(name=>join(dir,name));
    const fingerprints=()=>Promise.all(paths.map(async file=>{
      const {ino,mtimeNs,ctimeNs}=await stat(file,{bigint:true});
      return {ino,mtimeNs,ctimeNs,bytes:await readFile(file,'utf8')};
    }));
    const before=await fingerprints();
    await Promise.all(paths.map(file=>writeFile(file+'.lock','writer sentinel',{flag:'wx'})));
    assert.equal((await call(operator,'/health',{login:null,xff:null})).json.workerConnected,true);
    const status=await call(operator,'/status');
    assert.equal(status.status,200);
    assert.equal(status.json.total,1);
    assert.equal(status.json.dispatcher.queued,1);
    assert.equal((await call(operator,'/assignments/next')).status,200);
    const details=await call(operator,'/jobs/read-only-test');
    assert.equal(details.status,200);
    assert.equal(details.json.job.status,'queued');
    assert.deepEqual(await fingerprints(),before);
    assert.deepEqual(await Promise.all(paths.map(file=>readFile(file+'.lock','utf8'))),['writer sentinel','writer sentinel']);
    assert.deepEqual((await readdir(dir)).sort(),['queue.json','queue.json.lock','workers.json','workers.json.lock']);
  } finally {
    await Promise.all([new Promise(resolve=>app.operatorServer.close(resolve)),new Promise(resolve=>app.workerServer.close(resolve))]);
    await rm(dir,{recursive:true,force:true});
  }
});
