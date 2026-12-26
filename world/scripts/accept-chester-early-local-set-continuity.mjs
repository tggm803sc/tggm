/** Chester Local Set first three stops, one continuous normal-control route.
 * Starts outside the family home at the authored kit, not the bedroom. No
 * seed receipts, debug ticks, teleports, position writes or audio after entry. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_CAREER_STAGES,chesterCareerPoint,chesterCareerView } from '../src/world/chester-career-route.js';
import { MAIN_CROSSING } from '../src/world/game/street-right-of-way.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-early-local-set-proof-writes';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Early Set QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
const sceneId='scene-neighborhood';
const [kit,spin,court,board,show]=CHESTER_CAREER_STAGES;
assert.equal(chesterCareerView(save,{sceneId}).current.id,kit.id);
const start=chesterCareerPoint(kit.site,sceneId),spinPoint=chesterCareerPoint(spin.site,sceneId),courtPoint=chesterCareerPoint(court.site,sceneId);
const courtGates=court.gates.map(point=>chesterCareerPoint({...court.site,point},sceneId));
const fixture=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:.12,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Local Set QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__localSetPad=pad;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__localSetPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__localSetPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__localSetPad.buttons[index];let timer;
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

 const card=page.locator('.w-chester-route-card:not([hidden])');
 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 async function resume(){
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
   await target('^Continue',null);await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
   await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'}catch{return false;}});
   await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
 }
 async function pin(id){
   await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
   await target('^Phone$','.w-pause');await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
   await target('^Missions(?:, [0-9]+ waiting)?$','.w-phone');
   await press(0,()=>!!document.querySelector('.w-phone [aria-label="Chester Local Set"]'));
   await target('^Pin Chester stop$','.w-phone');
   await press(0,id=>!document.querySelector('.w-phone:not([hidden])')&&window.__TGG_WORLD__.session.debugPose().navigation.target==='chester-career:'+id,id);
 }
 const walked=[];
 async function walk(id,x,z,radius=.35,tight=false){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius,tight})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let distance=0,prev=session.debugPose().player;
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight});walked.push(point);console.log('WALK '+JSON.stringify(point));
 }

 const readRoute=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts||{});
 const ready=id=>page.waitForFunction(id=>{const card=document.querySelector('.w-chester-route-card:not([hidden])');return card?.dataset.stage===id&&card?.dataset.active==='no'&&!card?.querySelector('button')?.disabled;},id);
 const complete=id=>page.waitForFunction(id=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts?.[id],id);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),wallet=before.profile.cash,rep=before.profile.reputation,garage=JSON.stringify(before.world.garage);
 assert.deepEqual(await readRoute(),{});await ready(kit.id);
 await pin(kit.id);assert.deepEqual(await readRoute(),{});
 await press(0,id=>!!window.__TGG_WORLD__.save.world.chesterCareerRoute?.receipts?.[id],kit.id);
 let receipts=await readRoute();assert.equal(receipts[kit.id].count,1);assert.equal(receipts[spin.id],undefined);
 assert.equal((await read()).profile.cash,wallet);assert.equal((await read()).profile.reputation,rep);
 await page.screenshot({path:out+'/porch-kit-collected.jpg',type:'jpeg',quality:65});
 // Existing front path and public crosswalk, not another house/bedroom loop.
 const publicRoute=[
   ['porch-front-walk',0,-6.6],['front-walk-centre',0,-1],['main-north-sidewalk',0,MAIN_CROSSING.nearZ],
   ['zebra-near-landing',MAIN_CROSSING.x,MAIN_CROSSING.nearZ],
 ];
 for(const [id,x,z] of publicRoute)await walk(id,x,z,.35);
 // Wait for actual road lane bodies to leave the painted crossing. Continue
 // walking only by normal input; no traffic or time state writes.
 await page.waitForFunction(cross=>{
   const s=window.__TGG_WORLD__.session.debugState;
   const boxes=s.chesterLaneBodies||[];
   return !boxes.some(b=>b.minX<cross.x+cross.halfWidth+1&&b.maxX>cross.x-cross.halfWidth-1&&b.minZ<cross.farZ-1&&b.maxZ>cross.nearZ+1);
 },MAIN_CROSSING,{timeout:95000});
 await walk('main-zebra-crossing',MAIN_CROSSING.x,MAIN_CROSSING.farZ,.4);
 // Use the approved 1.50m unobstructed sidewalk, not the old curbside pinch.
 await walk('market-sidewalk-entry',9,17.97,.2,true);
 for(const x of [10.5,13,16,19,20.9])await walk('market-sidewalk-'+x,x,17.97,.22,true);
 await walk('market-sidewalk-exit',21.1,18.4,.35);
 for(const x of [24,30,35,40.3])await walk('main-south-'+x,x,18.15,.35,true);
 await walk('Second Spin frontage',spinPoint.x,spinPoint.z,.35);
 assert.equal((await pose()).scene,sceneId);assert.equal((await pose()).mode,'foot');
 assert.equal((await readRoute())[spin.id],undefined);assert.equal((await read()).profile.cash,wallet);
 await ready(spin.id);
 await page.screenshot({path:out+'/second-spin-approach.jpg',type:'jpeg',quality:65});
 // Intentionally miss an entire soundcheck then retry the existing visible
 // cues. Silent settings avoid playing even the game's original cue tones.
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 await page.waitForFunction(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='no',null,{timeout:95000});
 assert.equal((await readRoute())[spin.id],undefined);assert.equal((await read()).profile.cash,wallet);
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 const cues=await page.evaluate(async()=>{
   const pad=window.__localSetPad,rows=[],start=performance.now();let held=false,lastHits=0,pressedAt=0;
   const set=value=>Object.assign(pad.buttons[0],{pressed:value,value:value?1:0,touched:value});
   try{for(;;){
     const save=window.__TGG_WORLD__.save;
     if(save.world.chesterCareerRoute.receipts['second-spin'])return rows;
     const card=document.querySelector('.w-chester-route-card:not([hidden])');
     const hits=Number(card?.querySelector('p')?.textContent?.match(/(\d+)\/3 cues/)?.[1]||0);
     if(held&&(hits>lastHits||card?.dataset.cue!=='on'||performance.now()-pressedAt>1800)){
       set(false);held=false;rows.push({type:'release',hits});
     }else if(!held&&card?.dataset.cue==='on'){
       lastHits=hits;pressedAt=performance.now();set(true);held=true;rows.push({type:'press',hits,visibleCue:true});
     }
     if(card?.dataset.active==='no'||performance.now()-start>95000)throw Error('Second Spin cue did not settle '+JSON.stringify({rows,card:card?.textContent}));
     await new Promise(requestAnimationFrame);
   }}finally{set(false);}
 });
 receipts=await readRoute();assert.equal(receipts[spin.id].count,3);assert.ok(cues.filter(c=>c.type==='press').length>=3);
 assert.equal((await read()).profile.cash,wallet);assert.equal((await read()).profile.reputation,rep);
 await page.screenshot({path:out+'/second-spin-cues-completed.jpg',type:'jpeg',quality:65});
 // Physically reach the adjacent court via the public entrance path. Being
 // near the court marker isn't a completed relay.
 for(const [id,x,z] of [['main-south-46',46,18.42],['park-path-front',54,18.42],['court-approach',54,23.1],['court-north',53,26.2],['court-west',49.6,29.2],['court-start',courtPoint.x,courtPoint.z]])await walk(id,x,z,.4);
 assert.equal((await pose()).mode,'foot');assert.equal((await readRoute())[court.id],undefined);
 assert.equal((await read()).profile.cash,wallet);await ready(court.id);
 await press(0,()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
 const gatePose=[];
 for(const [i,p] of courtGates.entries()){
   await walk('court-relay-gate-'+(i+1),p.x,p.z,.35);
   gatePose.push((await pose()).player);
   if(i<courtGates.length-1)assert.equal((await readRoute())[court.id],undefined);
 }
 await complete(court.id);
 const final=await read(),finalReceipts=final.world.chesterCareerRoute.receipts;
 assert.equal(finalReceipts[court.id].count,3);assert.equal(finalReceipts[board.id],undefined);assert.equal(finalReceipts[show.id],undefined);
 assert.equal(chesterCareerView(final,{sceneId}).current.id,board.id);
 assert.equal(final.profile.cash,wallet);assert.equal(final.profile.reputation,rep);assert.equal(JSON.stringify(final.world.garage),garage);
 await page.screenshot({path:out+'/court-relay-completed.jpg',type:'jpeg',quality:65});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read();assert.deepEqual(restored.world.chesterCareerRoute,final.world.chesterCareerRoute);assert.equal(restored.profile.cash,wallet);assert.equal(restored.profile.reputation,rep);assert.equal(JSON.stringify(restored.world.garage),garage);
 assert.equal(chesterCareerView(restored,{sceneId}).current.id,board.id);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={actualBrowser:true,normalSyntheticXbox:true,keyboardOrPointerInputInjected:false,noSeedReceipts:true,initialFixture:'outside family porch kit on Chester street frame; no bedroom replay',noDebugTicks:true,pinsReadOnly:true,actualContinuousWalk:true,cueRetryNoPay:true,walked,visibleCues:cues,actualCourtGates:gatePose,completed:[kit.id,spin.id,court.id],saludaNext:true,saludaNotCompleted:true,walletBefore:wallet,walletAfter:restored.profile.cash,repBefore:rep,repAfter:restored.profile.reputation,ordinarySaveUntouched:true,personalGarageUnchanged:true,storyAudioNotPlayed:true};
 await writeFile(out+'/chester-early-local-set-continuity.json',JSON.stringify(receipt,null,2));console.log('PASS Chester early Local Set '+JSON.stringify(receipt));
}finally{await browser.close();}
