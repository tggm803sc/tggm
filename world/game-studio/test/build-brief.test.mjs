import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBuildBrief, readDraftBuild } from '../src/build-brief.mjs';

const repo = 'tggm803sc/tggm';
const head = 'a'.repeat(40);
const future = '2027-01-01T00:00:00Z';
const pr = {number:531,state:'open',draft:true,head:{sha:head,ref:'dot/test',repo:{full_name:repo}},base:{repo:{full_name:repo}}};
const run = {id:99,created_at:'2026-12-13T14:00:00Z',head_sha:head,head_branch:pr.head.ref,event:'pull_request',path:'.github/workflows/tgg-live-preview.yml',head_repository:{full_name:repo},status:'completed',conclusion:'success',pull_requests:[{number:531}]};
const artifact = {id:102,name:'tgg-live-preview',expired:false,size_in_bytes:10000,expires_at:future};
const check = (config={}) => {
  const calls=[];
  let pullReads=0;
  const fetcher = async (url, init) => {
    assert.match(url, /^https:\/\/api\.github\.com\/repos\/tggm803sc\/tggm\//);
    assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');
    calls.push(url);
    if (url.endsWith('/pulls/531')) {
      pullReads++;
      return Response.json(pullReads===2&&config.next ? config.next : config.pr??pr);
    }
    if (url.includes('/workflows/')) return Response.json({workflow_runs:config.runs??[run]});
    if (url.includes('/artifacts')) return Response.json({artifacts:config.artifacts??[artifact]});
    throw new Error('Unexpected lookup');
  };
  return {calls, result:readDraftBuild(config.input??'531',{fetcher,now:()=>Date.parse('2026-12-13T21:00:00Z')})};
};

test('a short playable change has explicit Director, writer, builder and QA handoffs without dispatch', () => {
  const b=makeBuildBrief({area:'audio',goal:'Add a soft box cue on first arrival in 2B',done:'It plays once and respects mute and Continue.'});
  assert.equal(b.state,'brief-only');
  assert.equal(b.source.directory,'world/');
  assert.deepEqual(b.handoffs.map(x=>x.role),['Director','Scriptwriter','Builder','Supervisor / QA']);
  assert.throws(()=>makeBuildBrief({area:'other',goal:'inject',done:'wrong'}));
  assert.throws(()=>makeBuildBrief({area:'audio',goal:'A'.repeat(701),done:'A claim without evidence'}));
});
test('accepts a matching draft build with a usable artifact and rereads the head', async () => {
  const v=check();const r=await v.result;
  assert.equal(r.state,'artifact-found');
  assert.equal(r.head,head);
  assert.equal(r.artifactUrl,'https://github.com/'+repo+'/actions/runs/99/artifacts/102');
  assert.equal(v.calls.filter(x=>x.endsWith('/pulls/531')).length,2);
});
test('wrong branch, wrong head, fork builds and other PRs are ignored', async () => {
  const v=check({runs:[{...run,head_branch:'different'},{...run,head_sha:'b'.repeat(40)},{...run,head_repository:{full_name:'other/repo'}},{...run,pull_requests:[{number:530}]}]});
  assert.equal((await v.result).state,'not-found');
  assert.equal(v.calls.length,2);
});
test('the newest matching failure or pending run never inherits an older success', async () => {
  for(const candidate of [{status:'in_progress',conclusion:null},{status:'completed',conclusion:'failure'}]){
    const r=await check({runs:[run,{...run,id:100,created_at:'2026-12-13T15:00:00Z',...candidate}]}).result;
    assert.equal(r.state,candidate.status==='completed'?'not-passing':'running');
    assert.equal(r.artifactUrl,undefined);
  }
});
test('expired artifacts and changed heads are not shown as current evidence', async () => {
  assert.equal((await check({artifacts:[{...artifact,expired:true}]}).result).state,'no-artifact');
  const m=await check({next:{...pr,head:{...pr.head,sha:'b'.repeat(40)}}}).result;
  assert.equal(m.state,'moved');
  assert.equal(m.artifactUrl,undefined);
});
test('reject arbitrary URLs and accepted PRs before any build lookup',async () => {
  const bad=check({input:'https://example.invalid/'});
  await assert.rejects(bad.result,/number/);
  assert.equal(bad.calls.length,0);
  const ready=check({pr:{...pr,draft:false}});
  await assert.rejects(ready.result,/open draft/);
  assert.equal(ready.calls.length,1);
});
