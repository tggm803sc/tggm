import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStudioCloud} from '../studio-cloud/server.mjs';

const OPERATOR='operator@example.com';

async function start(dir){
  const app=createStudioCloud({queuePath:join(dir,'queue.json'),workersPath:join(dir,'workers.json'),operatorLogins:[OPERATOR]});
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
