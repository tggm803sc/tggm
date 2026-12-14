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
import {attestGithubRun} from '../workflow-policy.mjs';

const CONNECT_POLICY=Object.freeze({workflow_id:'441423100',path:'.github/workflows/tgg-connect.yml',event:'pull_request'});
const privatePolicy=()=>({'git.bundle.import':CONNECT_POLICY,'git.pull-request':CONNECT_POLICY,'git.pull-request.create':CONNECT_POLICY,'git.pull-request.update':CONNECT_POLICY});

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function fixture(t,{withPolicy=true,githubRuns=null}={}){

  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'connect-security-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const port=await freePort(),token=generateMasterToken(),base='http://127.0.0.1:'+port;
  const policyFile=path.join(directory,'private-workflow-policy.json');
  if(withPolicy)await fs.writeFile(policyFile,JSON.stringify(privatePolicy()),{mode:0o600});
  const env={...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),
    TGG_CONNECT_TOKEN:token,TGG_CONNECT_DATA:directory,TGG_CONNECT_LEGACY_TOKEN_MIGRATION:'0'};
  delete env.TGG_CONNECT_GITHUB_VERIFY_TOKEN;
  delete env.TGG_CONNECT_WORKFLOW_POLICY_FILE;
  if(withPolicy)env.TGG_CONNECT_WORKFLOW_POLICY_FILE=policyFile;
  const argv=[];
  if(githubRuns){
    const preload=path.join(directory,'mock-github.mjs');
    const source=[
      'const mock='+JSON.stringify(githubRuns)+';',
      'const original=globalThis.fetch;',
      'globalThis.fetch=async (input,options)=>{',
      '  const prefix="https://api.github.com/repos/tggm803sc/tggm/actions/runs/";',
      '  const url=String(input);',
      '  if(url.startsWith(prefix)){',
      '    const id=url.slice(prefix.length);',
      '    if(/^[0-9]+$/.test(id))return new Response(JSON.stringify(mock[id]||{}),{status:200,headers:{"content-type":"application/json"}});',
      '  }',
      '  return original(input,options);',
      '};'
    ].join(String.fromCharCode(10));
    await fs.writeFile(preload,source,{mode:0o600});
    argv.push('--import',preload);
  }
  const child=spawn(process.execPath,[...argv,path.join(ROOT,'server.mjs')],{
    env,
    stdio:['ignore','pipe','pipe'],
  });
  let errors='';child.stderr.on('data',data=>errors+=data);
  t.after(()=>{if(child.exitCode===null)child.kill();});
  for(let attempt=0;attempt<100;attempt++){
    if(child.exitCode!==null)throw new Error('server_exited: '+errors);
    try{if((await fetch(base+'/health')).ok)return {base,port,token,directory};}catch{}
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
    {target_branch:'dot/world-private-device-candidate'},
    {target_branch:'freebuff/safe',branch:'main'},
    {target_branch:'freebuff/safe',branch:'star/other-agent'},
    {target_branch:'freebuff/safe',branch:'freebuff/different'},
    {}]){
    const response=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',inputs,true));
    assert.equal(response.status,403);
  }
  const allowed=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/isolated-import'},true));
  assert.equal(allowed.status,201);
  const matching=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/identical',branch:'freebuff/identical'},true));
  assert.equal(matching.status,201);
});
test('forged GitHub success metadata fails closed and blocks a running code task',async t=>{
  const {base,token}=await fixture(t);
  const submitted=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/code',commit_sha:'a'.repeat(40),workflow_run_id:'42'},true));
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
test('task callers cannot override server workflow policy; no policy fails closed',async t=>{
  const {base,token}=await fixture(t);
  for(const supplied of [
    {expected_workflow_id:'999'}, {expected_event:'push'}, {workflow_id:'999'},
    {workflow_path:'.github/workflows/docs-lint.yml'}
  ]){
    const result=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
      {target_branch:'freebuff/override',...supplied},true));
    assert.equal(result.status,403);
    assert.equal(result.data.error,'workflow_policy_violation');
  }
  const policyFree=await fixture(t,{withPolicy:false});
  const result=await api(policyFree.base,policyFree.token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/no-policy'},true));
  assert.equal(result.status,403);
  assert.equal(result.data.error,'workflow_policy_violation');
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

test('unrelated green GitHub workflow on the same SHA and branch cannot attest a mutation',async t=>{
  const task={task_id:crypto.randomUUID(),operation:'git.bundle.import',
    inputs:{commit_sha:'a'.repeat(40),target_branch:'freebuff/isolated',workflow_run_id:'42'}};
  const good={id:42,repository:{full_name:'tggm803sc/tggm'},head_sha:'a'.repeat(40),
    head_branch:'freebuff/isolated',workflow_id:441423100,path:'.github/workflows/tgg-connect.yml',
    status:'completed',conclusion:'success',event:'pull_request'};
  const greenUnrelated={...good,workflow_id:436558630,path:'.github/workflows/tgg-deploy-check.yml'};
  assert.throws(()=>attestGithubRun(task,CONNECT_POLICY,greenUnrelated),/github_evidence_mismatch/);
  assert.equal(attestGithubRun(task,CONNECT_POLICY,good).workflow_path,CONNECT_POLICY.path);
  const {base,token}=await fixture(t,{githubRuns:{'42':greenUnrelated,'43':{...good,id:43}}});
  const inputs={target_branch:'freebuff/isolated',commit_sha:'a'.repeat(40),workflow_run_id:'42'};
  const created=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',inputs,true));
  assert.equal(created.status,201);
  const id=created.data.task.task_id;
  assert.deepEqual(created.data.task.workflow_policy,CONNECT_POLICY);
  assert.equal((await api(base,token,'/v1/tasks/'+id+'/approve',{actor:'spoof'})).status,200);
  const claim=await api(base,token,'/v1/tasks/'+id+'/claim',{adapter_id:'freebuff'});
  assert.equal(claim.status,200);
  const rejected=await api(base,token,'/v1/tasks/'+id+'/status',{
    status:'succeeded',claim_id:claim.data.task.claim_id,evidence:[{source:'worker',sha256:'a'.repeat(64)}]});
  assert.equal(rejected.status,409);
  assert.equal(rejected.data.task.status,'blocked');

  const accepted=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {...inputs,workflow_run_id:'43'},true));
  assert.equal(accepted.status,201);
  const acceptedId=accepted.data.task.task_id;
  assert.equal((await api(base,token,'/v1/tasks/'+acceptedId+'/approve',{})).status,200);
  const acceptedClaim=await api(base,token,'/v1/tasks/'+acceptedId+'/claim',{adapter_id:'freebuff'});
  assert.equal(acceptedClaim.status,200);
  const completed=await api(base,token,'/v1/tasks/'+acceptedId+'/status',{
    status:'succeeded',claim_id:acceptedClaim.data.task.claim_id,
    outputs:{imported:true,commit:'a'.repeat(40),target_branch:'freebuff/isolated'},
    evidence:[{type:'git.branch.imported',commit:'a'.repeat(40),sha256:'a'.repeat(64)}]});
  assert.equal(completed.status,200);
  assert.equal(completed.data.task.status,'succeeded');
  assert.equal(completed.data.task.evidence.some(x=>x.source==='server-github-actions-api'),true);
});
test('old task records without the exact current server policy cannot be approved or claimed',async t=>{
  const {base,token,directory}=await fixture(t);
  const created=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:'freebuff/stale'},true));
  assert.equal(created.status,201);
  const id=created.data.task.task_id;
  const file=path.join(directory,'core','tasks',id+'.json');
  const old=JSON.parse(await fs.readFile(file,'utf8'));
  delete old.workflow_policy;
  await fs.writeFile(file,JSON.stringify(old),{mode:0o600});
  const denied=await api(base,token,'/v1/tasks/'+id+'/approve',{});
  assert.equal(denied.status,403);
  assert.equal(denied.data.error,'workflow_policy_violation');
  old.status='queued';
  old.approval.approved=true;
  await fs.writeFile(file,JSON.stringify(old),{mode:0o600});
  const claim=await api(base,token,'/v1/tasks/'+id+'/claim',{adapter_id:'freebuff'});
  assert.equal(claim.status,403);
  assert.equal(claim.data.error,'workflow_policy_violation');
});

