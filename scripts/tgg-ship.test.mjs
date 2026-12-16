import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidate as c, workflows, decision, card, collect, githubGet } from './tgg-ship.mjs';

const now = Date.parse('2026-12-16T13:30:00Z');
const reviewer = {id:92,login:'reviewer',type:'User'};
const owner = {id:20,login:'owner'};
const verifier = {id:77,login:'public-monitor'};
const policy = {reviewers:[reviewer],owners:[owner],smokeVerifiers:[verifier]};
const time = '2026-12-16T13:27:00Z';
const R = {id:1388398924};
const mergeSha = '8'.repeat(40);
const approved = {id:3,state:'APPROVED',user:reviewer,commit_id:c.head,submitted_at:time};
const command = {source:'authenticated-owner-command',text:'Ship #720 '+c.head,actor:owner,
  repo:c.repo,pr:c.pr,head:c.head,receiptId:'owner-record',at:time,revoked:false};
const passed = {status:'completed',conclusion:'success'};
const replayRun = 49607005106;
function evidence() {
  return {
    pull: {number:c.pr,base:{repo:R,ref:'main',sha:c.base},head:{repo:R,sha:c.head},user:owner,
      merged:false,merge_commit_sha:c.trial,body:'Ship #720 ' + c.head + '; approved; live'},
    runs: workflows.map(([workflow_id],n)=>({id:workflow_id===455311288?replayRun:n+1,workflow_id,
      ...passed,head_sha:c.head,event:'pull_request',repository:R,head_repository:R,run_attempt:1})),
    replayJob:{id:152765594749,run_id:replayRun,run_attempt:1,head_sha:c.head,name:'studio-808-touch',...passed,steps:[
      {name:'Play Chester to Studio 808, save Maya’s session, and Continue',...passed},
      {name:'Run actions/upload-artifact@v4',...passed},
    ]},
    replayArtifact:{ id:16911284153,name:'tgg-sequence01-studio-808-'+c.trial,expired:false,expires_at:'2026-12-29T17:54:59Z',
      digest:'sha256:85402dc4e90d9c45dd2768354435a71523b48e100a3abe885263934961ca1915',
      workflow_run:{id:replayRun,repository_id:R.id,head_repository_id:R.id,head_sha:c.head}},
    trialCommit:{sha:c.trial,parents:[{sha:c.base},{sha:c.head}]},
    reviews:[],
  };
}
function merged() {
  const e=evidence();
  e.pull={...e.pull,merged:true,merge_commit_sha:mergeSha,merged_at:time};
  e.protectedMerge={source:'github-protected-main',protectionEnforced:true,repo:c.repo,pr:c.pr,head:c.head,
    commit:mergeSha,mergedAt:time,receiptId:'protected-receipt'};
  e.publication={source:'github-pages-deployment',repo:c.repo,commit:mergeSha,environment:'github-pages',
    url:c.pagesRoot,status:'success',at:'2026-12-16T13:28:00Z',deploymentId:109,runId:110};
  e.publicSmoke={source:'independent-public-build-smoke',verifier,independent:true,commit:mergeSha,url:c.page,
    httpStatus:200,bootSmoke:'passed',observedBuild:mergeSha,observedWorkflow:'tgg-world-pages',observedRun:'110',at:'2026-12-16T13:29:00Z',receiptId:'smoke-receipt'};
  return e;
}
const evalShip = (e, p=policy) => decision(e,p,{now});
test('11/11 and pinned replay does not count spoofed PR prose or provisional merge SHA as approval or live', ()=>{
  const d=evalShip(evidence());
  assert.equal(d.verified.status,'VERIFIED'); assert.equal(d.verified.passed,11);
  assert.equal(d.approval.status,'HOLD'); assert.equal(d.actual.status,'NOT MERGED / NOT LIVE');
  assert.match(card(d),/Sequence 01 passed/);
});
test('wrong or moved PR head or target base holds even if workflow records stay green', ()=>{
  for (const [side,field] of [['head','sha'],['base','sha'],['base','ref']]) {
    const e=evidence(); e.pull[side][field]='c'.repeat(40);
    assert.equal(evalShip(e).verified.status,'HOLD');
  }
});
test('newer pending/failed/cancelled/skipped workflow defeats older passing same-check record', ()=>{
  for (const conclusion of [null,'failure','cancelled','skipped']) {
    const e=evidence(); e.runs.push({...e.runs[0],id:replayRun+1,status:conclusion?'completed':'in_progress',conclusion});
    assert.equal(evalShip(e).verified.passed,10);
    assert.equal(evalShip(e).verified.status,'HOLD');
  }
});
test('wrong repository, event, SHA and duplicate winning attempt do not satisfy missing required check', ()=>{
  const variants=[{repository:{id:1}},{head_repository:{id:1}},{event:'push'},{head_sha:c.base},{}];
  for (const [n, edit] of variants.entries()) {
    const e=evidence(); const variant={...e.runs[0],...edit};
    if (n===4) e.runs.push(variant); else e.runs[0]=variant;
    assert.equal(evalShip(e).verified.passed,10);
  }
});
test('replay separately holds on shifted attempt, skipped Play step, wrong parents, digest or expiry', ()=>{
  const changes=[
    e=>e.replayJob.run_attempt++, e=>e.replayJob.steps[0].conclusion='skipped',
    e=>e.trialCommit.parents.reverse(), e=>e.replayArtifact.digest='no', e=>e.replayArtifact.expired=true,
    e=>e.replayArtifact.expires_at='2026-12-15T00:00:00Z', e=>e.replayArtifact.workflow_run.head_sha=c.base,
  ];
  for (const change of changes) {
    const e=evidence(); change(e);
    const r=evalShip(e); assert.equal(r.verified.passed,11); assert.equal(r.verified.replay.passed,false);
  }
});
test('exact authenticated owner command and current allowlisted independent human review required separately', ()=>{
  const e=evidence();
  e.reviews=[approved]; assert.equal(evalShip(e).approval.status,'HOLD');
  e.reviews=[]; e.shipCommand=command; assert.equal(evalShip(e).approval.status,'HOLD');
  e.reviews=[approved]; assert.equal(evalShip(e).approval.status,'APPROVED TO SHIP');
  assert.equal(evalShip(e,{}).approval.status,'HOLD');
  assert.equal(evalShip(e).actual.status,'NOT MERGED / NOT LIVE');
});
test('reject bot, author self-review, unlisted or exact-head-stale review even with owner command', ()=>{
  for (const edit of [{user:{...reviewer,type:'Bot'}},{user:{...owner,type:'User'}},
      {user:{id:56,login:'outsider',type:'User'}},{commit_id:c.base}]) {
    const e=evidence(); e.shipCommand=command; e.reviews=[{...approved,...edit}];
    assert.equal(evalShip(e,{...policy,reviewers:[reviewer,owner]}).approval.independentReview,false);
  }
});
test('a later dismissal or changes-request invalidates an older approval; mere later comment does not', ()=>{
  const e=evidence(); e.shipCommand=command;
  for (const state of ['DISMISSED','CHANGES_REQUESTED','COMMENTED']) {
    e.reviews=[{...approved,id:4,state,submitted_at:'2026-12-16T13:29:00Z'},approved];
    assert.equal(evalShip(e).approval.independentReview,state==='COMMENTED');
  }
});
test('reject wrong commit, prose-sourced, other PR, untrusted actor, or revoked owner command', ()=>{
  for (const edit of [{head:c.base},{text:'Ship #720'},{source:'pr-body'},{actor:reviewer},{revoked:true},{pr:721}]) {
    const e=evidence(); e.reviews=[approved]; e.shipCommand={...command,...edit};
    assert.equal(evalShip(e).approval.exactOwnerCommand,false);
  }
});
test('actual publication is independent and can only be LIVE with protected merge and fresh exact public smoke', ()=>{
  const e=merged();
  const d=evalShip(e);
  assert.equal(d.actual.status,'LIVE'); assert.equal(d.approval.status,'HOLD');
  const mutations=[
    e=>delete e.protectedMerge, e=>e.protectedMerge.protectionEnforced=false,
    e=>delete e.publication, e=>e.publication.status='failure', e=>e.publication.commit=c.head,
    e=>delete e.publicSmoke, e=>e.publicSmoke.observedBuild=c.head, e=>e.publicSmoke.observedRun='9',
    e=>e.publicSmoke.at='2026-12-16T12:00:00Z', e=>e.publicSmoke.independent=false,
    e=>e.publicSmoke.url='https://example.com/', e=>e.publicSmoke.verifier=owner,
  ];
  for (const mutation of mutations) {
    const changed=merged(); mutation(changed);
    assert.equal(evalShip(changed).actual.status,'MERGED, NOT LIVE VERIFIED');
  }
});
test('reader makes only pinned GitHub GETs, blocks redirect and rejects unsafe relative path', async()=>{
  let init, url;
  const got=await githubGet('pulls/720',async (u,i)=>{url=u;init=i;return new Response('{}');});
  assert.match(url,/^https:\/\/api\.github\.com\/repos\/tggm803sc\/tggm\/pulls\/720$/);
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,undefined);
  assert.deepEqual(got.body,{});
  await assert.rejects(githubGet('../elsewhere',()=>assert.fail('network should not be used')));
});
test('collector reads all pages, marks failed or truncated fields unavailable rather than green', async()=>{
  const calls=[];
  const result=await collect(async p=>{
    calls.push(p);
    if(p.startsWith('pulls/720/reviews')) return {body:[],more:true};
    if(p.startsWith('actions/artifacts/')) throw Error('declined');
    if(p.startsWith('actions/runs?')) return {body:{workflow_runs:[p.endsWith('page=1')?1:2]},more:p.endsWith('page=1')};
    return {body:{},more:false};
  });
  assert.deepEqual(result.evidence.runs,[1,2]);
  assert.equal(calls.filter(x=>x.includes('/reviews')).length,10);
  assert.deepEqual(result.unavailable,['replayArtifact','reviews']);
  assert.equal(evalShip(result.evidence).verified.status,'HOLD');
});
