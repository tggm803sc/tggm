/** Targeted zero-mouse menu seam in the actual World. Seeded post-Block Walk
 * career at the authored district van curb; no keyboard/pointer/focus injection,
 * no debug transforms or freight redo. Start is the actual Pause binding;
 * Y retains its authored photo/vehicle exit behavior. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { venueById } from '../src/world/venues.js';
import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { startMission } from '../src/world/progression.js';
import { activeVehicleId } from '../src/world/garage.js';
import { DISTRICT_VAN_SPAWN,DISTRICT_TRIGGERS } from '../src/world/data/district.js';
const NIGHT='m5-02-night-market';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-menu-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Xbox Menu QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.progress.missionsCompleted=['m4-33-pier-twelve','m5-01-block-walk',];
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'city'};
save.world.story={...save.world.story,flags:{...save.world.story?.flags,'signature-own':true}};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
const door=DISTRICT_VAN_SPAWN;
save.world.day=3;save.world.hour=10;
const fixture=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',player:{x:door.x,z:door.z+2.1,y:0,heading:Math.PI},vehicle:{id:activeVehicleId(save),x:door.x,z:door.z,heading:door.heading},seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox zero mouse QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__menuProofPad=pad;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__menuProofPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__menuProofPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__menuProofPad.buttons[index];let timer;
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
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
 await target('^Continue',null);
 await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-district');
 const before=await page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
 await target('^Phone$','.w-pause');
 await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
 await target('^Missions(?:, [0-9]+ waiting)?$','.w-phone');
 await press(0,()=>!!document.querySelector('[data-campaign-tracker]'));
 // Navigate past the actual collapsed Release library and back, proving
 // the hidden input cannot trap the controller and the underlying HUD is not
 // included in the phone's focus route.
 await target('^Route back to Chester$','.w-phone');
 await target('^Campaign & cast tracker$','.w-phone');
 assert.ok(trail.some(x=>x.focus==='The Dark Days · Release library'));
 assert.equal(trail.some(x=>x.focus==='TGG World play area'||x.focus?.startsWith('STUDIO · OPTIMIZED')),false);
 await press(0,()=>!!document.querySelector('[data-campaign-tracker][open] [data-campaign-mission]'));
 await page.screenshot({path:out+'/controller-tracker.jpg',type:'jpeg',quality:70});

 const beforeGarage=JSON.stringify(before.world.garage),wallet=before.profile.cash;
 assert.equal(startMission(before,FREIGHT_MISSION_ID).ok,false);
 const freightRow=page.locator('[data-campaign-mission="'+FREIGHT_MISSION_ID+'"]');
 assert.match(await freightRow.innerText(),/Locked/i);
 await target('^Track next story · Night Market$','.w-phone');
 await press(0,()=>!document.querySelector('.w-phone:not([hidden])'));
 await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugState.missionId===id,NIGHT);
 const read=()=>page.evaluate(()=>({save:structuredClone(window.__TGG_WORLD__.save),state:window.__TGG_WORLD__.session.debugState,drive:window.__TGG_WORLD__.session.debugDriveState(),prompt:document.querySelector('.w-prompt-label')?.textContent,pose:window.__TGG_WORLD__.session.debugPose()}));
 const rows=[];
 const initial=await read();console.log('MARKET INITIAL '+JSON.stringify(initial.state));
 assert.equal(initial.state.vehicle,'cargo-van');assert.equal(initial.state.objective,'sl-setup-market');
 await press(2,()=>window.__TGG_WORLD__.session.debugDriveState().mode==='vehicle',null,45000);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:95000});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='sl-vendor-terms');
 async function driveTo(id,x,z,radius=2.6){
  const evidence=await page.evaluate(async({id,x:tx,z:tz,radius})=>{
   const pad=window.__menuProofPad,s=window.__TGG_WORLD__.session;
   const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
   const norm=a=>Math.atan2(Math.sin(a),Math.cos(a));
   const begin=performance.now();let dir=0,dist=0,previous=s.debugDriveState(),min=Infinity;
   const setBrake=value=>Object.assign(pad.buttons[4],{pressed:value,value:value?1:0,touched:value});
   try{
    for(;;){
      const d=s.debugDriveState(),dx=tx-d.x,dz=tz-d.z,range=Math.hypot(dx,dz);
      dist+=Math.hypot(d.x-previous.x,d.z-previous.z);previous=d;min=Math.min(min,range);
      if(!d.canDrive)throw Error('Lost normal driver seat at '+id);
      if(performance.now()-begin>120000)throw Error('Drive stuck '+id+' '+JSON.stringify({d,target:[tx,tz],min,dist}));
      const angle=Math.atan2(dx,dz);
      if(range<=radius){pad.axes[0]=pad.axes[1]=0;setBrake(true);if(Math.abs(d.speed)<.35)return {id,x:d.x,z:d.z,heading:d.heading,speed:d.speed,dist,min};}
      else{
       if(!dir)dir=Math.abs(norm(angle-d.heading))>Math.PI*.52?-1:1;
       let error=norm(angle-d.heading-(dir<0?Math.PI:0));
       if(Math.abs(error)>2.05&&Math.abs(d.speed)<.4){dir=-dir;error=norm(angle-d.heading-(dir<0?Math.PI:0));}
       pad.axes[0]=-dir*clamp(error*1.4,-.92,.92);
       const desired=range>10?(Math.abs(error)>.65?4:10):range>5?4:2.5;
       const speed=d.speed*dir;
       if(speed>desired+.8){pad.axes[1]=0;setBrake(true);}
       else{setBrake(false);pad.axes[1]=-dir*clamp((desired-speed)*.35,.21,1);}
      }
      await new Promise(requestAnimationFrame);
    }
   }finally{pad.axes[0]=pad.axes[1]=0;setBrake(false);}
  },{id,x,z,radius});rows.push({type:'drive',...evidence});console.log('DRIVE '+JSON.stringify(evidence));
 }
 const go=async marks=>{for(const [id,x,z,r] of marks)await driveTo(id,x,z,r);};

 async function green(id,axis){
   await page.waitForFunction(({id,axis})=>window.__TGG_WORLD__.session.debugState.signals.some(row=>row.id===id&&row[axis]==='green'),{id,axis},{timeout:95000});
 }
 async function driveMarket(){
 await go([['studio-stop-line',-16,-96,.6]]);
 await green('studio-meridian','x');await go([['studio-junction',0,-96,2]]);
 await go([['avenue-stop-line',0,-34,.7]]);
 await green('eighth-meridian','z');await go([['eighth-junction',0,-23,2],['eighth-street',21,-23],['Marisol-forecourt',42,-30,1.8]]);
 console.log('MARKET ARRIVAL '+JSON.stringify({cash:(await read()).save.profile.cash,violations:(await read()).state.violations}));
 assert.equal((await read()).state.violations,0);
 await page.waitForFunction(()=>/hear Marisol/.test(document.querySelector('.w-prompt-label')?.textContent||''));

 }
 await driveMarket();
 const scoped=page.locator('.w-dialogue[data-pad-choice]:not([hidden])');
 const close=()=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])');
 async function noChoice(){
   const x=await read();assert.equal(x.state.objective,'sl-vendor-terms');assert.equal(x.save.profile.cash,wallet);
   assert.equal(x.save.progress.missionsCompleted.includes(NIGHT),false);assert.equal(startMission(x.save,FREIGHT_MISSION_ID).ok,false);
   for(const flag of ['market-independent','market-sponsored','market-city-backed'])assert.equal(Boolean(x.save.world.story.flags[flag]),false);
 }
 async function open(){
   await press(0,()=>!!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
   await page.locator('.w-dialogue[data-pad-ready]:not([hidden])').waitFor();
 }
 async function advance(){
   const old=await scoped.innerText();
   await page.evaluate(()=>new Promise((resolve,reject)=>{
      const button=window.__menuProofPad.buttons[0];let timer;
      const release=()=>{Object.assign(button,{pressed:false,value:0,touched:false});clearTimeout(timer);document.removeEventListener('click',observed,true);};
      const observed=e=>{if(e.target.closest('.w-dialogue')){release();resolve();}};
      document.addEventListener('click',observed,true);timer=setTimeout(()=>{release();reject(Error('No controller dialogue click'));},15000);
      Object.assign(button,{pressed:true,value:1,touched:true});
   }));
   await page.waitForFunction(old=>document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])')?.innerText!==old,old);
   await neutral();
 }
 async function options(){
   await open();await advance();
   await scoped.locator('button.w-choice strong').filter({hasText:/^Run it independent$/}).waitFor({timeout:20000});
   console.log('MARKET AUTHORED CHOICES '+await scoped.innerText());
   assert.deepEqual(await scoped.locator('button.w-choice strong').allTextContents(),['Run it independent','Take the sponsor’s money','Take it to the city']);
 }
 await open();await press(1,close);await noChoice();
 await options();await target('Take the sponsor’s money','.w-dialogue');
 await press(0,()=>document.activeElement?.textContent?.includes('Finish'));await press(1,close);await noChoice();
 await options();await target('Run it independent','.w-dialogue');
 await press(0,()=>document.activeElement?.textContent?.includes('Finish'));
 await page.screenshot({path:out+'/market-offer-awaiting-confirmation.jpg',type:'jpeg',quality:65});
 await press(0,close);await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='sl-close-market');
 const chosen=await read();assert.equal(chosen.save.profile.cash,wallet+600);
 assert.equal(chosen.save.world.story.flags['market-independent'],true);assert.equal(chosen.save.progress.missionsCompleted.includes(NIGHT),false);
 assert.equal(startMission(chosen.save,FREIGHT_MISSION_ID).ok,false);
 console.log('MARKET INDEPENDENT CONFIRMED '+JSON.stringify({cash:chosen.save.profile.cash,objective:chosen.state.objective,decision:chosen.save.world.story.decisions[NIGHT]}));
 // Interruption occurs after earned choice, before physical closure.
 // Real reload, no manually seeded choice or mission completion.
 const earnedRaw=await page.evaluate(key=>localStorage.getItem(key),qaKey);
 assert.ok(earnedRaw);const earnedSaveSHA256=createHash('sha256').update(earnedRaw).digest('hex');
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();await target('^Continue',null);
 await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
 await page.waitForFunction(id=>{try{return window.__TGG_WORLD__.session.debugState.missionId===id;}catch{return false;}},NIGHT,{timeout:95000});
 const restarted=await read();assert.equal(restarted.save.profile.cash,wallet+600);
 assert.equal(restarted.save.world.story.decisions[NIGHT].choiceId,'market-independent');
 assert.equal(restarted.state.objective,'sl-setup-market');assert.equal(restarted.state.vehicle,'cargo-van');
 assert.equal(restarted.save.progress.missionsCompleted.includes(NIGHT),false);assert.equal(startMission(restarted.save,FREIGHT_MISSION_ID).ok,false);
 assert.equal(JSON.stringify(restarted.save.world.garage),beforeGarage);
 await page.screenshot({path:out+'/post-permit-continue-restarted.jpg',type:'jpeg',quality:65});
 console.log('MARKET POST-PERMIT CONTINUE '+JSON.stringify({cash:restarted.save.profile.cash,objective:restarted.state.objective,pose:restarted.pose.player,freightLocked:true,earnedSaveSHA256}));
 // Walk around the actual authored van from the fresh mission spawn.
 if(Math.hypot(restarted.pose.player.x-DISTRICT_VAN_SPAWN.x,restarted.pose.player.z-DISTRICT_VAN_SPAWN.z)>4.6){
   await walk('restart-curb-west',-44,-93.8);await walk('restart-driver-side',-38,-94.4);
 }
 await press(2,()=>window.__TGG_WORLD__.session.debugDriveState().mode==='vehicle',null,45000);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:95000});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='sl-vendor-terms');
 await driveMarket();
 await options();await target('Run it independent','.w-dialogue');
 await press(0,()=>document.activeElement?.textContent?.includes('Finish'));await press(0,close);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='sl-close-market');
 const replayed=await read();assert.equal(replayed.save.profile.cash,wallet+600);
 assert.equal(replayed.save.world.story.decisions[NIGHT].paid,false);
 assert.equal(replayed.save.world.story.flags['market-independent'],true);assert.equal(startMission(replayed.save,FREIGHT_MISSION_ID).ok,false);
 await page.screenshot({path:out+'/market-replayed-no-duplicate-choice-payment.jpg',type:'jpeg',quality:65});
 console.log('MARKET REPLAY NO DUPLICATE '+JSON.stringify({cash:replayed.save.profile.cash,objective:replayed.state.objective,paid:replayed.save.world.story.decisions[NIGHT].paid}));
 // The van already stopped at the legal forecourt on arrival; no tight turn inside the curb.
 assert.equal((await read()).state.objective,'sl-close-market');
 // The original booth lives under a pedestrian arcade. A from the nearby
 // parked borrowed van cannot close the market; actually exit and walk.
 await page.evaluate(()=>Object.assign(window.__menuProofPad.buttons[0],{pressed:true,value:1,touched:true}));
 await neutral();await page.evaluate(()=>Object.assign(window.__menuProofPad.buttons[0],{pressed:false,value:0,touched:false}));await neutral();
 assert.equal((await read()).state.objective,'sl-close-market');
 await press(1,()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot',null,45000);
 await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugDriveState().exiting);
 const parked=await read();assert.equal(parked.save.profile.cash,wallet+600);assert.equal(startMission(parked.save,FREIGHT_MISSION_ID).ok,false);
 await page.evaluate(()=>Object.assign(window.__menuProofPad.buttons[2],{pressed:true,value:1,touched:true}));
 await neutral();await page.evaluate(()=>Object.assign(window.__menuProofPad.buttons[2],{pressed:false,value:0,touched:false}));await neutral();
 assert.equal((await read()).state.objective,'sl-close-market');
 async function walk(id,x,z){
   const point=await page.evaluate(async({id,x:tx,z:tz})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__menuProofPad,start=performance.now();let distance=0,prev=session.debugPose().player;
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;
       if(range<.35)return {id,x:cur.x,z:cur.z,distance};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
       pad.axes[1]=Math.abs(error)<.12?-Math.min(.8,Math.max(.35,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z});rows.push({type:'walk',...point});console.log('WALK '+JSON.stringify(point));
 }
 await walk('forecourt-west',27,-32);await walk('arcade-entry',20.9,-35);
 await walk('arcade-lane',20.9,-43);await walk('close-gate',20.9,-52);
 await page.waitForFunction(()=>/close the Night Market gate/.test(document.querySelector('.w-prompt-label')?.textContent||''));
 assert.equal((await read()).save.profile.cash,wallet+600);assert.equal(startMission((await read()).save,FREIGHT_MISSION_ID).ok,false);
 await press(2,id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),NIGHT,95000);
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),NIGHT);
 const done=await read();assert.equal(done.save.profile.cash,wallet+1200);assert.equal(done.state.violations,0);assert.equal(JSON.stringify(done.save.world.garage),beforeGarage);
 assert.equal(startMission(done.save,FREIGHT_MISSION_ID).ok,true);
 await page.screenshot({path:out+'/night-market-gate-closed.jpg',type:'jpeg',quality:65});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();await target('^Continue',null);
 await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
 const resumed=await read();assert.equal(resumed.save.profile.cash,wallet+1200);assert.equal(resumed.save.world.story.flags['market-independent'],true);assert.equal(resumed.save.progress.missionsCompleted.includes(NIGHT),true);
 assert.equal(resumed.save.progress.missionsCompleted.includes(FREIGHT_MISSION_ID),false);assert.equal(startMission(resumed.save,FREIGHT_MISSION_ID).ok,true);
 let row;
 if(resumed.state.missionId===FREIGHT_MISSION_ID){
   assert.equal(resumed.pose.scene,'scene-airport');assert.equal(resumed.state.objective,'cf-collect-van');
   assert.equal(resumed.state.vehicle,'cargo-van');
   await page.getByRole('dialog',{name:'Conversation'}).getByText('Tariq Vaughn',{exact:true}).waitFor();
   row='In progress · actual Freight Run started at airport · Take the cargo van from curb three';
 }else{
   await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
   await target('^Phone$','.w-pause');await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
   await target('^Missions(?:, [0-9]+ waiting)?$','.w-phone');await press(0,()=>!!document.querySelector('[data-campaign-tracker]'));
   if(!await page.locator('[data-campaign-tracker]').evaluate(e=>e.open)){await target('^Campaign & cast tracker$','.w-phone');await press(0,()=>!!document.querySelector('[data-campaign-tracker][open] [data-campaign-mission]'));}
   row=await freightRow.innerText();assert.match(row,/Next story mission|In progress/i);
 }
 assert.equal(JSON.stringify((await read()).save.world.garage),beforeGarage);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await page.screenshot({path:out+'/freight-unlocked-on-continue.jpg',type:'jpeg',quality:65});
 const receipt={actualBrowser:true,earnedSaveSHA256,actualPostPermitReload:true,supportedFreshRestart:true,repeatPermitPaidZero:true,noPartialPositionClaim:true,normalSyntheticXbox:true,keyboardOrPointerInputInjected:false,seededBlockWalk:true,physicalVanAndFootRoute:rows,prematureVehicleAndFootCloseBlocked:true,actualThreeOptions:true,cancelledNoProgress:true,provisionalSponsorCancelled:true,selected:'market-independent',choiceCash:600,completionCash:600,walletBefore:wallet,walletAfter:resumed.save.profile.cash,personalGarageUnchanged:true,ordinarySaveUntouched:true,freightAvailableAfterContinue:true,freightTracker:row,freightNotCompleted:true};
 await writeFile(out+'/night-market-restart-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS Night Market restart '+JSON.stringify(receipt));
}finally{await browser.close();}
