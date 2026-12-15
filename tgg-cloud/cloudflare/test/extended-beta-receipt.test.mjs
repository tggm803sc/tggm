import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { adaptTrustedExtendedBeta as adapt } from '../src/extended-beta-receipt.mjs';
import { resolveExactTestedDownload as resolve } from '../src/index.mjs';

function fixture(){
 const build='ab'.repeat(20), repo=1388398924, runId=401, artifactId=749;
 const tarBytes=Buffer.from('synthetic tar stand-in; no game bytes');
 const digest=createHash('sha256').update(tarBytes).digest('hex');
 const checksumFile=digest+'  world-beta-dist.tar\n';
 const run={id:runId,workflow_id:444931651,path:'.github/workflows/tgg-world-extended-beta.yml',
  repository:{id:repo},head_repository:{id:repo},event:'workflow_dispatch',head_branch:'main',
  run_attempt:1,status:'completed',conclusion:'success',head_sha:build};
 const job=(jid,name,...steps)=>({id:jid,name,run_id:runId,run_attempt:1,head_sha:build,status:'completed',conclusion:'success',
  steps:steps.map(name=>({name,status:'completed',conclusion:'success'}))});
 const shard=(jid,input)=>job(jid,'Beta routes ('+input+')',
  'Verify and unpack the exact beta candidate','Play the assigned story and family garage routes');
 const jobs=[job(1,'Build exact beta candidate','Package the exact production bytes for both shards'),
  shard(2,'keyboard'),shard(3,'touch'),job(4,'continuous','Collect both shards and require all four routes to pass')];
 const artifact={id:artifactId,expired:false,name:'tgg-beta-build-'+build,workflow_run:{
  id:runId,repository_id:repo,head_repository_id:repo,head_branch:'main',head_sha:build}};
 return {requestedBuildRevision:build, run,jobs,artifact,tarBytes,checksumFile,digest};
}
test('measures exact fixture bytes and passes only the resulting receipt to authenticated HEAD matching',()=>{
 const x=fixture();
 const got=adapt(x);
 assert.deepEqual(got,{ok:true,receipt:{schema:'tgg.qa.artifact-test-receipt.v1',receiptId:'github-actions:401:1:749',status:'PASS',
  buildRevision:x.requestedBuildRevision,artifactSha256:x.digest,artifactBytes:x.tarBytes.length}});
 const p='/v1/artifacts/1d4f6da3-6549-4211-9a99-5bcc812b76e5/world-beta-dist.tar';
 const response=new Response(null,{headers:{'cache-control':'private, no-store','content-disposition':'attachment; filename="world-beta-dist.tar"',
  'x-tgg-build-sha':x.requestedBuildRevision,'x-tgg-sha256':x.digest,'content-length':String(x.tarBytes.length)}});
 assert.equal(resolve({buildRevision:x.requestedBuildRevision,downloadPath:p,trustedPassingReceipt:got.receipt,
  authenticatedHead:{requestPath:p,requestMethod:'HEAD',response}}).ok,true);
});
test('rejects PRs, non-main, foreign or retry runs, incomplete success and build mismatch',()=>{
 for(const change of [{event:'pull_request'},{head_branch:'draft'},{head_repository:{id:1}},{workflow_id:1},
  {run_attempt:2},{status:'in_progress'},{conclusion:'failure'},{head_sha:'1'.repeat(40)}]){
   const x=fixture();Object.assign(x.run,change);assert.deepEqual(adapt(x),{ok:false,error:'trusted_beta_run_required'});
 }
});
test('rejects missing, duplicated, skipped, stale or failed named checks',()=>{
 for(const alter of [x=>x.jobs.pop(),x=>x.jobs.push(x.jobs[1]),x=>x.jobs[2].conclusion='skipped',
  x=>x.jobs[2].run_id=5,x=>x.jobs[1].steps[0].conclusion='failure']){
   const x=fixture();alter(x);assert.deepEqual(adapt(x),{ok:false,error:'named_beta_checks_required'});
 }
});
test('rejects unbound or expired artifacts and measures content, never caller-supplied size or digest',()=>{
 for(const alter of [x=>x.artifact.expired=true,x=>x.artifact.workflow_run.id=5,x=>x.artifact.name='other']){
  const x=fixture();alter(x);assert.deepEqual(adapt(x),{ok:false,error:'run_bound_beta_artifact_required'});
 }
 let x=fixture(); x.tarBytes[0] ^= 1;
 assert.deepEqual(adapt(x),{ok:false,error:'tested_tar_hash_mismatch'});
 x=fixture();x.tarBytes=new Uint8Array();assert.deepEqual(adapt(x),{ok:false,error:'tested_tar_required'});
});
