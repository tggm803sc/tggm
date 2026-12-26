/** Optional Chester errand: actual two-store street walk with normal Xbox/
 * pointer controls, pickup persistence, completion once and ordinary-save sentinel. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {chesterShopSite,insideChesterShop} from '../src/world/life/chester-walk-in-shops.js';
import {CHESTER_ERRAND,readChesterErrand,applyChesterErrand} from '../src/world/life/chester-main-street-errand.js';
import {CHESTER_SHOP_FRONTAGE} from '../src/world/game/chester-shop-frontage.js';
const [entry,out,scenario]=process.argv.slice(2),url=new URL(entry),closedReturn=scenario==='closed-return';
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const counter=chesterShopSite(CHESTER_ERRAND.origin),hardware=chesterShopSite(CHESTER_ERRAND.pickup);
const approach=site=>({id:site.id+'-approach',x:site.door.x,z:CHESTER_SHOP_FRONTAGE.walkZ});
const inside=site=>({id:site.id+'-inside',x:site.door.x,z:site.door.z+1.55});
const service=site=>({id:site.id+'-service',x:site.service.x,z:site.service.z});
const start={...approach(counter),y:.12};
const profileResult=createPlayerProfile({avatar:defaultAvatarConfig({name:'Errand QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(profileResult.profile,JSON.stringify(profileResult));const {profile}=profileResult;
const created=createCareerSave({profile:{...profile,cash:500},now:20});assert.ok(created.save);
const later=skipMovingDay(created.save,21);assert.ok(later.save);
let save={...later.save,settings:{...later.save.settings,sound:false,reducedMotion:true},world:{...later.save.world,hour:closedReturn?15:8,day:3}};
if(closedReturn){
 const ctx=siteId=>({free:true,onChesterLot:true,mode:'foot',inside:true,nearService:true,sceneId:'scene-neighborhood',day:3,hour:12,siteId});
 const accepted=applyChesterErrand(save,'errand-accept',ctx(CHESTER_ERRAND.origin));
 assert.ok(accepted.ok);
 const collected=applyChesterErrand(accepted.save,'errand-pickup',ctx(CHESTER_ERRAND.pickup));
 assert.ok(collected.ok);save=collected.save;
}
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:start.x,z:start.z,y:start.y,heading:0},vehicle:null,seatId:null});
const memory=new Map(),sentinel='ordinary-save-do-not-touch-main-street-errand';
assert.ok(writeSave(save,{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:960,height:640},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
  {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}
 ]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox local delivery QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__errandPad=pad;window.__TGG_GEO__=true;
 });
 const external=[],errors=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
 const resume=async()=>{
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.sceneName==='neighborhood',profile.id);
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.()});
  await page.waitForFunction(()=>window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok),null,{timeout:95000});
 };
 const snapshot=()=>page.evaluate(()=>({save:structuredClone(window.__TGG_WORLD__.save),position:window.__TGG_WORLD__.session.debugPose().player}));
 const expectPhase=async phase=>{
  await page.waitForFunction(phase=>window.__TGG_WORLD__?.save?.world?.life?.activities?.chesterErrand?.phase===phase,phase);
  const snap=await snapshot();assert.equal(readChesterErrand(snap.save).phase,phase);return snap;
 };
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await snapshot(),wallet=before.save.profile.cash;
 assert.ok(Math.hypot(before.position.x-start.x,before.position.z-start.z)<.30);
 const travelled=[];
 async function walk(marks){
  const rows=await page.evaluate(async targets=>{
   const result=[],s=window.__TGG_WORLD__.session,axes=window.__errandPad.axes;
   try{
    for(const mark of targets){
     const began=performance.now();let maxY=0;
     for(;;){
      const {x,z,y,yaw,orbitYaw}=s.debugPose().player,dx=mark.x-x,dz=mark.z-z,range=Math.hypot(dx,dz);
      maxY=Math.max(maxY,y);
      if(range<.18){axes[0]=axes[1]=0;result.push({id:mark.id,x,z,y,maxY});break;}
      if(performance.now()-began>75000)throw Error('Normal errand walk stuck near '+mark.id+' · '+x+'/'+z);
      const angle=Math.atan2(dx,dz)-yaw-orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
      axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
      axes[1]=Math.abs(error)<.12?-Math.min(.8,Math.max(.35,range*.55)):0;
      await new Promise(requestAnimationFrame);
     }
    }
    return result;
   }finally{axes[0]=axes[1]=0;}
  },marks);
  travelled.push(...rows);return rows;
 }
 const waitPrompt=async(copy,timeout=15000)=>{
  try{await page.waitForFunction(copy=>document.querySelector('.w-prompt-label')?.textContent?.includes(copy),copy,{timeout});}
  catch(error){console.log('PROMPT FAILURE '+copy+' '+JSON.stringify(await page.evaluate(()=>({prompt:document.querySelector('.w-prompt-label')?.textContent,saveClock:{day:window.__TGG_WORLD__?.save?.world?.day,hour:window.__TGG_WORLD__?.save?.world?.hour},position:window.__TGG_WORLD__?.session?.debugPose().player,dialogue:document.querySelector('.w-dialogue:not([hidden])')?.innerText}))));throw error;}
 };
 const prompt=page.locator('.w-prompt:not(.hidden)');
 const openDoor=async site=>{
  await waitPrompt('Open '+site.title+' door');
  await page.evaluate(()=>Object.assign(window.__errandPad.buttons[2],{pressed:true,value:1,touched:true}));
  try{await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugChesterWalkInShops().find(s=>s.id===id)?.open>.78,site.id,{timeout:15000});}
  finally{await page.evaluate(()=>Object.assign(window.__errandPad.buttons[2],{pressed:false,value:0,touched:false}));}
 };
 async function enter(site){
  await openDoor(site);await walk([inside(site),service(site)]);
  assert.ok(insideChesterShop(site,(await snapshot()).position));
  await waitPrompt(site.action);
 }
 async function leave(site){
  await walk([inside(site),approach(site)]);
  assert.equal(insideChesterShop(site,(await snapshot()).position),false);
 }
 async function sidewalk(from,to){
  const a=approach(from),b=approach(to),direction=Math.sign(b.x-a.x),marks=[];
  for(let x=a.x+direction*3;direction*(b.x-x)>0;x+=direction*3)marks.push({id:'sidewalk-'+x,x,z:a.z});
  await walk([...marks,b]);
 }
 const openCounter=async site=>{await waitPrompt(site.action);await prompt.click();await page.getByRole('button',{name:'Cancel · pay nothing'}).waitFor();};
 const choose=name=>page.getByRole('button',{name,exact:true}).click();
 const accept='Accept Main Street supply delivery · earn $24 game cash';
 const pickup='Collect the delivery parcel · no charge';
 const deliver='Hand over the parcel · receive $24 game cash';
 const drop='Drop local errand · no reward';
 if(closedReturn){
  // The normal menu poll must see the opener released before focus/selection.
  const scoped=page.locator('.w-dialogue[data-pad-choice]:not([hidden])');
  async function padUntil(index,predicate,arg){
   await page.evaluate(index=>Object.assign(window.__errandPad.buttons[index],{pressed:true,value:1,touched:true}),index);
   try{await page.waitForFunction(predicate,arg,{timeout:15000});}
   finally{await page.evaluate(index=>Object.assign(window.__errandPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
  }
  async function padOpen(){
   await padUntil(2,()=>!!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
   await page.locator('.w-dialogue[data-pad-ready]:not([hidden])').waitFor();
  }
  async function padFocus(copy,index=13){
   // Release the physical synthetic direction immediately on the controller's
   // real focus event. Cross-process waitForFunction + release can hold past
   // the intentional 340ms D-pad repeat on software-rendered slow frames.
   // The browser performs no programmatic focus or direct click.
   await page.evaluate(({copy,index})=>new Promise((resolve,reject)=>{
    if(document.activeElement?.textContent?.includes(copy)){resolve();return;}
    const button=window.__errandPad.buttons[index];
    const release=()=>Object.assign(button,{pressed:false,value:0,touched:false});
    let timeout;
    const cleanup=()=>{release();clearTimeout(timeout);document.removeEventListener('focusin',focus,true);};
    const focus=event=>{if(event.target?.textContent?.includes(copy)){cleanup();resolve();}};
    document.addEventListener('focusin',focus,true);
    timeout=setTimeout(()=>{cleanup();reject(Error('Normal D-pad target not reached: '+copy));},15000);
    Object.assign(button,{pressed:true,value:1,touched:true});
   }),{copy,index});
   assert.ok((await page.evaluate(()=>document.activeElement?.textContent||'')).includes(copy));
  }
  async function padConfirm(copy){
   assert.match(await page.evaluate(()=>document.activeElement?.textContent||''),new RegExp(copy));
   await padUntil(0,()=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
  }
  await expectPhase('collected');await waitPrompt('Wait at The Chester Counter');
  assert.match(await page.locator('.w-minimap-label').innerText(),/DELIVER PARCEL.*OPENS TOMORROW 06:00/i);
  await padOpen();await padFocus('Not now');await padConfirm('Not now');
  const declined=await expectPhase('collected');assert.equal(declined.save.profile.cash,wallet);assert.equal(declined.save.world.day,3);
  await waitPrompt('Wait at The Chester Counter');await padOpen();
  await padUntil(1,()=>!document.querySelector('.w-dialogue[data-pad-choice]:not([hidden])'));
  await waitPrompt('Wait at The Chester Counter');await padOpen();await padConfirm('Wait until opening');
  await waitPrompt('Waiting for The Chester Counter');
  // Normal movement cancels the first wait, without paying the errand.
  await page.evaluate(()=>{window.__errandPad.axes[0]=.5;});
  await waitPrompt('Wait at The Chester Counter');
  await page.evaluate(()=>{window.__errandPad.axes[0]=0;});
  const cancelled=await expectPhase('collected');assert.equal(cancelled.save.profile.cash,wallet);
  assert.ok(cancelled.save.world.day>=declined.save.world.day&&cancelled.save.world.hour>=declined.save.world.hour);
  await page.screenshot({path:out+'/closed-objective.jpg',type:'jpeg',quality:65});
  await padOpen();await padConfirm('Wait until opening');
  await waitPrompt('Open The Chester Counter door',120000);
  const opening=await snapshot();
  assert.equal(opening.save.world.day,4);assert.ok(opening.save.world.hour>=6&&opening.save.world.hour<7);
  assert.equal(opening.save.profile.cash,wallet);assert.ok(Math.hypot(opening.position.x-start.x,opening.position.z-start.z)<.35);
  await enter(counter);await padOpen();await padFocus(deliver);await padConfirm('Hand over the parcel');
  const paid=await expectPhase('complete');assert.equal(paid.save.profile.cash,wallet+CHESTER_ERRAND.reward);
  await page.screenshot({path:out+'/opening-delivery.jpg',type:'jpeg',quality:65});
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  const final=await expectPhase('complete');assert.equal(final.save.profile.cash,wallet+CHESTER_ERRAND.reward);
  await openCounter(counter);assert.equal(await page.getByRole('button',{name:deliver,exact:true}).count(),0);await choose('Cancel · pay nothing');
  assert.deepEqual(final.save.world.entry,before.save.world.entry);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const receipt={actualBrowser:true,normalWaitChoice:true,zeroMouseWaitChoices:true,zeroMouseHandoff:true,controllerBackDeclines:true,movementCancels:true,closedDay:3,openingDay:opening.save.world.day,openingHour:opening.save.world.hour,openingCash:opening.save.profile.cash,endingCash:final.save.profile.cash,reward:CHESTER_ERRAND.reward,walkedService:travelled,ordinarySaveUntouched:true,storyUnchanged:true,duplicateUnavailable:true};
  await writeFile(out+'/closed-return-receipt.json',JSON.stringify(receipt,null,2));console.log('PASS closed errand opening wait '+JSON.stringify(receipt));
 }else{
 await enter(counter);
 await openCounter(counter);await choose('Cancel · pay nothing');
 assert.equal(readChesterErrand((await snapshot()).save).phase,'available');
 await openCounter(counter);await choose(accept);assert.equal((await expectPhase('accepted')).save.profile.cash,wallet);
 await openCounter(counter);assert.equal(await page.getByRole('button',{name:deliver,exact:true}).count(),0);
 await choose('Cancel · pay nothing');assert.equal((await expectPhase('accepted')).save.profile.cash,wallet);
 await openCounter(counter);await choose(drop);assert.equal((await expectPhase('cancelled')).save.profile.cash,wallet);
 await openCounter(counter);await choose(accept);await expectPhase('accepted');
 await leave(counter);await sidewalk(counter,hardware);await enter(hardware);
 await openCounter(hardware);await choose(pickup);const collected=await expectPhase('collected');assert.equal(collected.save.profile.cash,wallet);
 await page.screenshot({path:out+'/hardware-collection.jpg',type:'jpeg',quality:65});
 // Normal reload/Continue from the persisted actual counter checkpoint, no
 // staging or debug movement after initial fixture.
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await expectPhase('collected');assert.ok(insideChesterShop(hardware,restored.position));assert.equal(restored.save.profile.cash,wallet);
 await openCounter(hardware);assert.equal(await page.getByRole('button',{name:pickup,exact:true}).count(),0);await choose('Cancel · pay nothing');
 await leave(hardware);await sidewalk(hardware,counter);await enter(counter);
 await openCounter(counter);await choose(deliver);const paid=await expectPhase('complete');assert.equal(paid.save.profile.cash,wallet+CHESTER_ERRAND.reward);
 const jpg=await page.screenshot({type:'jpeg',quality:70});await writeFile(out+'/errand-completed.jpg',jpg);
 await openCounter(counter);assert.equal(await page.getByRole('button',{name:deliver,exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:accept,exact:true}).count(),0);await choose('Cancel · pay nothing');
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const final=await expectPhase('complete');assert.equal(final.save.profile.cash,wallet+CHESTER_ERRAND.reward);
 assert.deepEqual(final.save.world.entry,before.save.world.entry);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.ok(travelled.every(p=>p.maxY<.45));
 const receipt={actualBrowser:true,normalSyntheticXboxAndPointer:true,initialContinueOnly:true,realCounterPickupReturn:true,
  path:travelled,disposableReloads:2,cancelBackNoCharge:true,duplicateOptionsUnavailable:true,
  startingCash:wallet,endingCash:final.save.profile.cash,reward:CHESTER_ERRAND.reward,journal:readChesterErrand(final.save),
  storyUnchanged:true,regularSaveUntouched:true,externalRequests:0,pageErrors:0,screenshotSha256:createHash('sha256').update(jpg).digest('hex')};
 await writeFile(out+'/main-street-errand-receipt.json',JSON.stringify(receipt,null,2));
 console.log('PASS playable Chester Main Street supply delivery '+JSON.stringify(receipt));
 }
}finally{await browser.close();}
