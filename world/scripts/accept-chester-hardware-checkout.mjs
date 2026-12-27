/** QA only: Actual existing Eastside Hardware supplies checkout. Earlier Local Set/VIP/Rival/Ride and open-hour/needs/curb are fixture only; all subsequent actions use normal synthetic Xbox. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readActivities, defaultActivities } from '../src/world/life/city-activities.js';
import { needEffects } from '../src/world/life/needs.js';
import { readRide, settleCabinFare } from '../src/world/tgg-ride.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-hardware-test';
const created=createPlayerProfile({avatar:defaultAvatarConfig({name:'Hardware QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(created.ok,JSON.stringify(created.errors));const {profile}=created;
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=12.3;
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
const frontage={x:-42,z:17.15},inside={x:-42,z:19.55},marker={x:-42,z:23.15};
const path=[frontage,inside,marker];
const activities=defaultActivities();
save.world.life={...save.world.life,activities:{...activities,stats:{...activities.stats,energy:45,hunger:55,mood:50,stress:30}}};
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.12,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Existing Eastside Hardware $16 supplies checkout receipt, no inventory claim or real transaction',seeded:['Moving Day','five earlier Local Set receipts and reward','exact prior earned VIP/Rival and TGG Ride receipts #1375/#1377/#1380','open-hour actual Hardware curb','modest needs, empty activity history'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Hardware QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__hardwarePad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__hardwarePad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__hardwarePad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__hardwarePad.buttons[index];let timer;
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
     const session=window.__TGG_WORLD__.session,pad=window.__hardwarePad,start=performance.now();let capsuleSamples=0,distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
     const nearest=p=>Math.min(...corridor.slice(1).map((b,i)=>{const a=corridor[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
       for(const p of [{x:cur.x,z:cur.z},...Array.from({length:32},(_,k)=>({x:cur.x+.42*Math.cos(k*Math.PI/16),z:cur.z+.42*Math.sin(k*Math.PI/16)}))]){
         const g=session.debugGroundAt(p.x,p.z),solid=session.debugColliders.find(c=>(c.maxY??Infinity)>cur.y+.04&&(c.minY??0)<cur.y+1.54&&p.x>c.minX&&p.x<c.maxX&&p.z>c.minZ&&p.z<c.maxZ);
         capsuleSamples++;if(!g||g.top<.04||g.top>.121||solid)throw Error('Actual Hardware capsule support/clearance '+JSON.stringify({id,cur,p,g,solid}));
       }
       if(corridor){const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);if(offset>.33)throw Error('Player capsule leaves 1.50m marked route '+JSON.stringify({id,cur,offset}));}
       if(cur.z<18.42){
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual Hardware frontage walk');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,capsuleSamples,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }




 const menu='.w-dialogue:not([hidden])';
 const prompt=copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy);
 const site=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterWalkInShops().find(s=>s.id==='eastside-hardware'));
 function invariant(state,base,paid){
  assert.deepEqual(state.profile,{...base.profile,cash:base.profile.cash-(paid?16:0)});
  assert.deepEqual(state.progress,base.progress);
  for(const k of ['garage','entry','story','chesterCareerRoute','liveCityEvents','tggRide'])assert.deepEqual(state.world[k],base.world[k],k);
 }
 function near(p,q,tolerance=.35){return Math.hypot(p.x-q.x,p.z-q.z)<tolerance;}
 function assertPassive(a,b,effects,label){
  const active=(a.hygiene-b.hygiene)/.055;assert.ok(active>=-1e-7&&active<=120+1e-7);
  const passive={energy:-active*.07,comfort:-active*.09,stress:active*.025,hunger:-active*.10,hygiene:-active*.055};
  const predicted=needEffects(needEffects(a,passive),effects);
  for(const key of Object.keys(predicted))assert.ok(Math.abs(b[key]-predicted[key])<1e-6,label+' '+key+' '+b[key]+' != '+predicted[key]);
  return active;
 }
 function unchangedHistory(a,b){assert.equal(a.count,b.count);assert.deepEqual(a.history,b.history);assert.deepEqual(a.last,b.last);}
 async function openCheckout(){
  await prompt('Pick up supplies at the hardware counter');
  await press(0,()=>!!document.querySelector('.w-dialogue:not([hidden])'));
  await page.getByRole('dialog',{name:'Conversation'}).getByText('Confirm · $16',{exact:true}).waitFor();
 }
 async function select(copy){
  const scope=(await page.locator(menu).getAttribute('data-pad-choice'))!==null?menu:null;
  await target(copy,scope);
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),beforePose=(await pose()).player;
 assert.ok(near(beforePose,frontage));assert.equal(before.profile.cash,1482);assert.equal(before.profile.reputation,18);assert.equal(readActivities(before).count,0);assert.equal(readActivities(before).history.length,0);assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,5);assert.deepEqual(readRide(before).history,[priorRide]);assert.deepEqual(readRide(before).passenger,priorRide);
 assert.equal(before.world.day,2);assert.ok(before.world.hour>=7&&before.world.hour<19);
 report.ground=await page.evaluate(path=>{
   const session=window.__TGG_WORLD__.session,colliders=session.debugColliders,samples=[],blocked=[];
   for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.2);
    for(let j=0;j<=n;j++){const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,g=session.debugGroundAt(x,z);
      samples.push({x,z,ground:g});
      const solids=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+.39>c.minX&&x-.39<c.maxX&&z+.39>c.minZ&&z-.39<c.maxZ);
      if(solids.length)blocked.push({x,z,tags:solids.map(c=>c.tag)});
    }
   }
   return {path,samples,blocked};
 },path);
 assert.ok(report.ground.samples.every(s=>Number.isFinite(s.ground?.top)&&s.ground.top>=.065&&s.ground.top<=.12));assert.deepEqual(report.ground.blocked,[]);
 await prompt('Open Eastside Hardware door');
 const closed=await site();assert.ok(closed.open<.10);
 await page.screenshot({path:out+'/outside-before.png'});
 await press(2,()=>window.__TGG_WORLD__.session.debugChesterWalkInShops().find(s=>s.id==='eastside-hardware')?.open>.94);
 const open=await site();assert.ok(open.open>.94);assert.ok(near((await pose()).player,beforePose,.25));
 report.door={closed:closed.open,opened:open.open};
 await walk('physical-door-crossing',inside.x,inside.z,.24,true);
 assert.ok((await pose()).player.z>18.58);
 await walk('inside-to-supplies-counter',marker.x,marker.z,.24,true);
 const servicePose=(await pose()).player;assert.ok(near(servicePose,marker));assert.equal((await pose()).scene,'scene-neighborhood');
 await openCheckout();await page.screenshot({path:out+'/posted-supplies.png'});
 const preCancel=await read();await select('^Cancel · pay nothing$');
 await press(0,()=>!document.querySelector('.w-dialogue:not([hidden])'));
 const canceled=await read();invariant(canceled,before,false);unchangedHistory(readActivities(preCancel),readActivities(canceled));
 const preNeeds=readActivities(preCancel).stats,cancelNeeds=readActivities(canceled).stats;
 assert.equal(cancelNeeds.mood,preNeeds.mood);assert.ok(cancelNeeds.hunger<=preNeeds.hunger&&cancelNeeds.energy<=preNeeds.energy&&cancelNeeds.stress>=preNeeds.stress);
 assert.deepEqual(canceled.world.life.moodlets,preCancel.world.life.moodlets);report.cancel={noFee:true,noActivity:true,preNeeds,cancelNeeds};assertPassive(preNeeds,cancelNeeds,{},'cancel');await page.screenshot({path:out+'/cancelled-no-charge.png'});
 await openCheckout();await select('^Confirm · \\$16$');
 // A read-only per-frame observer captures the adjacent pre/post transaction saves.
 // It never writes a clock, activity, player pose or funds. Natural clock ticks
 // remain authoritative and can be accounted for by their hygiene/comfort drift.
 await page.evaluate(()=>{
   const snapshots=()=>{const save=window.__TGG_WORLD__.save;return structuredClone({activities:save.world.life.activities,day:save.world.day,hour:save.world.hour,cash:save.profile.cash})};
   let last=snapshots();window.__hardwareOrder=null;
   const tick=()=>{const cur=snapshots();if(cur.activities.count>last.activities.count){window.__hardwareOrder={before:last,after:cur};return;}last=cur;requestAnimationFrame(tick);};requestAnimationFrame(tick);
 });
 await press(0,()=>!document.querySelector('.w-dialogue:not([hidden])'));
 await page.waitForFunction(()=>window.__hardwareOrder!==null&&window.__TGG_WORLD__.save.profile.cash===1466);
 const result=await read(),activity=readActivities(result),adjacent=await page.evaluate(()=>window.__hardwareOrder);
 invariant(result,before,true);assert.equal(activity.count,1);assert.equal(activity.history.length,1);
 assert.deepEqual(activity.last,activity.history[0]);assert.equal(activity.last.id,'hardware-store');assert.equal(activity.last.cost,16);assert.equal(activity.last.cashGain,0);assert.equal(activity.last.minutes,35);assert.equal(activity.last.day,2);assert.ok(activity.last.hour>=7&&activity.last.hour<19);
 assert.equal(adjacent.before.cash,1482);assert.equal(adjacent.after.cash,1466);assert.equal(adjacent.before.activities.count,0);assert.equal(adjacent.after.activities.count,1);
 const a=adjacent.before.activities.stats,b=adjacent.after.activities.stats;
 const authored={mood:2};
 const active=assertPassive(a,b,authored,'supplies plus natural passive tick');
 assert.equal(b.mood,a.mood+2);assert.deepEqual(result.world.life.moodlets,before.world.life.moodlets);
 report.order={receipt:activity.last,adjacent,passiveMinutesInAdjacentSample:active,authoredEffect:authored,actualClockAtReceipt:activity.last.hour,receiptMinutes:35};
 await page.screenshot({path:out+'/supplies-confirmed.png'});
 await walk('counter-to-inner-door',inside.x,inside.z,.24,true);
 await prompt('Walk through · Exit Eastside Hardware');
 await walk('physical-door-exit',frontage.x,frontage.z,.08,true);
 const returned=(await pose()).player;assert.ok(near(returned,frontage,.12));assert.ok(18-returned.z>.49,'clear closed threshold capsule before Continue');
 report.checkpoint={live:await page.evaluate(()=>window.__TGG_WORLD__.session.worldPosition()),doorPlane:18,clearance:18-returned.z};assert.ok(near(report.checkpoint.live.player,returned,.10));
 invariant(await read(),before,true);assert.deepEqual(readActivities(await read()).history,activity.history);
 await page.screenshot({path:out+'/outside-return.png'});
 await page.reload({waitUntil:'domcontentloaded'});
 report.checkpoint.persisted=await page.evaluate(({qaKey,slot})=>JSON.parse(localStorage.getItem(qaKey)).slots.find(s=>s.slot===slot)?.world.position,{qaKey,slot:before.slot});
 assert.ok(report.checkpoint.persisted&&near(report.checkpoint.persisted.player,returned,.10),JSON.stringify(report.checkpoint));
 await page.evaluate(()=>{window.__hardwareRestoreToasts=[];const observer=new MutationObserver(()=>{for(const el of document.querySelectorAll('.w-toast')){const text=el.textContent??'';if(el.getClientRects().length&&/Resumed your saved location|Saved location changed/.test(text)&&!window.__hardwareRestoreToasts.includes(text))window.__hardwareRestoreToasts.push(text);}});observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true});});
 await resume();
 report.checkpoint.restoreToasts=await page.evaluate(()=>window.__hardwareRestoreToasts);assert.ok(!report.checkpoint.restoreToasts.some(t=>/Saved location changed/.test(t)));
 const restored=(await pose()).player;assert.ok(near(restored,returned,.40),JSON.stringify({returned,restored}));
 const continued=await read();invariant(continued,before,true);assert.equal(readActivities(continued).count,1);assert.deepEqual(readActivities(continued).history,activity.history);assert.deepEqual(continued.world.life.moodlets,before.world.life.moodlets);assert.deepEqual(readRide(continued).history,[priorRide]);assert.deepEqual(readRide(continued).passenger,priorRide);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(walked.every(w=>w.capsuleSamples>0&&w.maxStep<=.12&&w.minY>=.04&&w.maxY<=.121));
 Object.assign(report,{beforeCash:before.profile.cash,afterCash:result.profile.cash,beforePose,servicePose,returned,restored,continued:true,ordinarySaveUntouched:true,walked,distance:walked.reduce((sum,w)=>sum+w.distance,0),controllerFocus:trail,errors,external});
 await page.screenshot({path:out+'/continued-hardware.png'});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS existing Eastside Hardware supplies '+JSON.stringify({distance:report.distance,beforeCash:report.beforeCash,afterCash:report.afterCash,receipt:report.order.receipt,passiveMinutes:active,continued:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
