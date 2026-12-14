import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGrassClump} from '../src/world/game/vegetation.js';
import {compareMatchedChester,CHESTER_AB_REQUIRED_DRAW_SAVINGS}
  from '../scripts/chester-matched-gate.mjs';

const sha='472b6b5138fa4e438cbb75c3a68f913a441ef0e7';
function sourceGrassScene(){
  const root=new THREE.Group(),groups=[];
  const zValues=[-60,-45,-30,-15,0,30];
  for(const z of zValues)for(const side of [-1,1]){
    const group=createGrassClump({x:side*60.5,z,radius:.7});
    root.add(group);groups.push(group);
  }
  for(let i=0;i<6;i++){
    const group=createGrassClump({x:-30+i*12,z:-40,radius:.8});
    root.add(group);groups.push(group);
  }
  root.updateMatrixWorld(true);
  return {root,groups};
}
function frustumVisible(root,camera){
  const frustum=new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let visible=0,total=0;
  root.traverse(n=>{if(n.isMesh&&n.geometry?.type==='CylinderGeometry'){
    total++;if(frustum.intersectsObject(n))visible++;
  }});
  return {total,visible};
}
function cameraAt(pos,target){
  const camera=new THREE.PerspectiveCamera(72,(390*.75)/(844*.75),.1,310);
  camera.position.set(...pos);camera.lookAt(...target);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return camera;
}
function capture(mode,census,checkpoint='grass-overview'){
  return {
    checkpoint,frames:240,
    tggChesterGrassBatch:mode,buildSha:sha,
    sessionId:'one-disposable-tab',sceneIdentity:'one-scene',
    camera:{x:0,y:285,z:-15,qx:0,qy:0,qz:0,qw:1,heading:0},
    vehicle:{x:0,z:-15,heading:Math.PI/2},
    trafficFrozen:true,trafficFingerprint:'three-parked-vehicles',
    renderConfigFingerprint:'mobile-low-0.75',renderScale:.75,
    renderer:'Chromium SwiftShader',physicalHardware:false,
    grassBatch:{applied:true,blades:216},
    sourceGrassFrustum:{sourceTotal:216,sourceInFrustum:census,
      sourceOutOfFrustum:216-census,method:'THREE.Frustum.intersectsObject'},
    drawCalls:mode==='0'?520:305,
    drawCallRange:mode==='0'?[520,520]:[305,305],
    triangles:mode==='0'?50000:50000,
  };
}
test('real 18 Chester clump locations fit the untouched mobile-low overview perspective',()=>{
  const {root,groups}=sourceGrassScene();
  assert.equal(groups.length,18);
  const {total,visible}=frustumVisible(root,cameraAt([0,285,-15],[.001,0,-15]));
  assert.equal(total,216);
  assert.equal(visible,216,'all 216 source cylinders must geometrically intersect the camera frustum');
});
test('original driving handoff camera cannot see all distributed Chester clumps',()=>{
  const {root}=sourceGrassScene();
  const camera=cameraAt([42.88-9,4,12.01+7],[42.88+3,1,12.01]);
  const {total,visible}=frustumVisible(root,camera);
  assert.equal(total,216);
  assert.ok(visible<216,'source culling is an essential part of why the 215 gate failed');
  assert.ok(visible>=0);
});
test('diagnostic overview requires 216/216 actual geometric frustum coverage, not just a 215 draw claim',()=>{
  const a=capture('0',216),b=capture('1',216);
  assert.equal(CHESTER_AB_REQUIRED_DRAW_SAVINGS,215);
  const visual={changedFraction:0,diffSaved:true};
  const proved=compareMatchedChester(a,b,{visual});
  assert.equal(proved.strictPass,true);
  assert.equal(proved.diagnosticOnly,true);
  assert.equal(proved.drawCallsSaved,215);
  for(const missing of [215,200,0]){
    const aBad=capture('0',missing),bBad=capture('1',missing);
    const result=compareMatchedChester(aBad,bBad,{visual});
    assert.equal(result.strictPass,false);
    assert.ok(result.findings.includes('diagnostic_overview_must_include_all_216_grass_blades'));
  }
});
test('overview refuses 214 actual draw savings and unmatched camera/traffic',()=>{
  const a=capture('0',216),b=capture('1',216);
  b.drawCalls=306;b.drawCallRange=[306,306];
  const r=compareMatchedChester(a,b,{visual:{changedFraction:0,diffSaved:true}});
  assert.equal(r.strictPass,false);
  assert.ok(r.findings.includes('215_draw_call_savings_not_proven'));
  b.drawCalls=305;b.drawCallRange=[305,305];b.camera.x=.01;
  const mismatch=compareMatchedChester(a,b,{visual:{changedFraction:0,diffSaved:true}});
  assert.equal(mismatch.strictPass,false);
  assert.ok(mismatch.findings.includes('camera_moved'));
  b.camera.x=0;b.trafficFingerprint='different-traffic';
  const changed=compareMatchedChester(a,b,{visual:{changedFraction:0,diffSaved:true}});
  assert.equal(changed.strictPass,false);
  assert.ok(changed.findings.includes('traffic_not_frozen'));
});
