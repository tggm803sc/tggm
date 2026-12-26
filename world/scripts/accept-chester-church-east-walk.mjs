/** Court-complete disposable fixture; actual normal Xbox walk only to the historic connector approach, not the Saluda notice. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_CAREER_STAGES,chesterCareerPoint,chesterCareerView } from '../src/world/chester-career-route.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { createHash } from 'node:crypto';
import { CHURCH_EAST_POINTS as points, churchEastSamples, churchEastRoadMargin } from './chester-church-east-probe.mjs';
const roadMap=buildNeighbourhood({settings:{mobile:true,detail:'low'},includeStackhouse:false}).map.roads;
const roadMargin=churchEastRoadMargin(points,roadMap);
assert.ok(roadMargin>=.75,'entire ribbon clear of authored road edges: '+roadMargin);
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-outer-local-set-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Outer Walk QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
const sceneId='scene-neighborhood';
const [kit,spin,court,board,show]=CHESTER_CAREER_STAGES;
save.world.chesterCareerRoute={receipts:{
 [kit.id]:{id:kit.id,type:kit.type,count:1,seconds:0,cash:0,rep:0,at:30},
 [spin.id]:{id:spin.id,type:spin.type,count:3,seconds:4.38,cash:0,rep:0,at:31},
 [court.id]:{id:court.id,type:court.type,count:3,seconds:10,cash:0,rep:0,at:32}
}};
assert.equal(chesterCareerView(save,{sceneId}).current.id,board.id);
const start={x:-154.9,z:-51.5};
const fixture=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:.101,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Local Set QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__localSetPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__localSetPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__localSetPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
  await neutral();
 }
 // Controller general menu path enumerates visible controls in DOM order.
 // Match a required target within the actual surface, then move solely by
 // D-pad focus events; never set focus or click ourselves.
 async function target(copy,scope){
  for(let tries=0;tries<180;tries++){
   const info=await page.evaluate(({copy,scope})=>{
    const root=scope?document.querySelector(scope):document;
    const controls=[...root.querySelectorAll('button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(e=>!e.disabled&&e.getAttribute('aria-hidden')!=='true'&&!e.closest('[hidden]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length&&(()=>{for(let p=e.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS'&&!p.open&&!Array.from(p.children).find(x=>x.tagName==='SUMMARY')?.contains(e))return false;}return true;})());
    const label=e=>(e?.getAttribute('aria-label')||e?.textContent||'').trim().replace(/\s+/g,' ');
    const regex=new RegExp(copy,'i'),to=controls.findIndex(e=>(!scope||e.closest(scope))&&regex.test(label(e)));
    return {from:controls.indexOf(document.activeElement),to,n:controls.length,focus:label(document.activeElement),labels:controls.map(label).slice(0,45)};
   },{copy,scope});
   if(info.to<0)throw Error('No visible target '+copy+' '+JSON.stringify(info));
   if(info.to===info.from){trail.push({copy,actualFocus:info.focus,method:'normal D-pad edges'});return;}
   const down=info.from<0?0:(info.to-info.from+info.n)%info.n,up=info.from<0?1:(info.from-info.to+info.n)%info.n;
   const index=down<=up?13:12;
   let focused;
   try{focused=await page.evaluate(index=>new Promise((resolve,reject)=>{
    const button=window.__localSetPad.buttons[index];let timer;
    const previous=document.activeElement;
    const release=()=>Object.assign(button,{pressed:false,value:0,touched:false});
    const cleanup=()=>{release();clearTimeout(timer);document.removeEventListener('focusin',next,true);};
    const next=e=>{if(e.target!==previous){cleanup();resolve((e.target.getAttribute('aria-label')||e.target.textContent||'').trim().slice(0,160));}};
    document.addEventListener('focusin',next,true);
    timer=setTimeout(()=>{cleanup();reject(Error('Normal D-pad edge did not move focus'));},15000);
    Object.assign(button,{pressed:true,value:1,touched:true});
   }),index);}catch(error){console.log('FOCUS STALL '+JSON.stringify({copy,scope,info,direction:index===13?'down':'up',trail:trail.slice(-12),actual:await page.evaluate(()=>({focus:document.activeElement?.outerHTML?.slice(0,700),phone:document.querySelector('.w-phone:not([hidden])')?.innerText?.slice(0,1400)}))}));await page.screenshot({path:out+'/focus-stall.jpg',type:'jpeg',quality:65});throw error;}
   trail.push({direction:index===13?'down':'up',focus:focused});await neutral();
  }
  throw Error('Target not reached: '+copy);
 }

  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 async function resume(){
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
   await target('^Continue',null);await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
   await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'}catch{return false;}});
   await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
 }

 const samples=churchEastSamples(points,.15);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 await page.waitForFunction(()=>window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&p.draws===2)),null,{timeout:95000});
 const before=await read(),wallet=before.profile.cash,rep=before.profile.reputation,garage=JSON.stringify(before.world.garage),prior=structuredClone(before.world.chesterCareerRoute);
 const audit=await page.evaluate(samples=>{
  const s=window.__TGG_WORLD__.session,boxes=s.debugColliders.filter(b=>(b.maxY??b.top??3)>.36&&(b.minY??0)<1.78);
  const result=samples.map(p=>({...p,ground:s.debugGroundAt(p.x,p.z),solid:boxes.some(b=>p.x>b.minX&&p.x<b.maxX&&p.z>b.minZ&&p.z<b.maxZ)}));
  return {result,solidBoxes:boxes.length,geo:window.__TGG_GEO_REPORT__};
 },samples);
 await writeFile(out+'/'+probe+'-audit.json',JSON.stringify({roadMargin,...audit},null,2));
 console.log('AUDIT '+JSON.stringify({probe,roadMargin,samples:samples.length,solidBoxes:audit.solidBoxes,solidHits:audit.result.filter(p=>p.solid).slice(0,6),groundTypes:[...new Set(audit.result.map(p=>JSON.stringify(p.ground)))],geo:audit.geo}));
 assert.ok(audit.result.every(p=>p.ground&&!p.solid),'actual sampled ground and no solid obstruction');
 if(probe==='after'){
   const actualSteps=[...new Set(audit.result.filter(p=>p.z< -54.001&&p.z> -55.199&&Math.abs(p.x+154.9)<.749).map(p=>p.ground.top))].sort((a,b)=>b-a);
   assert.equal(actualSteps.length,6,'six actual registered grade supports');
   assert.ok([.101,...actualSteps,0].slice(1).every((h,i)=>[.101,...actualSteps,0][i]-h<.017));
   assert.ok(audit.result.filter(p=>p.z< -55.201).every(p=>p.ground.top===0),'remaining flush pavement uses original downtown deck');
 }
 const route=[{x:start.x,z:start.z},...points],walked=[];
 const walk=async (mark)=>{
  const value=await page.evaluate(async({mark,route})=>{
   const s=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let prev=s.debugPose().player,distance=0,maxOffset=0,minY=Infinity,maxY=-Infinity,frames=0,maxStep=0;
   function nearest(p){return Math.min(...route.slice(1).map((b,i)=>{const a=route[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));}
   try{for(;;){
    const cur=s.debugPose().player,dx=mark.x-cur.x,dz=mark.z-cur.z,range=Math.hypot(dx,dz);
    const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);frames++;distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;
    const live=s.debugState,boxes=[...(live.chesterLaneBodies||[])];const bus=s.debugChesterBus?.();
    if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z});}
    if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Live vehicle contact');
    if(offset>.33)throw Error('Player capsule leaves 1.50m candidate width '+JSON.stringify({mark,cur,offset}));
    if(range<.15)return {mark,x:cur.x,z:cur.z,y:cur.y,distance,maxOffset,maxStep,minY,maxY,frames};
    if(performance.now()-start>95000)throw Error('Normal walk blocked '+JSON.stringify({mark,cur,range}));
    const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
    pad.axes[0]=Math.abs(error)>.055?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
    pad.axes[1]=Math.abs(error)<.075?-Math.min(.65,Math.max(.33,range*.55)):0;await new Promise(requestAnimationFrame);
   }}finally{pad.axes[0]=pad.axes[1]=0;}
  },{mark,route});walked.push(value);
 };
 const captures=[];
 // Stop-and-turn using only the normal left stick, so the real walked
 // screenshot is actually comparable. No position/camera transform writes.
 async function alignWalkedYaw(id){
  const targetYaw={join:Math.PI,mid:2.180,landing:-2.900}[id];
  const alignment=await page.evaluate(async targetYaw=>{
   const s=window.__TGG_WORLD__.session,pad=window.__localSetPad,from=s.debugPose(),start=performance.now();
   let frames=0;
   try{for(;;){
    const pose=s.debugPose(),p=pose.player,err=Math.atan2(Math.sin(targetYaw-p.yaw),Math.cos(targetYaw-p.yaw));
    if(Math.abs(err)<.020)return {from,arrived:pose,error:err,frames};
    if(performance.now()-start>30000)throw Error('Normal yaw alignment did not settle: '+JSON.stringify({targetYaw,p,err}));
    // Above the runtime's .16 deadzone, with reduced analog input near aim.
    pad.axes[1]=0;pad.axes[0]=-Math.sign(err)*Math.max(.161,Math.min(.65,Math.abs(err)*1.8));
    await new Promise(requestAnimationFrame);frames++;
   }}finally{pad.axes[0]=0;pad.axes[1]=0;}
  },targetYaw);
  assert.equal(alignment.arrived.mode,'foot');assert.equal(alignment.arrived.scene,alignment.from.scene);
  assert.ok(Math.hypot(alignment.arrived.player.x-alignment.from.player.x,alignment.arrived.player.z-alignment.from.player.z)<.02,'normal turning did not move the walker');
  assert.equal(alignment.arrived.player.y,alignment.from.player.y);
  await neutral();await neutral();
  const final=await pose();
  assert.ok(Math.hypot(final.player.x-alignment.from.player.x,final.player.z-alignment.from.player.z)<.02,' released stick remains stopped');
  assert.ok(Math.abs(Math.atan2(Math.sin(targetYaw-final.player.yaw),Math.cos(targetYaw-final.player.yaw)))<.020,'held yaw remains matched after release');
  return {...alignment,settled:final};
 }
 async function capture(id){
   const alignment=await alignWalkedYaw(id);
   await neutral();await neutral();
   const png=await page.screenshot({type:'jpeg',quality:75});
   const hash=createHash('sha256').update(png).digest('hex');await writeFile(out+'/'+probe+'-'+id+'.jpg',png);
   const snapshot=await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),render:window.__TGG_WORLD__.session.debugRenderAudit()}));
   captures.push({id,hash,...snapshot,alignment});
   const data=png.toString('base64');for(let i=0;i<data.length;i+=10000)console.log('FRAME '+probe+' '+id+' '+i+' '+data.slice(i,i+10000));
 }
 await capture('join');
 for(let i=1;i<route.length;i++){
   const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.5);
   for(let j=1;j<=n;j++)await walk({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n});
   console.log('WALK '+i+' '+JSON.stringify(walked.at(-1)));
   if(i===5)await capture('mid');
 }
 await capture('landing');
 if(probe==='after')assert.ok(Math.max(...walked.map(p=>p.maxStep))<=.04,'actual normal foot frames no abrupt 10cm drop');
 const final=await read(),arrived=await pose();
 assert.equal(arrived.mode,'foot');assert.equal(arrived.scene,sceneId);
 assert.ok(Math.hypot(arrived.player.x-points.at(-1).x,arrived.player.z-points.at(-1).z)<.18);
 assert.deepEqual(final.world.chesterCareerRoute,prior);assert.equal(final.profile.cash,wallet);assert.equal(final.profile.reputation,rep);assert.equal(JSON.stringify(final.world.garage),garage);
 assert.equal(chesterCareerView(final,{sceneId}).current.id,board.id);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={probe,actualBrowser:true,normalSyntheticXbox:true,initialFixture:'previous outer approach; prior Court receipts only',noDebugTicks:true,noNewCrossing:true,notSaludaCompletion:true,geoReady:true,roadMargin,walked,captures,ordinarySaveUntouched:true,wallet,rep,storyAndGarageUnchanged:true};
 await writeFile(out+'/'+probe+'-receipt.json',JSON.stringify(receipt,null,2));
 console.log('PASS CHURCH EAST '+JSON.stringify({probe,roadMargin,groundSamples:samples.length,distance:walked.reduce((n,p)=>n+p.distance,0),maxOffset:Math.max(...walked.map(x=>x.maxOffset)),maxStep:Math.max(...walked.map(x=>x.maxStep)),minY:Math.min(...walked.map(x=>x.minY)),maxY:Math.max(...walked.map(x=>x.maxY)),frames:walked.reduce((n,p)=>n+p.frames,0),captures,stop:arrived.player,wallet,rep}));
 }finally{await browser.close();}
