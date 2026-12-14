/**
 * Disposable render-only QA page. No World session, save system, input handlers
 * or local services are instantiated. The original town and its static traffic
 * are constructed ONCE. A/B only changes 216 grass blade visibility versus
 * their already-built shared InstancedMesh.
 */
import * as THREE from 'three';
import {buildNeighbourhood} from './chester.js';
import {buildVehicle} from './vehicle-factory.js';
import {setChesterGrassBenchmarkMode} from './chester-grass-instancing.js';

const query=new URLSearchParams(location.search);
const initial=query.get('tggChesterGrassBatch')??'0';
if(initial!=='0'&&initial!=='1'&&initial!=='2')throw Error('invalid_chester_perf_query_toggle');

const checkpoints=Object.freeze({
  handoff:Object.freeze({x:42.88,z:12.01,heading:Math.PI/2}),
  'family-frontage':Object.freeze({x:3.64,z:11.80,heading:Math.PI/2}),
  // Diagnostic-only high-angle view: covers all authored 18 clumps spread
  // across the town, not a plausible driving or park-walking camera.
  'grass-overview':Object.freeze({x:0,z:-15,heading:Math.PI/2,diagnosticOverview:true}),
});
const width=390,height=844,scale=.75;
const renderSize={width:Math.round(width*scale),height:Math.round(height*scale)};
const host=document.getElementById('chester-benchmark-host');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0xabc0d0);
scene.add(new THREE.AmbientLight(0xffffff,1.25));
const sun=new THREE.DirectionalLight(0xffefd7,2.0);
sun.position.set(20,75,25);sun.castShadow=false;scene.add(sun);
const settings={quality:'low',mobile:true,shadows:false,propDensity:.65,drawDistance:260,renderScale:scale};
const world=buildNeighbourhood({settings,benchmarkGrassToggle:true});
if(world.root.userData.chesterGrassBatch?.applied!==true
  ||world.root.userData.chesterGrassBatch?.blades!==216)
  throw Error('chester_benchmark_batch_not_applied');
scene.add(world.root);
const car=buildVehicle('family-sedan');
scene.add(car);
const camera=new THREE.PerspectiveCamera(72,renderSize.width/renderSize.height,.1,310);
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
renderer.setPixelRatio(1);
renderer.setSize(renderSize.width,renderSize.height,false);
renderer.shadowMap.enabled=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1;
renderer.domElement.id='chester-perf-canvas';
renderer.domElement.style.width=width+'px';
renderer.domElement.style.height=height+'px';
host.appendChild(renderer.domElement);

// No requestAnimationFrame engine loop is started. The local traffic update()
// is intentionally not called, including during all 240-frame captures.
const trafficSnapshot=JSON.stringify(world.localTraffic.snapshot());
const sceneIdentity=world.root.uuid;
const sessionId='chester-qa-'+Math.round(performance.timeOrigin)+'-'+Math.round(performance.now());
let activeLabel='handoff',mode='0',busy=false;
const number=v=>Math.round(v*1000000)/1000000;
const pose=()=>{
  const q=camera.quaternion;
  const p=camera.position;
  return {x:number(p.x),y:number(p.y),z:number(p.z),
    qx:number(q.x),qy:number(q.y),qz:number(q.z),qw:number(q.w),
    heading:number(camera.rotation.y)};
};
const vehiclePose=()=>({
  x:number(car.position.x),z:number(car.position.z),
  heading:number(car.rotation.y),
});
const renderConfigFingerprint=JSON.stringify({
  width:renderSize.width,height:renderSize.height,pixelRatio:renderer.getPixelRatio(),
  profile:'qa-mobile-low',renderScale:scale,shadowMap:renderer.shadowMap.enabled,
  toneMapping:renderer.toneMapping,postProcessing:false,
});

