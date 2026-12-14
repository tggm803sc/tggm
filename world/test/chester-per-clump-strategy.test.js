import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGrassClump} from '../src/world/game/vegetation.js';
import {batchChesterGrassBlades,setChesterGrassBenchmarkMode}
  from '../src/world/game/chester-grass-instancing.js';
import {comparePerClumpStrategy,assertPerClumpDiagnostic}
  from '../scripts/chester-per-clump-strategy.mjs';
import {CHESTER_AB_REQUIRED_DRAW_SAVINGS} from '../scripts/chester-matched-gate.mjs';

const HEAD='fd9502c1503a89f6bc7aebffee207534b30bbf1f';
function realClumps(){
  const root=new THREE.Group();
  for(const z of [-60,-45,-30,-15,0,30]){
    for(const side of [-1,1])
      root.add(createGrassClump({x:side*60.5,z,radius:.7}));
  }
  for(let i=0;i<6;i++)
    root.add(createGrassClump({x:-30+i*12,z:-40,radius:.8}));
  return root;
}
function fixture(mode,camera='handoff',draws,triangles){
  const sourceInFrustum=camera==='handoff'?12:48;
  const visibleClumps=camera==='handoff'?1:4;
  return {
    schema:1,checkpoint:camera,tggChesterGrassBatch:mode,
    frames:240,buildSha:HEAD,sessionId:'same-tab',sceneIdentity:'same-scene',
    camera:{x:33,y:4,z:19,qx:0,qy:0,qz:0,qw:1,heading:0},
    vehicle:{x:42.88,z:12.01,heading:Math.PI/2},
    trafficFrozen:true,trafficFingerprint:'traffic-frozen',
    renderConfigFingerprint:'portrait-0.75',renderScale:.75,
    renderer:'Chromium SwiftShader',physicalHardware:false,
    grassBatch:{applied:true,blades:216},
    sourceGrassFrustum:{
      sourceTotal:216,sourceInFrustum,sourceOutOfFrustum:216-sourceInFrustum,
      perClumpTotal:18,perClumpInFrustum:visibleClumps,
      perClumpOutOfFrustum:18-visibleClumps,
    },
    drawCalls:draws,drawCallRange:[draws,draws],
    triangles,triangleRange:[triangles,triangles],
  };
}
const visual={diffSaved:true,changedFraction:0};
function matched(){
  return [fixture('0','handoff',252,45000),
    fixture('1','handoff',241,48264),
    fixture('2','handoff',241,45000)];
}
test('QA fixture creates 18 isolated 12-instance meshes with exact global matrices',()=>{
  const root=realClumps();
  const result=batchChesterGrassBlades(root,{retainSource:true});
  assert.equal(result.applied,true);
  assert.equal(result.benchmarkOnly,true);
  const q=root.userData.chesterGrassBenchmark;
  assert.equal(q.count,216);
  assert.equal(q.batch.count,216);
  assert.equal(q.perClumpBatches.length,18);
  assert.ok(q.perClumpBatches.every(part=>part.count===12&&part.frustumCulled));
  assert.ok(q.perClumpBatches.every(part=>part.geometry===q.batch.geometry));
  const original=new THREE.Matrix4(),partMatrix=new THREE.Matrix4();
  for(let i=0;i<216;i++){
    q.batch.getMatrixAt(i,original);
    q.perClumpBatches[Math.floor(i/12)].getMatrixAt(i%12,partMatrix);
    assert.deepEqual(partMatrix.toArray(),original.toArray(),
      'per-clump transform must exactly equal existing global transform '+i);
  }
});
test('Toggling source/global/local does not reparent sources, rewrite matrices or mutate production',()=>{
  const root=realClumps(),base=[];
  root.traverse(n=>{if(n.isMesh)base.push(n);});
  assert.equal(base.length,216);
  const parents=base.map(x=>x.parent);
  const setup=batchChesterGrassBlades(root,{retainSource:true});
  assert.equal(setup.applied,true);
  const q=root.userData.chesterGrassBenchmark;
  for(const mode of ['0','1','2','0']){
    const state=setChesterGrassBenchmarkMode(root,mode);
    assert.equal(state.sameScene,true);
    assert.equal(state.saveMutation,false);
    assert.equal(state.trafficMutation,false);
    assert.equal(q.batch.visible,mode==='1');
    assert.ok(q.perClumpBatches.every(part=>part.visible===(mode==='2')));
    assert.ok(base.every(blade=>blade.visible===(mode==='0')));
  }
  assert.ok(base.every((blade,i)=>blade.parent===parents[i]));
  assert.throws(()=>setChesterGrassBenchmarkMode(root,'3'),/invalid_toggle/);
  const production=realClumps();
  const p=batchChesterGrassBlades(production);
  assert.equal(p.applied,true);
  assert.equal(production.userData.chesterGrassBenchmark,undefined);
  assert.equal(production.getObjectByName('chester-instanced-grass-blades').count,216);
  assert.throws(()=>setChesterGrassBenchmarkMode(production,'2'),/missing_same_scene/);
});
test('Clump geometry has independent conservative bounding spheres for frustum culling',()=>{
  const root=realClumps();batchChesterGrassBlades(root,{retainSource:true});
  const q=root.userData.chesterGrassBenchmark;
  root.updateMatrixWorld(true);
  const camera=new THREE.PerspectiveCamera(72,390/844,.1,310);
  camera.position.set(33.88,4,19.01);
  camera.lookAt(45.88,1,12.01);camera.updateMatrixWorld(true);
  const frustum=new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const visible=q.perClumpBatches.filter(b=>frustum.intersectsObject(b));
  assert.ok(visible.length>=1&&visible.length<18,
    'driving camera must not submit 18 clumps from opposite sides of town');
  assert.equal(q.perClumpBatches.length,18);
});
test('Three-way diagnostic accepts measured reduction without reclassifying strict 215 gate',()=>{
  const result=comparePerClumpStrategy(matched(),{
    originalVsPerClump:visual,globalVsPerClump:visual});
  assert.equal(result.strictlyComparable,true);
  assert.equal(result.diagnosticPassed,true);
  assert.equal(result.metrics.globalDrawSavings,11);
  assert.equal(result.metrics.perClumpDrawSavings,11);
  assert.equal(result.metrics.triangleReductionVsGlobal,3264);
  assert.equal(result.metrics.perClumpTriangleOverdraw,0);
  assert.equal(result.originalStrictTargetUnmodified,215);
  assert.equal(result.theoreticalMaxPerClumpSavings,198);
  assert.equal(CHESTER_AB_REQUIRED_DRAW_SAVINGS,215);
  assert.equal(result.ownerApproval,false);
  assert.equal(result.normalTouchCertification,false);
  assert.equal(assertPerClumpDiagnostic(result),result);
});
test('Fail-closed comparison detects cross-session, camera, traffic, render or SHA drift',()=>{
  const changes=[
    r=>r[2].sessionId='other-session',
    r=>r[2].sceneIdentity='different-scene',
    r=>r[2].camera.x+=1,
    r=>r[2].vehicle.x+=1,
    r=>r[2].trafficFingerprint='traffic-moved',
    r=>r[2].trafficFrozen=false,
    r=>r[2].buildSha='a'.repeat(40),
    r=>r[2].frames=239,
    r=>r[2].renderScale=.6,
    r=>r[2].sourceGrassFrustum.perClumpInFrustum=17,
    r=>r[2].drawCallRange=[241,244],
    r=>r[2].triangleRange=[45000,45001],
    r=>r[2].physicalHardware=true,
  ];
  for(const change of changes){
    const data=matched();change(data);
    const r=comparePerClumpStrategy(data,{
      originalVsPerClump:visual,globalVsPerClump:visual});
    assert.equal(r.diagnosticPassed,false,JSON.stringify(r));
    assert.throws(()=>assertPerClumpDiagnostic(r),/diagnostic_failed/);
  }
});
test('Missing visual proof, triangle regression or >17 draw overhead cannot pass',()=>{
  const data=matched();
  const missing=comparePerClumpStrategy(data,{globalVsPerClump:visual});
  assert.equal(missing.diagnosticPassed,false);
  assert.ok(missing.failures.some(f=>f.includes('visual_diff_missing')));
  const overdraw=matched();overdraw[2].triangles=49000;
  overdraw[2].triangleRange=[49000,49000];
  const r=comparePerClumpStrategy(overdraw,{
    originalVsPerClump:visual,globalVsPerClump:visual});
  assert.equal(r.diagnosticPassed,false);
  assert.ok(r.failures.includes('per_clump_triangle_regression'));
  const draws=matched();draws[2].drawCalls=260;draws[2].drawCallRange=[260,260];
  const q=comparePerClumpStrategy(draws,{
    originalVsPerClump:visual,globalVsPerClump:visual});
  assert.equal(q.diagnosticPassed,false);
  assert.ok(q.failures.includes('more_than_17_extra_clump_draws'));
  const pixels=comparePerClumpStrategy(matched(),{
    originalVsPerClump:{diffSaved:true,changedFraction:.1},
    globalVsPerClump:visual});
  assert.equal(pixels.diagnosticPassed,false);
});