test('all classified code mutations require master approval even when operation name is not a sensitive keyword',async t=>{
  const {base,token}=await fixture(t);
  for(const operation of ['git.pull-request','git.pull-request.create','git.pull-request.update']){
    const response=await api(base,token,'/v1/tasks',envelope(operation,'freebuff',
      {target_branch:'freebuff/isolated-code-review'},false));
    assert.equal(response.status,403);
    assert.equal(response.data.error,'approval_required_by_policy');
  }
});

test('git.bundle.import cannot succeed with green CI for a different imported commit',async t=>{
  const commit='a'.repeat(40),branch='freebuff/actual-output-check';
  const {base,token}=await fixture(t,{githubRuns:{'44':{
    id:44,repository:{full_name:'tggm803sc/tggm'},head_sha:commit,head_branch:branch,
    workflow_id:441423100,path:'.github/workflows/tgg-connect.yml',
    status:'completed',conclusion:'success',event:'pull_request'
  }}});
  const submitted=await api(base,token,'/v1/tasks',envelope('git.bundle.import','freebuff',
    {target_branch:branch,commit_sha:commit,workflow_run_id:'44'},true));
  assert.equal(submitted.status,201);
  const id=submitted.data.task.task_id;
  assert.equal((await api(base,token,'/v1/tasks/'+id+'/approve',{})).status,200);
  const claimed=await api(base,token,'/v1/tasks/'+id+'/claim',{adapter_id:'freebuff'});
  assert.equal(claimed.status,200);
  const mismatch='b'.repeat(40);
  const denied=await api(base,token,'/v1/tasks/'+id+'/status',{
    status:'succeeded',claim_id:claimed.data.task.claim_id,
    outputs:{imported:true,commit:mismatch,target_branch:branch},
    evidence:[{type:'git.branch.imported',commit:mismatch,sha256:'a'.repeat(64)}]
  });
  assert.equal(denied.status,409);
  assert.equal(denied.data.error,'github_evidence_unverified');
  assert.equal(denied.data.task.status,'blocked');
  assert.equal(denied.data.task.evidence.some(x=>x.source==='server-github-actions-api'),false);
});
