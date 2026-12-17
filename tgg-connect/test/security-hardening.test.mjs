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
import {attestGithubRun,attestGithubDraftCreation,attestGithubDraftArtifact,assertPrivateSandboxIdentity,requireTaskWorkflowPolicy} from '../workflow-policy.mjs';

const CONNECT_POLICY=Object.freeze({workflow_id:'441423100',path:'.github/workflows/tgg-connect.yml',event:'pull_request'});
const DRAFT_POLICY=Object.freeze({...CONNECT_POLICY,base_branch:'main',draft_author:'connect-fixture[bot]'});
const privatePolicy=()=>({'git.bundle.import':CONNECT_POLICY,'git.pull-request':CONNECT_POLICY,'git.pull-request.create':DRAFT_POLICY,'git.pull-request.update':CONNECT_POLICY});

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function fixture(t,{withPolicy=true,githubRuns=null,githubPulls={},githubOutcomes={},sandbox=null}={}){

  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'connect-security-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const port=await freePort(),token=generateMasterToken(),base='http://127.0.0.1:'+port;
  const policyFile=path.join(directory,'private-workflow-policy.json');
  if(withPolicy)await fs.writeFile(policyFile,JSON.stringify({...privatePolicy(),...(sandbox?{sandbox_target:sandbox}:{})}),{mode:0o600});
  const env={...process.env,TGG_CONNECT_HOST:'127.0.0.1',TGG_CONNECT_PORT:String(port),
    TGG_CONNECT_TOKEN:token,TGG_CONNECT_DATA:directory,TGG_CONNECT_LEGACY_TOKEN_MIGRATION:'0'};
  delete env.TGG_CONNECT_GITHUB_VERIFY_TOKEN;
  delete env.TGG_CONNECT_WORKFLOW_POLICY_FILE;
  if(withPolicy)env.TGG_CONNECT_WORKFLOW_POLICY_FILE=policyFile;
  const argv=[];
  if(githubRuns){
    const preload=path.join(directory,'mock-github.mjs');
    const source=[
      'const mock='+JSON.stringify({runs:githubRuns,pulls:githubPulls,outcomes:githubOutcomes})+';',
      'const original=globalThis.fetch;',
      'globalThis.fetch=async (input,options)=>{',
      '  const root='+JSON.stringify('https://api.github.com/repos/'+(sandbox?.repository||'tggm803sc/tggm'))+';',
      '  const prefix=root+"/";',
      '  const url=String(input);',
      '  if(url===root)return Response.json(mock.outcomes.repository||{}, {status:mock.outcomes.repository?200:404});',
      '  if(url.startsWith(prefix)){',
      '    const suffix=url.slice(prefix.length);',
      '    const route=suffix.split("/");',
      '    const data=mock.outcomes[suffix]??(route[0]==="actions"&&route[1]==="runs"&&route.length===3?mock.runs[route[2]]:route[0]==="pulls"&&route.length===2?mock.pulls[route[1]]:null);',
      '    const now=new Date(Math.floor(Date.now()/1000)*1000).toISOString();',
      '    return new Response(JSON.stringify(data||{}).replaceAll("__FRESH_FIXTURE_TIME__",now),{status:data?200:404,headers:{"content-type":"application/json"}});',
      '  }',
      '  if(url.startsWith("https://api.github.com/"))throw Error("Unexpected GitHub fixture route");',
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

test('pinned workflow mismatch is rejected and green CI cannot prove a local import',async t=>{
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
  assert.equal(completed.status,409);
  assert.equal(completed.data.task.status,'blocked');
  assert.equal(completed.data.task.evidence.some(x=>x.source==='server-github-actions-api'),false);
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

test('git.bundle.import cannot succeed from GitHub workflow metadata',async t=>{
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

function draftOutcomeFixture(taskId,time,repo={full_name:'tggm803sc/tggm'}){
  const sha='c'.repeat(40),branch='star/draft-outcome-fixture';
  const run={id:45,repository:repo,head_repository:repo,head_sha:sha,head_branch:branch,
    workflow_id:441423100,path:CONNECT_POLICY.path,status:'completed',conclusion:'success',event:'pull_request',
    created_at:time,run_started_at:time,pull_requests:[{number:71,head:{repo:{id:repo.id}},base:{repo:{id:repo.id}}}]};
  const pr={number:71,state:'open',draft:true,merged:false,changed_files:1,user:{login:DRAFT_POLICY.draft_author},
    head:{repo,ref:branch,sha},base:{repo,ref:'main'},body:'Synthetic draft\nTGG-CONNECT-TASK: '+taskId,created_at:time};
  const file='docs/disposable-release-review.md',body=Buffer.from('approved one-file test fixture\n');
  const expected={commit_sha:sha,target_branch:branch,changed_file:{path:file,sha256:crypto.createHash('sha256').update(body).digest('hex')},
    reviewed_artifact_sha256:'e'.repeat(64)};
  const content={type:'file',path:file,sha:'d'.repeat(40),size:body.length,encoding:'base64',content:body.toString('base64')};
  const files=[{filename:file,sha:content.sha,status:'modified'}];
  const artifacts={total_count:1,artifacts:[{id:12,name:'tgg-connect-'+taskId+'-'+sha,expired:false,
    expires_at:'2999-12-31T00:00:00Z',created_at:time,digest:'sha256:'+expected.reviewed_artifact_sha256,
    size_in_bytes:512,workflow_run:{id:45,head_sha:sha,head_branch:branch,repository_id:repo.id,head_repository_id:repo.id}}]};
  return {run,pr,sha,branch,expected,content,files,artifacts};
}
test('server-verifiable draft creation requires fresh workflow, exact scope, owner and task binding',()=>{
  const id=crypto.randomUUID(),time='2026-12-12T10:00:02Z',now=Date.parse('2026-12-12T10:00:30Z');
  const {run,pr,sha,branch}=draftOutcomeFixture(id,time);
  const task={task_id:id,operation:'git.pull-request.create',inputs:{commit_sha:sha,target_branch:branch},
    approval:{approved:true,approved_at:'2026-12-12T10:00:01.500Z'}};
  const ids={run:'45',number:'71'};
  const verify=(r,p)=>attestGithubDraftCreation(task,DRAFT_POLICY,r,p,ids,now);
  assert.deepEqual(verify(run,pr).output,{repository:'tggm803sc/tggm',pull_request_number:71,draft:true,
    head_sha:sha,target_branch:branch,base_branch:'main',author:DRAFT_POLICY.draft_author});
  assert.throws(()=>verify({...run,created_at:'2026-12-12T10:00:01Z'},pr),/github_evidence_freshness_mismatch/);
  assert.throws(()=>verify(run,{...pr,created_at:'2026-12-12T10:00:01Z'}),/github_evidence_freshness_mismatch/);
  assert.throws(()=>verify({...run,head_repository:{full_name:'other/tggm'}},pr),/github_evidence_freshness_mismatch/);
  assert.throws(()=>verify({...run,pull_requests:[]},pr),/github_outcome_mismatch/);
  for(const changed of [{draft:false},{merged:true},{state:'closed'},{user:{login:'different-author'}},{body:'Unbound draft'},
    {head:{...pr.head,sha:'b'.repeat(40)}},{base:{...pr.base,ref:'not-approved'}}]){
    assert.throws(()=>verify(run,{...pr,...changed}),/github_outcome_mismatch/);
  }
});

test('approved artifact receipt checks archived bytes and immutable one-file outcome',()=>{
  const taskId=crypto.randomUUID(),time='2026-12-12T10:00:02Z',now=Date.parse('2026-12-12T10:00:30Z');
  const {run,pr,expected,artifacts,files,content}=draftOutcomeFixture(taskId,time);
  const task={task_id:taskId,operation:'git.pull-request.create',inputs:expected,
    approval:{approved:true,approved_at:'2026-12-12T10:00:01Z'}};
  const ids={run:'45',number:'71'},draft=attestGithubDraftCreation(task,DRAFT_POLICY,run,pr,ids,now);
  const verify=(a,f=files,c=content)=>attestGithubDraftArtifact(task,draft,ids,a,f,c,now);
  const original=artifacts.artifacts[0];
  assert.equal(verify(artifacts).output.changed_file_sha256,expected.changed_file.sha256);
  assert.throws(()=>verify({total_count:0,artifacts:[]}),/github_artifact_metadata_mismatch/);
  assert.throws(()=>verify({total_count:2,artifacts:[original,original]}),/github_artifact_metadata_mismatch/);
  for(const changed of [{digest:'sha256:'+'f'.repeat(64)},{digest:null},{expired:true},{name:'different-task'},
    {workflow_run:{...original.workflow_run,head_sha:'b'.repeat(40)}}]){
    assert.throws(()=>verify({total_count:1,artifacts:[{...original,...changed}]}),/github_artifact_metadata_mismatch/);
  }
  assert.throws(()=>verify(artifacts,[...files,...files]),/github_changed_file_mismatch/);
  assert.throws(()=>verify(artifacts,files,{...content,content:Buffer.alloc(content.size,0x61).toString('base64')}),/github_changed_file_mismatch/);
});
const PRIVATE_REPO={full_name:'fixture-owner/private-proof-sandbox',id:982001,private:true,visibility:'private'};
for(const mode of ['public default','private sandbox','mismatched sandbox'])test('relay enforces exact repository and output proof ('+mode+')',async t=>{
  const sandboxMode=mode!=='public default',badIdentity=mode==='mismatched sandbox';
  const taskId=crypto.randomUUID();
  const {run,pr,sha,expected,artifacts,files,content}=draftOutcomeFixture(taskId,'__FRESH_FIXTURE_TIME__',sandboxMode?PRIVATE_REPO:undefined);
  const {base,token}=await fixture(t,{sandbox:sandboxMode?{repository:PRIVATE_REPO.full_name,repository_id:PRIVATE_REPO.id}:null,
    githubRuns:{'45':run},githubPulls:{'71':pr},githubOutcomes:{repository:badIdentity?{...PRIVATE_REPO,id:999}:PRIVATE_REPO,
    'actions/runs/45/artifacts?per_page=100':artifacts,'pulls/71/files?per_page=2':files,
    ['contents/'+expected.changed_file.path+'?ref='+sha]:content}});
  const registered=await api(base,token,'/v1/adapters',{schema:'tgg.connect.adapter.v1',adapter_id:'star',
    display_name:'Fixture Adapter',version:'1.0.0',runtime:'fixture',capabilities:['git.pull-request.create'],
    auth_modes:['scoped-adapter-token'],scopes:['project:*'],limits:{}});
  assert.equal(registered.status,201);
  if(sandboxMode){
    const unrelated=await api(base,token,'/v1/tasks',envelope('git.pull-request.create','star',
      {...expected,repository:'tggm803sc/tggm'},true));
    assert.equal(unrelated.status,403);
    assert.equal(unrelated.data.error,'workflow_policy_violation');
  }
  const created=await api(base,token,'/v1/tasks',{...envelope('git.pull-request.create','star',
    expected,true),task_id:taskId});
  assert.equal(created.status,201);
  assert.equal(created.data.task.workflow_policy.sandbox_repository,sandboxMode?PRIVATE_REPO.full_name:undefined);
  assert.equal(created.data.task.workflow_policy.sandbox_repository_id,sandboxMode?PRIVATE_REPO.id:undefined);
  const approval=await api(base,token,'/v1/tasks/'+taskId+'/approve',{});
  assert.equal(approval.status,200);
  const claim=await api(base,token,'/v1/tasks/'+taskId+'/claim',{adapter_id:'star'});
  assert.equal(claim.status,200);
  const next=(Math.floor(Date.parse(approval.data.task.approval.approved_at)/1000)+1)*1000;
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,next-Date.now())+20));
  const result=await api(base,token,'/v1/tasks/'+taskId+'/status',{status:'succeeded',claim_id:claim.data.task.claim_id,
    outputs:{run_id:45,pull_request_number:71,title:'receipt hint only'},evidence:[{source:'worker',note:'not an attestation'}]});
  if(badIdentity){
    assert.equal(result.status,409);
    assert.equal(result.data.error,'github_evidence_unverified');
    assert.equal(result.data.task.status,'blocked');
    assert.deepEqual(result.data.task.evidence,[]);
    return;
  }
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(result.data.task.status,'succeeded');
  assert.equal(result.data.task.outputs.pull_request_number,71);
  assert.equal(result.data.task.outputs.repository,sandboxMode?PRIVATE_REPO.full_name:'tggm803sc/tggm');
  assert.equal(result.data.task.evidence[0].repository_id,sandboxMode?PRIVATE_REPO.id:undefined);
  assert.equal(result.data.task.outputs.title,undefined);
  assert.equal(result.data.task.outputs.artifact_sha256,expected.reviewed_artifact_sha256);
  assert.equal(result.data.task.outputs.changed_file_sha256,expected.changed_file.sha256);
  assert.equal(result.data.task.evidence.length,1);
  assert.equal(result.data.task.evidence[0].outcome,'draft_pull_request');
});

test('private sandbox verification binds visibility and stable repository identity across evidence',()=>{
  const policy={...DRAFT_POLICY,sandbox_repository:PRIVATE_REPO.full_name,sandbox_repository_id:PRIVATE_REPO.id};
  assert.doesNotThrow(()=>assertPrivateSandboxIdentity(policy,PRIVATE_REPO));
  for(const repo of [{...PRIVATE_REPO,id:999},{...PRIVATE_REPO,private:false,visibility:'public'},
    {...PRIVATE_REPO,visibility:'internal'},{...PRIVATE_REPO,full_name:'tggm803sc/tggm'}]){
    assert.throws(()=>assertPrivateSandboxIdentity(policy,repo),/github_private_repository_mismatch/);
  }
  const taskId=crypto.randomUUID(),time='2026-12-12T10:00:02Z',now=Date.parse('2026-12-12T10:00:30Z');
  const {run,pr,expected,artifacts,files,content}=draftOutcomeFixture(taskId,time,PRIVATE_REPO);
  const task={task_id:taskId,operation:'git.pull-request.create',inputs:expected,
    approval:{approved:true,approved_at:'2026-12-12T10:00:01Z'}};
  const ids={run:'45',number:'71'};
  assert.throws(()=>attestGithubDraftCreation(task,policy,{...run,repository:{...PRIVATE_REPO,id:999}},pr,ids,now),/github_evidence_mismatch/);
  assert.throws(()=>attestGithubDraftCreation(task,policy,run,{...pr,base:{...pr.base,repo:{...PRIVATE_REPO,id:999}}},ids,now),/github_outcome_mismatch/);
  const draft=attestGithubDraftCreation(task,policy,run,pr,ids,now);
  const artifact=artifacts.artifacts[0];
  assert.throws(()=>attestGithubDraftArtifact(task,draft,ids,{total_count:1,
    artifacts:[{...artifact,workflow_run:{...artifact.workflow_run,head_repository_id:999}}]},files,content,now),/github_artifact_metadata_mismatch/);
});

test('an admitted proof cannot change repository when private authority changes',()=>{
  const operation='git.pull-request.create';
  const sandbox={...DRAFT_POLICY,sandbox_repository:PRIVATE_REPO.full_name,sandbox_repository_id:PRIVATE_REPO.id};
  const task={operation,workflow_policy:{...sandbox}};
  assert.equal(requireTaskWorkflowPolicy(task,{[operation]:sandbox}),sandbox);
  assert.throws(()=>requireTaskWorkflowPolicy(task,{[operation]:DRAFT_POLICY}),/workflow_policy_violation/);
  assert.throws(()=>requireTaskWorkflowPolicy(task,{[operation]:{...sandbox,sandbox_repository:'fixture-owner/other'}}),/workflow_policy_violation/);
  assert.throws(()=>requireTaskWorkflowPolicy(task,{[operation]:{...sandbox,sandbox_repository_id:999}}),/workflow_policy_violation/);
  const historical={operation,workflow_policy:{...DRAFT_POLICY}};
  assert.equal(requireTaskWorkflowPolicy(historical,{[operation]:DRAFT_POLICY}),DRAFT_POLICY);
  assert.throws(()=>requireTaskWorkflowPolicy(historical,{[operation]:sandbox}),/workflow_policy_violation/);
});
