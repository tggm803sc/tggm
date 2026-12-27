/** Actual full original timed 5K; all movement/clock after the labeled separate disposable checkpoint uses normal synthetic Xbox. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_PARK_GATE } from '../src/world/game/chester-saluda-park-link.js';
import { CHESTER_STATE_PARK_SCENE_ID,CHESTER_STATE_PARK_SPAWN,CHESTER_STATE_PARK_TRAIL,CHESTER_STATE_PARK_TRAIL_METERS } from '../src/world/game/chester-state-park.js';
import { projectChesterParkRun } from '../src/world/game/chester-park-run.js';
import { readActivities,defaultActivities,doActivity } from '../src/world/life/city-activities.js';
import { readStreetball } from '../src/world/streetball.js';
import { chesterParkLadder } from '../src/world/chester-park-ladder.js';
import { readStreetballMerch } from '../src/world/streetball-merch.js';
import {readRide,settleCabinFare} from '../src/world/tgg-ride.js';
import {normalizeDrip} from '../src/world/avatar/drip.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-full-five-k-test';
const created=createPlayerProfile({avatar:defaultAvatarConfig({name:'Park 5K QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(created.ok,JSON.stringify(created.errors));const {profile}=created;
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=6;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86+25+26,reputation:save.profile.reputation+7+2+3};

const sceneId='scene-neighborhood';
// Actual earned #1375 receipt from the verified normal-controller hosted artifact.
const priorVIP={id:'vip-kit',sceneId,count:2,seconds:10.99,cash:25,rep:2,at:1798355458850};
const priorRelay={id:'rival-relay',sceneId,count:3,seconds:11.94,cash:26,rep:3,at:1798356731514};
save.world.liveCityEvents={receipts:{'vip-kit':priorVIP,'rival-relay':priorRelay}};

const priorRide=Object.freeze({id:'cabin-2f56cd13-e8ee-46b8-8c7f-d10b0f398686',phase:'dropped-off',
 fromId:'curb:scene-neighborhood',toId:'dropoff:scene-neighborhood',fromName:'Pickup curb',toName:'Eastside Hardware',
 classId:'sedan',className:'TGG Ride Sedan',metres:15,minutes:.1,fare:5,day:2,
 kind:'passenger',mode:'passenger',total:5,tip:0,at:1798359444885});
const priorFare=settleCabinFare(save,priorRide,priorRide.at);
assert.ok(priorFare.ok&&priorFare.charged);assert.deepEqual(priorFare.trip,priorRide);save=priorFare.save;
const gate=CHESTER_PARK_GATE,spawn=CHESTER_STATE_PARK_SPAWN,register={x:1.45,z:11.1};
const activities=defaultActivities();
save.world.life={...save.world.life,activities:{...activities,stats:{...activities.stats,energy:45,hunger:55,mood:50,stress:30}}};
const previousHardware=doActivity(save,'hardware-store',{day:2,hour:12.535958333333316,at:1798360115722});
assert.ok(previousHardware.ok);assert.equal(previousHardware.save.profile.cash,1466);save=previousHardware.save;
const priorHardware=readActivities(save).last;assert.deepEqual(priorHardware,{id:'hardware-store',at:1798360115722,day:2,hour:12.535958333333316,cost:16,cashGain:0,minutes:35});
// Exact #1385 hosted played loss receipt (HOME4-7 AWAY) and normalized ledger.
const priorCourt=Object.freeze({rep:2,games:1,wins:0,badges:[],stats:{shots:13,makes:2,cornerMakes:0,assists:0,breakers:0,steals:0},
 settled:['chester:3v3:161anfz'],carryover:{remainingSeconds:0,staminaMultiplier:1.06,agilityMultiplier:1.035}});
save.world.streetball={...priorCourt,chesterParkLadder:{won:0,losses:1,draws:0}};
// Distinct earlier earned native lookout receipt, and actual previously equipped free reward.
save.world.chesterCareerRoute.receipts['state-park-trail']={id:'state-park-trail',type:'walk',count:4,seconds:20.05,cash:0,rep:0,at:1798285733845};
save.world.streetballMerch={equipped:{sneakers:'chester-court-lows',apparel:null}};
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;assert.equal(save.profile.avatar.drip.sneakers,'original');
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:gate.x,z:gate.z,y:.079,heading:gate.heading},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Original full 5,000m State Park training, no saved award, no real-world route or fitness claim',seeded:['Prior earned Local Set, distinct native four-gate lookout receipt, VIP/Rival/Ride/Hardware/Quarterfinal and Court Lows fixtures','Separate existing public trailhead pose and earlier game morning only; prior temporary court carryover expired','No timed training credit seeded'],silent:true,normalSyntheticXbox:true,officialCourseMetres:CHESTER_STATE_PARK_TRAIL_METERS,transientTimer:true,finish:null,return:null};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox full Chester 5K QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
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
  assert.deepEqual(state.profile,base.profile);assert.deepEqual(state.progress,base.progress);
  for(const key of ['garage','entry','story','chesterCareerRoute','liveCityEvents','tggRide','streetballMerch','proAm'])assert.deepEqual(state.world[key],base.world[key],key);
  const stable=sv=>{const {carryover,...v}=readStreetball(sv);return v;};
  assert.deepEqual(stable(state),stable(base));assert.deepEqual(chesterParkLadder(state),chesterParkLadder(base));
  assert.deepEqual(readStreetballMerch(state).equipped,{sneakers:'chester-court-lows',apparel:null});
  const a=readActivities(base),b=readActivities(state);
  assert.deepEqual(b.history,a.history);assert.deepEqual(b.last,a.last);assert.equal(b.count,a.count);
  for(const k of ['mood','inspiration','social'])assert.equal(b.stats[k],a.stats[k],k);
  for(const k of ['energy','comfort','hunger','hygiene'])assert.ok(b.stats[k]<=a.stats[k]+1e-6,k+' passive time only');
  assert.ok(b.stats.stress>=a.stats.stress-1e-6);
 }
 function near(p,q,t=.35){return Math.hypot(p.x-q.x,p.z-q.z)<t;}
 function runState(r,status='running'){assert.equal(r?.target,'fiveK');assert.equal(r.targetMeters,5000);assert.equal(r.status,status);return r;}
 const nodes=CHESTER_STATE_PARK_TRAIL,loop=CHESTER_STATE_PARK_TRAIL_METERS;
 const firstMetre={x:nodes[0].x+(nodes[1].x-nodes[0].x)/Math.hypot(nodes[1].x-nodes[0].x,nodes[1].z-nodes[0].z),z:nodes[0].z+(nodes[1].z-nodes[0].z)/Math.hypot(nodes[1].x-nodes[0].x,nodes[1].z-nodes[0].z)};
 assert.ok(Math.abs(loop-1135.9455732930287)<1e-8);
 const runPath=async(label,targets,{running=true,stopOnFinish=false,budgetMs})=>{
  const result=await page.evaluate(async({label,targets,nodes,running,stopOnFinish,budgetMs})=>{
   const session=window.__TGG_WORLD__.session,pad=window.__timedParkPad;
   const solids=session.debugColliders.filter(c=>(c.maxY??Infinity)>.04&&(c.minY??0)<1.65);
   const segments=nodes.slice(1).map((b,i)=>{const a=nodes[i],dx=b.x-a.x,dz=b.z-a.z;return {a,dx,dz,length2:dx*dx+dz*dz};});
   const deviation=p=>Math.min(...segments.map(({a,dx,dz,length2})=>{const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/length2));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);}));
   const began=performance.now(),setSprint=value=>Object.assign(pad.buttons[10],{pressed:value,value:Number(value),touched:value});
   const neutral=()=>{pad.axes[0]=pad.axes[1]=0;setSprint(false);};
   const frames=()=>new Promise(requestAnimationFrame);
   const readTimer=()=>session.debugChesterCity().park?.run??null;
   const margin=(p,c)=>Math.hypot(Math.max(c.minX-p.x,0,p.x-c.maxX),Math.max(c.minZ-p.z,0,p.z-c.maxZ));
   let prev=session.debugPose().player,distance=0,frameCount=0,capsuleSamples=0,sprintFrames=0,maxObservedSpeed=0,maxDeviation=0,minMargin=Infinity,maxStep=0,pausedForClockGap=0,clockGapSince=null;
   const legs=[];
   const summary=()=>({label,distance,frameCount,capsuleSamples,sprintFrames,maxObservedSpeed,maxDeviation,minMargin,maxStep,pausedForClockGap,wallMs:performance.now()-began,legs,finalPose:session.debugPose().player,timer:structuredClone(readTimer())});
   try{
    for(let i=0;i<targets.length;){
     const now=performance.now(),cur=session.debugPose().player,mark=targets[i],dx=mark.x-cur.x,dz=mark.z-cur.z,range=Math.hypot(dx,dz),r=readTimer();
     if(now-began>budgetMs)throw Error('Bounded actual '+label+' route timeout '+JSON.stringify({summary:summary(),target:mark,range}));
     if(!r||r.target!=='fiveK')throw Error('Native timer missing '+label);
     if(session.debugPose().scene!=='scene-chester-state-park'||session.debugPose().mode!=='foot')throw Error('Training must stay in actual park on foot');
     distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));prev=cur;frameCount++;maxObservedSpeed=Math.max(maxObservedSpeed,cur.speed);
     const dev=deviation(cur);maxDeviation=Math.max(maxDeviation,dev);
     if(dev>.45)throw Error('Actual center leaves audited trail corridor '+JSON.stringify({label,i,cur,dev,mark}));
     if(!Number.isFinite(cur.y)||Math.abs(cur.y)>.09)throw Error('Unexpected trail height '+JSON.stringify({cur,label}));
     let currentMargin=Infinity;
     for(const c of solids)currentMargin=Math.min(currentMargin,margin(cur,c));minMargin=Math.min(minMargin,currentMargin);
     if(currentMargin<=.42||solids.some(c=>cur.x+.42>c.minX&&cur.x-.42<c.maxX&&cur.z+.42>c.minZ&&cur.z-.42<c.maxZ))throw Error('Actual capsule contact with park collider '+JSON.stringify({label,i,cur,currentMargin}));
     // Full radius-.42 perimeter plus center, read live original grounds.
     for(let k=-1;k<32;k++){
      const p=k<0?cur:{x:cur.x+.42*Math.cos(k*Math.PI/16),z:cur.z+.42*Math.sin(k*Math.PI/16)};
      const ground=session.debugGroundAt(p.x,p.z);capsuleSamples++;
      if(!ground||!Number.isFinite(ground.top)||Math.abs(ground.top)>.0821)throw Error('Actual unsupported course capsule '+JSON.stringify({label,i,cur,p,ground}));
     }
     if(r.status==='finished'){
      if(!stopOnFinish&&running)throw Error('Native timer finished before expected final partial lap');
      if(stopOnFinish){neutral();return summary();}
     }else if(!running)throw Error('Return must preserve the already finished timer until native exit');
     // The existing reducer can reject a long frame. Neutral input at the
     // actual pose permits its own normal anchor recovery; no time or pose writes.
     if(running&&r.last===null){
      neutral();if(clockGapSince===null){clockGapSince=now;pausedForClockGap++;}
      if(now-clockGapSince>2500)throw Error('Native timer could not recover at its own last credited anchor '+JSON.stringify({label,cur,r}));
      await frames();continue;
     }
     clockGapSince=null;
     if(range<.18){
      neutral();legs.push({waypoint:i,mark,actual:cur,distance,meter:r.meters,lap:r.laps,elapsed:r.elapsed});i++;
      if(i>=targets.length)break;
      await frames();continue;
     }
     const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
     pad.axes[0]=Math.abs(error)>.045?-Math.sign(error)*Math.min(.82,Math.max(.18,Math.abs(error)*1.55)):0;
     const aligned=Math.abs(error)<.075;
     const sprint=aligned&&Math.abs(error)<.048&&range>3.4;
     setSprint(sprint);if(sprint)sprintFrames++;
     pad.axes[1]=aligned?-Math.min(sprint?1:.65,Math.max(.32,range*.55)):0;
     await frames();
    }
    if(stopOnFinish)throw Error('Fifth-lap physical finish point reached but native 5K not complete '+JSON.stringify(summary()));
    return summary();
   }finally{neutral();}
  },{label,targets,nodes,running,stopOnFinish,budgetMs});
  console.log('ACTUAL COURSE '+JSON.stringify({label,distance:result.distance,capsuleSamples:result.capsuleSamples,sprintFrames:result.sprintFrames,maxDeviation:result.maxDeviation,minMargin:result.minMargin,wallMs:result.wallMs,meter:result.timer?.meters,laps:result.timer?.laps,status:result.timer?.status}));
  await neutral();return result;
 };
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const browserStarted=Date.now(),before=await read(),outside=(await pose()).player;
 assert.ok(near(outside,gate));assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,6);assert.equal(before.profile.cash,1466);assert.equal(before.profile.reputation,18);
 invariant(before,before);
 await prompt('Enter Chester State Park');await page.screenshot({path:out+'/outside-original-trailhead.png'});
 await press(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-state-park');
 await page.waitForFunction(()=>window.__TGG_WORLD__.loading?.().finished&&!!window.__TGG_WORLD__.session.debugChesterCity().park);
 assert.equal((await pose()).scene,CHESTER_STATE_PARK_SCENE_ID);assert.ok(near((await pose()).player,spawn));assert.equal(await timer(),null);
 await walk('register',register.x,register.z,.20,true);await openMenu();await page.screenshot({path:out+'/original-5k-registration.png'});await choose('Start 5K');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterCity().park?.run?.target==='fiveK');
 report.started=runState(await timer());assert.ok(report.started.meters<1);
 await walk('loop-origin',spawn.x,spawn.z,.15,true);
 const origin=(await pose()).player;assert.ok(projectChesterParkRun(origin).deviation<.22);
 const deadline=Date.now()+33*60*1000;report.course=[];
 // Per-lap actual route. One metre after the origin confirms the original
 // signed wrap actually earned each complete lap before taking the next.
 for(let lap=1;lap<=4;lap++){
  const left=deadline-Date.now();if(left<=0)throw Error('Full timed course exceeded 33-minute active budget');
  const actual=await runPath('lap-'+lap,[...nodes.slice(1),firstMetre],{running:true,budgetMs:left});
  report.course.push(actual);assert.ok(actual.sprintFrames>0&&actual.maxObservedSpeed>3.5&&actual.capsuleSamples===actual.frameCount*33);const r=runState(await timer());
  assert.equal(r.laps,lap);assert.ok(r.meters>=loop*lap&&r.meters<loop*lap+2,JSON.stringify(r));
  await page.screenshot({path:out+'/actual-lap-'+lap+'.png'});
  invariant(await read(),before);await writeFile(out+'/partial-progress.json',JSON.stringify({course:report.course,started:report.started},null,2));
 }
 let remain=5000-4*loop,seg=0;
 while(remain>Math.hypot(nodes[seg+1].x-nodes[seg].x,nodes[seg+1].z-nodes[seg].z)){
  remain-=Math.hypot(nodes[seg+1].x-nodes[seg].x,nodes[seg+1].z-nodes[seg].z);seg++;
 }
 assert.equal(seg,7);
 const a=nodes[seg],b=nodes[seg+1],len=Math.hypot(b.x-a.x,b.z-a.z);
 const finishTarget={x:a.x+(b.x-a.x)*(remain+2)/len,z:a.z+(b.z-a.z)*(remain+2)/len};
 const last=await runPath('fifth-partial',[...nodes.slice(1,seg+1),finishTarget],{running:true,stopOnFinish:true,budgetMs:deadline-Date.now()});
 report.course.push(last);assert.ok(last.sprintFrames>0&&last.maxObservedSpeed>3.5&&last.capsuleSamples===last.frameCount*33);const finished=runState(await timer(),'finished');
 assert.equal(finished.meters,5000);assert.equal(finished.laps,4);assert.ok(finished.elapsed>=840,'Natural elapsed original course timer');
 const finalPose=(await pose()).player;assert.ok(Math.hypot(finalPose.x-(a.x+(b.x-a.x)*remain/len),finalPose.z-(a.z+(b.z-a.z)*remain/len))<2.4);
 const courseDistance=report.course.reduce((n,r)=>n+r.distance,0);
 assert.ok(courseDistance>=4980&&courseDistance<=5100,JSON.stringify({courseDistance}));
 await prompt('5K finished.*5\\.00 / 5\\.00 km');
 const atFinish=await read();invariant(atFinish,before);
 report.finish={actual:true,transientOnly:true,target:5000,finished,finalPose,courseDistance,capsuleSamples:report.course.reduce((n,v)=>n+v.capsuleSamples,0),maxObservedSpeed:Math.max(...report.course.map(v=>v.maxObservedSpeed)),maxDeviation:Math.max(...report.course.map(v=>v.maxDeviation)),wallMs:Date.now()-browserStarted,clock:{before:{day:before.world.day,hour:before.world.hour},after:{day:atFinish.world.day,hour:atFinish.world.hour}},needs:{before:readActivities(before).stats,after:readActivities(atFinish).stats},cash:atFinish.profile.cash,careerRep:atFinish.profile.reputation};
 assert.ok(atFinish.world.day>before.world.day,'Original natural clock passed at least one midnight');
 await page.screenshot({path:out+'/actual-5000m-finish.png'});
 await writeFile(out+'/actual-finish-receipt.json',JSON.stringify(report,null,2));
 console.log('ACTUAL FULL 5000 METRES '+JSON.stringify(report.finish));
 // Return is optional only if the remaining bounded job time is insufficient.
 // No direct jump or timer persistence is ever claimed.
 if(Date.now()-browserStarted<=32*60*1000){
  const returnedPath=await runPath('finished-reverse-return',[...nodes.slice(0,seg+1)].reverse(),{running:false,budgetMs:Math.min(6*60*1000,38*60*1000-(Date.now()-browserStarted))});
  assert.ok(near((await pose()).player,spawn,.20));assert.equal(runState(await timer(),'finished').meters,5000);
  await prompt('Return to the Chester trailhead');await press(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood');
  await page.waitForFunction(()=>window.__TGG_WORLD__.loading?.().finished);
  const exit=(await pose()).player;assert.ok(near(exit,outside,.35),JSON.stringify({exit,outside}));assert.equal(await timer(),null);
  invariant(await read(),before);await page.screenshot({path:out+'/actual-public-trailhead-return.png'});
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  const restored=(await pose()).player;assert.ok(near(restored,outside,.35));assert.equal(await timer(),null);
  invariant(await read(),before);assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  await page.screenshot({path:out+'/continued-original-trailhead.png'});
  report.return={actual:true,route:returnedPath,exit,restored,normalContinue:true,finishedTimerNotPersisted:true};
 }else{
  report.return={actual:false,reason:'Actual full finish reached with insufficient remaining dedicated-job budget for safe physical return; stopped on route, not teleported.'};
 }
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 Object.assign(report,{ordinarySaveUntouched:true,priorReceiptsPreserved:true,noSavedTrainingAward:true,controllerFocus:trail,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS original full timed 5K '+JSON.stringify({finish:report.finish,return:report.return.actual,ordinarySaveUntouched:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
