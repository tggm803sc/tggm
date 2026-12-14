import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {generateMasterToken,isMasterTokenFormat,requireMasterToken,LEGACY_TOKEN_HARD_SUNSET} from '../master-token.mjs';
import {enforceBranchOwnership} from '../core-store.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function fixture(t,policy={'git.bundle.import':'13'},workflowRun=null){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'connect-security-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const port=await freePort(),token=generateMasterToken(),base='http://127.0.0.1:'+port;
  // Only the fixture child intercepts the exact GitHub metadata GET. Relay requests stay real.
  const preload=workflowRun?[
    '--import=data:text/javascript;base64,'+Buffer.from(
      'const metadata='+JSON.stringify(workflowRun)+';const original=globalThis.fetch;'
      +'globalThis.fetch=(url,...options)=>String(url)==="https://api.github.com/repos/tggm803sc/tggm/actions/runs/42"'
      +'?Promise.resolve(Response.json(metadata)):original(url,...options);'
    ).toString('base64')
  ]:[];
  const child=spawn(process.execPath,[...preload,path.join(ROOT,'server.mjs')],{
    env:{...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),
      TGG_CONNECT_TOKEN:token,TGG_CONNECT_DATA:directory,TGG_CONNECT_LEGACY_TOKEN_MIGRATION:'0',
      TGG_CONNECT_APPROVED_GITHUB_WORKFLOWS:JSON.stringify(policy)},
    stdio:['ignore','pipe','pipe'],
  });
  let errors='';child.stderr.on('data',data=>errors+=data);
  t.after(()=>{if(child.exitCode===null)child.kill();});
  for(let attempt=0;attempt<100;attempt++){
    if(child.exitCode!==null)throw new Error('server_exited: '+errors);
    try{if((await fetch(base+'/health')).ok)return {base,port,token};}catch{}
    await new Promise(resolve=>setTimeout(resolve,75));
  }
  throw new Error('connect_server_timeout: '+errors);
}
function raw(port,host,origin){
  return new Promise((resolve,reject)=>{
    const headers={host};if(origin!==undefined)headers.origin=origin;
    const req=http.request({hostname:'127.0.0.1',port,path:'/health',headers},res=>{
      const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(chunks).toString())}));
    });req.on('error',reject);req.end();
  });
}
function envelope(operation,target_adapter,inputs,approval){
  return {schema:'tgg.connect.task.v1',task_id:crypto.randomUUID(),created_at:new Date().toISOString(),
    requested_by:'security-regression',project_id:'tgg-world',operation,target_adapter,
    inputs,
    idempotency_key:crypto.randomUUID(),approval:{required:approval,policy:'manual-operator-approval'}};
}
async function api(base,token,route,body){
  const response=await fetch(base+route,{method:body?'POST':'GET',
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:await response.json()};
}
test('master generator uses 32 cryptographically random bytes and explicit legacy migration',()=>{
  const generated=generateMasterToken();
  assert.ok(isMasterTokenFormat(generated));
  assert.equal(Buffer.from(generated.slice(4),'base64url').length,32);
  assert.equal(requireMasterToken(generated),'generated-format');
  assert.throws(()=>requireMasterToken('x'.repeat(64)),/requires_generated/);
  assert.throws(()=>requireMasterToken('x'.repeat(64),{allowLegacy:true}),/requires_generated/);
  assert.equal(requireMasterToken('x'.repeat(64),{allowLegacy:true,legacyUntil:'2027-01-01T00:00:00Z',now:Date.parse('2026-12-20T00:00:00Z')}),'legacy-migration');
  assert.throws(()=>requireMasterToken('x'.repeat(64),{allowLegacy:true,legacyUntil:'2027-02-01T00:00:00Z',now:Date.parse('2026-12-20T00:00:00Z')}),/requires_generated/);
  assert.throws(()=>requireMasterToken('x'.repeat(64),{allowLegacy:true,legacyUntil:LEGACY_TOKEN_HARD_SUNSET,now:Date.parse('2027-02-01T00:00:00Z')}),/requires_generated/);
  assert.equal(isMasterTokenFormat('tgm_'+'a'.repeat(43)),false);
});
test('reject rebinding Host and cross-site browser Origin before even public routes',async t=>{
  const {port}=await fixture(t);
  assert.equal((await raw(port,'attacker.example:'+port)).status,403);
  assert.equal((await raw(port,'127.0.0.1:'+port,'https://attacker.example')).status,403);
  assert.equal((await raw(port,'127.0.0.1:'+port,'http://localhost:'+port)).status,403);
  assert.equal((await raw(port,'127.0.0.1:'+port,'http://127.0.0.1:'+port)).status,200);
});
test('operator approval cannot be delegated to newly issued or legacy adapter credentials',async t=>{
  const {base,token}=await fixture(t);
  const created=await api(base,token,'/v1/credentials',{adapter_id:'freebuff',
    scopes:['tasks:read','tasks:write','tasks:approve'],projects:['tgg-world']});
  assert.equal(created.status,400);
  const scoped=await api(base,token,'/v1/credentials',{adapter_id:'freebuff',
    scopes:['tasks:read','tasks:write'],projects:['tgg-world']});
  assert.equal(scoped.status,201);
  const task=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/isolation',transfer_id:'fixture'},true));
  assert.equal(task.status,201);
  const denied=await api(base,scoped.data.token,'/v1/tasks/'+task.data.task.task_id+'/approve',{actor:'worker'});
  assert.equal(denied.status,403);
  const approved=await api(base,token,'/v1/tasks/'+task.data.task.task_id+'/approve',{actor:'operator'});
  assert.equal(approved.status,200);
  assert.equal(approved.data.task.approval.approved_by,'tgg-connect-master');
});
test('isolated worker branch targets are required and protected targets refused',async t=>{
  const {base,token}=await fixture(t);
  for(const inputs of [{target_branch:'main'},{target_branch:'star/other-agent'},
    {target_branch:'dot/world-private-device-candidate'},{}]){
    const response=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',inputs,true));
    assert.equal(response.status,403);
  }
  const allowed=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/isolated-import'},true));
  assert.equal(allowed.status,201);
});
test('forged GitHub success metadata fails closed and blocks a running code task',async t=>{
  const {base,token}=await fixture(t);
  const submitted=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/code',commit_sha:'a'.repeat(40),workflow_run_id:'42',workflow_id:'999'},true));
  assert.equal(submitted.status,201);
  const id=submitted.data.task.task_id;
  assert.equal((await api(base,token,'/v1/tasks/'+id+'/approve',{actor:'operator'})).status,200);
  const claim=await api(base,token,'/v1/tasks/'+id+'/claim',{adapter_id:'freebuff'});
  assert.equal(claim.status,200);
  const response=await api(base,token,'/v1/tasks/'+id+'/status',{status:'succeeded',claim_id:claim.data.task.claim_id,
    evidence:[{source:'server-github-actions-api',verification_id:id,conclusion:'success'},
      {source:'worker',sha256:'a'.repeat(64)}]});
  assert.equal(response.status,409);
  assert.equal((await api(base,token,'/v1/tasks/'+id)).data.task.status,'blocked');
});

test('unclassified Git and repository operations fail closed before capability checks',async t=>{
  assert.throws(()=>enforceBranchOwnership({operation:'git.force-push',target_adapter:'freebuff',inputs:{target_branch:'freebuff/ok'}}),/unclassified_repository_operation/);
  assert.throws(()=>enforceBranchOwnership({operation:'repository.write',target_adapter:'star',inputs:{target_branch:'star/ok'}}),/unclassified_repository_operation/);
  const {base,token}=await fixture(t);
  const response=await api(base,token,'/v1/tasks',envelope('git.force-push','freebuff',{target_branch:'freebuff/ok'},true));
  assert.equal(response.status,403);
});
test('server pins the code workflow and result instead of trusting task hints',async t=>{
  const {base,token}=await fixture(t);
  const make=inputs=>envelope('git.bundle.import','freebuff',{target_branch:'freebuff/check',...inputs},true);
  for(const hint of [{expected_workflow_id:'99'},{expected_event:'push'}]){
    const response=await api(base,token,'/v1/tasks',make(hint));
    assert.equal(response.status,400);
  }
  const response=await api(base,token,'/v1/tasks',{
    ...make({}),verification_policy:{workflow_id:'99',event:'push',conclusion:'neutral'}
  });
  assert.equal(response.status,201);
  assert.deepEqual(response.data.task.verification_policy,
    {workflow_id:'13',event:'pull_request',status:'completed',conclusion:'success'});
});
test('a code operation without server policy cannot enter the queue',async t=>{
  const {base,token}=await fixture(t,{});
  const response=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/check',expected_workflow_id:'13',expected_event:'pull_request'},true));
  assert.equal(response.status,400);
  assert.equal(response.data.error,'expected_github_workflow_policy_required');
});
test('worker outputs and evidence cannot forge server verification namespaces',async t=>{
  const {base,token}=await fixture(t);
  const submitted=await api(base,token,'/v1/tasks',envelope('artifact.verify','tgg-relay',{transfer_id:'fixture'},false));
  assert.equal(submitted.status,201);
  const id=submitted.data.task.task_id;
  const claim=await api(base,token,'/v1/tasks/'+id+'/claim',{adapter_id:'tgg-relay'});
  assert.equal(claim.status,200);
  const result=await api(base,token,'/v1/tasks/'+id+'/status',{status:'succeeded',claim_id:claim.data.task.claim_id,
    outputs:{verified_by_server:true,nested:{server_github_attestation:'fake'}},evidence:[{source:'worker',sha256:'a'.repeat(64)}]});
  assert.equal(result.status,400);
  assert.equal((await api(base,token,'/v1/tasks/'+id)).data.task.status,'running');
});

for(const [workflow,expected] of [[99,409],[13,200]]){
  test(workflow===99
    ?'unrelated green workflow cannot attest the same branch and commit'
    :'approved green workflow attests the same branch and commit',async t=>{
    const sha='a'.repeat(40), branch='freebuff/isolated-visual-check';
    const {base,token}=await fixture(t,{'git.bundle.import':'13'},{
      id:42,repository:{full_name:'tggm803sc/tggm'},head_sha:sha,head_branch:branch,
      status:'completed',conclusion:'success',event:'pull_request',workflow_id:workflow
    });
    const request=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
      {target_branch:branch,commit_sha:sha,workflow_run_id:'42'},true));
    assert.equal(request.status,201);
    const id=request.data.task.task_id;
    assert.equal((await api(base,token,'/v1/tasks/'+id+'/approve',{})).status,200);
    const claim=await api(base,token,'/v1/tasks/'+id+'/claim',{adapter_id:'freebuff'});
    assert.equal(claim.status,200);
    const reply=await api(base,token,'/v1/tasks/'+id+'/status',{
      status:'succeeded',claim_id:claim.data.task.claim_id,evidence:[{source:'worker',sha256:sha}]
    });
    assert.equal(reply.status,expected);
    const task=(await api(base,token,'/v1/tasks/'+id)).data.task;
    assert.equal(task.status,workflow===99?'blocked':'succeeded');
    const attestations=task.evidence.filter(item=>item.source==='server-github-actions-api');
    assert.equal(attestations.length,workflow===99?0:1);
    if(workflow===13)assert.equal(attestations[0].workflow_id,'13');
  });
}
