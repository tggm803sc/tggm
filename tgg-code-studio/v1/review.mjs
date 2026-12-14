/**
 * TGG Code Studio V1 -- review packet contract, not a code execution agent.
 * Builds on the read-only Autopilot #641 evidence contract and #637/#554
 * integration specs. Owner approval is never inferred from CI.
 */
import {assertSha,validateReview} from '../../tgg-autopilot/v1/policy.mjs';

export const UPSTREAM=Object.freeze([
  {pr:641,role:'Autopilot evidence and bounded retry queue',mode:'contract-ref'},
  {pr:637,role:'CONNECT protected token, local policy and task ledger',mode:'contract-ref'},
  {pr:554,role:'Star-owned bounded Ollama code worker',mode:'contract-ref'},
  {pr:592,role:'Native Coding Agents bounded recipes',mode:'contract-ref'},
  {pr:595,role:'Review Suite deterministic advisory checks',mode:'contract-ref'},
  {pr:599,role:'ONE TGG OS offline dashboard',mode:'contract-ref'},
]);
const APPROVED_FILES=new Set([
  'world/src/world/game/chester-grass-instancing.js',
  'world/src/world/game/chester.js',
  'world/scripts/compare-chester-grass-evidence.mjs',
  'world/scripts/acceptance-continuous.mjs',
  'world/test/chester-grass-instancing.test.js',
]);
const SECRET=/(?:bearer\s+[a-z0-9._-]{12,}|\b(?:password|secret|token|api[_-]?key)\b\s*[:=]\s*["'][^"']{8,})/i;
export const PINNED=Object.freeze({
  chester:{pr:634,sha:'f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92',
    run:49236901401,artifact:16727998158},
  connect:{pr:637,sha:'ddc3feee1a46715e35f8a19a5150ae93e429db0f',
    run:49239003216},
});
export function sanitizePatch(path,raw){
  if(!APPROVED_FILES.has(path))throw Error('unapproved_diff_path');
  if(typeof raw!=='string'||raw.length>100000)throw Error('unbounded_diff');
  if(SECRET.test(raw))return '[redacted: possible credential assignment or bearer token in diff]';
  return raw.length>9000?raw.slice(0,9000)+'\n[preview truncated; inspect PR diff for full source]':raw;
}
export function prepareDiffPreviews(files){
  if(!Array.isArray(files)||files.length>100)throw Error('invalid_diff_input');
  const previews=[],seen=new Set();
  for(const file of files){
    if(!file||!APPROVED_FILES.has(file.filename)||seen.has(file.filename))continue;
    seen.add(file.filename);
    const patch=typeof file.patch==='string'?sanitizePatch(file.filename,file.patch):
      '[GitHub did not return a textual patch; inspect the PR directly]';
    previews.push(Object.freeze({
      path:file.filename,
      status:['added','modified','removed','renamed'].includes(file.status)?file.status:'unknown',
      additions:Number.isInteger(file.additions)?file.additions:null,
      deletions:Number.isInteger(file.deletions)?file.deletions:null,
      patch,
      source:'PR #634 existing diff (not a proposed repair patch)',
    }));
    if(previews.length===5)break;
  }
  return Object.freeze(previews);
}
export function reviewStudioPacket(evidence,files){
  if(!evidence||evidence.repo!=='tggm803sc/tggm')throw Error('untrusted_evidence');
  const ch=evidence.chester,conn=evidence.connect;
  if(!ch||!conn)throw Error('evidence_missing');
  assertSha(ch.headSha);assertSha(conn.headSha);
  const chPinned=ch.headSha===PINNED.chester.sha&&ch.exactHead===true;
  const connPinned=conn.headSha===PINNED.connect.sha&&conn.exactHead===true;
  const safeFailure=chPinned&&ch.verifiedFailure===true;
  const diffFiles=prepareDiffPreviews(files);
  const runCheck=validateReview({
    base:'codex/world-chester-240-frame-telemetry-20261214',
    headSha:PINNED.chester.sha,observedSha:ch.headSha,
    runStatus:ch.runStatus,conclusion:ch.conclusion,
    reviewState:'pending',
  });
  return Object.freeze({
    schema:1,product:'TGG Code Studio',mode:'offline-read-only',
    title:'Chester #634 — matched A/B repair workspace',
    repository:'tggm803sc/tggm',
    task:{
      targetPr:634,targetSha:PINNED.chester.sha,observedSha:ch.headSha,
      branch:'codex/world-chester-grass-instancing-20261214',
      goal:'Prepare separate isolated draft for matched-camera, frozen-traffic A/B measurement',
      diagnosis:safeFailure?
        'Exact-head job failed at the draw-call comparison: 616 to 754 handoff draws, uncontrolled traffic/camera.'
        :'Current verified failure not available; repair must remain blocked.',
      state:safeFailure?'proposal-ready':'blocked',
      steps:[
        'Inspect existing Chester #634 diff and exact failed Actions evidence',
        'Draft review-only same-build grass off/on toggle, match camera and vehicle, freeze traffic',
        'Write both 240-frame JSON captures and PNG differences before threshold evaluation',
        'Run the unchanged full normal-touch functional acceptance independently',
        'Owner reviews a separately authorized draft and exact-head evidence',
      ],
    },
    diffs:diffFiles,
    receipt:{
      chester:{run:PINNED.chester.run,sha:ch.headSha,conclusion:ch.conclusion,
        verifiedExactHead:safeFailure,
        steps:ch.failureSteps||[],artifactId:PINNED.chester.artifact},
      connect:{run:PINNED.connect.run,sha:conn.headSha,
        conclusion:conn.conclusion,verifiedExactHead:connPinned&&conn.readyForIndependentReview===true,
        securityApproval:false,dockerProven:false},
      independentReview:'required',hardwareAcceptance:'not_performed',
      autopilotDecision:runCheck,
    },
    terminal:{
      state:'disabled',
      reason:'No terminal or local-model execution is available in this offline GitHub artifact.',
      illustrativeCommands:[
        'node --test tgg-autopilot/v1/control-tower.test.mjs',
        'node --test tgg-code-studio/v1/review.test.mjs',
      ],
      executedLocally:false,
    },
    connectivity:{
      studio:'offline_safe_recovery',
      ollama:{status:'not_connected',loopbackOnly:true,modelAssumption:'unverified'},
      connect:{status:'not_connected',urlExample:'http://127.0.0.1:10050',
        credentialPolicy:'dedicated-scoped-adapter-credential-server-side-only; never master token in UI'},
    },
    approval:{
      state:'owner_required',selfApproval:false,
      canMerge:false,canDeploy:false,canWriteBranch:false,
      canExecuteTerminal:false,canExitSafeRecovery:false,canSpend:false,
    },
    sources:UPSTREAM,
  });
}
