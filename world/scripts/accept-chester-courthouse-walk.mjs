/** Actual reverse Hudson and existing Main zebra to unchanged courthouse. Geometry only: prior four receipts are fixture data; never complete paid action. */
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
import { planChesterCourthouseWalk } from '../src/world/game/chester-courthouse-walk.js';
import { churchEastSamples, churchEastRoadMargin } from './chester-church-east-probe.mjs';
const roadMap=buildNeighbourhood({settings:{mobile:true,detail:'low'},includeStackhouse:false}).map.roads;
const plan=planChesterCourthouseWalk(),route=plan.route;
const roadMargin=Math.min(...[route.slice(0,6),[route[6],route[7]],[route[8],route[9]],route.slice(13)].map(p=>churchEastRoadMargin(p,roadMap)));
assert.ok(roadMargin>=1.08,'1.50m ribbon and edge setback clear of authored road edges: '+roadMargin);
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-courthouse-walk-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Courthouse Audit QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
const sceneId='scene-neighborhood';
const [kit,spin,court,board,show]=CHESTER_CAREER_STAGES;
save.world.chesterCareerRoute={receipts:{
 [kit.id]:{id:kit.id,type:kit.type,count:1,seconds:0,cash:0,rep:0,at:30},
 [spin.id]:{id:spin.id,type:spin.type,count:3,seconds:4.38,cash:0,rep:0,at:31},
 [court.id]:{id:court.id,type:court.type,count:3,seconds:10,cash:0,rep:0,at:32},
 [board.id]:{id:board.id,type:board.type,count:2,seconds:6,cash:0,rep:0,at:33}
}};
assert.equal(chesterCareerView(save,{sceneId}).current.id,show.id);
const start=route[0],face=route[1];
const fixture=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:0,heading:Math.atan2(face.x-start.x,face.z-start.z)},vehicle:null,seatId:null});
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


 // Sample actual crossing paint/landing rectangles (2.22m longitudinal),
 // and the full 1.50m link. No arbitrary point positioning in runtime.
 const crossSamples=(a,b,width)=>{const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),n=Math.ceil(L/.15),rows=[];for(let i=0;i<=n;i++)for(const off of [-width/2,-width/4,0,width/4,width/2])rows.push({x:a.x+dx*i/n-dz*off/L,z:a.z+dz*i/n+dx*off/L});return rows;};
 const samples=[...churchEastSamples(route.slice(0,6),.10),...crossSamples(route[5],route[6],2.22),...churchEastSamples([route[6],route[7]],.10),...crossSamples(route[7],route[8],2.22),...churchEastSamples([route[8],route[9]],.10),...crossSamples(route[9],route[13],2.22),...churchEastSamples(route.slice(13),.10)];
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 await page.waitForFunction(()=>window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&p.draws===2)),null,{timeout:95000});
 await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.loading?.().finished&&window.__TGG_WORLD__.session.debugState.perf.drawCalls>0;}catch{return false;}},null,{timeout:95000});
 await page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=100?resolve():requestAnimationFrame(f);requestAnimationFrame(f)}));
 const before=await read(),wallet=before.profile.cash,rep=before.profile.reputation,garage=JSON.stringify(before.world.garage),prior=structuredClone(before.world.chesterCareerRoute),story=JSON.stringify(before.world.story),progress=JSON.stringify(before.progress);
 const audit=await page.evaluate(samples=>{
  const session=window.__TGG_WORLD__.session,state=session.debugState,boxes=session.debugColliders.filter(b=>(b.maxY??b.top??3)>.36&&(b.minY??0)<1.78);
  let margin=Infinity;const result=samples.map(p=>{let d=Infinity;for(const b of boxes)d=Math.min(d,Math.hypot(Math.max(0,b.minX-p.x,p.x-b.maxX),Math.max(0,b.minZ-p.z,p.z-b.maxZ)));margin=Math.min(margin,d);return {...p,ground:session.debugGroundAt(p.x,p.z),solidMargin:d};});
  return {result,margin,solidBoxes:boxes.length,boxes:session.debugColliders,geo:window.__TGG_GEO_REPORT__,laneBodies:state.chesterLaneBodies,bus:session.debugChesterBus?.()};
 },samples);
 assert.ok(audit.result.every(p=>p.ground&&p.ground.top===0&&p.solidMargin>.42),'unchanged flat deck and clear crossing rectangle');
 assert.ok(audit.margin>.42,'every actual full-width sample clears the existing foot capsule radius');
 assert.equal(chesterCareerView(before,{sceneId}).current.id,show.id);
 await writeFile(out+'/'+probe+'-audit.json',JSON.stringify({roadMargin,roadHash:createHash('sha256').update(JSON.stringify(roadMap)).digest('hex'),...audit},null,2));
 console.log('AUDIT '+JSON.stringify({probe,roadMargin,samples:samples.length,solidMargin:audit.margin,solidBoxes:audit.solidBoxes}));
 async function capture(id){
  await page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=20?resolve():requestAnimationFrame(f);requestAnimationFrame(f)}));
  const png=await page.screenshot({type:'jpeg',quality:75});
  const hash=createHash('sha256').update(png).digest('hex');await writeFile(out+'/'+probe+'-'+id+'.jpg',png);
  const snapshot=await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),render:window.__TGG_WORLD__.session.debugState.perf}));
  const data=png.toString('base64');for(let i=0;i<data.length;i+=10000)console.log('FRAME '+probe+' '+id+' '+i+' '+data.slice(i,i+10000));
  return {id,hash,...snapshot};
 }
 const captures=[await capture('approach')];
 const walked=[];
 const walk=async (mark)=>{
  const value=await page.evaluate(async({mark,route})=>{
   const s=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let prev=s.debugPose().player,distance=0,maxOffset=0,minY=Infinity,maxY=-Infinity,frames=0,maxStep=0,downtownBodies=0;
   function nearest(p){return Math.min(...route.slice(1).map((b,i)=>{const a=route[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));}
   try{for(;;){
    const cur=s.debugPose().player,dx=mark.x-cur.x,dz=mark.z-cur.z,range=Math.hypot(dx,dz);
    const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);frames++;distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;
    const live=s.debugState,boxes=[...(live.chesterLaneBodies||[])];const bus=s.debugChesterBus?.();
    if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z});}
    downtownBodies+=boxes.filter(b=>b.maxX>-210&&b.minX<-130&&b.maxZ>-220&&b.minZ<-170).length;
    if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Live vehicle contact');
    if(offset>.33)throw Error('Player capsule leaves 1.50m candidate width '+JSON.stringify({mark,cur,offset}));
    if(range<.15)return {mark,x:cur.x,z:cur.z,y:cur.y,distance,maxOffset,maxStep,minY,maxY,frames,downtownBodies};
    if(performance.now()-start>95000)throw Error('Normal walk blocked '+JSON.stringify({mark,cur,range}));
    const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
    pad.axes[0]=Math.abs(error)>.055?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
    pad.axes[1]=Math.abs(error)<.075?-Math.min(.65,Math.max(.33,range*.55)):0;await new Promise(requestAnimationFrame);
   }}finally{pad.axes[0]=pad.axes[1]=0;}
  },{mark,route});walked.push(value);
 };

 // The baseline is a view-only comparison; no unmarked-road traversal.
 if(probe==='after'){
  const trafficHits=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.trafficHits);
  for(let i=1;i<route.length;i++){
   const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.5);
   for(let j=1;j<=n;j++)await walk({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n});
   if([1,3,5,6,8,9,13,15].includes(i))captures.push(await capture({1:'notice-approach',3:'apron-return',5:'hudson-return-south',6:'island',8:'hudson-outer',9:'main-east-approach',13:'main-west-approach',15:'courthouse'}[i]));
   console.log('WALK '+i+' '+JSON.stringify(walked.at(-1)));
  }
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.trafficHits),trafficHits);
  assert.ok(walked.every(p=>p.minY===0&&p.maxY===0&&p.maxStep===0&&p.downtownBodies===0),'original flat deck and no downtown vehicle body observed');
  const arrived=await pose();assert.equal(arrived.mode,'foot');assert.equal(arrived.scene,sceneId);assert.ok(Math.hypot(arrived.player.x-route.at(-1).x,arrived.player.z-route.at(-1).z)<.18);
  await page.waitForFunction(()=>/Start Run the courthouse square soundcheck/.test(document.querySelector('.w-prompt-label')?.textContent||''),null,{timeout:15000});
  const prompt=await page.locator('.w-prompt-label').innerText();
  assert.match(prompt,/Start Run the courthouse square soundcheck/);
  const final=await read();assert.deepEqual(final.world.chesterCareerRoute,prior);assert.equal(final.profile.cash,wallet);assert.equal(final.profile.reputation,rep);assert.equal(JSON.stringify(final.world.garage),garage);assert.equal(JSON.stringify(final.world.story),story);assert.equal(JSON.stringify(final.progress),progress);
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  const restored=await read();assert.deepEqual(restored.world.chesterCareerRoute,prior);assert.equal(restored.profile.cash,wallet);assert.equal(restored.profile.reputation,rep);assert.equal(JSON.stringify(restored.world.garage),garage);assert.equal(JSON.stringify(restored.world.story),story);assert.equal(JSON.stringify(restored.progress),progress);
  assert.equal(chesterCareerView(restored,{sceneId}).current.id,show.id);
  const receipt={actualBrowser:true,normalSyntheticXbox:true,initialFixture:'reachable clip approach; prior four Local Set receipts seeded only; no completed action in this test',noDebugTicks:true,actualThreeExistingCrossings:true,visualCrossingOnlyNoYieldCertification:true,courthousePrompt:prompt,roadsideExistingDrivewayMouthOnly:true,notCourthouseCompletion:true,roadMargin,groundSamples:samples.length,minSolidMargin:audit.margin,walked,captures,ordinarySaveUntouched:true,wallet,rep,storyAndGarageUnchanged:true,stop:arrived.player};
  await writeFile(out+'/courthouse-walk-receipt.json',JSON.stringify(receipt,null,2));
  console.log('PASS CHESTER COURTHOUSE WALK '+JSON.stringify({distance:walked.reduce((n,p)=>n+p.distance,0),waypoints:walked.length,groundSamples:samples.length,minSolidMargin:audit.margin,maxOffset:Math.max(...walked.map(p=>p.maxOffset)),maxStep:Math.max(...walked.map(p=>p.maxStep)),stop:arrived.player,courthousePrompt:prompt,wallet,rep}));
 }else{
  await writeFile(out+'/'+probe+'-view.json',JSON.stringify(captures,null,2));
 }
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{await browser.close();}
