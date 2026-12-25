/** Actual Chester-only normal-input walk from Springsteen sidewalk to passenger rail, then cancel/return. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {passengerWalkPoints} from '../src/world/game/chester-passenger-plaza.js';
import {chesterBusBody} from '../src/world/game/chester-bus-service.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const points=passengerWalkPoints(),[start,approach,pad]=points;
const busStart={x:-70,z:18,y:.101};const transfer={id:'springsteen-transfer-curb',x:-175.65,z:74.4};
const profileResult=createPlayerProfile({avatar:defaultAvatarConfig({name:'Plaza QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profileResult.profile,JSON.stringify(profileResult));const {profile}=profileResult;
const created=createCareerSave({profile:{...profile,cash:500},now:20});assert.ok(created.save,JSON.stringify(created));
const later=skipMovingDay(created.save,21);assert.ok(later.save,JSON.stringify(later));let save=later.save;
save={...save,settings:{...save.settings,sound:false,reducedMotion:true},world:{...save.world,hour:13,day:3}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:busStart.x,z:busStart.z,y:busStart.y,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-chester-plaza';
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester transit QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  window.__chesterRailPad=pad;window.__TGG_GEO__=false;
 });
 const external=[],errors=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',profile.id);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.()});
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,position:window.__TGG_WORLD__.session.debugPose().player}));
 assert.ok(Math.hypot(before.position.x-busStart.x,before.position.z-busStart.z)<.30,'ordinary QA Continue starts at West Main curb');
 async function walk(marks){
  return page.evaluate(async targets=>{
   const result=[],s=window.__TGG_WORLD__.session,axes=window.__chesterRailPad.axes;
   try{
    for(const mark of targets){
     const began=performance.now();let maxY=0;
     for(;;){
      const pos=s.debugPose().player,{x,z,y,yaw,orbitYaw}=pos,dx=mark.x-x,dz=mark.z-z,range=Math.hypot(dx,dz);
      maxY=Math.max(maxY,y);
      if(range<.48){axes[0]=axes[1]=0;result.push({id:mark.id,x,z,y,maxY});break;}
      if(performance.now()-began>75000)throw Error('Normal walk stuck near '+mark.id+' · '+x+'/'+z);
      const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
      axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
      axes[1]=Math.abs(error)<.42?-Math.min(1,Math.max(.50,range*.55)):0;
      await new Promise(requestAnimationFrame);
     }
    }
    return result;
   }finally{axes[0]=axes[1]=0;}
  },marks);
 }
 const busRead=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugLocalBus());
 const parkedRead=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugColliders.filter(b=>b.tag?.startsWith('chester-parked-')).sort((a,b)=>a.tag.localeCompare(b.tag)));
 const parkedBefore=await parkedRead();assert.ok(parkedBefore.length>=2,'parked scenery remains present');
 await page.waitForFunction(()=>{const b=window.__TGG_WORLD__.session.debugLocalBus();return b?.atStop&&b.stop.id==='west-main'&&b.dwell>1.5&&document.querySelector('.w-prompt-label')?.textContent?.includes('Board Chester Local');},null,{timeout:180000});
 const press=async(i,condition,timeout=30000)=>{
   await page.evaluate(j=>Object.assign(window.__chesterRailPad.buttons[j],{pressed:true,value:1,touched:true}),i);
   try{await page.waitForFunction(condition,null,{timeout,polling:100});}
   finally{await page.evaluate(j=>Object.assign(window.__chesterRailPad.buttons[j],{pressed:false,value:0,touched:false}),i);}
 };
 await press(2,()=>window.__TGG_WORLD__.session.debugLocalBus()?.role==='passenger');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugLocalBus()?.speed>1);
 await press(1,()=>window.__TGG_WORLD__.session.debugLocalBus()?.request);
 const busTrace=[],trafficTrace=[],movingIds=new Set();
 const tripStart=Date.now(),deadline=tripStart+240000;
 let stationarySince=null,maxStationaryMs=0,maxBodyOverlap=0,previous=null,pinePassed=false;
 const overlap=(a,b)=>Math.max(0,Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX))*Math.max(0,Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ));
 for(;;){
   const snap=await page.evaluate(()=>{
     const s=window.__TGG_WORLD__.session,debug=s.debugState;
     return {bus:s.debugLocalBus(),cars:debug.vehicles,boxes:debug.chesterLaneBodies,perf:debug.perf,budget:debug.budget,
       crossing:debug.chesterCrossing};
   });
   const state=snap.bus,t=Date.now()-tripStart;
   busTrace.push({elapsedMs:t,x:state.x,z:state.z,speed:state.speed,stop:state.stop.id,role:state.role});
   const body=chesterBusBody(state),maxOverlap=Math.max(0,...snap.boxes.map(box=>overlap(body,box)));
   maxBodyOverlap=Math.max(maxBodyOverlap,maxOverlap);
   const nearCars=snap.cars.filter(c=>Math.hypot(c.x-state.x,c.z-state.z)<30);
   trafficTrace.push({t,stop:state.stop.id,x:state.x,z:state.z,speed:state.speed,atStop:state.atStop,hold:state.trafficHold,
     cars:snap.cars.map(({id,x,z,speed,phase,reason})=>({id,x,z,speed,phase,reason})),maxBodyOverlap:maxOverlap,
     crossing:snap.crossing,drawCalls:snap.perf.drawCalls,budgetProfile:snap.budget.profile,budgetStatus:snap.budget.status});
   if(previous){
     for(const car of snap.cars){
       const old=previous.cars.find(v=>v.id===car.id);
       const moved=old?Math.hypot(old.x-car.x,old.z-car.z):0;
       // Do not count off-scene loop respawns as actual driving.
       if(car.speed>.5&&moved>.12&&moved<35)movingIds.add(car.id);
     }
     if(previous.bus.x>-98.65951377&&state.x<=-98.65951377&&state.speed>.5)pinePassed=true;
     const stationary=!state.atStop&&state.speed<.05&&Math.hypot(state.x-previous.bus.x,state.z-previous.bus.z)<.04;
     if(stationary){stationarySince??=t;maxStationaryMs=Math.max(maxStationaryMs,t-stationarySince);}
     else stationarySince=null;
   }
   previous=snap;
   if(!state.role)break;
   if(Date.now()>deadline||maxStationaryMs>60000){
     await writeFile(out+'/chester-bus-traffic-stall.json',JSON.stringify({state,nearCars,maxStationaryMs,trafficTrace},null,2));
     throw Error('bus transfer stuck: '+JSON.stringify({state,nearCars,maxStationaryMs}));
   }
   await page.waitForTimeout(400);
 }
 assert.ok(pinePassed,'actual West Main passenger ride passes prior 240-second Pine deadlock coordinate');
 assert.ok(movingIds.size>=3,'independent ambient cars actually change position, not static or respawning: '+[...movingIds]);
 assert.ok(maxBodyOverlap<.04,'no penetrating bus and ambient chassis '+maxBodyOverlap);
 assert.ok(maxStationaryMs<60000,'no sustained traffic deadlock');
 assert.ok(trafficTrace.some(s=>s.drawCalls>0&&s.budgetProfile==='mobile-low'),'actual mobile-low budget window measured');
 assert.deepEqual(await parkedRead(),parkedBefore,'the properly parked bodies remain fixed');
 const trafficReceipt={actualNormalXbox:true,priorObservedDeadlock:{x:-98.65951377,z:14.7,waitSeconds:240},pinePassed,movingAmbientIds:[...movingIds],maxStationaryMs,maxBodyOverlap,
   drawCallRange:[Math.min(...trafficTrace.map(s=>s.drawCalls)),Math.max(...trafficTrace.map(s=>s.drawCalls))],parkedStaticCount:parkedBefore.length,parkedUnchanged:true,samples:trafficTrace.length,mobileBudgetProfile:'mobile-low',physicalDeviceVerified:false};
 await writeFile(out+'/chester-bus-traffic-flow.json',JSON.stringify({receipt:trafficReceipt,samples:trafficTrace},null,2));
 console.log('PASS actual Chester Local traffic recovery '+JSON.stringify(trafficReceipt));
 const arrival=await busRead();assert.equal(arrival.stop.id,'springsteen-transfer');
 assert.ok(busTrace.some(s=>s.x<-168&&s.z>38&&s.z<70),'actual bus traversed Saluda beyond crossing');
 assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),before.cash-2);
 const exitPose=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
 assert.ok(Math.hypot(exitPose.x-transfer.x,exitPose.z-transfer.z)<.65,'exited onto actual transfer curb');
 await writeFile(out+'/chester-bus-transfer-curb.jpg',await page.screenshot({type:'jpeg',quality:65}));
 const outbound=await walk([start,approach,pad]);
 assert.equal(outbound.at(-1).id,'chester-boarding-pad');assert.ok(outbound.every(p=>p.maxY<.35));
 await page.getByRole('button',{name:/Board train/i}).waitFor({state:'visible'});
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:-237.4,y:6.1,z:66.4,tx:-226.5,ty:1.0,tz:55}));
 const frame=await page.evaluate(async()=>{
  const s=window.__TGG_WORLD__.session;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  return {png:s.captureFrame(),calls:s.debugRenderAudit().calls};
 });
 assert.ok(frame.png?.startsWith('data:image/png;base64,')&&frame.calls>0);
 await writeFile(out+'/chester-passenger-plaza.png',Buffer.from(frame.png.split(',')[1],'base64'));
 const jpeg=await page.screenshot({type:'jpeg',quality:59});const sha=createHash('sha256').update(jpeg).digest('hex');
 await writeFile(out+'/chester-passenger-plaza-view.jpg',jpeg);
 console.log('TGG_CHESTER_PLAZA_SCREENSHOT_SHA='+sha);const encoded=jpeg.toString('base64');
 for(let i=0;i<encoded.length;i+=10000)console.log('TGG_CHESTER_PLAZA_SCREENSHOT_CHUNK='+encoded.slice(i,i+10000));
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 await page.evaluate(async()=>{
  const pad=window.__chesterRailPad,s=window.__TGG_WORLD__.session;
  const press=(i,value)=>Object.assign(pad.buttons[i],{pressed:!!value,value,touched:!!value});
  const wait=async(check,limit=15000)=>{const start=performance.now();while(!check()){if(performance.now()-start>limit)throw Error('Chester rail action timeout');await new Promise(requestAnimationFrame);}};
  try{
   press(0,1);await wait(()=>s.passengerRailState()?.ride?.phase==='boarding');
   press(0,0);press(1,1);
   await wait(()=>s.passengerRailState()?.ride?.phase==='exiting'||!s.passengerRailState()?.ride);
   press(1,0);await wait(()=>!s.passengerRailState()?.ride);
   if(s.sceneName!=='neighborhood')throw Error('Rail cancellation left Chester');
  }finally{press(0,0);press(1,0);}
 });
 const returned=await walk([approach,start]);
 assert.equal(returned.at(-1).id,'springsteen-sidewalk');assert.ok(returned.every(p=>p.maxY<.35));
 assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.sceneName),'neighborhood');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),{cash:before.cash-2,entry:before.entry});
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,normalSyntheticXbox:true,initialContinueOnly:true,trafficReceipt,busTrace,arrival,exitPose,fareChargedOnce:2,outbound,returned,originalBoardingPad:pad,boardedAndCancelledInChester:true,regularSaveUntouched:true,entryUntouched:true,actualRenderDrawCalls:frame.calls,externalRequests:external.length,pageErrors:errors.length,screenshotSha256:sha};
 await writeFile(out+'/chester-passenger-plaza.json',JSON.stringify(receipt,null,2));
 console.log('PASS Chester bus to passenger rail '+JSON.stringify(receipt));
}finally{await browser.close();}
