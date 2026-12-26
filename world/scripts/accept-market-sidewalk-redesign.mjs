import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
const [address,out,variant='fixed']=process.argv.slice(2),url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const start={x:7.08,z:18.10,y:.12};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Market sidewalk QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profile.profile);const created=createCareerSave({profile:{...profile.profile,cash:500},now:20});assert.ok(created.save);
const skipped=skipMovingDay(created.save,21);assert.ok(skipped.save);
let save={...skipped.save,settings:{...skipped.save.settings,sound:false,reducedMotion:true},world:{...skipped.save.world,hour:12,day:3,entry:{...skipped.save.world.entry,mode:'free-roam',stage:'chester',missionId:null,suspendedMission:null}}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{...start,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-market-frontage';
assert.ok(writeSave(save,{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
   {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.addInitScript(()=>{
   const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Saluda QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__saludaPad=pad;window.__TGG_GEO__=false;
 });
 const external=[],errors=[];await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return route.continue();external.push(u.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',profile.profile.id);
 await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();s.setTimeOfDay('day');});
 const initial=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,pose:window.__TGG_WORLD__.session.debugPose().player}));
 assert.ok(Math.hypot(initial.pose.x-start.x,initial.pose.z-start.z)<.4,'ordinary disposable Continue starts at actual existing Main crossing landing');
 const walk=targets=>page.evaluate(async marks=>{
   const out=[],s=window.__TGG_WORLD__.session,axes=window.__saludaPad.axes;
   try{for(const mark of marks){
     const began=performance.now();let maxY=0,minZ=Infinity,maxZ=-Infinity;
     for(;;){
       const pos=s.debugPose().player,{x,z,y,yaw,orbitYaw}=pos,dx=mark.x-x,dz=mark.z-z,d=Math.hypot(dx,dz);maxY=Math.max(maxY,y);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
       if(mark.id.startsWith('market-new-sidewalk')&&x>=11&&x<=20.25&&!(z>=17.64&&z<=18.30))throw Error('Capsule left real 1.50m pavement '+JSON.stringify({x,z}));
       if(d<.35){axes[0]=axes[1]=0;out.push({id:mark.id,x,z,y,maxY,minZ,maxZ});break;}
       if(performance.now()-began>85000)throw Error('normal input stuck '+mark.id+' at '+x+'/'+z);
       const a=Math.atan2(dx,dz)-yaw-orbitYaw,e=Math.atan2(Math.sin(a),Math.cos(a));
       axes[0]=Math.abs(e)>.085?Math.max(-.8,Math.min(.8,-e*1.55)):0;
       axes[1]=Math.abs(e)<.32?-Math.min(.95,Math.max(.45,d*.55)):0;
       await new Promise(requestAnimationFrame);
     }
   }return out;}finally{axes[0]=axes[1]=0;}
 },targets);
 const west=await walk([{id:'market west sidewalk',x:9.3,z:17.97}]);
 const shot=async(name,camera)=>{
   const proof=await page.evaluate(async pose=>{
     const s=window.__TGG_WORLD__.session;const observed=s.debugObserve(pose);
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const png=s.captureFrame();
     const im=new Image();im.src=png;await im.decode();
     const canvas=document.createElement('canvas');canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;canvas.getContext('2d').drawImage(im,0,0);
     const audit=s.debugRenderAudit();return {jpg:canvas.toDataURL('image/jpeg',.72),calls:audit.calls,triangles:audit.triangles,width:canvas.width,height:canvas.height,camera:s.cameraPose(),observed};
   },camera);
   assert.ok(proof.calls>0&&proof.triangles>0&&proof.calls<4200);
   const jpeg=Buffer.from(proof.jpg.split(',')[1],'base64'),sha=createHash('sha256').update(jpeg).digest('hex');assert.ok(jpeg.length>8000);
   await writeFile(out+'/'+variant+'-'+name+'.jpg',jpeg);
   console.log('TGG_MARKET_'+name.toUpperCase()+'_SHA='+sha);const enc=jpeg.toString('base64');for(let i=0;i<enc.length;i+=10000)console.log('TGG_MARKET_'+name.toUpperCase()+'_CHUNK='+enc.slice(i,i+10000));
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());return {sha,calls:proof.calls,triangles:proof.triangles,width:proof.width,height:proof.height,camera:proof.camera,observed:proof.observed};
 };
 const approach=await shot('approach',{x:6,y:4,z:17,tx:18,ty:1,tz:18});
 if(variant==='baseline'){
   // Matched baseline view only; old narrow verge is not represented as safe.
   const old=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return s.debugColliders.filter(b=>b.tag==='chester-market-front-glazing');});
   assert.ok(old.length===2&&old.every(b=>b.minZ===17.5));
   const receipt={variant,actualBrowser:true,normalSyntheticXbox:true,approach,west,oldFacade:17.5,roadEdge:16.5,ordinarySaveUntouched:await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY)===sentinel,errors,external};
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(receipt.ordinarySaveUntouched,true);
   await writeFile(out+'/market-redesign-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS Chester Market baseline '+JSON.stringify(receipt)); 
 }else{
   const frontage=await walk([{id:'west approach',x:10.5,z:17.97},{id:'market-new-sidewalk-13',x:13,z:17.97},{id:'market-new-sidewalk-16',x:16,z:17.97},{id:'market-new-sidewalk-19',x:19,z:17.97},{id:'market-new-sidewalk-20.9',x:20.9,z:17.97}]);
   assert.ok(frontage.every(p=>p.y>.10&&p.y<.14&&p.z>=17.64&&p.z<=18.30&&p.maxY<.35));
   const east=await shot('sidewalk',{x:23,y:3.5,z:17.5,tx:15,ty:1,tz:18.7});
   const entered=await walk([{id:'door approach',x:18,z:17.97},{id:'inward door',x:18,z:19.65},{id:'checkout',x:18,z:21.15}]);
   assert.ok(entered[1].z>19.25&&entered[2].z>20.80&&entered[2].y>.035&&entered[2].y<.10);
   const inside=await shot('interior',{x:18.93,y:2.34,z:19.56,tx:18,ty:1.15,tz:22});
   await page.waitForFunction(()=>/shop at the checkout/i.test(document.querySelector('.w-prompt-label')?.textContent||''),null,{timeout:45000});
   // All walking is synthetic Xbox; use the actual existing E interaction
   // and a normal UI button click for checkout, not internal state methods.
   await page.keyboard.press('KeyE');
   const dialog=page.getByRole('dialog',{name:'Chester Market'});
   const item=page.getByRole('button',{name:/Market sandwich.*8/i});await item.waitFor();
   const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,garage:JSON.stringify(window.__TGG_WORLD__.save.world.garage),groceries:window.__TGG_WORLD__.save.world.life?.chesterGroceries?.['market-sandwich']||0}));
   assert.equal(before.cash,initial.cash);
   await page.screenshot({path:out+'/market-actual-checkout.jpg',type:'jpeg',quality:75});
   await item.click();
   await page.waitForFunction(c=>window.__TGG_WORLD__.save.profile.cash===c-8,before.cash);
   await dialog.waitFor({state:'hidden'});
   await page.evaluate(()=>{window.__TGG_WORLD__.session.debugObserve();});
   const exit=await walk([{id:'exit through door',x:18,z:19.42},{id:'return sidewalk',x:18,z:17.97},{id:'west sidewalk restored',x:10.6,z:17.97}]);
   assert.ok(exit.at(-1).y>.10&&exit.at(-1).y<.14);
   const after=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,garage:JSON.stringify(window.__TGG_WORLD__.save.world.garage),groceries:window.__TGG_WORLD__.save.world.life?.chesterGroceries?.['market-sandwich']||0,pose:window.__TGG_WORLD__.session.debugPose().player}));
   assert.equal(after.cash,before.cash-8);assert.equal(after.groceries,before.groceries+1);assert.deepEqual(after.entry,before.entry);assert.equal(after.garage,before.garage);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
   await page.waitForFunction(c=>window.__TGG_WORLD__?.save?.profile?.cash===c&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',after.cash);
   const restored=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,garage:JSON.stringify(window.__TGG_WORLD__.save.world.garage),groceries:window.__TGG_WORLD__.save.world.life?.chesterGroceries?.['market-sandwich']||0}));
   assert.equal(restored.groceries,after.groceries);assert.deepEqual(restored.entry,after.entry);assert.equal(restored.garage,after.garage);assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
   const receipt={variant,actualBrowser:true,normalSyntheticXbox:true,continuePersisted:true,checkoutInput:'normal E and UI click',initial,west,frontage,entered,exit,approach,east,inside,before,after,restored,ordinarySaveUntouched:true,pageErrors:errors.length,externalRequests:external.length};
   await writeFile(out+'/market-redesign-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS Chester Market redesign '+JSON.stringify(receipt));
 }
}finally{await browser.close();}
