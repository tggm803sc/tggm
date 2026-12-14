/**
 * Pure fail-closed validation for a real same-session 240-rendered-frame
 * Chester A/B pair. This never changes the runtime or the graphics profile.
 * Original #634 gate required a large savings; matched 216-blade experiment
 * keeps the owner's STRICT 215-call target, not the former 125-call tolerance.
 */
export const CHESTER_AB_FRAME_TARGET=240;
export const CHESTER_AB_REQUIRED_DRAW_SAVINGS=215;
export const CHESTER_AB_MAX_PIXEL_DIFFERENCE=.02;
const SHA=/^[a-f0-9]{40}$/i;
const CAMERA_FIELDS=['x','y','z','qx','qy','qz','qw','heading'];
const VEHICLE_FIELDS=['x','z','heading'];
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=.000002;
const equalPose=(a,b,fields)=>a&&b&&fields.every(k=>near(a[k],b[k]));
export function compareMatchedChester(baseline,candidate,{visual}={}){
  const findings=[];
  const claim=(valid,code)=>{if(!valid)findings.push(code);};
  claim(baseline?.tggChesterGrassBatch==='0','baseline_toggle_must_be_off');
  claim(candidate?.tggChesterGrassBatch==='1','candidate_toggle_must_be_on');
  claim(baseline?.frames===CHESTER_AB_FRAME_TARGET&&candidate?.frames===CHESTER_AB_FRAME_TARGET,
    'not_exact_240_rendered_frames');
  claim(SHA.test(baseline?.buildSha||'')&&baseline?.buildSha===candidate?.buildSha,
    'different_or_invalid_build_sha');
  claim(typeof baseline?.sessionId==='string'&&baseline.sessionId.length>0
    &&baseline?.sessionId===candidate?.sessionId,'different_browser_session');
  claim(typeof baseline?.sceneIdentity==='string'&&baseline.sceneIdentity.length>0
    &&baseline?.sceneIdentity===candidate?.sceneIdentity,'different_scene_instance');
  claim(baseline?.checkpoint===candidate?.checkpoint
    &&['handoff','family-frontage','grass-overview'].includes(baseline?.checkpoint),'different_checkpoint');
  claim(baseline?.trafficFrozen===true&&candidate?.trafficFrozen===true
    &&baseline.trafficFingerprint===candidate.trafficFingerprint,'traffic_not_frozen');
  claim(equalPose(baseline?.camera,candidate?.camera,CAMERA_FIELDS),'camera_moved');
  claim(equalPose(baseline?.vehicle,candidate?.vehicle,VEHICLE_FIELDS),'vehicle_moved');
  claim(baseline?.renderConfigFingerprint===candidate?.renderConfigFingerprint
    &&Boolean(baseline?.renderConfigFingerprint),'render_config_changed');
  claim(baseline?.renderScale===candidate?.renderScale&&baseline?.renderScale===.75,
    'render_scale_changed');
  claim(baseline?.renderer==='Chromium SwiftShader'&&baseline.renderer===candidate?.renderer,
    'software_renderer_not_verified');
  claim(baseline?.physicalHardware===false&&candidate?.physicalHardware===false,
    'invalid_hardware_claim');
  // The extra diagnostic overview is ONLY valid when the true source
  // geometries are in the exact same camera frustum in both modes.
  // This does not infer screen visibility, image quality or gameplay FPS.
  if(baseline?.checkpoint==='grass-overview'){
    const a=baseline?.sourceGrassFrustum,b=candidate?.sourceGrassFrustum;
    claim(a?.sourceTotal===216&&b?.sourceTotal===216&&
      a?.sourceInFrustum===216&&b?.sourceInFrustum===216&&
      a?.sourceOutOfFrustum===0&&b?.sourceOutOfFrustum===0&&
      a?.method==='THREE.Frustum.intersectsObject'&&
      b?.method==='THREE.Frustum.intersectsObject',
      'diagnostic_overview_must_include_all_216_grass_blades');
  }
  claim(baseline?.grassBatch?.applied===true&&candidate?.grassBatch?.applied===true
    &&baseline.grassBatch.blades===216&&candidate.grassBatch.blades===216,
    'grass_batch_provenance_missing');
  claim(Number.isFinite(baseline?.drawCalls)&&Number.isFinite(candidate?.drawCalls)
    &&baseline.drawCalls>=0&&candidate.drawCalls>=0,'invalid_draw_calls');
  claim(Number.isFinite(baseline?.triangles)&&Number.isFinite(candidate?.triangles),
    'invalid_triangle_counts');
  claim(Array.isArray(baseline?.drawCallRange)&&Array.isArray(candidate?.drawCallRange)
    &&baseline.drawCallRange[0]===baseline.drawCallRange[1]
    &&candidate.drawCallRange[0]===candidate.drawCallRange[1],
    'unstable_draw_count');
  claim(Number.isFinite(visual?.changedFraction)&&visual?.diffSaved===true
    &&visual.changedFraction>=0&&visual.changedFraction<=1,'png_diff_missing');
  const matched=findings.length===0;
  // Only compare performance when all conditions including visual evidence
  // make the captures valid. Preserve raw numbers for diagnostics either way.
  const rawSavings=Number.isFinite(baseline?.drawCalls)&&Number.isFinite(candidate?.drawCalls)
    ?baseline.drawCalls-candidate.drawCalls:null;
  if(rawSavings===null||rawSavings<CHESTER_AB_REQUIRED_DRAW_SAVINGS)
    findings.push('215_draw_call_savings_not_proven');
  if(!Number.isFinite(visual?.changedFraction)
    ||visual.changedFraction>CHESTER_AB_MAX_PIXEL_DIFFERENCE)
    findings.push('visual_difference_requires_review');
  const strictPass=matched&&findings.length===0;
  return {
    schema:1,checkpoint:baseline?.checkpoint||'unknown',
    sameSession:baseline?.sessionId===candidate?.sessionId,
    exactBuild:baseline?.buildSha===candidate?.buildSha,
    source:'same-scene-real-WebGLRenderer-Chromium-SwiftShader',
    baseline:{drawCalls:baseline?.drawCalls??null,triangles:baseline?.triangles??null,
      p50Ms:baseline?.p50Ms??null,p95Ms:baseline?.p95Ms??null,
      observedFps:baseline?.observedFps??null,
      camera:baseline?.camera,vehicle:baseline?.vehicle},
    candidate:{drawCalls:candidate?.drawCalls??null,triangles:candidate?.triangles??null,
      p50Ms:candidate?.p50Ms??null,p95Ms:candidate?.p95Ms??null,
      observedFps:candidate?.observedFps??null,
      camera:candidate?.camera,vehicle:candidate?.vehicle},
    drawCallsSaved:rawSavings,requiredDrawCallsSaved:CHESTER_AB_REQUIRED_DRAW_SAVINGS,
    visual:visual??null,allowedChangedFraction:CHESTER_AB_MAX_PIXEL_DIFFERENCE,
    sourceGrassFrustum:{baseline:baseline?.sourceGrassFrustum??null,
      candidate:candidate?.sourceGrassFrustum??null},
    diagnosticOnly:baseline?.checkpoint==='grass-overview',
    comparabilityOk:matched,strictPass,findings,
    ownerVisualSignoff:false,androidHardwareAcceptance:false,
  };
}
export function assertMatchedChesterResult(result){
  if(!result?.strictPass)throw Object.assign(new Error('chester_matched_ab_strict_gate_failed'),
    {findings:result?.findings||['unknown'],checkpoint:result?.checkpoint||'unknown'});
  return result;
}
