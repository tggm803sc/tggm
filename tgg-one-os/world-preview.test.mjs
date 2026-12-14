import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPreview} from './world-preview.mjs';
const full_name='tggm803sc/tggm', head='b4ac6f3c8d81bf29c7eea7acf0cadc72c1f487d8', branch='codex/world-opening-touch-frontage';
const pr={number:610,state:'open',draft:true,head:{sha:head,ref:branch,repo:{full_name}},base:{ref:'dot/world-close-moving-day-2b'}};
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

test('Opening Chapter QA matches the pinned candidate and never reuses an older pass',()=>{
  const qa={...run,id:5,workflow_id:450799365};
  assert.deepEqual(matchPreview(pr,[run],[artifact],[qa]).openingChapterQa,
    {status:'passed',runUrl:'https://github.com/tggm803sc/tggm/actions/runs/5'});
  const stale={...qa,head_sha:'c'.repeat(40)};
  assert.equal(matchPreview(pr,[run],[artifact],[stale]).openingChapterQa.status,'unavailable');
  const failing={...qa,id:6,conclusion:'failure'};
  assert.equal(matchPreview(pr,[run],[artifact],[qa,failing]).openingChapterQa.status,'not-passing');
  const moved={...pr,head:{...pr.head,sha:stale.head_sha}};
  const result=matchPreview(moved,[run],[artifact],[qa]);
  assert.equal(result.status,'unavailable');
  assert.equal(result.artifactUrl,undefined);
  assert.equal(result.openingChapterQa,undefined);
});
