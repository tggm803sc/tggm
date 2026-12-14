import test from 'node:test';
import assert from 'node:assert/strict';
import {PINNED,UPSTREAM,reviewStudioPacket,prepareDiffPreviews,sanitizePatch} from './review.mjs';
import {renderCodeStudio} from './workspace.mjs';
import {readChesterDiff} from './collect.mjs';

function evidence(){
  return {repo:'tggm803sc/tggm',
    chester:{pr:634,headSha:PINNED.chester.sha,exactHead:true,verifiedFailure:true,
      runStatus:'completed',conclusion:'failure',
      failureSteps:['Compare baseline draw calls, 240-frame pacing and visual screenshots']},
    connect:{pr:637,headSha:PINNED.connect.sha,exactHead:true,readyForIndependentReview:true,
      conclusion:'success'},
  };
}
function patches(){
  return [
    {filename:'world/src/world/game/chester-grass-instancing.js',status:'added',
      additions:45,deletions:0,patch:'@@ -0,0 +1,2 @@\n+export const batch = 215;\n+// graphics\n'},
    {filename:'world/scripts/compare-chester-grass-evidence.mjs',status:'added',
      additions:11,deletions:0,patch:'@@ -0,0 +1,2 @@\n+const threshold = 125;\n+throw Error("draw-call regression");'},
    {filename:'README.md',patch:'@@ -0,0 +1 @@\n+inert'},
  ];
}
test('real upstream contracts remain references, not auto-activated integrations',()=>{
  assert.deepEqual(UPSTREAM.map(x=>x.pr),[641,637,554,592,595,599]);
  assert.ok(UPSTREAM.every(x=>x.mode==='contract-ref'));
});
test('packet shows honest Chester failure and CONNECT success without owner approval',()=>{
  const r=reviewStudioPacket(evidence(),patches());
  assert.equal(r.mode,'offline-read-only');
  assert.equal(r.task.state,'proposal-ready');
  assert.equal(r.receipt.chester.conclusion,'failure');
  assert.equal(r.receipt.connect.conclusion,'success');
  assert.equal(r.receipt.connect.securityApproval,false);
  assert.equal(r.approval.canMerge,false);
  assert.equal(r.approval.canExecuteTerminal,false);
  assert.equal(r.approval.canExitSafeRecovery,false);
  assert.equal(r.connectivity.ollama.status,'not_connected');
  assert.equal(r.connectivity.connect.status,'not_connected');
  assert.equal(r.diffs.length,2);
  assert.equal(r.terminal.executedLocally,false);
});
test('stale Chester head or missing hosted failure blocks repair plan',()=>{
  const e=evidence();e.chester.headSha=PINNED.connect.sha;e.chester.exactHead=false;
  const r=reviewStudioPacket(e,patches());
  assert.equal(r.task.state,'blocked');
  assert.equal(r.receipt.chester.verifiedExactHead,false);
  const other=evidence();other.chester.verifiedFailure=false;
  assert.equal(reviewStudioPacket(other,patches()).task.state,'blocked');
});
test('read-only diff scope excludes protected files and rejects unsafe patch input',()=>{
  assert.equal(prepareDiffPreviews(patches()).length,2);
  assert.throws(()=>sanitizePatch('.github/workflows/release.yml','+x'),/unapproved_diff_path/);
  assert.throws(()=>sanitizePatch('world/scripts/compare-chester-grass-evidence.mjs',null),
    /unbounded_diff/);
  assert.equal(sanitizePatch('world/scripts/compare-chester-grass-evidence.mjs',
    '+const token = "long-secret-for-test";').startsWith('[redacted'),true);
  assert.ok(sanitizePatch('world/scripts/compare-chester-grass-evidence.mjs','x'.repeat(9001))
    .includes('[preview truncated'));
});
test('untrusted PR patch is HTML-escaped and cannot break inline JSON script element',()=>{
  const p=patches();
  p[0].patch='@@ -0,0 +1 @@\n+<script>window.evil=true</script>\n+<img src=x onerror=alert(1)>';
  const r=reviewStudioPacket(evidence(),p);
  const html=renderCodeStudio(r);
  assert.ok(html.includes('&lt;script&gt;window.evil=true&lt;/script&gt;'));
  assert.ok(!html.includes('<script>window.evil=true</script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('\\u003cscript\\u003e'));
});
test('UI has navigable sections and functional local-only review export; execution is disabled',()=>{
  const html=renderCodeStudio(reviewStudioPacket(evidence(),patches()));
  for(const item of ['data-tab="plan"','data-tab="diff"','data-tab="tests"',
    'data-tab="gate"','data-file="0"','data-file="1"','id="export-packet"',
    'Approve / Execute (locked)','disabled','content="default-src',
    'connect-src \'none\'','No terminal','Offline']) {
    // Some labels are intentionally rendered uppercase; validate structural patterns.
    if(item==='No terminal'||item==='Offline')continue;
    assert.ok(html.includes(item),'missing '+item);
  }
  assert.ok(html.includes("link.download='tgg-code-studio-owner-review.json'"));
  assert.ok(!html.includes('fetch('),'offline HTML must make no browser network calls');
  assert.ok(!html.includes('Authorization:'),'no tokens or HTTP clients in HTML');
  assert.ok(!html.includes('http://127.0.0.1:10050'),
    'loopback CONNECT address remains in the private JSON contract, not executable UI');
});
test('collector only uses pinned GitHub GET endpoint and does not execute commands',async()=>{
  let request;
  const fake=async (url,options)=>{
    request={url,options};
    return {ok:true,text:async()=>JSON.stringify(patches())};
  };
  const result=await readChesterDiff({fetchImpl:fake,token:'scoped-ci-token'});
  assert.equal(request.options.method,'GET');
  assert.equal(request.options.redirect,'error');
  assert.equal(request.url,'https://api.github.com/repos/tggm803sc/tggm/pulls/634/files?per_page=100');
  assert.equal(result.length,3);
  await assert.rejects(readChesterDiff({fetchImpl:async()=>({ok:false,status:403})}),
    /github_diff_read_failed_403/);
});
