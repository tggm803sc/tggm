/**
 * Exact-build, same-session Chester comparison contract.
 * No graphics are rendered here; captures must come from a separately
 * authorized disposable headless browser with a real baseline/candidate toggle.
 * The PNG difference callback is provided by that browser adapter.
 */
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {assertSha,immutableBenchmarkGate} from './policy.mjs';

const FINITE=n=>typeof n==='number'&&Number.isFinite(n);
function validPose(p){
  return Boolean(p&&['x','z','heading'].every(k=>FINITE(p[k])));
}
function poseMatch(a,b,tolerance){
  return ['x','z','heading'].every(k=>Math.abs(a[k]-b[k])<=tolerance);
}
function captureValidity(capture){
  if(!capture||typeof capture!=='object')return 'capture_missing';
  if(!capture.captureId||!/^[a-z][a-z0-9-]{0,50}$/.test(capture.captureId))return 'capture_id_invalid';
  if(!capture.sessionId||typeof capture.sessionId!=='string')return 'session_missing';
  if(!capture.sceneId||capture.sceneId!=='scene-neighborhood')return 'scene_mismatch';
  if(!['handoff','family-frontage'].includes(capture.captureId))return 'checkpoint_not_allowed';
  if(!validPose(capture.camera)||!validPose(capture.vehicle))return 'pose_missing';
  if(capture.trafficFrozen!==true||!capture.trafficFingerprint)return 'traffic_not_frozen';
  if(!capture.renderConfigFingerprint)return 'render_config_missing';
  if(!FINITE(capture.drawCalls)||capture.drawCalls<0||!FINITE(capture.triangles)||capture.triangles<0)return 'invalid_gpu_metrics';
  if(capture.frames!==240||!FINITE(capture.p50Ms)||!FINITE(capture.p95Ms))return 'invalid_frame_window';
  if(!['0','1'].includes(capture.tggChesterGrassBatch))return 'batch_toggle_missing';
  try{assertSha(capture.buildSha);}catch{return 'build_sha_invalid';}
  return null;
}
export function compareChesterPair(baseline,candidate) {
  const gate=immutableBenchmarkGate('chester-grass');
  const problems=[];
  for(const [label,c] of [['baseline',baseline],['candidate',candidate]]){
    const issue=captureValidity(c);
    if(issue)problems.push(label+':'+issue);
  }
  if(problems.length===0){
    if(baseline.captureId!==candidate.captureId)problems.push('checkpoint_mismatch');
    if(baseline.buildSha!==candidate.buildSha)problems.push('cross_build_comparison_forbidden');
    if(baseline.sessionId!==candidate.sessionId)problems.push('cross_session_comparison_forbidden');
    if(baseline.tggChesterGrassBatch!=='0'||candidate.tggChesterGrassBatch!=='1')problems.push('toggle_order_invalid');
    if(baseline.trafficFingerprint!==candidate.trafficFingerprint)problems.push('traffic_state_changed');
    if(baseline.renderConfigFingerprint!==candidate.renderConfigFingerprint)problems.push('render_settings_changed');
    if(!poseMatch(baseline.camera,candidate.camera,0.002))problems.push('camera_changed');
    if(!poseMatch(baseline.vehicle,candidate.vehicle,0.002))problems.push('vehicle_changed');
  }
  const comparable=problems.length===0;
  const savings=comparable?baseline.drawCalls-candidate.drawCalls:null;
  const result={
    schema:1,benchmark:'chester-grass',kind:'same-session-controlled',
    checkpoint:baseline?.captureId||null,headSha:candidate?.buildSha||null,
    baseline:baseline?{
      drawCalls:baseline.drawCalls,triangles:baseline.triangles,p50Ms:baseline.p50Ms,
      p95Ms:baseline.p95Ms,frames:baseline.frames,camera:baseline.camera,
      vehicle:baseline.vehicle,trafficFingerprint:baseline.trafficFingerprint,
      image:baseline.screenshot||null,
    }:null,
    candidate:candidate?{
      drawCalls:candidate.drawCalls,triangles:candidate.triangles,p50Ms:candidate.p50Ms,
      p95Ms:candidate.p95Ms,frames:candidate.frames,camera:candidate.camera,
      vehicle:candidate.vehicle,trafficFingerprint:candidate.trafficFingerprint,
      image:candidate.screenshot||null,
    }:null,
    savings,requiredSavings:gate.requiredDrawSavings,
    comparable,verified:false,problems,
  };
  if(comparable&&savings<gate.requiredDrawSavings)result.problems.push('draw_call_reduction_not_proven');
  result.matchedDrawGate=comparable&&savings>=gate.requiredDrawSavings;
  return result;
}
/**
 * Always write diagnostics, then attempt PNG diff, then enforce strict gate.
 * No captured PNG or pixel comparator => visual gate does not pass.
 * A comparator must generate a NEW true PNG diff from real checkpoint files.
 */
