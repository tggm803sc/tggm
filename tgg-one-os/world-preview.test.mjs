import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPreview,matchExtendedBeta} from './world-preview.mjs';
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

test('Extended Beta binds both checksum checks to the approved run and one candidate archive',()=>{
  const runId=49224224869, runnerHead='830e415a0b6c2d74a073068a8f7bd14974d419ba';
  const beta={id:runId,workflow_id:444931651,head_sha:runnerHead,
    head_branch:'codex/verify-610-extended-beta-b4ac6f3',head_repository:{full_name},
    event:'pull_request',status:'completed',conclusion:'success'};
  const jobs=[
    ['Build exact beta candidate','Package the exact production bytes for both shards'],
    ['Beta routes (keyboard)','Verify and unpack the exact beta candidate'],
    ['Beta routes (touch)','Verify and unpack the exact beta candidate'],
    ['continuous','Collect both shards and require all four routes to pass'],
  ].map(([name,step])=>({name,run_id:runId,status:'completed',conclusion:'success',
    steps:[{name:step,conclusion:'success'}]}));
  const build={...artifact,name:'tgg-beta-build-'+head,workflow_run:{id:runId,head_sha:runnerHead}};
  const report={...build,id:3,name:'tgg-world-extended-beta-'+head};
  const result=matchExtendedBeta(beta,jobs,[build,report]);
  assert.equal(result.status,'passed');
  assert.equal(result.head,head);
  assert.equal(result.keyboard,'passed');
  assert.equal(result.touch,'passed');
  assert.equal(result.sharedBuild.artifactId,build.id);
  assert.match(result.evidenceUrl,/runs\/49224224869\/artifacts\/3$/);
  assert.equal(matchExtendedBeta({...beta,head_sha:head},jobs,[build,report]).status,'unavailable');
  assert.equal(matchExtendedBeta(beta,jobs.filter(job=>job.name!=='Beta routes (touch)'),[build,report]).status,'unavailable');
  const wrongBuild={...build,workflow_run:{...build.workflow_run,id:runId+1}};
  assert.equal(matchExtendedBeta(beta,jobs,[wrongBuild,report]).sharedBuild,undefined);
});
