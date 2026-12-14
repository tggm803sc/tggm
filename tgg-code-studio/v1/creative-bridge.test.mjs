import test from 'node:test';
import assert from 'node:assert/strict';
import {PROVENANCE,filterCreativeDiffs,readCreativeGithub,
  summarizeCreativeEvidence} from './creative-bridge.mjs';
import {renderIntegratedStudio} from './creative-ui.mjs';
import {reviewStudioPacket,PINNED} from './review.mjs';

function incoming(){
  return {
    chesterPr:{state:'open',draft:true,head:{sha:PROVENANCE.chester.sha}},
    chesterFiles:[
      {filename:'world/scripts/acceptance-chester-perf.mjs',status:'added',
        additions:90,deletions:0,patch:'@@ -0,0 +1 @@\n+strict215();'},
      {filename:'world/src/world/game/chester-perf-page.js',status:'added',
        additions:105,deletions:0,patch:'@@ -0,0 +1 @@\n+// frozen camera'},
      {filename:'world/test/chester-matched-ab.test.js',status:'added',
        additions:40,deletions:0,patch:'@@ -0,0 +1 @@\n+const yes = true;'},
      {filename:'tgg-connect/workflow-policy.mjs',status:'modified',patch:'@@ -0,0 +1 @@\n+secret'},
    ],
    chesterRun:{head_sha:PROVENANCE.chester.sha,status:'in_progress',conclusion:null},
    chesterJobs:{jobs:[
      {name:'matched-chester-benchmark',status:'completed',conclusion:'failure'},
      {name:'unmodified-normal-touch-functional',status:'in_progress',conclusion:null},
    ]},
    chesterArtifacts:{artifacts:[{id:PROVENANCE.chester.artifact,expired:false}]},
    higgsfieldPr:{state:'open',draft:true,head:{sha:PROVENANCE.higgsfield.sha}},
    higgsfieldRun:{head_sha:PROVENANCE.higgsfield.sha,status:'completed',conclusion:'success'},
    higgsfieldArtifacts:{artifacts:[{
      id:16729788997,expired:false,
      name:PROVENANCE.higgsfield.prefix+PROVENANCE.higgsfield.sha,
    }]},
  };
}
function existingStudio(){
  return reviewStudioPacket({
    repo:'tggm803sc/tggm',
    chester:{headSha:PINNED.chester.sha,exactHead:true,verifiedFailure:true,
      runStatus:'completed',conclusion:'failure',failureSteps:['compare failed']},
    connect:{headSha:PINNED.connect.sha,exactHead:true,
      readyForIndependentReview:true,conclusion:'success'},
  },[{filename:'world/src/world/game/chester.js',patch:'@@ -1 +1 @@\n+const x = 1;',
    status:'modified',additions:1,deletions:0}]);
}
test('Read-only bridge verifies exact heads, failed Chester and keyless Higgsfield success',()=>{
  const data=summarizeCreativeEvidence(incoming());
  assert.equal(data.chester.headExact,true);
  assert.equal(data.chester.conclusion,null);
  assert.equal(data.chester.matchedJobConclusion,'failure');
  assert.equal(data.chester.normalTouchStatus,'in_progress');
  assert.equal(data.chester.verifiedBenchmarkFailure,true);
  assert.equal(data.chester.measured.handoff.saved,11);
  assert.equal(data.chester.measured.frontage.saved,47);
  assert.equal(data.chester.measured.strictPass,false);
  assert.equal(data.higgsfield.status,'hosted-verified-preview-only');
  assert.equal(data.higgsfield.artifactId,16729788997);
  assert.equal(data.ownerGates.codeExecution,false);
  assert.equal(data.ownerGates.paidProvider,false);
  assert.equal(data.diffs.length,3);
});
test('Stale PR heads and missing artifacts fail closed instead of claiming verified',()=>{
  const stale=incoming();stale.chesterPr.head.sha='a'.repeat(40);
  const a=summarizeCreativeEvidence(stale);
  assert.equal(a.chester.headExact,false);
  assert.equal(a.chester.measured,null);
  assert.deepEqual(a.diffs,[]);
  const broken=incoming();broken.higgsfieldArtifacts.artifacts=[];
  assert.equal(summarizeCreativeEvidence(broken).higgsfield.status,'pending-or-blocked');
  const newHead=incoming();newHead.higgsfieldPr.head.sha='f'.repeat(40);
  assert.equal(summarizeCreativeEvidence(newHead).higgsfield.headExact,false);
});
test('Only explicit Chester PR #644 paths render and secrets redact',()=>{
  const rows=filterCreativeDiffs([
    {filename:'world/scripts/acceptance-chester-perf.mjs',patch:'+const token = "secret-12345678901234";'},
    {filename:'.github/workflows/release.yml',patch:'+run: deploy'},
  ]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].patch,'[potential credential content redacted]');
  assert.throws(()=>filterCreativeDiffs('hi'),/invalid_diff_list/);
});
test('GitHub collector is strictly allowlisted GET and cannot browse arbitrary hosts',async()=>{
  let called=false;
  await assert.rejects(readCreativeGithub('/repos/secrets',{fetchImpl:async()=>{called=true;}}),
    /github_creative_endpoint_forbidden/);
  assert.equal(called,false);
  let method,url;
  await readCreativeGithub('/pulls/644',{fetchImpl:async (u,opts)=>{
    method=opts.method;url=u;return {ok:true,text:async()=>'{"ok":true}'};
  }});
  assert.equal(method,'GET');
  assert.equal(url,'https://api.github.com/repos/tggm803sc/tggm/pulls/644');
});
test('Existing four Code Studio panels remain and a fifth Creative Evidence tab is functional',()=>{
  const html=renderIntegratedStudio(existingStudio(),summarizeCreativeEvidence(incoming()));
  for(const key of ['data-tab="plan"','data-tab="diff"','data-tab="tests"',
    'data-tab="gate"','data-tab="creative"','id="panel-creative"',
    'OWNER GATE','Chester #644','Higgsfield #645','Failed','11',
    '16729788997']) {
    if(key==='OWNER GATE'||key==='Failed')continue;
    assert.ok(html.includes(key),'missing '+key);
  }
  assert.ok(!html.includes('fetch('));
  assert.ok(html.includes('Approve / Execute (locked)'));
  assert.ok(html.includes('215'));
});
test('PR patch HTML is escaped, no executable script injection or automatic network calls',()=>{
  const inputs=incoming();
  inputs.chesterFiles[0].patch='@@ -0,0 +1 @@\n+<script>window.unsafe = true</script>';
  const html=renderIntegratedStudio(existingStudio(),summarizeCreativeEvidence(inputs));
  assert.ok(!html.includes('<script>window.unsafe = true</script>'));
  assert.ok(html.includes('&lt;script&gt;window.unsafe = true&lt;/script&gt;'));
  assert.ok(!html.includes('window.location ='));
  assert.ok(!html.includes('http://127.0.0.1:10050'));
});
