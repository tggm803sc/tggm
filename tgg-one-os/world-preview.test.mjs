import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPreview} from './world-preview.mjs';
const full_name='tggm803sc/tggm', head='a'.repeat(40), branch='dot/world-close-moving-day-2b';
const pr={number:561,state:'open',draft:true,head:{sha:head,ref:branch,repo:{full_name}},base:{ref:'main'}};
const run={id:1,workflow_id:443377167,event:'pull_request',head_sha:head,head_branch:branch,status:'completed',conclusion:'success'};
const artifact={id:2,name:'tgg-live-preview',expired:false,expires_at:'2099-01-01',size_in_bytes:100,
  digest:'sha256:'+'b'.repeat(64),workflow_run:{id:1,head_sha:head,head_branch:branch}};
test('current exact preview exposes a GitHub download, not a release',()=>{
  const result=matchPreview(pr,[run],[artifact]);
  assert.equal(result.status,'download-available');
  assert.match(result.artifactUrl,/actions\/runs\/1\/artifacts\/2$/);
});
test('wrong commit, workflow or fork is never linked',()=>{
  for(const invalid of [{...run,head_sha:'c'.repeat(40)},{...run,workflow_id:99}])
    assert.equal(matchPreview(pr,[invalid],[artifact]).artifactUrl,undefined);
  assert.equal(matchPreview({...pr,head:{...pr.head,repo:{full_name:'other/repo'}}},[run],[artifact]).artifactUrl,undefined);
});
test('a newer failing run never falls back to a prior green pilot',()=>{
  assert.equal(matchPreview(pr,[run,{...run,id:3,conclusion:'failure'}],[artifact]).status,'build-not-passing');
});
test('expired, wrong run, missing hash and duplicate artifacts fail closed',()=>{
  for(const list of [[{...artifact,expired:true}],[{...artifact,digest:null}],
    [{...artifact,workflow_run:{...artifact.workflow_run,id:9}}],[artifact,{...artifact,id:3}]])
    assert.equal(matchPreview(pr,[run],list).status,'no-current-artifact');
});
