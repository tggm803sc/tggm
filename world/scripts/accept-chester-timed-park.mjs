/** Separate State Park partial timed 5K training receipt. Earlier Local Set/native trail state and outside gate are labeled fixture only; all subsequent controller input is real. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_PARK_GATE } from '../src/world/game/chester-saluda-park-link.js';
import { CHESTER_STATE_PARK_SCENE_ID,CHESTER_STATE_PARK_SPAWN,CHESTER_STATE_PARK_TRAIL } from '../src/world/game/chester-state-park.js';
import { projectChesterParkRun } from '../src/world/game/chester-park-run.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-timed-park-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Timed Park QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

save.world.chesterCareerRoute.receipts['state-park-trail']={id:'state-park-trail',type:'walk',count:4,seconds:120,cash:0,rep:0,at:35};
const sceneId='scene-neighborhood',gate=CHESTER_PARK_GATE,spawn=CHESTER_STATE_PARK_SPAWN,register={x:1.45,z:11.1};
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:gate.x,z:gate.z,y:.079,heading:gate.heading},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Partial timed 5K training, not a completed 5K',seeded:['Moving Day','five Local Set receipts and reward','native four-gate park trail receipt','outside park gate pose only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox timed Chester park QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__timedParkPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__timedParkPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__timedParkPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__timedParkPad.buttons[index];let timer;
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
     const session=window.__TGG_WORLD__.session,pad=window.__timedParkPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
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


 const timer=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.session.debugChesterCity().park?.run??null));
 const prompt=copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy);
 const menu='.w-dialogue:not([hidden])';
 const openMenu=async()=>{await prompt('Chester Park timed 5K');await press(2,()=>!!document.querySelector('.w-dialogue:not([hidden])'));await page.getByRole('dialog',{name:'Conversation'}).getByText('Start 5K',{exact:true}).waitFor();};
 async function choose(label){
   // Respect actual controller scope; legacy picker may offer global focus.
   const scope=(await page.locator(menu).getAttribute('data-pad-choice'))!==null?menu:null;
   await target('^'+label+'$',scope);
   await press(0,()=>!document.querySelector('.w-dialogue:not([hidden])'));
 }
 function invariant(state,base){
  assert.equal(state.profile.cash,base.profile.cash);assert.equal(state.profile.reputation,base.profile.reputation);
  assert.deepEqual(state.progress,base.progress);
  for(const k of ['garage','entry','story','chesterCareerRoute'])assert.deepEqual(state.world[k],base.world[k],k);
 }
 function near(p,q,tolerance=.35){return Math.hypot(p.x-q.x,p.z-q.z)<tolerance;}
 function creditedRun(r){assert.equal(r?.target,'fiveK');assert.equal(r.targetMeters,5000);assert.equal(r.status,'running');assert.equal(r.laps,0);return r;}
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),outside=(await pose()).player;
 assert.ok(near(outside,gate));assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,6);
 await prompt('Enter Chester State Park');await page.screenshot({path:out+'/outside-before.png'});
 await press(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-state-park');
 await page.waitForFunction(()=>window.__TGG_WORLD__.loading?.().finished&&!!window.__TGG_WORLD__.session.debugChesterCity().park);
 assert.equal((await pose()).scene,CHESTER_STATE_PARK_SCENE_ID);assert.ok(near((await pose()).player,spawn));
 assert.equal(await timer(),null);
 await walk('register',register.x,register.z,.20,true);await openMenu();await choose('Leave');assert.equal(await timer(),null);invariant(await read(),before);
 report.leaveNoTimer=true;
 await openMenu();await choose('Start 5K');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterCity().park?.run?.target==='fiveK');
 const started=creditedRun(await timer());assert.ok(started.meters<1);report.started=started;
 await walk('loop-origin',spawn.x,spawn.z,.20,true);
 await walk('on-trail-probe',-20,12,.20,true);
 const anchor=creditedRun(await timer());assert.ok(anchor.meters>18&&anchor.meters<24,JSON.stringify(anchor));
 await page.screenshot({path:out+'/on-trail.png'});
 // Deliberately step from the gravel to a short, flat, open grass probe.
 // At z=16 the nearest loop is z=12, so deviation exceeds 2.4m.
 await walk('off-trail-out',-20,16,.20,true);
 const offA=creditedRun(await timer());
 assert.ok(projectChesterParkRun((await pose()).player).deviation>3.5);
 assert.equal(offA.last,null);
 await walk('off-trail-lateral',-28,16,.20,true);
 const offB=creditedRun(await timer());assert.ok(projectChesterParkRun((await pose()).player).deviation>3.5);
 assert.equal(offB.last,null);assert.equal(offB.meters,offA.meters);assert.ok(offB.elapsed>offA.elapsed);
 await page.screenshot({path:out+'/off-trail.png'});
 await walk('off-trail-retrace',-20,16,.20,true);
 await walk('return-anchor',-20,12,.20,true);
 const resumed=creditedRun(await timer());assert.ok(Math.abs(resumed.meters-anchor.meters)<1.4,JSON.stringify({anchor,resumed}));assert.notEqual(resumed.last,null);
 report.distanceProof={anchor,offA,offB,resumed};
 // Two actual authored polyline segments; never bank shortcuts across bends.
 const [,first,second]=CHESTER_STATE_PARK_TRAIL;
 await walk('first-bend',first.x,first.z,.25,true);
 await walk('second-bend',second.x,second.z,.25,true);
 const far=creditedRun(await timer());assert.ok(far.meters>103&&far.meters<115,JSON.stringify(far));report.far=far;
 await page.screenshot({path:out+'/training-distance.png'});
 await walk('reverse-first-bend',first.x,first.z,.25,true);
 await walk('reverse-origin',spawn.x,spawn.z,.20,true);
 const returned=creditedRun(await timer());assert.ok(returned.meters<5,JSON.stringify(returned));assert.ok(returned.elapsed>far.elapsed);
 await walk('register-return',register.x,register.z,.20,true);await openMenu();await choose('Cancel timer');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterCity().park?.run===null);
 invariant(await read(),before);report.cancelled=true;
 await walk('physical-park-exit',spawn.x,spawn.z,.20,true);await prompt('Return to the Chester trailhead');
 await press(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood');
 await page.waitForFunction(()=>window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
 const exit=(await pose()).player;assert.ok(near(exit,outside,.35),JSON.stringify({outside,exit}));assert.equal(await timer(),null);
 invariant(await read(),before);await page.screenshot({path:out+'/outside-return.png'});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=(await pose()).player;assert.ok(near(restored,outside,.40),JSON.stringify({outside,restored}));invariant(await read(),before);
 assert.equal(await timer(),null);assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 report.returned={outside,exit,restored,timer:returned,continuePreserved:true,ordinarySaveUntouched:true};
 report.walks=walked;report.distance=walked.reduce((sum,w)=>sum+w.distance,0);report.controllerFocus=trail;report.errors=errors;report.external=external;
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS partial timed training '+JSON.stringify({distance:report.distance,far:far.meters,offTrailMeters:offB.meters-offA.meters,returned:returned.meters,continued:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
