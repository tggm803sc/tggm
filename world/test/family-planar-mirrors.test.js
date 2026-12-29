import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {applyFamilyFixtures} from '../src/world/life/family-fixtures.js';
import {findFamilyMirrors,familyMirrorBudget,nearestFamilyMirror,reflectedFamilyView,installFamilyMirrorShader,createFamilyMirrorPass} from '../src/world/game/family-planar-mirrors.js';
const settings={mobile:true,dynamicLights:0,detail:'low'};
const build=()=>buildFamilyHome({settings,includeThresholdView:false});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
function viewing(eye,target){
 const camera=new THREE.PerspectiveCamera(58,1.6,.1,100);
 camera.position.set(...eye);camera.lookAt(...target);camera.updateMatrixWorld(true);
 return camera;
}
test('four existing mirror surfaces are named without adding geometry, material batches or changing mirror fixture height',()=>{
 const h=build(),records=findFamilyMirrors(h.root);
 assert.deepEqual(records.map(r=>r.spec.room),['sister-bedroom','hall','bathroom','parents-ensuite']);
 const ensuite=records.find(r=>r.spec.room==='parents-ensuite');
 assert.ok(!ensuite.anchor.isMesh&&ensuite.mesh.isMesh,'ensuite uses its existing steel batch');
 const sister=records[0];assert.equal(sister.mesh,sister.anchor);
 assert.deepEqual([h.batching.before,h.batching.after,h.batching.batches,h.batching.geometryBytes],[1111,185,66,1117584]);
 let meshes=0,triangles=0;h.root.traverse(n=>{if(n.isMesh){meshes++;triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;}});
 assert.equal(meshes,186);assert.equal(triangles,66482);
 assert.ok(applyFamilyFixtures(h.root,{version:1,mirror:'higher'}).ok);
 const camera=viewing([-3.8,1.75,-8.53],[-1.274,1.75,-8.53]);
 const selection=nearestFamilyMirror(records,camera,{enabled:true,roomId:'sister-bedroom',player:{x:-2.7,y:.03,z:-8.53}},familyMirrorBudget(settings));
 assert.equal(selection.record.spec.name,sister.spec.name);near(selection.pose.center.y,1.75);
 near(selection.pose.center.x,-1.274);
 h.root.position.z=-28;
 const shifted=viewing([-3.8,1.75,-36.53],[-1.274,1.75,-36.53]);
 const next=nearestFamilyMirror(records,shifted,{enabled:true,roomId:'sister-bedroom',player:{x:-2.7,y:.03,z:-36.53}},familyMirrorBudget(settings));
 near(next.pose.center.z,-36.53);
});
test('only a nearby front-facing mirror in the player room can receive one bounded pass',()=>{
 const h=build(),records=findFamilyMirrors(h.root),budget=familyMirrorBudget(settings);
 assert.deepEqual([budget.size,budget.intervalMs],[128,450]);
 assert.equal(familyMirrorBudget(settings,90).intervalMs,1000);
 assert.equal(familyMirrorBudget({detail:'high'}).size,256);
 const p={enabled:true,roomId:'hall',player:{x:-1.5,y:.03,z:.35}};
 const cam=viewing([-1.1,1.55,.35],[-2.79,1.55,.35]);
 assert.equal(nearestFamilyMirror(records,cam,p,budget).record.spec.name,'family-hall-mirror-glass');
 assert.equal(nearestFamilyMirror(records,cam,{...p,roomId:'bathroom'},budget),null);
 assert.equal(nearestFamilyMirror(records,cam,{...p,enabled:false},budget),null);
 assert.equal(nearestFamilyMirror(records,cam,{...p,player:{x:2,z:-3}},budget),null);
 const away=viewing([-1.1,1.55,.35],[3,1.55,.35]);
 assert.equal(nearestFamilyMirror(records,away,p,budget),null);
 const behind=viewing([-3.8,1.55,.35],[-2.79,1.55,.35]);
 assert.equal(nearestFamilyMirror(records,behind,p,budget),null);
 for(const [id,eye,target,player] of [
  ['bathroom',[-5.6,1.72,2.2],[-5.6,1.72,.735],{x:-5.6,z:1.9}],
  ['parents-ensuite',[6.2,1.44,-8.0],[6.2,1.44,-9.9725],{x:6.2,z:-8.3}],
 ]){
  const match=nearestFamilyMirror(records,viewing(eye,target),{enabled:true,roomId:id,player},budget);
  assert.equal(match.record.spec.room,id);
 }
});
test('mirrored camera is mathematically reflected, front room retained, behind-plane clipped and image projective',()=>{
 const source=viewing([-3.8,1.6,-8.53],[-1.274,1.6,-8.53]);
 const pose={center:new THREE.Vector3(-1.274,1.6,-8.53),normal:new THREE.Vector3(-1,0,0)};
 const reflected=new THREE.PerspectiveCamera(),matrix=new THREE.Matrix4();
 assert.ok(reflectedFamilyView(source,pose,reflected,matrix,5));
 near(reflected.position.x,2*pose.center.x-source.position.x);
 near(reflected.position.y,source.position.y);
 near(reflected.position.z,source.position.z);
 near(reflected.getWorldDirection(new THREE.Vector3()).x,-1);
 assert.ok(reflected.far<8);
 const front=pose.center.clone().addScaledVector(pose.normal,.5).project(reflected);
 const back=pose.center.clone().addScaledVector(pose.normal,-.5).project(reflected);
 assert.ok(front.z>=-1&&front.z<=1,JSON.stringify(front));assert.ok(back.z< -1,JSON.stringify(back));
 const uv=new THREE.Vector4(...pose.center.toArray(),1).applyMatrix4(matrix);
 near(uv.x/uv.w,.5);near(uv.y/uv.w,.5);
 assert.equal(source.far,100);
});
test('standard material projection is restricted to the glass front rectangle, same geometry and fallback on unsupported shader',()=>{
 const shader={vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader,uniforms:{}};
 assert.equal(installFamilyMirrorShader(shader,{familyMirrorImage:{value:null}}),true);
 assert.match(shader.vertexShader,/modelMatrix\*vec4\(transformed,1\.0\)/);
 assert.match(shader.fragmentShader,/mirrorFront && mirrorBounds && mirrorProjection/);
 assert.match(shader.fragmentShader,/abs\(dot\(mirrorDelta,familyMirrorNormal\)\)<0\.0022/);
 assert.match(shader.fragmentShader,/texture2D\(familyMirrorImage,mirrorUV\)/);
 assert.equal(installFamilyMirrorShader({vertexShader:'none',fragmentShader:'none',uniforms:{}},{}),false);
});
function stubRenderer(onRender){
 let target={name:'main'},viewport=new THREE.Vector4(1,2,640,360),scissor=new THREE.Vector4(3,4,630,350),testScissor=true;
 const renderer={autoClear:false,xr:{enabled:true},shadowMap:{autoUpdate:true},info:{render:{calls:16,triangles:60}},
  getRenderTarget:()=>target,setRenderTarget:v=>{target=v;},
  getViewport:out=>out.copy(viewport),setViewport:(...args)=>{viewport=args.length===1?args[0].clone():new THREE.Vector4(...args);},
  getScissor:out=>out.copy(scissor),setScissor:(...args)=>{scissor=args.length===1?args[0].clone():new THREE.Vector4(...args);},
  getScissorTest:()=>testScissor,setScissorTest:v=>{testScissor=v;},
  getContext:()=>({isContextLost:()=>false}),
  render(scene,camera){onRender({scene,camera,target,renderer});renderer.info.render.calls+=11;renderer.info.render.triangles+=444;}
 };
 return renderer;
}
test('one actual scene, actual existing character, one shared target, throttling, cached material, immediate fallback and disposal',()=>{
 const h=build(),scene=new THREE.Scene();scene.add(h.root);
 const playerMesh=new THREE.Group();playerMesh.name='actual-Jordan';playerMesh.visible=false;scene.add(playerMesh);
 const npc=new THREE.Group();npc.name='actual-household-NPC';scene.add(npc);
 const records=findFamilyMirrors(h.root),sister=records[0],original=sister.mesh.material;
 const ctx={root:h.root,enabled:true,roomId:'sister-bedroom',player:{x:-2.7,y:.03,z:-8.53},playerMesh,revealPlayer:true};
 const camera=viewing([-3.8,1.6,-8.53],[-1.274,1.6,-8.53]);
 let targetCount=0,disposed=0,rendered=0,renderError=false;
 const pass=createFamilyMirrorPass({clock:()=>0,makeTarget:size=>{targetCount++;return {width:size,height:size,texture:new THREE.Texture(),setSize(w,h){this.width=w;this.height=h;},dispose(){disposed++;}};}});
 const renderer=stubRenderer(({scene:drawn,camera:eye,target,renderer})=>{
  assert.equal(drawn,scene);assert.notEqual(eye,camera);assert.equal(target.width,128);
  assert.equal(drawn.getObjectByName('actual-Jordan'),playerMesh);assert.equal(playerMesh.visible,true);
  assert.equal(drawn.getObjectByName('actual-household-NPC'),npc);assert.equal(sister.mesh.material,original);
  assert.equal(renderer.xr.enabled,false);assert.equal(renderer.shadowMap.autoUpdate,false);
  rendered++;if(renderError)throw Error('simulated context failure');
 });
 const tick=(now,context=ctx)=>pass.update({renderer,scene,camera,settings,context,now,frameMs:25});
 const main=renderer.getRenderTarget();
 for(let i=0;i<7;i++)assert.equal(tick(i*25),false);
 assert.equal(targetCount,0);assert.equal(rendered,0);
 assert.equal(tick(175),true);assert.equal(rendered,1);
 assert.equal(playerMesh.visible,false);assert.equal(renderer.getRenderTarget(),main);
 assert.equal(renderer.xr.enabled,true);assert.equal(renderer.shadowMap.autoUpdate,true);assert.equal(renderer.autoClear,false);
 assert.deepEqual(renderer.getViewport(new THREE.Vector4()).toArray(),[1,2,640,360]);
 assert.deepEqual(renderer.getScissor(new THREE.Vector4()).toArray(),[3,4,630,350]);
 assert.equal(renderer.getScissorTest(),true);
 const cached=sister.mesh.material;assert.notEqual(cached,original);
 assert.equal(pass.snapshot().lastDraws,11);assert.equal(pass.snapshot().lastTriangles,444);
 assert.equal(tick(200),false);assert.equal(tick(624),false);assert.equal(rendered,1);
 assert.equal(tick(625),true);assert.equal(sister.mesh.material,cached,'do not allocate a new shader material on each update');
 assert.equal(targetCount,1);
 assert.equal(tick(650,{...ctx,enabled:false}),false);assert.equal(sister.mesh.material,original);
 assert.equal(pass.snapshot().active,null);
 for(let i=0;i<7;i++)assert.equal(tick(675+i*25),false);
 assert.equal(tick(1075),true);
 renderError=true;assert.equal(tick(1525),false);assert.equal(sister.mesh.material,original);
 assert.equal(pass.snapshot().failed,true);assert.equal(playerMesh.visible,false);assert.equal(renderer.getRenderTarget(),main);
 assert.equal(tick(1800),false,'failure is bounded until clear');
 pass.clear();assert.equal(disposed,1);assert.equal(pass.snapshot().buffer,null);
});
test('cold, unmeasured and slow base cadence never allocate or submit; expensive actual submission latches static fallback',()=>{
 const h=build(),scene=new THREE.Scene();scene.add(h.root);
 let nowCPU=0,calls=0;
 const camera=viewing([-3.8,1.6,-8.53],[-1.274,1.6,-8.53]);
 const ctx={root:h.root,enabled:true,roomId:'sister-bedroom',player:{x:-2.7,z:-8.53}};
 const renderer=stubRenderer(()=>{nowCPU+=200;calls++;});
 const pass=createFamilyMirrorPass({clock:()=>nowCPU,makeTarget:size=>({width:size,height:size,texture:new THREE.Texture(),dispose(){}})});
 const tick=(now,frameMs)=>pass.update({renderer,scene,camera,context:ctx,settings,now,frameMs});
 for(const [i,ms] of [null,0,NaN,Infinity,-1,8832.9,100,51].entries())assert.equal(tick(i*10000,ms),false);
 assert.equal(pass.snapshot().buffer,null);assert.equal(calls,0);
 for(let i=0;i<7;i++)assert.equal(tick(80000+i*25,25),false);
 assert.equal(tick(80200,100),false,'one slow frame restarts the complete base qualification');
 assert.equal(pass.snapshot().healthyBaseFrames,0);
 for(let i=0;i<7;i++)assert.equal(tick(81000+i*25,25),false);
 assert.equal(calls,0);assert.equal(tick(81175,25),false,'expensive pass is not installed as active glass');
 assert.equal(calls,1);assert.equal(pass.snapshot().frames,1,'actual submitted work still counted');
 assert.equal(pass.snapshot().lastCpuSubmissionMs,200);assert.equal(pass.snapshot().cadenceHeld,true);
 assert.equal(pass.snapshot().cadenceReason,'reflection-submission-over-budget');
 assert.equal(pass.snapshot().active,null);assert.equal(pass.snapshot().buffer,null);
 for(let i=0;i<20;i++)assert.equal(tick(100000+i*1000,25),false);
 assert.equal(calls,1,'no repeated probes after actual cost overload');
 pass.clear();assert.equal(pass.snapshot().cadenceHeld,false);
});
test('next rendered interval catches a delayed reflection hitch even if CPU submission appeared cheap',()=>{
 const h=build(),scene=new THREE.Scene();scene.add(h.root);
 const camera=viewing([-3.8,1.6,-8.53],[-1.274,1.6,-8.53]);
 const ctx={root:h.root,enabled:true,roomId:'sister-bedroom',player:{x:-2.7,z:-8.53}};
 let calls=0;const renderer=stubRenderer(()=>{calls++;});
 const pass=createFamilyMirrorPass({clock:()=>0,makeTarget:size=>({width:size,height:size,texture:new THREE.Texture(),dispose(){}})});
 const tick=(now,frameMs)=>pass.update({renderer,scene,camera,context:ctx,settings,now,frameMs});
 for(let i=0;i<7;i++)assert.equal(tick(i*25,25),false);
 assert.equal(tick(175,25),true);assert.equal(calls,1);
 assert.equal(tick(400,225),false);assert.equal(pass.snapshot().active,null);
 assert.equal(pass.snapshot().cadenceHeld,true);assert.equal(pass.snapshot().cadenceReason,'reflection-frame-over-budget');
 for(let i=0;i<20;i++)assert.equal(tick(1000+i*25,25),false);
 assert.equal(calls,1);pass.clear();
});
