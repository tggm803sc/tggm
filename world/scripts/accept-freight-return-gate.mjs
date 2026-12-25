/** Actual normal-input freight from a pre-freight disposable save. No mission
 * events, debug transforms or scene teleports after the initial Continue. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { activeVehicleId } from '../src/world/garage.js';
import { startMission } from '../src/world/progression.js';
import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { MAYA_INTRO_MISSION_ID } from '../src/world/maya-story.js';
import { venueById } from '../src/world/venues.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-touched-freight';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Freight QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
seed.progress.missionsCompleted=['m4-33-pier-twelve','m5-01-block-walk','m5-02-night-market'];
seed.world.entry={...seed.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'city'};
seed.world.story={...seed.world.story,flags:{...seed.world.story?.flags,'signature-own':true}};
seed.world.hour=10;seed.world.day=3;
seed.settings={...seed.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
assert.equal(startMission(seed,FREIGHT_MISSION_ID).ok,true);
assert.equal(startMission(seed,MAYA_INTRO_MISSION_ID).ok,false);
const personal=activeVehicleId(seed),garage=JSON.stringify(seed.world.garage);
assert.notEqual(personal,'cargo-van');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
async function fixture(sceneId,player,vehicle=null){
 const data=withWorldPosition(structuredClone(seed),{version:1,sceneId,mode:'foot',player,vehicle,seatId:null});
 const memory=new Map();assert.ok(writeSave(data,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
 const context=await browser.newContext({viewport:{width:960,height:640},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox cargo QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__freightPad=pad;
 });
 const errors=[],external=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 async function resume(){await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());}
 await resume();await page.waitForFunction(scene=>window.__TGG_WORLD__.session.debugPose().scene===scene,sceneId);
 return {context,page,errors,external,resume};
}
async function tracking(page){
 await page.keyboard.press('p');
 const phone=page.getByRole('dialog',{name:'Phone',exact:true});await phone.waitFor();
 const tracker=page.locator('[data-campaign-tracker]');
 if(!await tracker.isVisible())await phone.getByRole('button',{name:/^Missions(?:, [0-9]+ waiting)?$/}).last().click();
 await tracker.waitFor();
 if(await tracker.locator('[data-campaign-mission]').count()===0||!await tracker.locator('[data-campaign-mission]').first().isVisible())await tracker.locator('summary').click();
 await tracker.locator('[data-campaign-mission]').first().waitFor();
 return {tracker,phone,locked:()=>tracker.locator('[data-campaign-mission="'+MAYA_INTRO_MISSION_ID+'"]')};
}
async function padUntil(page,index,predicate,arg,timeout=25000){
 await page.evaluate(index=>Object.assign(window.__freightPad.buttons[index],{value:1,pressed:true,touched:true}),index);
 try{await page.waitForFunction(predicate,arg,{timeout});}
 catch(error){console.log('NORMAL PAD TIMEOUT '+index+' '+JSON.stringify(await page.evaluate(()=>({state:window.__TGG_WORLD__?.session?.debugState,drive:window.__TGG_WORLD__?.session?.debugDriveState(),prompt:document.querySelector('.w-prompt-label')?.textContent,pose:window.__TGG_WORLD__?.session?.debugPose()}))));throw error;}
 finally{await page.evaluate(index=>Object.assign(window.__freightPad.buttons[index],{value:0,pressed:false,touched:false}),index);}
 // The simulation and menu poll on rendered frames. A wall-clock pause can
 // expire during a slow frame/scene load without either observing release.
 await page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=4)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));

}
const read=page=>page.evaluate(()=>({save:structuredClone(window.__TGG_WORLD__.save),state:window.__TGG_WORLD__.session.debugState,drive:window.__TGG_WORLD__.session.debugDriveState(),prompt:document.querySelector('.w-prompt-label')?.textContent,pose:window.__TGG_WORLD__.session.debugPose()}));
try{
 // Independent actual public Studio frontage before freight. The ordinary
 // venue, if available, isn't permission to start the Maya story.
 const studio=venueById('studio-808').entrance;
 const closed=await fixture('scene-district',{x:studio.x,z:studio.z+1.4,y:0,heading:Math.PI});
 const prev=await read(closed.page);
 const view=await tracking(closed.page);
 assert.match(await view.locked().innerText(),/Locked/i);
 assert.equal(await view.tracker.getByRole('button',{name:/Track next story · The Room Answers/}).count(),0);
 await view.phone.getByRole('button',{name:'Close phone'}).click();
 const entrance=await read(closed.page);
 assert.equal(entrance.state.missionId,null);assert.equal(startMission(entrance.save,MAYA_INTRO_MISSION_ID).ok,false);
 assert.doesNotMatch(entrance.prompt||'',/The Room Answers|talk to Maya/i);
 // Physical X at the public entrance must not activate the locked story.
 await closed.page.evaluate(()=>Object.assign(window.__freightPad.buttons[2],{pressed:true,value:1,touched:true}));
 await closed.page.waitForTimeout(900);
 await closed.page.evaluate(()=>Object.assign(window.__freightPad.buttons[2],{pressed:false,value:0,touched:false}));
 const entranceResult=await read(closed.page);
 assert.equal(entranceResult.state.missionId,null);assert.equal(startMission(entranceResult.save,MAYA_INTRO_MISSION_ID).ok,false);
 await closed.page.screenshot({path:out+'/studio-locked-before-freight.jpg',type:'jpeg',quality:65});
 assert.equal(entrance.save.profile.cash,prev.save.profile.cash);
 assert.equal(await closed.page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(closed.errors,[]);assert.deepEqual(closed.external,[]);await closed.context.close();
 const f=await fixture('scene-airport',{x:1.5,z:-24,y:0,heading:Math.PI},{id:personal,x:12,z:-24,heading:Math.PI});
 const {page}=f,rows=[];
 const initial=await read(page),wallet=initial.save.profile.cash,garageAtStart=JSON.stringify(initial.save.world.garage);
 assert.equal(initial.state.vehicle,personal);assert.equal(initial.state.missionId,null);
 const tracker=await tracking(page);
 assert.match(await tracker.locked().innerText(),/Locked/i);
 await tracker.tracker.getByRole('button',{name:'Track next story · The Freight Run',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('The Freight Run'));
 await padUntil(page,2,id=>window.__TGG_WORLD__.session.debugState.missionId===id,FREIGHT_MISSION_ID);
 let at=await read(page);assert.equal(at.state.vehicle,'cargo-van');assert.equal(at.state.objective,'cf-collect-van');
 assert.equal(JSON.stringify(at.save.world.garage),garageAtStart);
 await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('take the cargo van'));
 await padUntil(page,2,()=>window.__TGG_WORLD__.session.debugDriveState().mode==='vehicle',null,45000);
 // Release X after entering; wait for the existing physical seat animation
 // instead of holding the action until the driver becomes fully seated.
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:95000});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='cf-load-cargo');
 async function assertLocked(label){
  const s=await read(page);assert.equal(s.state.vehicle,'cargo-van');assert.equal(s.save.profile.cash,wallet);
  assert.equal(s.save.progress.missionsCompleted.includes(FREIGHT_MISSION_ID),false);
  assert.equal(startMission(s.save,MAYA_INTRO_MISSION_ID).ok,false);
  assert.equal(JSON.stringify(s.save.world.garage),garageAtStart);rows.push({type:'gate',label,objective:s.state.objective,drive:s.drive});
 }
 async function driveTo(id,x,z,radius=2.6){
  const evidence=await page.evaluate(async({id,x:tx,z:tz,radius})=>{
   const pad=window.__freightPad,s=window.__TGG_WORLD__.session;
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
 await go([['curb-clear',4,-7],['apron-south',4,33],['cargo-road',-18,48],['crate',-51,48,2.2]]);
 await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('load crate 808'));
 await padUntil(page,0,()=>window.__TGG_WORLD__.session.debugState.objective==='cf-deliver-airport',null,90000);
 await assertLocked('loaded at shed');
 await go([['cargo-road-out',-18,48],['apron-middle',1,35],['hall-approach',19,15],['hall-dock',29,8,2.2]]);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='cf-return-van');
 await assertLocked('delivered hall before van return');
 await page.screenshot({path:out+'/hall-delivered-maya-locked.jpg',type:'jpeg',quality:65});
 // Actual campaign tracker must withhold Maya while this objective is active.
 const mid=await tracking(page);assert.match(await mid.locked().innerText(),/Locked/i);assert.equal(await mid.tracker.getByRole('button',{name:/Track next story · The Room Answers/}).count(),0);
 await page.screenshot({path:out+'/tracker-locked-before-van-return.jpg',type:'jpeg',quality:65});
 await mid.phone.getByRole('button',{name:'Close phone'}).click();
 // Visit the real loading bay early while the van-return objective is active;
 // it must never advance the story before the authored curb return.
 await go([['early-hall-out',19,31],['early-apron',20,66],['early-bridge-approach',54,80],['early-bridge',78,80],['early-bridge-exit',98,80],['early-bay',102,87,2.2]]);
 await assertLocked('early Studio loading bay cannot skip van return');
 await page.evaluate(()=>Object.assign(window.__freightPad.buttons[0],{pressed:true,value:1,touched:true}));
 await page.waitForTimeout(1800);
 await page.evaluate(()=>Object.assign(window.__freightPad.buttons[0],{pressed:false,value:0,touched:false}));
 assert.equal((await read(page)).state.objective,'cf-return-van');
 await go([['back-bridge-east',98,80],['back-bridge-west',76,80],['back-apron',52,80],['back-road',19,62],['curb-route',4,32],['curb-approach',4,-10],['curb-return',4,-25,2.3]]);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.objective==='cf-master-to-studio');
 await assertLocked('same van returned at curb, final handoff still required');
 await page.screenshot({path:out+'/same-van-returned.jpg',type:'jpeg',quality:65});
 await go([['master-apron',4,0],['master-road',4,34],['master-bridge-approach',20,65],['master-west',54,80],['master-bridge',78,80],['master-east',98,80],['master-bay',102,88,2.2]]);
 await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('hand the master'));
 await padUntil(page,0,id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),FREIGHT_MISSION_ID,90000);
 const done=await read(page);assert.equal(done.save.profile.cash,wallet+900);
 assert.equal(startMission(done.save,MAYA_INTRO_MISSION_ID).ok,true);
 assert.equal(JSON.stringify(done.save.world.garage),garageAtStart);
 await page.screenshot({path:out+'/freight-final-handoff.jpg',type:'jpeg',quality:65});
 await page.reload({waitUntil:'domcontentloaded'});await f.resume();
 const resumed=await read(page);
 assert.equal(resumed.save.profile.cash,wallet+900);assert.ok(resumed.save.progress.missionsCompleted.includes(FREIGHT_MISSION_ID));
 assert.equal(startMission(resumed.save,MAYA_INTRO_MISSION_ID).ok,true);
 assert.equal(JSON.stringify(resumed.save.world.garage),garageAtStart);
 const open=await tracking(page);const mayaRow=await open.locked().innerText();
 assert.match(mayaRow,/Next story mission|In progress/i);
 if(/In progress/i.test(mayaRow)){
  assert.equal(resumed.state.missionId,MAYA_INTRO_MISSION_ID);assert.equal(resumed.pose.scene,'scene-studio');
 }
 assert.equal(resumed.save.progress.missionsCompleted.includes(MAYA_INTRO_MISSION_ID),false);
 assert.equal(Boolean(resumed.save.world.story.flags['maya-terms-artist']||resumed.save.world.story.flags['maya-terms-producer']),false);
 console.log('MAYA AFTER CONTINUE '+JSON.stringify({row:mayaRow,missionId:resumed.state.missionId,scene:resumed.pose.scene,cash:resumed.save.profile.cash}));
 await page.screenshot({path:out+'/maya-unlocked-after-reload.jpg',type:'jpeg',quality:65});
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(f.errors,[]);assert.deepEqual(f.external,[]);
 const receipt={actualBrowser:true,normalSyntheticXbox:true,initialPreFreightFixtureOnly:true,actualFiveLegs:true,earlyStudioBayBlocked:true,mayaBeforeFreightLocked:true,cargoVanSame:true,personalGarageUnchanged:true,ordinarySaveUntouched:true,walletBefore:wallet,walletAfter:resumed.save.profile.cash,freightComplete:true,mayaUnlockedAfterReload:true,mayaTrackerAfterReload:mayaRow,mayaMissionAfterReload:resumed.state.missionId,mayaSceneAfterReload:resumed.pose.scene,mayaNotCompletedYet:true,rows};
 await writeFile(out+'/freight-five-leg-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS freight five legs '+JSON.stringify(receipt));
}finally{await browser.close();}
