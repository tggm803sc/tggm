/** Normal-input Chester shop walk with real geographic context enabled; rail mesh attachment is proven by the existing runtime geo report. Camera capture is staged after gameplay. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {chesterShopSite,insideChesterShop} from '../src/world/life/chester-walk-in-shops.js';
import {CHESTER_SHOP_FRONTAGE} from '../src/world/game/chester-shop-frontage.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const start={x:-46,z:CHESTER_SHOP_FRONTAGE.walkZ,y:.12};
const profileResult=createPlayerProfile({avatar:defaultAvatarConfig({name:'Shop QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profileResult.profile,JSON.stringify(profileResult));const {profile}=profileResult;
const created=createCareerSave({profile:{...profile,cash:500},now:20});assert.ok(created.save,JSON.stringify(created));
const later=skipMovingDay(created.save,21);assert.ok(later.save,JSON.stringify(later));let save=later.save;
save={...save,settings:{...save.settings,sound:false,reducedMotion:true},world:{...save.world,hour:9,day:3}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:start.x,z:start.z,y:start.y,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-chester-frontage';
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester transit QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  window.__chesterRailPad=pad;window.__TGG_GEO__=true;
 });
 const external=[],errors=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',profile.id);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.()});
 await page.waitForFunction(()=>window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&p.visualOnly&&!p.unavailable&&p.draws===2&&p.segments>0)),null,{timeout:95000});
 const geo=await page.evaluate(()=>window.__TGG_GEO_REPORT__.find(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&!p.unavailable)));
 const railContext=geo.parts.find(p=>p.name==='census-rail-context');
 assert.equal(railContext.sourceFeatureCount,5);assert.equal(railContext.draws,2);assert.ok(railContext.reviewAnchor&&railContext.segments>0);
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,position:window.__TGG_WORLD__.session.debugPose().player}));
 assert.ok(Math.hypot(before.position.x-start.x,before.position.z-start.z)<.30,'ordinary QA Continue starts at existing sidewalk');
 async function walk(marks){
  return page.evaluate(async targets=>{
   const result=[],s=window.__TGG_WORLD__.session,axes=window.__chesterRailPad.axes;
   try{
    for(const mark of targets){
     const began=performance.now();let maxY=0;
     for(;;){
      const pos=s.debugPose().player,{x,z,y,yaw,orbitYaw}=pos,dx=mark.x-x,dz=mark.z-z,range=Math.hypot(dx,dz);
      maxY=Math.max(maxY,y);
      if(range<.18){axes[0]=axes[1]=0;result.push({id:mark.id,x,z,y,maxY});break;}
      if(performance.now()-began>75000)throw Error('Normal walk stuck near '+mark.id+' · '+x+'/'+z);
      const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
      axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
      axes[1]=Math.abs(error)<.12?-Math.min(.8,Math.max(.35,range*.55)):0;
      await new Promise(requestAnimationFrame);
     }
    }
    return result;
   }finally{axes[0]=axes[1]=0;}
  },marks);
 }

 const audit=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterWalkInShops());
 assert.deepEqual(audit.map(s=>s.id).sort(),['chester-counter','eastside-hardware']);
 const results=[];
 let frontageX=start.x;
 for(const id of CHESTER_SHOP_FRONTAGE.shops.slice(0,1)){
   const site=chesterShopSite(id),door=site.door;
   const approach={id:id+'-approach',x:door.x,z:CHESTER_SHOP_FRONTAGE.walkZ};
   const direction=Math.sign(approach.x-frontageX),marks=[];
   for(let x=frontageX+direction*3;direction!==0&&direction*(approach.x-x)>0;x+=direction*3)marks.push({id:'frontage-'+x,x,z:approach.z});
   await walk([...marks,approach]);frontageX=approach.x;
   try { await page.waitForFunction(title=>document.querySelector('.w-prompt-label')?.textContent?.includes('Open '+title+' door'),site.title,{timeout:12000}); }
   catch(error){console.log('Door prompt diagnostic',JSON.stringify(await page.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose(),shops:window.__TGG_WORLD__.session.debugChesterWalkInShops(),prompt:document.querySelector('.w-prompt-label')?.textContent,clock:window.__TGG_WORLD__.save.world.hour,body:window.__TGG_WORLD__.session.debugBody()}))));throw error;}
   await page.evaluate(()=>Object.assign(window.__chesterRailPad.buttons[2],{pressed:true,value:1,touched:true}));
   try{await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugChesterWalkInShops().find(s=>s.id===id)?.open>.78,id,{timeout:15000});}
   finally{await page.evaluate(()=>Object.assign(window.__chesterRailPad.buttons[2],{pressed:false,value:0,touched:false}));}
   const inside={id:id+'-inside',x:door.x,z:door.z+1.55};
   const entered=await walk([inside]);
   const service={id:id+'-service',x:site.service.x,z:site.service.z};
   const atService=await walk([service]);
   const pose=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
   assert.ok(insideChesterShop(site,pose));
   await page.waitForFunction(action=>document.querySelector('.w-prompt-label')?.textContent?.includes(action),site.action,{timeout:12000});
   const prompt=await page.locator('.w-prompt-label').textContent();
   assert.ok(prompt.includes(site.title)||prompt.includes(site.action),prompt);
   await writeFile(out+'/'+id+'-interior.jpg',await page.screenshot({type:'jpeg',quality:65}));
   await walk([inside,approach]);
   const after=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
   assert.equal(insideChesterShop(site,after),false);
   assert.ok(Math.abs(after.z-approach.z)<.49);
   results.push({id,entered,atService,prompt,exited:after});
 }
 const final=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,scene:window.__TGG_WORLD__.session.sceneName}));
 assert.equal(final.scene,'neighborhood');assert.equal(final.cash,before.cash);assert.deepEqual(final.entry,before.entry);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const jpeg=await page.screenshot({type:'jpeg',quality:62}),sha=createHash('sha256').update(jpeg).digest('hex');
 await writeFile(out+'/chester-business-frontage.jpg',jpeg);
 console.log('TGG_CHESTER_GEO_ROUTE_SCREENSHOT_SHA='+sha);
 const staged=await page.evaluate(anchor=>{const s=window.__TGG_WORLD__.session;s.debugObserve({x:anchor.x+9,y:anchor.y+9,z:anchor.z+10,tx:anchor.x,ty:anchor.y,tz:anchor.z});return true;},railContext.reviewAnchor);
 assert.equal(staged,true);await page.waitForTimeout(500);
 const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());assert.ok(frame?.startsWith('data:image/png;base64,'));
 await writeFile(out+'/mapped-rail-context-staged-camera.png',Buffer.from(frame.split(',')[1],'base64'));
 const receipt={geo,railContext,stagedBackdropCamera:true,actualBrowser:true,normalSyntheticXbox:true,initialContinueOnly:true,shops:results,cashUnchanged:true,entryUnchanged:true,regularSaveUntouched:true,externalRequests:external.length,pageErrors:errors.length,screenshotSha256:sha};
 await writeFile(out+'/chester-business-frontage.json',JSON.stringify(receipt,null,2));
 console.log('PASS Chester mapped rail context + protected normal shop route '+JSON.stringify(receipt));
}finally{await browser.close();}
