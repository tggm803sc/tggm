import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {CHESTER_CAREER_STAGES,chesterCareerPoint,chesterCareerView} from '../src/world/chester-career-route.js';
const [address,out,variant='fixed']=process.argv.slice(2),url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const [kit,spin,court,board,show]=CHESTER_CAREER_STAGES;
const end=chesterCareerPoint(show.site,'scene-neighborhood');
const start={x:-184,z:-180,y:0};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Civic Square QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profile.profile);const created=createCareerSave({profile:{...profile.profile,cash:500},now:20});assert.ok(created.save);
const skipped=skipMovingDay(created.save,21);assert.ok(skipped.save);
let save={...skipped.save,settings:{...skipped.save.settings,sound:false,reducedMotion:true},world:{...skipped.save.world,hour:16,day:2,entry:{...skipped.save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'},chesterCareerRoute:{receipts:{[kit.id]:{id:kit.id,type:kit.type,count:1,seconds:0,cash:0,rep:0,at:30},[spin.id]:{id:spin.id,type:spin.type,count:3,seconds:4.38,cash:0,rep:0,at:31},[court.id]:{id:court.id,type:court.type,count:3,seconds:10,cash:0,rep:0,at:32},[board.id]:{id:board.id,type:board.type,count:2,seconds:3.5,cash:0,rep:0,at:33}}}}};
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{...start,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-civic-square-art';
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
 const initial=await page.evaluate(()=>({receipts:window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts,cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,pose:window.__TGG_WORLD__.session.debugPose().player}));
 assert.ok(Math.hypot(initial.pose.x-start.x,initial.pose.z-start.z)<.4,'ordinary disposable Continue starts at verified last downtown route waypoint');
 const walk=targets=>page.evaluate(async marks=>{
   const out=[],s=window.__TGG_WORLD__.session,axes=window.__saludaPad.axes;
   try{for(const mark of marks){
     const began=performance.now();let maxY=0;
     for(;;){
       const pos=s.debugPose().player,{x,z,y,yaw,orbitYaw}=pos,dx=mark.x-x,dz=mark.z-z,d=Math.hypot(dx,dz);maxY=Math.max(maxY,y);
       if(d<.35){axes[0]=axes[1]=0;out.push({id:mark.id,x,z,y,maxY});break;}
       if(performance.now()-began>85000)throw Error('normal input stuck '+mark.id+' at '+x+'/'+z);
       const a=Math.atan2(dx,dz)-yaw-orbitYaw,e=Math.atan2(Math.sin(a),Math.cos(a));
       axes[0]=Math.abs(e)>.085?Math.max(-.8,Math.min(.8,-e*1.55)):0;
       axes[1]=Math.abs(e)<.32?-Math.min(.95,Math.max(.45,d*.55)):0;
       await new Promise(requestAnimationFrame);
     }
   }return out;}finally{axes[0]=axes[1]=0;}
 },targets);
 const north=await walk([{id:'Main approach',x:-189,z:-176},{id:'square approach',x:-196,z:-176}]);
 assert.ok(north.every(p=>p.maxY<.35));
 const shot=async(name,camera)=>{
   const proof=await page.evaluate(async pose=>{
     const s=window.__TGG_WORLD__.session;s.debugObserve(pose);
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const png=s.captureFrame();
     const im=new Image();im.src=png;await im.decode();
     const canvas=document.createElement('canvas');canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;canvas.getContext('2d').drawImage(im,0,0);
     const audit=s.debugRenderAudit();return {jpg:canvas.toDataURL('image/jpeg',.72),calls:audit.calls,triangles:audit.triangles,width:canvas.width,height:canvas.height,camera:s.cameraPose()};
   },camera);
   assert.ok(proof.calls>0&&proof.triangles>0&&proof.calls<4200);
   const jpeg=Buffer.from(proof.jpg.split(',')[1],'base64'),sha=createHash('sha256').update(jpeg).digest('hex');assert.ok(jpeg.length>8000);
   await writeFile(out+'/'+variant+'-'+name+'.jpg',jpeg);
   console.log('TGG_CIVIC_'+name.toUpperCase()+'_SHA='+sha);const enc=jpeg.toString('base64');for(let i=0;i<enc.length;i+=10000)console.log('TGG_CIVIC_'+name.toUpperCase()+'_CHUNK='+enc.slice(i,i+10000));
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());return {sha,calls:proof.calls,triangles:proof.triangles,width:proof.width,height:proof.height,camera:proof.camera};
 };
 const crossingShot=await shot('approach',{x:-190,y:4.6,z:-174,tx:-199,ty:.7,tz:-176});
 const crossed=await walk([{id:'real soundcheck marker',x:end.x,z:end.z}]);
 assert.ok(crossed.every(p=>p.maxY<.35));
 const mainShot=await shot('landing',{x:-192,y:4.1,z:-175.9,tx:-201,ty:1,tz:-175.9});
 const card=page.locator('.w-chester-route-card:not([hidden])');await card.waitFor();
 assert.equal(await card.getAttribute('data-stage'),show.id);
 assert.equal(await card.getAttribute('data-active'),'no');
 assert.ok(await card.getByRole('button',{name:/soundcheck/i}).isEnabled(),'actual original soundcheck is available on arrival');
 const final=await page.evaluate(()=>({receipts:window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts,cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,pose:window.__TGG_WORLD__.session.debugPose().player,scene:window.__TGG_WORLD__.session.sceneName}));
 assert.ok(Math.hypot(final.pose.x-end.x,final.pose.z-end.z)<.5);assert.equal(final.scene,'neighborhood');assert.equal(final.cash,initial.cash);assert.deepEqual(final.entry,initial.entry);assert.deepEqual(final.receipts,initial.receipts);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={variant,actualBrowser:true,normalSyntheticXbox:true,initialContinueOnly:true,initial,north,crossed,final,render:{crossing:crossingShot,main:mainShot},ordinarySaveUntouched:true,cashAndEntryUntouched:true,pageErrors:errors.length,externalRequests:external.length};
 await writeFile(out+'/civic-square-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS Chester civic square landing '+JSON.stringify(receipt));
}finally{await browser.close();}