export async function writeChesterEvidence({baseline,candidate,outDir,writePngDiff}){
  if(typeof outDir!=='string'||!path.isAbsolute(outDir))throw Error('absolute_output_dir_required');
  const report=compareChesterPair(baseline,candidate);
  await mkdir(outDir,{recursive:true});
  const dest=path.join(outDir,'chester-'+(report.checkpoint||'invalid')+'-comparison.json');
  // Write immediately even if we will reject the run.
  report.visual={status:'missing'};
  await writeFile(dest,JSON.stringify(report,null,2)+'\n',{flag:'w'});
  if(report.comparable&&baseline?.screenshot&&candidate?.screenshot
    &&typeof writePngDiff==='function'){
    try{
      const diff=path.join(outDir,'chester-'+report.checkpoint+'-difference.png');
      const metrics=await writePngDiff({baseline:baseline.screenshot,candidate:candidate.screenshot,diff});
      if(!metrics||metrics.pngWritten!==true||!FINITE(metrics.changedFraction)
        ||metrics.changedFraction<0||metrics.changedFraction>1)throw Error('visual_diff_unverified');
      const encoded=await readFile(diff);
      const pngMagic=Buffer.from([137,80,78,71,13,10,26,10]);
      if(encoded.length<33||!encoded.subarray(0,8).equals(pngMagic))
        throw Error('visual_diff_png_missing_or_invalid');
      report.visual={status:'diagnostic-only',diffFile:path.basename(diff),
        changedFraction:metrics.changedFraction};
    }catch(error){
      report.problems.push('png_diff_failed');
      report.visual={status:'failed',reason:'png_diff_failed'};
    }
  }else report.problems.push('png_diff_missing');
  report.verified=report.matchedDrawGate&&report.visual.status==='diagnostic-only';
  // Persist the complete result with visual status BEFORE failure return/throw.
  await writeFile(dest,JSON.stringify(report,null,2)+'\n',{flag:'w'});
  if(!report.verified)throw Object.assign(new Error('chester_strict_gate_failed'),
    {evidenceFile:dest,problems:[...report.problems]});
  return report;
}
export const CHESTER_REPAIR_RECIPE=Object.freeze({
  id:'chester-matched-ab-v1',
  targetPr:634,
  expectedHead:'f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92',
  diagnosis:{run:49236901401,failedStep:'Compare baseline draw calls, 240-frame pacing and visual screenshots',
    reason:'cross_run_camera_traffic_delta',baselineHandoff:616,candidateHandoff:754,
    baselineFrontage:486,candidateFrontage:480},
  scope:Object.freeze(['world/src/world/game/chester.js',
    'world/src/world/game/chester-grass-instancing.js',
    'world/scripts/acceptance-continuous.mjs',
    'world/scripts/compare-chester-grass-evidence.mjs']),
  plan:Object.freeze([
    'Develop an explicit, development-only grass on/off toggle on identical build SHA',
    'Freeze traffic and match vehicle and camera world transforms within 0.002 units',
    'Capture baseline and candidate sequentially in one browser session with 240 frames each',
    'Write comparison JSON and actual PNG diffs before enforcing unchanged strict gates',
    'Run normal-touch functional acceptance independently; never skip owner device gates',
  ]),
  actionsAllowed:Object.freeze(['diagnose','propose-repair','verify','report']),
  repoWriteEnabled:false,requiresOwnerApproval:true,
});