function configureCheckpoint(label){
  if(busy)throw Error('chester_benchmark_capture_in_progress');
  const point=checkpoints[label];
  if(!point)throw Error('chester_benchmark_unknown_checkpoint');
  activeLabel=label;
  car.position.set(point.x,0,point.z);
  car.rotation.y=point.heading;
  if(point.diagnosticOverview){
    // Keep the SAME portrait profile (72 deg vertical FoV, 0.75 render
    // scale), but look downward from 285m so +/-60.5m road clumps and
    // the six park clumps fit inside the horizontal camera frustum.
    camera.position.set(0,285,-15);
    camera.lookAt(.001,0,-15);
  }else{
    camera.position.set(point.x-9,4.0,point.z+7.0);
    camera.lookAt(point.x+3,1.0,point.z);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);
  return {checkpoint:activeLabel,camera:pose(),vehicle:vehiclePose()};
}
function setBatchMode(value){
  if(busy)throw Error('chester_benchmark_capture_in_progress');
  const state=setChesterGrassBenchmarkMode(world.root,value);
  mode=value;
  const params=new URLSearchParams(location.search);
  params.set('tggChesterGrassBatch',mode);
  history.replaceState(null,'',location.pathname+'?'+params.toString());
  return state;
}
// Frustum census is independent of temporary A/B visibility. This proves
// geometric inclusion, not physical screen occlusion or legibility.
const grassFrustumCensus=()=>{
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const source=world.root.userData.chesterGrassBenchmark?.blades;
  if(!Array.isArray(source)||source.length!==216)throw Error('source_grass_census_missing');
  const projection=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new THREE.Frustum().setFromProjectionMatrix(projection);
  const inside=source.filter(blade=>frustum.intersectsObject(blade)).length;
  const parts=world.root.userData.chesterGrassBenchmark.perClumpBatches;
  if(!Array.isArray(parts)||parts.length!==18)
    throw Error('qa_per_clump_batches_not_created');
  const visibleClumps=parts.filter(part=>frustum.intersectsObject(part)).length;
  return {sourceTotal:source.length,sourceInFrustum:inside,
    sourceOutOfFrustum:source.length-inside,
    perClumpTotal:parts.length,perClumpInFrustum:visibleClumps,
    perClumpOutOfFrustum:parts.length-visibleClumps,
    method:'THREE.Frustum.intersectsObject',
    note:'geometric camera frustum only; no occlusion or per-pixel visibility claim'};
};
function verifyStable(before){
  if(JSON.stringify(world.localTraffic.snapshot())!==trafficSnapshot)
    throw Error('chester_benchmark_traffic_moved');
  if(JSON.stringify(pose())!==JSON.stringify(before.camera))
    throw Error('chester_benchmark_camera_moved');
  if(JSON.stringify(vehiclePose())!==JSON.stringify(before.vehicle))
    throw Error('chester_benchmark_vehicle_moved');
  if(world.root.uuid!==sceneIdentity)throw Error('chester_benchmark_scene_rebuilt');
  if(renderConfigFingerprint!==before.renderConfigFingerprint)
    throw Error('chester_benchmark_render_settings_changed');
}
async function capture240(buildSha) {
  if(busy)throw Error('chester_benchmark_capture_in_progress');
  if(!/^[a-f0-9]{40}$/i.test(String(buildSha||'')))throw Error('exact_head_sha_required');
  const before={
    camera:pose(),vehicle:vehiclePose(),
    renderConfigFingerprint,checkpoint:activeLabel,mode,
  };
  busy=true;
  try {
    // Warm the SAME renderer without changing camera, traffic or grass mode.
    for(let i=0;i<5;i++){renderer.info.reset();renderer.render(scene,camera);}
    const intervals=[],calls=[],triangles=[];
    let last=performance.now();
    for(let i=0;i<240;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const frameStarted=performance.now();
      renderer.info.reset();
      renderer.render(scene,camera);
      const frameEnded=performance.now();
      intervals.push(frameEnded-last);
      last=frameEnded;
      calls.push(renderer.info.render.calls);
      triangles.push(renderer.info.render.triangles);
    }
    verifyStable(before);
    const grassFrustum=grassFrustumCensus();
    const sorted=[...intervals].sort((a,b)=>a-b);
    const pct=p=>sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)];
    const stableMedian=array=>[...array].sort((a,b)=>a-b)[Math.floor(array.length/2)];
    const frameMs=intervals.reduce((a,b)=>a+b,0)/intervals.length;
    return {
      schema:1,source:'real-three-webgl-renderer',mode:before.mode,
      tggChesterGrassBatch:before.mode,checkpoint:before.checkpoint,
      grassStrategy:before.mode==='0'?'original-source':
        before.mode==='1'?'single-global-batch':'eighteen-local-batches',
      sessionId,sceneIdentity,buildSha:buildSha.toLowerCase(),
      camera:before.camera,vehicle:before.vehicle,
      trafficFrozen:true,trafficFingerprint:trafficSnapshot,
      renderConfigFingerprint,renderScale:scale,
      frames:intervals.length,p50Ms:pct(.5),p95Ms:pct(.95),
      meanMs:frameMs,observedFps:1000/frameMs,
      drawCalls:stableMedian(calls),triangles:stableMedian(triangles),
      drawCallRange:[Math.min(...calls),Math.max(...calls)],
      triangleRange:[Math.min(...triangles),Math.max(...triangles)],
      intervalsMs:intervals,
      grassBatch:world.root.userData.chesterGrassBatch,
      staticTrafficCount:world.localTraffic.snapshot().length,
      sourceGrassFrustum:grassFrustum,
      screenshot:'chester-'+before.checkpoint+'-'+before.mode+'.png',
      imageReady:true,
      renderer:'Chromium SwiftShader' ,
      physicalHardware:false,normalTouchAcceptance:false,
    };
  }finally{busy=false;}
}
configureCheckpoint('handoff');
setBatchMode(initial);
window.__TGG_CHESTER_PERF__=Object.freeze({
  setCheckpoint:configureCheckpoint,setBatchMode,capture240,
  state:()=>({checkpoint:activeLabel,mode,sessionId,sceneIdentity,
    trafficFingerprint:trafficSnapshot,camera:pose(),vehicle:vehiclePose(),
    renderConfigFingerprint,grassBatch:world.root.userData.chesterGrassBatch,
    sourceGrassFrustum:grassFrustumCensus()}),
});
