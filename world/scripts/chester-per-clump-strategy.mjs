/**
 * Observational THREE-WAY QA evidence. Does not lower, replace, or bypass
 * CHESTER_AB_REQUIRED_DRAW_SAVINGS=215 in chester-matched-gate.mjs.
 * A per-clump strategy cannot structurally meet 215 savings with 18 batches.
 */
import {CHESTER_AB_FRAME_TARGET,CHESTER_AB_REQUIRED_DRAW_SAVINGS,
  CHESTER_AB_MAX_PIXEL_DIFFERENCE} from './chester-matched-gate.mjs';
const sha=/^[0-9a-f]{40}$/i;
const poseKeys={camera:['x','y','z','qx','qy','qz','qw','heading'],
  vehicle:['x','z','heading']};
const samePose=(a,b,keys)=>!!a&&!!b&&keys.every(k=>
  Number.isFinite(a[k])&&Number.isFinite(b[k])&&Math.abs(a[k]-b[k])<=0.000002);
export function comparePerClumpStrategy(captures,{originalVsPerClump,globalVsPerClump}={}){
  const failures=[];
  const check=(ok,name)=>{if(!ok)failures.push(name);};
  check(Array.isArray(captures)&&captures.length===3,'three_real_captures_required');
  const [original,global,local]=Array.isArray(captures)?captures:[];
  const base=original||{};
  for(const [index,item] of [original,global,local].entries()){
    check(!!item&&item.tggChesterGrassBatch===String(index),
      'mode_order_'+index);
    check(item?.frames===CHESTER_AB_FRAME_TARGET,'frames_240_mode_'+index);
    check(item?.buildSha===base.buildSha&&sha.test(item?.buildSha||''),
      'exact_head_sha_mode_'+index);
    check(item?.sceneIdentity===base.sceneIdentity&&!!base.sceneIdentity,
      'same_scene_mode_'+index);
    check(item?.sessionId===base.sessionId&&!!base.sessionId,
      'same_browser_session_mode_'+index);
    check(item?.checkpoint===base.checkpoint&&
      ['handoff','family-frontage'].includes(item?.checkpoint),
      'same_driving_checkpoint_mode_'+index);
    check(item?.trafficFrozen===true&&item?.trafficFingerprint===base.trafficFingerprint,
      'frozen_traffic_mode_'+index);
    check(samePose(item?.camera,base.camera,poseKeys.camera),
      'same_camera_mode_'+index);
    check(samePose(item?.vehicle,base.vehicle,poseKeys.vehicle),
      'same_vehicle_mode_'+index);
    check(item?.renderConfigFingerprint===base.renderConfigFingerprint&&
      !!base.renderConfigFingerprint&&item?.renderScale===.75,
      'same_renderer_mode_'+index);
    check(item?.renderer==='Chromium SwiftShader'&&item?.physicalHardware===false,
      'no_hardware_claim_mode_'+index);
    check(item?.grassBatch?.applied===true&&item?.grassBatch?.blades===216,
      'authored_216_grass_mode_'+index);
    check(item?.sourceGrassFrustum?.sourceTotal===216&&
      Number.isInteger(item?.sourceGrassFrustum?.sourceInFrustum)&&
      item.sourceGrassFrustum.sourceInFrustum===
        base.sourceGrassFrustum?.sourceInFrustum&&
      item.sourceGrassFrustum.perClumpTotal===18&&
      item.sourceGrassFrustum.perClumpInFrustum===
        base.sourceGrassFrustum?.perClumpInFrustum,
      'matching_geometric_frustum_mode_'+index);
    check(Number.isInteger(item?.drawCalls)&&item.drawCalls>=0&&
      Number.isInteger(item?.triangles)&&item.triangles>=0,
      'measured_draws_triangles_mode_'+index);
    check(Array.isArray(item?.drawCallRange)&&
      item.drawCallRange[0]===item.drawCallRange[1]&&
      item.drawCallRange[0]===item?.drawCalls,
      'stable_draw_count_mode_'+index);
    check(Array.isArray(item?.triangleRange)&&
      item.triangleRange[0]===item.triangleRange[1]&&
      item.triangleRange[0]===item?.triangles,
      'stable_triangle_count_mode_'+index);
  }
  for(const [name,value] of [['source_to_local',originalVsPerClump],
    ['global_to_local',globalVsPerClump]]){
    check(value?.diffSaved===true&&Number.isFinite(value.changedFraction)&&
      value.changedFraction>=0&&value.changedFraction<=CHESTER_AB_MAX_PIXEL_DIFFERENCE,
      'visual_diff_missing_or_exceeded_'+name);
  }
  const nums=captures?.every(c=>Number.isFinite(c?.drawCalls)&&Number.isFinite(c?.triangles));
  const compare=nums?{
    globalDrawSavings:original.drawCalls-global.drawCalls,
    perClumpDrawSavings:original.drawCalls-local.drawCalls,
    extraDrawsVsGlobal:local.drawCalls-global.drawCalls,
    globalTriangleOverdraw:global.triangles-original.triangles,
    perClumpTriangleOverdraw:local.triangles-original.triangles,
    triangleReductionVsGlobal:global.triangles-local.triangles,
    originalDraws:original.drawCalls,globalDraws:global.drawCalls,
    perClumpDraws:local.drawCalls,
    originalTriangles:original.triangles,globalTriangles:global.triangles,
    perClumpTriangles:local.triangles,
    frustumOriginalBlades:base.sourceGrassFrustum?.sourceInFrustum,
    frustumClumps:base.sourceGrassFrustum?.perClumpInFrustum,
  }:null;
  if(compare){
    // Measured benefits, not an attempt to redefine the owner 215 gate.
    check(compare.perClumpDrawSavings>=0,'per_clump_draw_regression');
    check(compare.triangleReductionVsGlobal>=0,'per_clump_triangle_regression');
    check(compare.extraDrawsVsGlobal<=17,'more_than_17_extra_clump_draws');
  }
  return {
    schema:1,checkpoint:base.checkpoint||'unknown',
    exactBuildSha:base.buildSha||null,
    strictlyComparable:failures.length===0,
    diagnosticPassed:failures.length===0,
    failures,metrics:compare,
    originalStrictTargetUnmodified:CHESTER_AB_REQUIRED_DRAW_SAVINGS,
    // A 12-blades per clump strategy cannot have >216-18=198 savings
    // if every clump was in-frustum. This is structural, not runtime proof.
    theoreticalMaxPerClumpSavings:216-18,
    parentGlobalStrictGateUnchanged:true,
    normalTouchCertification:false,ownerApproval:false,
    hardwareCertification:false,
    visual:{originalVsPerClump:originalVsPerClump||null,
      globalVsPerClump:globalVsPerClump||null},
  };
}
export function assertPerClumpDiagnostic(result){
  if(!result?.diagnosticPassed)
    throw Object.assign(new Error('chester_per_clump_diagnostic_failed'),{
      failures:result?.failures||['missing_comparison']});
  return result;
}
