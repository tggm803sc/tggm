import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {validateWorkOwnership,immutableBenchmarkGate,issueRepair,
  planNext,validateReview} from './policy.mjs';
import {compareChesterPair,writeChesterEvidence,CHESTER_REPAIR_RECIPE} from './chester-ab.mjs';
import {readGithub,summarizeGithubEvidence} from './github-readonly.mjs';
import {renderDashboard} from './dashboard.mjs';
import {buildControlTowerReport} from './run.mjs';

const chesterSha='f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92';
const connectSha='ddc3feee1a46715e35f8a19a5150ae93e429db0f';
const writer='codex/tgg-autopilot-v1-control-tower-20261214';
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLITAAAAABJRU5ErkJggg==','base64');
function captures(checkpoint='handoff',drawCalls=616,savings=215){
  const base={captureId:checkpoint,sceneId:'scene-neighborhood',
    sessionId:'disposable-session-1',buildSha:chesterSha,tggChesterGrassBatch:'0',
    camera:{x:43.1,z:12.01,heading:-1.41},
    vehicle:{x:42.88,z:12.01,heading:-1.41},
    trafficFrozen:true,trafficFingerprint:'traffic-paused-id-18',
    renderConfigFingerprint:'mobile-low-390x844-scale-0.75',
    frames:240,p50Ms:166.7,p95Ms:300,drawCalls,triangles:173878,
    screenshot:'baseline.png'};
  const candidate=structuredClone(base);
  candidate.tggChesterGrassBatch='1';
  candidate.drawCalls=drawCalls-savings;
  candidate.screenshot='candidate.png';
  return [base,candidate];
}
function sourceRecords(){
  return {
    chesterPr:{draft:true,head:{sha:chesterSha}},
    chesterRun:{status:'completed',conclusion:'failure',head_sha:chesterSha},
    chesterJobs:{jobs:[{name:'chester-240-frame-before-after',status:'completed',
      conclusion:'failure',steps:[
        {name:'Normal-touch route with 240 frames per checkpoint',conclusion:'success'},
        {name:'Compare baseline draw calls, 240-frame pacing and visual screenshots',
          conclusion:'failure'}]}]},
    chesterArtifacts:{artifacts:[{id:16727998158,name:'tgg-chester-grass-before-after-'+chesterSha,
      size_in_bytes:2635939,expired:false,workflow_run:{id:49236901401}}]},
    connectPr:{draft:true,head:{sha:connectSha}},
    connectRun:{status:'completed',conclusion:'success',head_sha:connectSha},
  };
}
test('watch is allowed for foreign agent branches, but writer stays isolated and read-only',()=>{
  const t=validateWorkOwnership({targetBranch:'star/review-suite',writerBranch:writer,
    headSha:chesterSha,operation:'diagnose'});
  assert.equal(t.writesAllowed,false);
  assert.throws(()=>validateWorkOwnership({targetBranch:'main',writerBranch:'main',
    headSha:chesterSha,operation:'propose-repair'}),/writer_branch_not_owned/);
  assert.throws(()=>validateWorkOwnership({targetBranch:'main',writerBranch:writer,
    headSha:chesterSha,operation:'merge'}),/operation_forbidden/);
  assert.throws(()=>validateWorkOwnership({repo:'other/repo',targetBranch:'main',writerBranch:writer,
    headSha:chesterSha,operation:'watch'}),/repository_not_allowlisted/);
  assert.throws(()=>validateWorkOwnership({targetBranch:'main',writerBranch:writer,
    headSha:'f5b9',operation:'watch'}),/exact_sha_required/);
});
test('benchmark draw, 240-frame, same-session and visual gates cannot be weakened',()=>{
  assert.equal(immutableBenchmarkGate('chester-grass').requiredDrawSavings,215);
  for(const request of [{requiredDrawSavings:125},{frames:60},{sameSession:false},
    {freezeTraffic:false},{requireVisualDiff:false},{skipTests:true}]){
    assert.throws(()=>immutableBenchmarkGate('chester-grass',request),/benchmark_gate_mutation/);
  }
});
test('a defect cannot retry more than twice or mutate its own approval',()=>{
  const first=issueRepair({}, {defect:'chester-634-controlled-ab',branch:writer,headSha:chesterSha});
  const second=issueRepair(first,{defect:first.defect,branch:writer,headSha:chesterSha});
  const third=issueRepair(second,{defect:first.defect,branch:writer,headSha:chesterSha});
  assert.equal(first.attempts,1);assert.equal(second.attempts,2);
  assert.equal(third.stage,'blocked');assert.equal(third.attempts,2);
  assert.throws(()=>issueRepair({}, {defect:'a',branch:writer,headSha:chesterSha,hasApproval:true}),
    /self_approval_forbidden/);
});
test('dependency queue never consumes duplicated or unapproved work',()=>{
  const q=[{id:'repair',state:'queued',dependsOn:['diagnose'],priority:6},
    {id:'diagnose',state:'accepted',priority:2},{id:'review',state:'queued',dependsOn:[],priority:3},
    {id:'merge',state:'blocked',dependsOn:[],priority:100}];
  assert.deepEqual(planNext(q).map(x=>x.id),['repair','review']);
  assert.throws(()=>planNext([...q,q[0]]),/duplicate_or_invalid_task/);
});
test('stale head and failed CI cannot be marked reviewed by Autopilot',()=>{
  assert.equal(validateReview({base:'main',headSha:chesterSha,observedSha:connectSha,
    runStatus:'completed',conclusion:'success'}).reason,'stale_head');
  assert.equal(validateReview({base:'main',headSha:chesterSha,observedSha:chesterSha,
    runStatus:'completed',conclusion:'success',reviewState:'autopilot-approved'}).reason,
    'self_approval_forbidden');
});
test('matched A/B captures compare 215 saved draws only under identical conditions',()=>{
  const [a,b]=captures();
  const r=compareChesterPair(a,b);
  assert.equal(r.savings,215);assert.equal(r.comparable,true);assert.equal(r.matchedDrawGate,true);
  assert.equal(r.verified,false,'non-rendering comparison is not visual proof');
  assert.equal(CHESTER_REPAIR_RECIPE.repoWriteEnabled,false);
});
test('unmatched traffic, camera, vehicle, session or build never makes a performance claim',()=>{
  const changes=[
    b=>{b.trafficFingerprint='different';},
    b=>{b.camera.x+=1;},
    b=>{b.vehicle.z+=1;},
    b=>{b.sessionId='other-session';},
    b=>{b.buildSha=connectSha;},
    b=>{b.frames=60;},
    b=>{b.trafficFrozen=false;},
    b=>{b.renderConfigFingerprint='different-settings';},
  ];
  for(const change of changes){
    const [a,b]=captures();change(b);
    const r=compareChesterPair(a,b);
    assert.equal(r.matchedDrawGate,false);
    assert.equal(r.comparable,false);
    assert.equal(r.savings,null);
  }
});
test('draw-call regression still fails despite a successful structural instancing flag',()=>{
  const [a,b]=captures('handoff',616,-138);
  b.batchApplied=true;
  const r=compareChesterPair(a,b);
  assert.equal(r.savings,-138);
  assert.equal(r.matchedDrawGate,false);
  assert.ok(r.problems.includes('draw_call_reduction_not_proven'));
});
test('writes diagnostic JSON and real diff PNG before strict pass/fail enforcement',async t=>{
  const temp=await mkdtemp(path.join(os.tmpdir(),'tgg-autopilot-ab-'));
  t.after(()=>rm(temp,{recursive:true,force:true}));
  const [a,b]=captures();
  const result=await writeChesterEvidence({baseline:a,candidate:b,outDir:temp,
    writePngDiff:async ({diff})=>{
      await writeFile(diff,PNG);
      return {pngWritten:true,changedFraction:0.05};
    }});
  assert.equal(result.verified,true);
  assert.equal(result.visual.status,'diagnostic-only');
  assert.ok((await readFile(path.join(temp,'chester-handoff-difference.png'))).equals(PNG));
  // This test PNG is a controlled synthetic contract fixture, NOT visual acceptance.
  const [badA,badB]=captures('family-frontage',486,-6);
  let diffWritten=false;
  await assert.rejects(writeChesterEvidence({baseline:badA,candidate:badB,outDir:temp,
    writePngDiff:async({diff})=>{
      await writeFile(diff,PNG);diffWritten=true;
      return {pngWritten:true,changedFraction:0.63};
    }}),/chester_strict_gate_failed/);
  assert.equal(diffWritten,true,'PNG emitted despite the failure');
  const failed=JSON.parse(await readFile(path.join(temp,'chester-family-frontage-comparison.json'),'utf8'));
  assert.equal(failed.savings,-6);assert.equal(failed.verified,false);
  assert.equal(failed.visual.status,'diagnostic-only');
});
test('no PNG emitter fails closed but still saves diagnostic JSON',async t=>{
  const temp=await mkdtemp(path.join(os.tmpdir(),'tgg-autopilot-nopng-'));
  t.after(()=>rm(temp,{recursive:true,force:true}));
  const [a,b]=captures();
  await assert.rejects(writeChesterEvidence({baseline:a,candidate:b,outDir:temp}),
    /chester_strict_gate_failed/);
  const saved=JSON.parse(await readFile(path.join(temp,'chester-handoff-comparison.json'),'utf8'));
  assert.ok(saved.problems.includes('png_diff_missing'));
  assert.equal(saved.matchedDrawGate,true);
  assert.equal(saved.verified,false);
});
test('GitHub GET collector denies all unlisted endpoints and non-GET actions',async()=>{
  let requested=false;
  await assert.rejects(readGithub('/pulls/634/comments',{fetchImpl:async()=>{requested=true;}}),
    /github_endpoint_not_allowlisted/);
  assert.equal(requested,false);
  let method=null;
  const fake=async(_url,options)=>{
    method=options.method;
    return {ok:true,text:async()=>JSON.stringify({ok:true})};
  };
  await readGithub('/pulls/634',{fetchImpl:fake,token:'test-value'});
  assert.equal(method,'GET');
});
test('GitHub evidence only verifies exact heads, failed step and artifacts',()=>{
  const r=summarizeGithubEvidence(sourceRecords());
  assert.equal(r.chester.verifiedFailure,true);
  assert.equal(r.connect.readyForIndependentReview,true);
  assert.equal(r.connect.securityApproved,false);
  assert.equal(r.connect.dockerSandboxProven,false);
  const stale=sourceRecords();stale.chesterPr.head.sha=connectSha;
  assert.equal(summarizeGithubEvidence(stale).chester.verifiedFailure,false);
  const noArtifact=sourceRecords();noArtifact.chesterArtifacts.artifacts=[];
  assert.equal(summarizeGithubEvidence(noArtifact).chester.verifiedFailure,false);
});
test('offline dashboard is escaped, never a live remote control',()=>{
  const e=summarizeGithubEvidence(sourceRecords());
  const report=buildControlTowerReport(e);
  const html=renderDashboard(report);
  assert.ok(html.includes('TGG AUTOPILOT V1'));
  assert.ok(html.includes('AUTO NEXT'));
  assert.ok(html.includes('Safe Recovery Mode'));
  assert.ok(!html.includes('fetch('));
  assert.ok(!html.includes('https://cdn'));
  const tainted=structuredClone(report);
  tainted.repair.reason='<script>alert(1)</script>';
  const escaped=renderDashboard(tainted);
  assert.ok(!escaped.includes('<script>alert(1)</script>'));
  assert.ok(escaped.includes('&lt;script&gt;'));
  assert.equal(report.gitHubWritingEnabled,false);
  assert.equal(report.autoApproveEnabled,false);
});
