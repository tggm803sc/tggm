import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStudioCloud } from '../studio-cloud/server.mjs';

const login='fixture@example.invalid';
async function listen(t,path,{allowProbeRevoke=false,now=()=>1000,grant=randomBytes(32),configured=true}={}) {
  const app=createStudioCloud({queuePath:join(path,'queue.json'),workersPath:join(path,'workers.json'),
    operatorLogins:[login],allowProbeRevoke,now,probeRevokeGrant:configured?grant:undefined});
  const listeners=[app.operatorServer,app.workerServer];
  for(const server of listeners) await new Promise((resolve,reject)=>{
    server.once('error',reject);server.listen(0,'127.0.0.1',resolve);
  });
  let closed=false;
  async function close(){
    if(closed)return;closed=true;
    await Promise.all(listeners.map(server=>new Promise(resolve=>{
      server.closeAllConnections();server.close(resolve);
    })));
  }
  t.after(close);
  const req=async (server,route,data,headers={})=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+route,{
      method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},
      body:data===undefined?undefined:typeof data==='string'?data:JSON.stringify(data)
    });
    return {code:r.status,body:await r.json()};
  };
  return {app,close,
    operator:(route,data,headers={})=>req(app.operatorServer,route,data,{'Tailscale-User-Login':login,'X-Forwarded-For':'192.0.2.4',...(route==='/jobs/revoke-probe'&&headers!==null?{'TGG-Probe-Revoke-Grant':grant.toString('base64url')}:{}),...headers}),
    worker:(route,data)=>req(app.workerServer,route,data), bare:(data)=>req(app.operatorServer,'/jobs/revoke-probe',data)};
}
async function folder(t) {
  const p=await mkdtemp(join(tmpdir(),'tgg-probe-revoke-'));
  t.after(()=>rm(p,{recursive:true,force:true}));
  return p;
}
test('default off, authenticated existing operator only, no arbitrary payload or worker-side action',async t=>{
  const p=await folder(t);
  const inactive=await listen(t,p);
  assert.equal((await inactive.operator('/jobs/revoke-probe',{id:'probe-a'})).code,405);
  await inactive.close();
  const unconfigured=await listen(t,p,{allowProbeRevoke:true,configured:false});
  assert.equal((await unconfigured.operator('/jobs/revoke-probe',{id:'probe-a'})).code,403);
  await unconfigured.close();
  const local=await listen(t,p,{allowProbeRevoke:true});
  await local.app.queue.seed([{id:'probe-a',type:'model-probe'}]);
  assert.equal((await local.operator('/jobs/revoke-probe',{id:'probe-a'},null)).code,403);
  for(const value of ['',randomBytes(32).toString('base64url'),'bad']) {
    const denied=await local.operator('/jobs/revoke-probe',{id:'probe-a'},{'TGG-Probe-Revoke-Grant':value});
    assert.deepEqual(denied,{code:403,body:{error:'Probe revoke grant required'}});
  }
  assert.equal((await local.operator('/jobs/revoke-probe',{id:'probe-a'},{'Content-Type':'text/plain'})).code,415);
  for(const wire of ['bad','"probe-a"','["probe-a"]','{"id":12}','{"id":"probe-a","id":"probe-b"}','{"id":"probe-a"} extra'])
    assert.equal((await local.operator('/jobs/revoke-probe',wire)).code,400);
  assert.equal((await local.app.queue.snapshot()).jobs.find(j=>j.id==='probe-a').status,'queued');
  assert.equal((await local.bare({id:'probe-a'})).code,401);
  assert.equal((await local.operator('/jobs/revoke-probe',{id:'probe-a'},{'Tailscale-Funnel-Request':'1'})).code,403);
  assert.equal((await local.operator('/jobs/revoke-probe',{id:'probe-a'},{'Tailscale-User-Login':'other@example.invalid'})).code,403);
  assert.equal((await local.operator('/jobs/revoke-probe',{id:'probe-a',command:'no'})).code,400);
  assert.equal((await local.worker('/jobs/revoke-probe',{id:'probe-a'})).code,404);
  await local.app.queue.seed([{id:'general-a',type:'general'}]);
  assert.equal((await local.operator('/jobs/revoke-probe',{id:'general-a'})).code,404);
  assert.equal((await local.app.queue.snapshot()).jobs[0].status,'queued');
});
test('duplicate revoke/seed and restart preserve a queued probe tombstone',async t=>{
  const p=await folder(t);
  const local=await listen(t,p,{allowProbeRevoke:true});
  await local.app.queue.seed([{id:'probe-a',type:'model-probe',payload:{prompt:'fixture-only'}}]);
  const [a,b]=await Promise.all([local.operator('/jobs/revoke-probe',{id:'probe-a'}),local.operator('/jobs/revoke-probe',{id:'probe-a'})]);
  assert.deepEqual([a.body.alreadyRevoked,b.body.alreadyRevoked].sort(),[false,true]);
  for(const x of [a,b]) {
    assert.deepEqual(Object.keys(x.body).sort(),['alreadyRevoked','draining','id','physicalCancellation','status']);
    assert.equal(x.body.physicalCancellation,false);
  }
  await local.close();
  const reopened=await listen(t,p,{allowProbeRevoke:true});
  await reopened.app.queue.seed([{id:'probe-a',type:'model-probe'}]);
  assert.equal((await reopened.app.queue.snapshot()).jobs.length,1);
  assert.equal((await reopened.worker('/jobs/claim',{worker:'fixture-worker'})).body.job,null);
  assert.equal((await reopened.operator('/jobs/revoke-probe',{id:'probe-a'})).body.alreadyRevoked,true);
});
test('revoked held lease cannot renew or record evidence; only a different probe can start after drain',async t=>{
  const p=await folder(t);
  let clock=1000;
  const local=await listen(t,p,{allowProbeRevoke:true,now:()=>clock});
  await local.app.queue.seed([{id:'running',type:'model-probe',priority:2},{id:'next',type:'model-probe'}]);
  const worker='fixture-worker';
  const {job}= (await local.worker('/jobs/claim',{worker,ttl:60000})).body;
  assert.equal(job.id,'running');
  const rv=await local.operator('/jobs/revoke-probe',{id:'running'});
  assert.equal(rv.body.draining,true);
  const held={id:job.id,worker,attempt:job.attempt};
  for(const action of ['lease','log','finish','requeue'])
    assert.notEqual((await local.worker('/jobs/'+action,{...held,evidence:{output:'fixture-only'},line:'fixture-only'})).code,200);
  assert.equal((await local.operator('/status')).body.dispatcher.draining,1);
  assert.equal((await local.worker('/jobs/claim',{worker:'fixture-other'})).body.job,null);
  clock+=180001;
  const next=(await local.worker('/jobs/claim',{worker:'fixture-other'})).body.job;
  assert.equal(next.id,'next');
  assert.equal((await local.app.queue.snapshot()).jobs[0].status,'revoked');
});
