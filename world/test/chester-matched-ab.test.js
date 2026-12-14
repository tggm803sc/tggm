import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGrassClump} from '../src/world/game/vegetation.js';
import {batchChesterGrassBlades,setChesterGrassBenchmarkMode}
  from '../src/world/game/chester-grass-instancing.js';
import {compareMatchedChester,assertMatchedChesterResult,
  CHESTER_AB_FRAME_TARGET,CHESTER_AB_REQUIRED_DRAW_SAVINGS}
  from '../scripts/chester-matched-gate.mjs';

const sha='f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92';
function staticScene(){
  const root=new THREE.Group();
  for(let i=0;i<18;i++)
    root.add(createGrassClump({x:i*3.2-30,z:i%3+5,radius:.7}));
  return root;
}
function visibleCylinders(root){
  let count=0;
  root.traverse(n=>{if(n.isMesh&&!n.isInstancedMesh&&n.geometry?.type==='CylinderGeometry'&&n.visible)count++;});
  return count;
}
function controlled(){
  const baseline={
    checkpoint:'handoff',tggChesterGrassBatch:'0',frames:240,
    buildSha:sha,sessionId:'same-tab-same-session',sceneIdentity:'single-root-123',
    camera:{x:33.88,y:4,z:19.01,qx:0,qy:0,qz:0,qw:1,heading:0},
    vehicle:{x:42.88,z:12.01,heading:Math.PI/2},
    renderConfigFingerprint:'390x844-0.75-swiftshader',renderScale:.75,
    trafficFrozen:true,trafficFingerprint:'traffic-still',
    renderer:'Chromium SwiftShader',physicalHardware:false,
    grassBatch:{applied:true,blades:216},
    drawCalls:616,drawCallRange:[616,616],triangles:173878,
    p50Ms:260,p95Ms:480,observedFps:3.8,
  };
  const candidate={...structuredClone(baseline),
    tggChesterGrassBatch:'1',drawCalls:401,drawCallRange:[401,401],triangles:173878,
    p50Ms:220,p95Ms:450,observedFps:4.1};
  return [baseline,candidate];
}
const pixels={diffSaved:true,changedFraction:0.005};
test('QA-only reversible A/B retains 216 exact original blades and same world transforms',()=>{
  const root=staticScene();
  const source=[];
  root.traverse(n=>{if(n.isMesh)source.push(n);});
  assert.equal(source.length,216);
  root.updateMatrixWorld(true);
  const original=source.map(x=>x.matrixWorld.toArray());
  const r=batchChesterGrassBlades(root,{retainSource:true});
  assert.equal(r.applied,true);assert.equal(r.benchmarkOnly,true);
  assert.equal(root.getObjectByName('chester-instanced-grass-blades').visible,false);
  assert.equal(visibleCylinders(root),216);
  const on=setChesterGrassBenchmarkMode(root,'1');
  assert.equal(on.mode,'1');assert.equal(visibleCylinders(root),0);
  assert.equal(root.getObjectByName('chester-instanced-grass-blades').visible,true);
  const off=setChesterGrassBenchmarkMode(root,'0');
  assert.equal(off.mode,'0');assert.equal(visibleCylinders(root),216);
  root.updateMatrixWorld(true);
  source.forEach((x,i)=>assert.deepEqual(x.matrixWorld.toArray(),original[i]));
  assert.throws(()=>setChesterGrassBenchmarkMode(root,'2'),/invalid_toggle/);
  assert.equal(root.userData.chesterGrassBenchmark.count,216);
});
test('Production grass batching still removes and disposes originals',()=>{
  const root=staticScene();
  const r=batchChesterGrassBlades(root);
  assert.equal(r.applied,true);
  assert.equal(visibleCylinders(root),0);
  assert.equal(root.userData.chesterGrassBenchmark,undefined);
  assert.equal(root.getObjectByName('chester-instanced-grass-blades').count,216);
  assert.throws(()=>setChesterGrassBenchmarkMode(root,'0'),/missing_same_scene_source/);
});
test('Strict 215 draw gate with matched real-frame evidence is never weakened',()=>{
  assert.equal(CHESTER_AB_FRAME_TARGET,240);
  assert.equal(CHESTER_AB_REQUIRED_DRAW_SAVINGS,215);
  const [a,b]=controlled();
  const outcome=compareMatchedChester(a,b,{visual:pixels});
  assert.equal(outcome.strictPass,true);
  assert.equal(outcome.drawCallsSaved,215);
  assert.equal(assertMatchedChesterResult(outcome),outcome);
});
test('Cross-run camera/traffic/vehicle/render differences fail closed',()=>{
  const edits=[
    b=>{b.sessionId='other-tab';},
    b=>{b.sceneIdentity='new-scene';},
    b=>{b.camera.x+=1;},
    b=>{b.vehicle.x+=1;},
    b=>{b.trafficFingerprint='new-car-in-view';},
    b=>{b.trafficFrozen=false;},
    b=>{b.renderConfigFingerprint='lower-resolution';},
    b=>{b.renderScale=.6;},
    b=>{b.buildSha='a'.repeat(40);},
    b=>{b.frames=239;},
    b=>{b.drawCallRange=[399,401];},
    b=>{b.checkpoint='family-frontage';},
    b=>{b.renderer='Hardware Android';},
  ];
  for(const edit of edits){
    const [a,b]=controlled();edit(b);
    const result=compareMatchedChester(a,b,{visual:pixels});
    assert.equal(result.strictPass,false,'unsafe delta '+JSON.stringify(result.findings));
    assert.throws(()=>assertMatchedChesterResult(result),/strict_gate_failed/);
  }
});
test('Savings of 214 or missing real PNG diff cannot pass',()=>{
  const [a,b]=controlled();
  b.drawCalls=402;b.drawCallRange=[402,402];
  const weak=compareMatchedChester(a,b,{visual:pixels});
  assert.equal(weak.strictPass,false);
  assert.ok(weak.findings.includes('215_draw_call_savings_not_proven'));
  b.drawCalls=401;b.drawCallRange=[401,401];
  const noScreenshot=compareMatchedChester(a,b,{visual:{diffSaved:false}});
  assert.equal(noScreenshot.strictPass,false);
  assert.ok(noScreenshot.findings.includes('png_diff_missing'));
  const visualChange=compareMatchedChester(a,b,
    {visual:{diffSaved:true,changedFraction:.55}});
  assert.equal(visualChange.strictPass,false);
  assert.ok(visualChange.findings.includes('visual_difference_requires_review'));
});
test('Vertex/triangle geometry of static 216 blades stays identical after repeated toggles',()=>{
  const root=staticScene();
  const originals=[];
  root.traverse(n=>{if(n.isMesh)originals.push(n);});
  const count=originals.reduce((s,n)=>s+n.geometry.index.count/3,0);
  assert.equal(count,3456);
  batchChesterGrassBlades(root,{retainSource:true});
  for(let i=0;i<4;i++){
    setChesterGrassBenchmarkMode(root,i%2?'0':'1');
    assert.equal(root.getObjectByName('chester-instanced-grass-blades').count,216);
    assert.equal(root.userData.chesterGrassBenchmark.blades.length,216);
  }
  assert.equal(originals.reduce((s,n)=>s+n.geometry.index.count/3,0),3456);
});
