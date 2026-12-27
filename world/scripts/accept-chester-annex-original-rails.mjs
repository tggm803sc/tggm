/** Existing Chester Annex protected route and matched frame comparison. Post-Local Set receipts and the public frontage are fixture only; subsequent approach and entry use normal synthetic Xbox input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile,readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
const [entry,out,phase,mode]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',ordinaryKey='tgg-world:saves:v1',sentinel='ordinary-career-not-annex-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Annex QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=12;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

const sceneId='scene-neighborhood',frontage=mode==='view'?{x:-129.747,z:-138.92}:{x:-133,z:-138.80},marker=mode==='view'?{x:-129.76,z:-135.8}:{x:-129.747,z:-138.738};
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:0,heading:Math.atan2(marker.x-frontage.x,marker.z-frontage.z)},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={phase,mode,scope:'Existing Studio 808 Annex exterior and normal entry/exit/reload; no career actions',seeded:['Moving Day','five earlier Local Set receipts and reward','distinct authored textured-crop style','open-hour public frontage pose only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:ordinaryKey,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester barber QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__barberPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__barberPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__barberPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__barberPad.buttons[index];let timer;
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
   await page.waitForFunction(()=>document.body.classList.contains('w-controller')&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
 }
 const walked=[];
 async function walk(id,x,z,radius=.35,tight=false,corridor=null){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius,tight,corridor})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__barberPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
     const nearest=p=>Math.min(...corridor.slice(1).map((b,i)=>{const a=corridor[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
       if(corridor){const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);if(offset>.33)throw Error('Player capsule leaves 1.50m marked route '+JSON.stringify({id,cur,offset}));}
       if(id.startsWith('main-zebra-crossing')||corridor){
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual zebra walk');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }



 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),at=(await pose()).player;assert.ok(Math.hypot(at.x-frontage.x,at.z-frontage.z)<.4,JSON.stringify(at));
 if(mode==='view'){
  const sample=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;const f=s.debugRenderAudit({frameEvidence:true}),visitor=s.debugChesterDowntownVisitors?.();return {f,actor:visitor?{people:visitor.people.map(p=>p.id),proxyCount:visitor.proxyCount,active:visitor.visitorVisual?.active}:null,hour:s.debugState?.clock?.hour??null};});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}).quality.qualityStep===5,{},{timeout:120000});
  const raw=[],captures=[];let serial=-1;
  for(let n=0;n<8;n++){
   await page.waitForFunction((previous)=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}).serial>previous,serial,{timeout:30000});
   const a=await sample();assert.ok(a.actor,'Expected actual QA actor state, not inferred from counters');serial=a.f.serial;const png=out+'/'+phase+'-front-'+n+'.jpg';
   await page.screenshot({path:png,type:'jpeg',quality:90});const b=await sample();raw.push({index:n,a,b,png});
   const key=v=>JSON.stringify([v.actor,v.f.quality,v.f.calls,v.f.triangles,v.f.camera,v.f.player.mode,v.f.player.bodyRole]);
   if(key(a)===key(b)&&b.f.serial>a.f.serial)captures.push({index:n,a,b,png});
   await page.waitForTimeout(300);
  }
  const evidence={phase,mode,raw,captures,errors,external};
  await writeFile(out+'/'+phase+'-front-frames.json',JSON.stringify(evidence,null,2));
  assert.ok(captures.length>=2,'Two distinct stable screenshot brackets required');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  if(phase==='after'){
   const baseline=JSON.parse(await readFile(out+'/before-front-frames.json','utf8'));
   const state=v=>JSON.stringify([v.actor,v.f.quality,v.f.camera,v.f.player.mode,v.f.player.bodyRole]);
   const groups=(e)=>{const map=new Map();for(const capture of e.captures){const v=capture.a,key=state(v);const signatures=map.get(key)||new Set();signatures.add(v.f.calls+':'+v.f.triangles);map.set(key,signatures);}return map;};
   const a=groups(baseline),b=groups(evidence);let matched=0;
   for(const [k,states] of a){if(!b.has(k))continue;const expected=[...states].map(v=>{let[c,t]=v.split(':').map(Number);return c+':'+(t+60);}).sort();assert.deepEqual([...b.get(k)].sort(),expected,'Actual matched render states must be +60 triangles, 0 calls');matched++;}
   assert.ok(matched>0,'No matching natural actor, camera, and quality states');console.log('ANNEX MATCHED FRONT FRAME STATES',matched);
  }
  await context.close();
 }else{
 const initial=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {architecture:s.debugChesterArchitecture(),pose:s.debugPose()};});
 for(const [i,x] of [-132.4,-131.7,-130.9,-129.747].entries())await walk('annex-original-route-'+i,x,-138.80,.16,true);
 await page.waitForFunction(()=>/Enter Studio 808 Chester Annex/i.test(document.body.innerText));
 await page.screenshot({path:out+'/'+phase+'-annex-route-door.jpg',type:'jpeg',quality:90});
 await press(2,()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-chester-studio-808-annex',null,45000);
 const interior=await page.evaluate(()=>({architecture:window.__TGG_WORLD__.session.debugChesterArchitecture(),pose:window.__TGG_WORLD__.session.debugPose(),view:document.body.innerText.slice(0,1500)}));console.log('ANNEX INTERIOR',JSON.stringify(interior));
 await writeFile(out+'/'+phase+'-annex-route-receipt-partial.json',JSON.stringify({initial,walked,interior},null,2));
 await page.screenshot({path:out+'/'+phase+'-annex-inside.jpg',type:'jpeg',quality:90});
 const door=interior.architecture.interior.door;
 await walk('annex-exit',door.x,door.z,.24,true);
 await page.waitForFunction(()=>/Leave|Exit|Return to Chester/i.test(document.querySelector('.w-prompt:not([hidden])')?.textContent||''));
 await press(2,()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-neighborhood',null,45000);
 const after=await read();assert.deepEqual(after.profile,before.profile);assert.deepEqual(after.progress,before.progress);assert.deepEqual(after.world.chesterCareerRoute,before.world.chesterCareerRoute);
 const exitPose=await pose(); await page.reload({waitUntil:'domcontentloaded'});await resume();const resumed=await pose(),saved=await read();assert.ok(Math.hypot(resumed.player.x-exitPose.player.x,resumed.player.z-exitPose.player.z)<.4);assert.deepEqual(saved.profile,before.profile);assert.deepEqual(saved.progress,before.progress);assert.deepEqual(saved.world.chesterCareerRoute,before.world.chesterCareerRoute);assert.equal(await page.evaluate(k=>localStorage.getItem(k),ordinaryKey),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(out+'/'+phase+'-annex-route-receipt.json',JSON.stringify({initial,walked,interior,after:exitPose,resumed,errors,external},null,2));console.log('ANNEX ROUTE PASS',JSON.stringify(walked));await context.close();}
 }finally{await browser.close();}
