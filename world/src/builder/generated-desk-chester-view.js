import { Vector2 } from 'three';
import { createEngine, QUALITY_PROFILES } from '../world/game/engine.js';
import { buildFamilyHome } from '../world/game/family-home.js';
import { CHESTER_PATH, DESK, checkChesterDesk, disposeChesterDesk, makeChesterDesk, prepChesterDeskRoom } from './generated-desk-chester.js';

const PASSES=[false,true,true,false];
const WARM=18,SAMPLES=24;
const round=n=>Math.round(n*100)/100;
const percentile=(samples,p)=>{
 const sorted=samples.slice().sort((a,b)=>a-b);
 return round(sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]);
};
function metrics(frames){
 return {samples:frames.length,p50Ms:percentile(frames.map(x=>x.ms),.5),p95Ms:percentile(frames.map(x=>x.ms),.95),
   p50Draws:percentile(frames.map(x=>x.draws),.5),p50Triangles:percentile(frames.map(x=>x.triangles),.5),
   maxDraws:Math.max(...frames.map(x=>x.draws)),maxTriangles:Math.max(...frames.map(x=>x.triangles))};
}
export function mountChesterDeskLab(host){
 const view=host.querySelector('[data-desk-viewport]'),status=host.querySelector('[data-desk-status]');
 const output=host.querySelector('[data-desk-receipt]'), toggle=host.querySelector('[data-desk-toggle]');
 const profile=host.querySelector('[data-desk-profile]');
 const viewport=new Vector2();
 let active=null,lastPath=null,frameMs=null,hasDesk=false,stopped=false;
 const engine=createEngine({container:view,profile:'mobile-low',timeOfDay:'day',onFrame({camera,frameMs:dt}){
  frameMs=dt;
  if(active){
   const offset=Math.max(0,active.frame-WARM);
   const t=Math.min(1,offset/(SAMPLES-1));
   const x=CHESTER_PATH.fromX+(CHESTER_PATH.toX-CHESTER_PATH.fromX)*t;
   // Samples always use the identical interpolated doorway track. The
   // collision sweep separately follows the centered human capsule.
   camera.position.set(x-.35,1.46,CHESTER_PATH.z-.04);
   camera.lookAt(x+.75,.82,CHESTER_PATH.z+.80);
   lastPath=offset;
  }else{
   camera.position.set(-6.65,1.84,-3.05);
   camera.lookAt(DESK.x,.51,DESK.z);
  }
 }});
 engine.renderer.domElement.setAttribute('aria-label','Chester bedroom disposable Mobile Low viewport');
 engine.setSceneId('scene-family-home');
 const room=buildFamilyHome({settings:{...QUALITY_PROFILES['mobile-low'],...engine.settings}});
 const door=prepChesterDeskRoom(room);
 const desk=makeChesterDesk();
 const initial=checkChesterDesk(room,desk);
 engine.scene.add(room.root);
 function show(on){
  if(on===hasDesk)return;
  hasDesk=on;
  if(on){room.root.add(desk.mesh);room.colliders.push(desk.collider);}
  else{
   desk.mesh.removeFromParent();
   const i=room.colliders.indexOf(desk.collider);if(i>=0)room.colliders.splice(i,1);
  }
  toggle.textContent=on?'Remove test desk':'Place test desk';
 }
 function publish(run){
  const [a,b,b2,a2]=run.frames;
  const match=(left,right)=>left.length===SAMPLES&&right.length===SAMPLES&&left.every((x,i)=>{
   const y=right[i];
   return x.step===y.step&&x.width===y.width&&x.height===y.height&&x.far===y.far&&x.scale===y.scale;
  });
  const comparable=match(a,b)&&match(a2,b2);
  const base=metrics([...a,...a2]),added=metrics([...b,...b2]);
  const receipt={result:comparable?'matched':'inconclusive',
   profile:engine.profile.id||engine.settings.id,viewport:{width:a[0].width,height:a[0].height},
   path:CHESTER_PATH,timing:'elapsed intervals between actually drawn frames, capped profile cadence',
   baseline:base,withDesk:added,delta:comparable?Object.fromEntries(['p50Ms','p95Ms','p50Draws','p50Triangles'].map(key=>[key,round(added[key]-base[key])])):null,
   route:initial,desk:desk.mesh.userData,door:door.id};
  output.value=JSON.stringify(receipt,null,2);
  output.hidden=false;
  show(true);active=null;toggle.disabled=profile.disabled=false;
  status.textContent=comparable?'Matched Mobile Low test complete. The disposable desk is visible.':'Mobile Low drew the room, but quality changed between passes. Timing comparison is inconclusive.';
 }
 engine.scene.onAfterRender=renderer=>{
  if(!active)return;
  if(active.frame>=WARM){
   renderer.getDrawingBufferSize(viewport);
   if(!Number.isFinite(frameMs)||frameMs<=0||!renderer.info.render.calls)return;
   active.frames[active.pass].push({step:lastPath,ms:frameMs,draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,
    width:viewport.x,height:viewport.y,far:Math.round(engine.camera.far*100),scale:engine.adaptiveScale});
  }
  active.frame++;
  if(active.frame<WARM+SAMPLES)return;
  active.frame=0;active.pass++;
  if(active.pass===PASSES.length){
   const done=active;
   // Three has finished measuring this frame. Modify the scene next task.
   active=null;queueMicrotask(()=>{if(!stopped)publish(done);});return;
  }
  show(PASSES[active.pass]);
 };
 toggle.onclick=()=>{
  if(!initial.ok||active)return;
  show(!hasDesk);
  status.textContent=hasDesk?'Desk placed in disposable Chester only. The doorway and near approach remain clear.':'Desk removed. Authored furniture remains unchanged.';
 };
 profile.onclick=()=>{
  if(!initial.ok||active)return;
  output.hidden=true;toggle.disabled=profile.disabled=true;
  show(false);active={pass:0,frame:0,frames:[[],[],[],[]]};
  status.textContent='Measuring the same Mobile Low bedroom-to-hall camera path before and after. No career save is loaded.';
 };
 if(!initial.ok||!initial.originalFurnitureRetained){
  toggle.disabled=profile.disabled=true;
  status.textContent=initial.reason||'The original furniture layout did not match the required test room.';
 }else{
  toggle.disabled=profile.disabled=false;
  status.textContent='The original Jordan bedroom is open in Mobile Low. Place one generated desk without replacing any furniture.';
 }
 window.addEventListener('pagehide',event=>{
  if(event.persisted)return;
  stopped=true;active=null;engine.scene.onAfterRender=()=>{};
  show(false);disposeChesterDesk(desk);engine.disposeScene(room.root);engine.stop();
 },{once:true});
}
