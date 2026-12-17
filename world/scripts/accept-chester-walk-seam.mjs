import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:4173/world.html');
assert(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname),'Run only against a disposable loopback QA build.');
const out=resolve(process.argv[3]||'artifacts/chester-walk-seam');
const input=process.env.TGG_WALK_SEAM_INPUT||'keyboard';
assert(['keyboard','touch'].includes(input),'TGG_WALK_SEAM_INPUT must be keyboard or touch.');
const regular='untouched-regular-career-walk-seam';
const qaKey='tgg-world:qa:family-house:saves:v1';
const profile={id:'chester-walk-seam-qa',name:'Jordan QA',cash:1200,careerId:'producer'};
const start={x:0,y:0,z:5.85,heading:0};
const crossingZ=7.2, lawnEndZ=24.40, foyerEndZ=5.55;
const built=createCareerSave({profile});
assert(built.ok);
const save={...built.save,world:{...built.save.world,hour:10.25,timeOfDay:'day'}};
const memory=new Map();
assert(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:start,vehicle:null,seatId:null}),
 {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
await mkdir(out,{recursive:true});

const browser=await chromium.launch({
 ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
const context=await browser.newContext({
 viewport:{width:390,height:844},isMobile:input==='touch',hasTouch:input==='touch',reducedMotion:'reduce',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:regular}]}]},
});
const page=await context.newPage();
const cdp=input==='touch'?await context.newCDPSession(page):null;
const errors=[], checkpoints=[];
page.setDefaultTimeout(40000);
page.on('pageerror',e=>errors.push(String(e)));
page.on('crash',()=>errors.push('Chromium page crashed'));
page.on('console',m=>{
 if(m.type()==='error'||/THREE.WebGLProgram|shader error|VALIDATE_STATUS|WebGL.*context lost/i.test(m.text()))errors.push(m.text());
});
const delta=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
const painted=()=>page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugBody()?.visibleSkinnedMeshes>0,null,{polling:160,timeout:60000});
function waitForZ(target,forward){
 return page.waitForFunction(([z,outward])=>{
  const p=window.__TGG_WORLD__?.session?.debugPose();
  if(p?.scene!=='scene-family-home')return {wrongScene:p?.scene};
  return (outward?p.player.z>=z:p.player.z<=z)?{scene:p.scene,z:p.player.z}:null;
 },[target,forward],{polling:100,timeout:50000}).then(r=>r.jsonValue());
}
async function holdWalk(direction){
 if(!cdp){
  const key=direction>0?'w':'s';
  await page.keyboard.down(key);
  return ()=>page.keyboard.up(key);
 }
 const rect=await page.locator('.w-stick').boundingBox();
 assert(rect&&rect.width>=44,'A visible, touch-size movement stick must drive the walk.');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
  {id:12,x:Math.round(rect.x+rect.width*.5),y:Math.round(rect.y+rect.height*(.5-.43*direction))},
 ]});
 return ()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function shot(name){
 const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
 assert(png?.startsWith('data:image/png;base64,'),'Missing actual rendered game capture.');
 await writeFile(resolve(out,name+'.png'),Buffer.from(png.split(',')[1],'base64'));
}
async function beginWatch(){
 await page.evaluate(z=>{
  const session=window.__TGG_WORLD__.session;
  const trace={frames:[],sceneChanges:[],phase:'settled-foyer',running:true,stopped:false};
  // Listener is scoped to this disposable playthrough. It observes loadScene
  // notifications without replacing/intercepting any local movement code.
  const unlisten=session.onSceneChange(event=>trace.sceneChanges.push(event));
  function sample(t){
   if(!trace.running){trace.stopped=true;unlisten();return;}
   const state=session.debugPose(),p=state.player,c=state.camera,cam=session.cameraPose();
   const near=Math.abs(p.z-z)<1.10;
   const index=trace.frames.length;
   const body=index===0||index%(near?2:10)===0?session.debugBody():null;
   const door=near?session.debugDoorStates().find(row=>row.id==='chester-front'):null;
   trace.frames.push({t,phase:trace.phase,scene:state.scene,mode:state.mode,
    p:[p.x,p.y,p.z],c:[c.x,c.y,c.z],aim:cam.target,fov:cam.fov,
    ...(body?{rig:body.rigId,visible:body.visible,skinned:body.visibleSkinnedMeshes}:{}),
    ...(door?{door:door.open}:{}),
   });
   if(trace.frames.length>=4500){trace.stopped=true;unlisten();return;}
   trace.frame=requestAnimationFrame(sample);
  }
  window.__chesterWalkSeam=trace;
  trace.frame=requestAnimationFrame(sample);
 },crossingZ);
 await page.waitForFunction(()=>window.__chesterWalkSeam?.frames.length>=3,null,{polling:100,timeout:5000});
}
const phase=name=>page.evaluate(label=>{window.__chesterWalkSeam.phase=label;},name);
async function endWatch(){
 return page.evaluate(()=>{
  const trace=window.__chesterWalkSeam;
  if(!trace)return null;
  trace.running=false;
  return new Promise(done=>{
   function read(){
    if(trace.stopped)done({frames:trace.frames,sceneChanges:trace.sceneChanges});
    else requestAnimationFrame(read);
   }
   read();
  });
 });
}
async function walkTo(z,forward){
 const label=forward?'outbound':'inbound';
 await phase(label);
 const release=await holdWalk(forward?1:-1);
 let reached;
 try{reached=await waitForZ(z,forward);}
 finally{await release();}
 assert.equal(reached.scene,'scene-family-home',label+' unexpectedly loaded another scene: '+JSON.stringify(reached));
 const at=await pose();
 assert(Math.abs(at.player.x)<.36,label+' must stay on the physical front-door line: '+JSON.stringify(at.player));
 checkpoints.push({label,pose:at});
 console.log(label,JSON.stringify(at.player));
}
function verifyTrace(trace,rig){
 assert(trace?.frames.length>40,'Collect multiple real frames across both segments.');
 assert.deepEqual(trace.sceneChanges,[],'No scene load or unload while crossing the front door or walking back.');
 const {frames}=trace,report={maxPlayerM:0,maxCameraM:0,maxAimM:0,maxCameraDistanceM:0,maxVerticalM:0,
  maxThresholdCameraM:0,doorOpenObserved:false,sampledBodies:0,crossings:[],boundedFrames:0};
 for(let n=0;n<frames.length;n++){
  const f=frames[n];
  assert.equal(f.scene,'scene-family-home');
  assert.equal(f.mode,'foot');
  assert([...f.p,...f.c,...f.aim,f.fov].every(Number.isFinite),'Camera and actor must remain finite.');
  if(f.rig){assert.equal(f.rig,rig,'Jordan was replaced across the door');assert(f.visible&&f.skinned>0,'Jordan disappeared while crossing the door');report.sampledBodies++;}
  const cameraDistance=delta(f.c,f.p);
  report.maxCameraDistanceM=Math.max(report.maxCameraDistanceM,cameraDistance);
  assert(cameraDistance<9.0,'Camera detached from Jordan: '+JSON.stringify(f));
  if(f.door>=.80)report.doorOpenObserved=true;
  if(!n)continue;
  const previous=frames[n-1],dr=delta(f.p,previous.p),dc=delta(f.c,previous.c),da=delta(f.aim,previous.aim);
  const y=Math.abs(f.p[1]-previous.p[1]);
  report.maxPlayerM=Math.max(report.maxPlayerM,dr);report.maxCameraM=Math.max(report.maxCameraM,dc);
  report.maxAimM=Math.max(report.maxAimM,da);report.maxVerticalM=Math.max(report.maxVerticalM,y);
  report.boundedFrames++;
  const near=Math.min(Math.abs(f.p[2]-crossingZ),Math.abs(previous.p[2]-crossingZ))<.80;
  if(near)report.maxThresholdCameraM=Math.max(report.maxThresholdCameraM,dc);
  // Simulation clamps each rendered delta to 0.1s and this is a normal 3.5m/s
  // walk. Bounds allow porch steps/measurement rounding, not a foyer jump.
  const sample={frame:n,dtMs:Math.round(f.t-previous.t),p:f.p,c:f.c,dr,dc,da};
  assert(dr<.56&&y<=.23,'Player/capsule snapped or skipped stairs: '+JSON.stringify(sample));
  assert(dc<(near?1.45:1.70)&&da<1.10,'Camera cut instead of following: '+JSON.stringify(sample));
  if((previous.p[2]<crossingZ)!==(f.p[2]<crossingZ)){
   report.crossings.push({direction:f.p[2]>previous.p[2]?'outbound':'inbound',playerM:dr,cameraM:dc,aimM:da,frame:n,z:f.p[2]});
  }
 }
 assert(report.sampledBodies>=8);
 assert.equal(report.doorOpenObserved,true,'The actual hinged front leaf must open while Jordan approaches.');
 assert.deepEqual(report.crossings.map(x=>x.direction),['outbound','inbound'],'The walk must cross the same threshold each way.');
 assert(Math.max(...frames.map(f=>f.p[2]))-crossingZ>=17,'Walk the full approximately 17m from threshold to curb, not a handoff jump.');
 return report;
}
let trace=null,report=null;
try{
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-family-home',null,{polling:100,timeout:65000});
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular,'Use VITE_TGG_FAMILY_HOUSE_QA=1, never production saves.');
 const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
 if(await skip.isVisible())await skip.click();
 await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
 await painted();
 // Heading only, before recording. No teleport/forced scene change, no
 // debug tick/telemetry injection, no fake movement after normal Continue.
 await page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session;
  s.debugSetCamera({yaw:0});s.debugFace(0);
 });
 const initial=await pose();
 assert(initial.mode==='foot'&&Math.abs(initial.player.x)<.3&&initial.player.z>4.9&&initial.player.z<6.3,'Expected near-door QA Continue');
 checkpoints.push({label:'initial-foyer',pose:initial});
 const rig=await page.evaluate(()=>window.__TGG_WORLD__.session.debugBody().rigId);
 await shot('01-foyer-before');
 await beginWatch();
 await walkTo(lawnEndZ,true);
 await phase('curb');
 await shot('02-walked-lawn-to-curb');
 await walkTo(foyerEndZ,false);
 await phase('return-living');
 trace=await endWatch();
 report=verifyTrace(trace,rig);
 await shot('03-returned-to-living-room');
 if(process.env.TGG_WALK_SEAM_KITCHEN==='1'){
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugFace(Math.PI/2));
  const release=await holdWalk(1);
  try{
   await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().player.x>3.8,null,{polling:100,timeout:16000});
  }finally{await release();}
  const kitchen=await pose();
  assert.equal(kitchen.scene,'scene-family-home');
  assert(kitchen.player.z>4.6&&kitchen.player.z<6.5);
  checkpoints.push({label:'kitchen',pose:kitchen});
  await shot('04-kitchen-after-reentry');
 }
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
 assert.deepEqual(errors,[]);
 await writeFile(resolve(out,'walk-seam.json'),JSON.stringify({input,emulatedOnly:true,checkpoints,report,regularCareerUnchanged:true,errors},null,2));
 await writeFile(resolve(out,'walk-seam-trace.json'),JSON.stringify(trace));
 console.log('PASS: seamless feet and camera through the same Chester door and 17m lawn, both directions',JSON.stringify(report));
}catch(error){
 if(!trace)trace=await endWatch().catch(()=>null);
 await writeFile(resolve(out,'walk-seam-failure.json'),JSON.stringify({input,error:String(error),checkpoints,report,errors,trace},null,2));
 await page.screenshot({path:resolve(out,'walk-seam-failure.png'),timeout:5000}).catch(()=>{});
 throw error;
}finally{
 await browser.close();
}
