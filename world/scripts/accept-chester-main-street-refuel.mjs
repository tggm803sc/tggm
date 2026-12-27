/** Actual Main Street Garage outdoor refuel. Prior Local Set and owned car/driver/approach are labeled fixture only; subsequent RT/LT, checkout and Continue use normal synthetic Xbox. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { chesterFuelQuote } from '../src/world/life/chester-fuel-bay.js';
import { garageVehicles,refuelQuote } from '../src/world/garage.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-fuel-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Fuel QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=10;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

const sceneId='scene-neighborhood',id='family-sedan',frontage={x:-83,z:21},marker={x:-83,z:25.4};
save.world.entry={...save.world.entry,vehicleId:id,starterGaragePending:false};
save.world.garage={...save.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG 14',fuel:36,condition:100}]};
save=withWorldPosition(save,{version:1,sceneId,mode:'vehicle',player:{...frontage,y:.12,heading:0},vehicle:{id,...frontage,heading:0},seatId:'driver'});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Existing Main Street Garage outdoor refuel, actual drive and original fictional fuel quote',seeded:['Moving Day','five earlier Local Set receipts and reward','existing owned family-sedan in driver seat at private approach, fuel36 condition100','open-hour approach pose only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Fuel QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__fuelPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__fuelPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__fuelPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__fuelPad.buttons[index];let timer;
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

 const contextRead=()=>page.evaluate(()=>window.__TGG_WORLD__.session.chesterFuelContext());
 const driveRead=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
 const car=state=>garageVehicles(state).find(v=>v.id===id);
 const prompt=copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy);
 const menu='.w-checkout:not([hidden])';
 function near(p,q,tolerance=.35){return Math.hypot(p.x-q.x,p.z-q.z)<tolerance;}
 function invariant(state,base,cost){
  assert.deepEqual(state.profile,{...base.profile,cash:base.profile.cash-cost});
  assert.deepEqual(state.progress,base.progress);
  for(const k of ['entry','story','chesterCareerRoute'])assert.deepEqual(state.world[k],base.world[k],k);
  assert.equal(state.world.garage.activeVehicleId,id);
  assert.equal(garageVehicles(state).length,1);
  const gear=structuredClone(base.world.garage);gear.vehicles[0].fuel=car(state).fuel;
  assert.deepEqual(state.world.garage,gear,'only original owned vehicle fuel changes');
  assert.equal(car(state).condition,100);
 }
 async function openCheckout(){
  await prompt('Outdoor fuel');await press(0,()=>!!document.querySelector('.w-checkout:not([hidden])'));
  const panel=page.getByRole('dialog',{name:'Main Street Garage · Outdoor Fuel',exact:true});
  await panel.waitFor();
  const quote=Number((await panel.getByRole('button',{name:/Fill tank · \$\d+/i}).innerText()).match(/\$(\d+)/)?.[1]);
  assert.ok(Number.isSafeInteger(quote)&&quote>0);return quote;
 }
 async function choose(copy){
  await target(copy,menu);await press(0,()=>!document.querySelector('.w-checkout:not([hidden])'));
 }
 function validateDriver(d,c){
  assert.equal(d.mode,'vehicle');assert.equal(d.seat,'driver');assert.ok(d.seated&&d.canDrive);
  assert.equal(c.vehicleId,id);assert.ok(c.onDriverSeat&&c.freeRoam&&!c.unsafe);assert.equal(c.bay.id,'main-street-garage-outdoor-bay');
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
 const before=await read(),beforePose=await driveRead(),pre=await contextRead();validateDriver(beforePose,pre);
 assert.ok(near(beforePose,frontage,.1));assert.equal(before.profile.cash,1436);assert.equal(before.profile.reputation,13);assert.equal(car(before).fuel,36);assert.equal(car(before).condition,100);
 const refusal=chesterFuelQuote(before,pre);assert.equal(refusal.ok,false);assert.match(refusal.reason,/entire car inside/);
 await prompt('Pull the entire car inside');await page.screenshot({path:out+'/approach-refusal.png'});
 report.ground=await page.evaluate(({frontage,marker})=>{
   const session=window.__TGG_WORLD__.session,colliders=session.debugColliders,samples=[],blocked=[];
   // Test the original full visual shell (not just its smaller collision proxy),
   // including a .16m margin for static collider clearance.
   const halfWidth=1.88*.98/2,halfLength=4.86*1.02/2;
   const n=Math.ceil((marker.z-frontage.z)/.2);
   for(let i=0;i<=n;i++){const x=frontage.x,z=frontage.z+(marker.z-frontage.z)*i/n;
    for(const dx of [-halfWidth,0,halfWidth])for(const dz of [-halfLength,0,halfLength])samples.push({x:x+dx,z:z+dz,ground:session.debugGroundAt(x+dx,z+dz)});
    const hits=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.6&&x+halfWidth+.16>c.minX&&x-halfWidth-.16<c.maxX&&z+halfLength+.16>c.minZ&&z-halfLength-.16<c.maxZ);
    if(hits.length)blocked.push({x,z,tags:hits.map(c=>c.tag)});
   }
   return {halfWidth,halfLength,samples,blocked};
 },{frontage,marker});
 assert.ok(report.ground.samples.every(s=>Number.isFinite(s.ground?.top)&&s.ground.top>=0&&s.ground.top<=.12));assert.deepEqual(report.ground.blocked,[]);
 const driven=await page.evaluate(async marker=>{
  const s=window.__TGG_WORLD__.session,pad=window.__fuelPad,start=performance.now(),samples=[];
  const trigger=(i,v)=>Object.assign(pad.buttons[i],{pressed:v>0,value:v,touched:v>0});
  let distance=0,last=s.debugDriveState(),maxSpeed=0,braking=false;
  try{for(;;){
    const d=s.debugDriveState(),c=s.chesterFuelContext(),delta=Math.hypot(d.x-last.x,d.z-last.z);distance+=delta;last=d;maxSpeed=Math.max(maxSpeed,Math.abs(d.speed));
    const halfWidth=1.88*.98/2,halfLength=4.86*1.02/2;
    const dx=Math.abs(Math.cos(d.heading))*halfWidth+Math.abs(Math.sin(d.heading))*halfLength+.16,dz=Math.abs(Math.sin(d.heading))*halfWidth+Math.abs(Math.cos(d.heading))*halfLength+.16;
    const traffic=[...(s.debugState.chesterLaneBodies||[])];const bus=s.debugChesterBus?.();
    if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;traffic.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
    const impact=traffic.some(b=>d.x+dx>b.minX&&d.x-dx<b.maxX&&d.z+dz>b.minZ&&d.z-dz<b.maxZ);
    if(!d.canDrive||!c.onDriverSeat||c.unsafe||impact||Math.abs(d.x-marker.x)>.20||Math.abs(d.heading)>.06||d.z-dz<=16.5)throw Error('Actual fuel approach left its clear private corridor '+JSON.stringify({d,c,impact,dx,dz}));
    samples.push({x:d.x,z:d.z,heading:d.heading,speed:d.speed,unsafe:c.unsafe,trafficOverlap:impact,roadMargin:d.z-dz-16.5});
    if(d.z>=marker.z-.25)braking=true;
    if(braking&&Math.abs(d.speed)<.35)return {distance,maxSpeed,final:d,samples};
    if(performance.now()-start>95000||d.z>marker.z+.6)throw Error('Actual RT/LT approach failed '+JSON.stringify({d,distance,braking}));
    if(braking){trigger(7,0);trigger(6,.85);}
    else if(d.speed>1.7){trigger(7,0);trigger(6,.3);}
    else {trigger(6,0);trigger(7,Math.max(.18,Math.min(.35,(1.7-d.speed)*.4)));}
    await new Promise(requestAnimationFrame);
  }}finally{trigger(6,0);trigger(7,0);}
 },marker);
 report.driven=driven;console.log('DRIVE '+JSON.stringify({distance:driven.distance,maxSpeed:driven.maxSpeed,final:driven.final,samples:driven.samples.length}));
 assert.ok(driven.distance>3.9&&driven.distance<5.1);assert.ok(driven.maxSpeed>0&&driven.maxSpeed<3);
 await neutral();
 const stopped=await driveRead(),ctx=await contextRead(),atBay=await read();validateDriver(stopped,ctx);
 assert.ok(near(stopped,marker,.65));assert.ok(Math.abs(stopped.speed)<=.40);
 invariant(atBay,before,0);assert.ok(car(atBay).fuel>0&&car(atBay).fuel<=36);
 const quote=chesterFuelQuote(atBay,ctx);assert.ok(quote.ok,quote.reason);assert.equal(quote.cost,refuelQuote(car(atBay)));
 const {bay,heading,halfWidth,halfLength,x,z}=ctx;
 const dx=Math.abs(Math.cos(heading))*halfWidth+Math.abs(Math.sin(heading))*halfLength+.16,dz=Math.abs(Math.sin(heading))*halfWidth+Math.abs(Math.cos(heading))*halfLength+.16;
 assert.ok(x-dx>=bay.minX&&x+dx<=bay.maxX&&z-dz>=bay.minZ&&z+dz<=bay.maxZ);
 report.atBay={ctx,stopped,quote,actualFootprint:{dx,dz},naturalFuelBefore:36,naturalFuelAtBay:car(atBay).fuel};
 await page.screenshot({path:out+'/fully-inside.png'});
 assert.equal(await openCheckout(),quote.cost);await page.screenshot({path:out+'/posted-quote.png'});
 await choose('^Cancel$');
 const canceled=await read();invariant(canceled,atBay,0);assert.equal(car(canceled).fuel,car(atBay).fuel);assert.deepEqual(canceled.world.garage,atBay.world.garage);report.cancelNoCharge=true;
 const freshState=await read(),freshContext=await contextRead(),fresh=chesterFuelQuote(freshState,freshContext);
 assert.ok(fresh.ok);assert.equal(fresh.cost,refuelQuote(car(freshState)));assert.equal(await openCheckout(),fresh.cost);
 await choose('^Fill tank · \\$'+fresh.cost+'$');
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.garage.vehicles.find(v=>v.id===id)?.fuel===100,id);
 const filled=await read();invariant(filled,before,fresh.cost);assert.equal(car(filled).fuel,100);
 await prompt('Tank full · no purchase needed');
 const full=chesterFuelQuote(filled,await contextRead());assert.equal(full.ok,false);assert.match(full.reason,/Tank full/);
 await neutral();assert.equal((await read()).profile.cash,filled.profile.cash);assert.equal(await page.locator(menu).count(),0);
 report.fullTankNoQuote=full.reason;
 const final=await driveRead();validateDriver(final,await contextRead());assert.ok(Math.abs(final.speed)<=.4);assert.ok(near(final,stopped,.25));
 report.checkpoint={live:await page.evaluate(()=>window.__TGG_WORLD__.session.worldPosition())};assert.ok(near(report.checkpoint.live.vehicle,final,.1));assert.equal(report.checkpoint.live.seatId,'driver');
 await page.screenshot({path:out+'/full-tank.png'});
 await page.reload({waitUntil:'domcontentloaded'});
 report.checkpoint.persisted=await page.evaluate(({qaKey,slot})=>JSON.parse(localStorage.getItem(qaKey)).slots.find(s=>s.slot===slot)?.world.position,{qaKey,slot:before.slot});
 assert.deepEqual(report.checkpoint.persisted,report.checkpoint.live);
 await resume();await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
 const restored=await driveRead(),continued=await read();validateDriver(restored,await contextRead());
 assert.ok(near(restored,final,.25));assert.ok(Math.abs(restored.heading-final.heading)<.06);assert.equal(car(continued).fuel,100);invariant(continued,before,fresh.cost);
 await prompt('Tank full · no purchase needed');assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 await page.screenshot({path:out+'/continued-full.png'});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 Object.assign(report,{beforeCash:before.profile.cash,afterCash:filled.profile.cash,initialFuel:36,finalFuel:100,freshQuote:fresh,cashDebited:fresh.cost,restored,continued:true,ordinarySaveUntouched:true,controllerFocus:trail,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS existing Main Street Garage fuel '+JSON.stringify({distance:driven.distance,beforeCash:report.beforeCash,afterCash:report.afterCash,quote:fresh.cost,fuelBefore:fresh.fuel,fuelAfter:100,continued:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
