import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import * as railModule from '../src/world/game/chester-walnut-railroad.js';
const rail=railModule.WALNUT_CROSSING,[address,out,mode='fixed']=process.argv.slice(2),url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const sentinel='ordinary-save-do-not-touch-walnut-continuity';
const profileResult=createPlayerProfile({avatar:defaultAvatarConfig({name:'Rail QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profileResult.profile);
const created=createCareerSave({profile:{...profileResult.profile,cash:500},now:20});assert.ok(created.save);
const skipped=skipMovingDay(created.save,21);assert.ok(skipped.save);
const car={x:-168.2,z:23.3,y:.074,heading:0,id:'family-sedan'};
let save={...skipped.save,settings:{...skipped.save.settings,sound:false,reducedMotion:true},world:{...skipped.save.world,hour:12,day:3}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'vehicle',player:car,vehicle:car,seatId:'driver'});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 const external=[],errors=[];await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return route.continue();external.push(u.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.__TGG_GEO__=false;});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood'&&window.__TGG_WORLD__.session.debugDriveState().canDrive);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();s.setTimeOfDay('day');});
 const initial=await page.evaluate(()=>({car:window.__TGG_WORLD__.session.debugDriveState(),rail:window.__TGG_WORLD__.session.debugWalnutRailroad(),cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry}));
 assert.ok(Math.hypot(initial.car.x-car.x,initial.car.z-car.z)<.6,'one ordinary Continue starts at actual existing road');
 const observe=pose=>page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),pose);
 const crossCamera={x:-164.4,y:8.6,z:42.5,tx:rail.x,ty:.3,tz:rail.z};
 const terminalCamera={x:-117.8,y:5.6,z:44.4,tx:-110.4,ty:1.25,tz:33};
 const capture=async name=>{
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const jpeg=await page.screenshot({type:'jpeg',quality:63}),sha=createHash('sha256').update(jpeg).digest('hex');
   await writeFile(out+'/'+name+'.jpg',jpeg);return {jpeg,sha};
 };
 const advance=async(target,direction=null)=>page.evaluate(({target,direction})=>{
   const s=window.__TGG_WORLD__.session;
   for(let step=0;step<2000;step++){
     const a=s.debugWalnutRailroad();
     if((direction==null||a.direction===direction)&&a.secondsIntoCycle>=target&&a.secondsIntoCycle<target+.22)return a;
     s.debugTick(.06);
   }
   throw Error('rail clock target unavailable');
 },{target,direction});
 await observe(crossCamera);const openImage=await capture(mode+'-open-crossing');
 if(mode==='baseline'){
   // The original builder itself verifies the abrupt visibility toggle.
   const instance=railModule.buildWalnutRailroad({mobile:true});
   instance.update(44.3);
   const loco=instance.root.getObjectByName('walnut-freight-locomotive');
   assert.equal(loco.visible,true);
   instance.update(.6);assert.equal(loco.visible,false,'original train disappears while the freight phase continues');
   await observe(terminalCamera);
   const before=await advance(44.3),beforeImage=await capture('baseline-locomotive-before-pop');
   const after=await advance(44.9),afterImage=await capture('baseline-locomotive-after-pop');
   assert.equal(before.stage,'freight');assert.equal(after.stage,'freight');assert.ok(after.leadX>before.leadX);
   const receipt={baseline:true,actualBrowser:true,actualBuilderVisibilityToggle:[true,false],before,after,openCrossingSha:openImage.sha,beforeSha:beforeImage.sha,afterSha:afterImage.sha};
   await writeFile(out+'/baseline-receipt.json',JSON.stringify(receipt,null,2));console.log('BASELINE Walnut railroad '+JSON.stringify(receipt));
 }else{
 assert.ok(initial.rail.units.every(u=>u.visible),'train remains visible even at open start');
 await observe(undefined);
 // Natural keyboard driving over the same existing road crossing, no teleport.
 await page.keyboard.down('w');
 try{await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().z>42.5,null,{timeout:60000,polling:100});}
 finally{await page.keyboard.up('w');}
 await page.keyboard.down('Space');
 try{await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.35,null,{timeout:30000,polling:100});}
 finally{await page.keyboard.up('Space');}
 const crossed=await page.evaluate(()=>({car:window.__TGG_WORLD__.session.debugDriveState(),rail:window.__TGG_WORLD__.session.debugWalnutRailroad()}));
 assert.ok(crossed.car.z>rail.z+7&&Math.abs(crossed.car.x-car.x)<1.05,'actual car drove across open crossing without lateral jump');
 assert.equal(crossed.rail.stage,'open');
 await observe(crossCamera);
 const trainMid=await advance(37,1);assert.ok(trainMid.blocked&&trainMid.units.every(u=>u.visible));assert.ok(trainMid.units.some(u=>u.minX<rail.x&&u.maxX>rail.x));
 const movingImage=await capture('fixed-moving-freight-crossing');
 const gateProbe=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugWalkProbe({x,z:z+9,heading:Math.PI,seconds:8}),rail);
 assert.ok(gateProbe.blocked&&gateProbe.z>rail.z+4);
 await observe(terminalCamera);
 const beforeEnd=await advance(44.3,1);const beforeImage=await capture('fixed-freight-approaching-terminal');
 const parked=await advance(54,1);const parkedImage=await capture('fixed-parked-at-terminal');
 assert.ok(parked.units.every(u=>u.visible&&u.minX>rail.west&&u.maxX<rail.east));assert.ok(parked.trainX>beforeEnd.trainX);
 assert.equal(parked.stage,'open');
 const reopened=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugWalkProbe({x,z:z+9,heading:Math.PI,seconds:8}),rail);
 assert.ok(reopened.z<rail.z-6);
 await observe(crossCamera);
 const reverse=await advance(40,-1);assert.ok(reverse.units.every(u=>u.visible));assert.ok(reverse.blocked&&reverse.units.some(u=>u.minX<rail.x&&u.maxX>rail.x));
 const reverseImage=await capture('fixed-reverse-freight-crossing');
 assert.notEqual(reverseImage.sha,movingImage.sha);
 const finish=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,scene:window.__TGG_WORLD__.session.sceneName}));
 assert.equal(finish.scene,'neighborhood');assert.equal(finish.cash,initial.cash);assert.deepEqual(finish.entry,initial.entry);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,normalKeyboardVehicleCrossing:true,initial,crossed,trainMid,beforeEnd,parked,reverse,gateProbe,reopened,cashEntryOrdinarySaveUntouched:true,errors:errors.length,externalRequests:external.length,images:{open:openImage.sha,moving:movingImage.sha,beforeEnd:beforeImage.sha,parked:parkedImage.sha,reverse:reverseImage.sha}};
 await writeFile(out+'/walnut-continuity-receipt.json',JSON.stringify(receipt,null,2));
 console.log('TGG_WALNUT_SCREENSHOT_SHA='+movingImage.sha);const enc=movingImage.jpeg.toString('base64');for(let i=0;i<enc.length;i+=10000)console.log('TGG_WALNUT_SCREENSHOT_CHUNK='+enc.slice(i,i+10000));
 console.log('PASS Walnut railroad continuity '+JSON.stringify(receipt));
 }
}finally{await browser.close();}
