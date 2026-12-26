/** Actual Chester-only normal-input walk from Springsteen sidewalk to passenger rail, then cancel/return. */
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
import {SETTLE_FRAMES,MEASURE_FRAMES,validateCapture} from './storefront-frame-oracle.mjs';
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
 const results=[],renders=[];
 async function picture(id,stage){
  // A wall-clock sleep can expire without a new render under SwiftShader.
  // First stop using the normal controller, then use the unchanged QA camera.
  await page.waitForFunction(()=>{
   const f=window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true});
   return f.player?.speed===0&&f.player.bodyRole==='idle'&&f.player.animation?.weight>=.95;
  },null,{timeout:60000});
  const capture=await page.evaluate(async({stage,settle,measure})=>{
   const s=window.__TGG_WORLD__.session,p=s.debugPose().player,read=()=>s.debugRenderAudit({frameEvidence:true});
   const old={yaw:p.orbitYaw},beforeSet=read();
   s.debugSetCamera({yaw:-p.yaw,pitch:.10,distance:stage==='exterior'?5.4:3.2});
   const afterSet=read(),samples=[];let serial=afterSet.serial;
   const started=performance.now();
   while(samples.length<settle+measure){
    await new Promise(requestAnimationFrame);
    const row=read();
    if(row.serial>serial){samples.push(row);serial=row.serial;}
    if(performance.now()-started>65000)return {old,beforeSet,afterSet,samples,error:'completed render sample deadline'};
   }
   return {old,beforeSet,afterSet,samples};
  },{stage,settle:SETTLE_FRAMES,measure:MEASURE_FRAMES});
  // Preserve failed and transient observations before asserting anything.
  const output=out+'/'+id+'-'+stage+'-frame-evidence.json';
  await writeFile(output,JSON.stringify(capture,null,2));
  assert(!capture.error,capture.error);
  capture.beforeScreenshot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
  const png=await page.screenshot({type:'png'}),sha=createHash('sha256').update(png).digest('hex');
  capture.afterScreenshot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
  capture.screenshotInterval={firstSerial:capture.beforeScreenshot.serial,lastSerial:capture.afterScreenshot.serial,exactMetricFrame:false};
  await writeFile(out+'/'+id+'-'+stage+'.png',png);
  await writeFile(output,JSON.stringify(capture,null,2));
  const measured=validateCapture(capture,id+' '+stage);
  const audit=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit());
  assert(audit.calls>0&&audit.triangles>0);
  const calls=Math.max(...measured.map(x=>x.calls)),triangles=Math.max(...measured.map(x=>x.triangles));
  renders.push({id,stage,sha256:sha,calls,triangles,textures:capture.afterScreenshot.textures,meshes:audit.meshes,frameEvidence:capture});
  console.log('FRAME SAMPLE '+JSON.stringify({id,stage,preCamera:{serial:capture.beforeSet.serial,calls:capture.beforeSet.calls,triangles:capture.beforeSet.triangles},sameSerialAfterCamera:capture.afterSet.serial,frames:capture.samples.map(x=>({serial:x.serial,calls:x.calls,triangles:x.triangles,quality:x.quality,player:x.player,camera:x.camera})),calls,triangles}));
  await page.evaluate(old=>window.__TGG_WORLD__.session.debugSetCamera({...old,pitch:.2,distance:5.4}),capture.old);
 }
 let frontageX=start.x;
 for(const id of CHESTER_SHOP_FRONTAGE.shops){
   const site=chesterShopSite(id),door=site.door;
   const approach={id:id+'-approach',x:door.x,z:CHESTER_SHOP_FRONTAGE.walkZ};
   const direction=Math.sign(approach.x-frontageX),marks=[];
   for(let x=frontageX+direction*3;direction!==0&&direction*(approach.x-x)>0;x+=direction*3)marks.push({id:'frontage-'+x,x,z:approach.z});
   await walk([...marks,approach]);frontageX=approach.x;
   await picture(id,'exterior');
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
   await picture(id,'interior');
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
 console.log('TGG_CHESTER_FRONTAGE_SCREENSHOT_SHA='+sha);
 const receipt={renders,actualBrowser:true,normalSyntheticXbox:true,initialContinueOnly:true,shops:results,cashUnchanged:true,entryUnchanged:true,regularSaveUntouched:true,externalRequests:external.length,pageErrors:errors.length,screenshotSha256:sha};
 await writeFile(out+'/chester-business-frontage.json',JSON.stringify(receipt,null,2));
 console.log('PASS Chester Main Street frontage '+JSON.stringify(receipt));
}finally{await browser.close();}
