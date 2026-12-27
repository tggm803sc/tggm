/** QA only: exact earlier earned Chester receipts, separate previously proven Kicks frontage, and original avatar style are the only fixture. All subsequent actions are normal controller input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readActivities, defaultActivities, doActivity } from '../src/world/life/city-activities.js';
import { readStreetball } from '../src/world/streetball.js';
import { chesterParkLadder } from '../src/world/chester-park-ladder.js';
import { readStreetballMerch } from '../src/world/streetball-merch.js';
import { readRide, settleCabinFare } from '../src/world/tgg-ride.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-court-lows-test';
const created=createPlayerProfile({avatar:defaultAvatarConfig({name:'Kicks QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(created.ok,JSON.stringify(created.errors));const {profile}=created;
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=13;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86+25+26,reputation:save.profile.reputation+7+2+3};

const sceneId='scene-neighborhood';
// Actual earned #1375 receipt from the verified normal-controller hosted artifact.
const priorVIP={id:'vip-kit',sceneId,count:2,seconds:10.99,cash:25,rep:2,at:1798355458850};
const priorRelay={id:'rival-relay',sceneId,count:3,seconds:11.94,cash:26,rep:3,at:1798356731514};
save.world.liveCityEvents={receipts:{'vip-kit':priorVIP,'rival-relay':priorRelay}};

const priorRide=Object.freeze({id:'cabin-2f56cd13-e8ee-46b8-8c7f-d10b0f398686',phase:'dropped-off',
 fromId:'curb:scene-neighborhood',toId:'dropoff:scene-neighborhood',fromName:'Pickup curb',toName:'Eastside Hardware',
 classId:'sedan',className:'TGG Ride Sedan',metres:15,minutes:.1,fare:5,day:2,
 kind:'passenger',mode:'passenger',total:5,tip:0,at:1798359444885});
const priorFare=settleCabinFare(save,priorRide,priorRide.at);
assert.ok(priorFare.ok&&priorFare.charged);assert.deepEqual(priorFare.trip,priorRide);save=priorFare.save;
const frontage={x:823,z:28.18},marker={x:823,z:22.65};
const activities=defaultActivities();
save.world.life={...save.world.life,activities:{...activities,stats:{...activities.stats,energy:45,hunger:55,mood:50,stress:30}}};
const previousHardware=doActivity(save,'hardware-store',{day:2,hour:12.535958333333316,at:1798360115722});
assert.ok(previousHardware.ok);assert.equal(previousHardware.save.profile.cash,1466);save=previousHardware.save;
const priorHardware=readActivities(save).last;assert.deepEqual(priorHardware,{id:'hardware-store',at:1798360115722,day:2,hour:12.535958333333316,cost:16,cashGain:0,minutes:35});
// Exact #1385 hosted played loss receipt (HOME4-7 AWAY) and normalized ledger.
const priorCourt=Object.freeze({rep:2,games:1,wins:0,badges:[],stats:{shots:13,makes:2,cornerMakes:0,assists:0,breakers:0,steals:0},
 settled:['chester:3v3:161anfz'],carryover:{remainingSeconds:180,staminaMultiplier:1.06,agilityMultiplier:1.035}});
save.world.streetball={...priorCourt,chesterParkLadder:{won:0,losses:1,draws:0}};
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;assert.equal(save.profile.avatar.drip.sneakers,'original');
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.08,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Original earned Chester Court Lows: equip, actual licensed footwear render, unequip, re-equip and Continue; no purchase, style-booth change or new asset',seeded:['Moving Day','five earlier earned Local Set receipts/reward','exact prior VIP/Rival/Ride/Hardware receipts #1375/#1377/#1380/#1383','exact prior played Quarterfinal loss and Court Rep2 fixture #1385','separate previously verified Kicks public frontage (not a continuous court-to-shop trip) and original drip sneaker'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Kicks QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__kicksPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__kicksPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__kicksPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__kicksPad.buttons[index];let timer;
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

 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
 async function resume(){
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
   await target('^Continue',null);await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
   await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'}catch{return false;}});
   await page.waitForFunction(()=>document.body.classList.contains('w-controller')&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
 }
 const walked=[];
 async function walk(id,x,z,radius=.35,tight=false,corridor=null){
   const point=await page.evaluate(async({id,x:tx,z:tz,radius,tight,corridor})=>{
     const session=window.__TGG_WORLD__.session,pad=window.__kicksPad,start=performance.now();let capsuleSamples=0,distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
     const nearest=p=>Math.min(...corridor.slice(1).map((b,i)=>{const a=corridor[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
       for(const p of [{x:cur.x,z:cur.z},...Array.from({length:32},(_,k)=>({x:cur.x+.42*Math.cos(k*Math.PI/16),z:cur.z+.42*Math.sin(k*Math.PI/16)}))]){
         const g=session.debugGroundAt(p.x,p.z),solid=session.debugColliders.find(c=>(c.maxY??Infinity)>cur.y+.04&&(c.minY??0)<cur.y+1.54&&p.x>c.minX&&p.x<c.maxX&&p.z>c.minZ&&p.z<c.maxZ);
         capsuleSamples++;if(!g||g.top<.04||g.top>.13||solid)throw Error('Actual Kicks capsule support/clearance '+JSON.stringify({id,cur,p,g,solid}));
       }
       if(corridor){const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);if(offset>.33)throw Error('Player capsule leaves 1.50m marked route '+JSON.stringify({id,cur,offset}));}
       {
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual Kicks public approach');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,capsuleSamples,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }






 const shop='dialog.streetball-boutique[open]';
 const drop='chester-court-lows';
 const stableCourt=state=>{const {carryover,...stable}=readStreetball(state);return stable;};
 function invariants(state,base,equipped){
  assert.deepEqual(state.profile,base.profile);assert.deepEqual(state.progress,base.progress);
  for(const key of ['garage','entry','story','chesterCareerRoute','liveCityEvents','tggRide','proAm'])assert.deepEqual(state.world[key],base.world[key],key);
  assert.equal(readActivities(state).count,1);assert.deepEqual(readActivities(state).last,priorHardware);assert.deepEqual(readActivities(state).history,readActivities(base).history);
  assert.deepEqual(readRide(state).history,[priorRide]);assert.deepEqual(readRide(state).passenger,priorRide);
  assert.deepEqual(stableCourt(state),stableCourt(base));assert.deepEqual(chesterParkLadder(state),chesterParkLadder(base));assert.equal(state.world.streetball?.paidEntry,undefined);
  const merch=readStreetballMerch(state);assert.equal(merch.rep,2);assert.equal(merch.clout,0);
  assert.deepEqual(merch.items.filter(d=>d.unlocked).map(d=>d.id),[drop]);
  assert.deepEqual(merch.equipped,{sneakers:equipped?drop:null,apparel:null});
  assert.equal(state.profile.avatar.drip.sneakers,'original');
 }
 async function identity(previousRig=null){
  await page.waitForFunction(previous=>{
   const session=window.__TGG_WORLD__?.session,body=session?.debugBody?.();
   return session?.playerIdentity?.status==='licensed'&&body?.visible&&body?.visibleSkinnedMeshes>0&&body?.visibleTriangles>0&&(!previous||body.rigId!==previous);
  },previousRig);
  await neutral();
  const observed=await page.evaluate(()=>({identity:window.__TGG_WORLD__.session.playerIdentity,body:window.__TGG_WORLD__.session.playerBody,rig:window.__TGG_WORLD__.session.debugBody(),sculpt:window.__TGG_WORLD__.session.debugAvatarBodySculpt(),character:window.__TGG_WORLD__.session.characterPath()}));
  assert.ok(observed.character.isAuthored);assert.ok(observed.rig.visible&&observed.rig.visibleSkinnedMeshes>0);
  return observed;
 }
 // Raw screen captures remain unretouched. Read the same predeclared shoe
 // region (x448..521, y420..464) of each actual 970x690 frame. The region was
 // identified from the previous exact normal-controller Kicks route screenshots.
 // Detached canvas decodes the screenshot bytes only, never alters the live scene.
 const screenRegion={x:448,y:420,w:74,h:45};
 async function viewedFootwear(label,prior=null){
  const observed=await identity(prior?.rig.rigId??null);
  // Observe consecutive naturally settled camera frames; no pose or camera writes.
  await page.evaluate(async()=>{
   const session=window.__TGG_WORLD__.session,began=performance.now();let previous=session.debugPose().camera,stable=0;
   while(stable<8){
    await new Promise(requestAnimationFrame);const next=session.debugPose().camera;
    stable=Math.hypot(next.x-previous.x,next.y-previous.y,next.z-previous.z)<=.015?stable+1:0;previous=next;
    if(performance.now()-began>30000)throw Error('Footwear capture camera did not settle');
   }
  });
  const position=await pose();
  const png=await page.screenshot({path:out+'/'+label+'.png'});
  const pixel=await page.evaluate(async({base64,region})=>{
    const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();
    if(img.naturalWidth!==970||img.naturalHeight!==690)throw Error('Unexpected capture dimensions');
    const canvas=new OffscreenCanvas(region.w,region.h),ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,region.x,region.y,region.w,region.h,0,0,region.w,region.h);
    const data=ctx.getImageData(0,0,region.w,region.h).data;
    let teal=0,lime=0;const locations={teal:[],lime:[]};
    for(let p=0;p<data.length;p+=4){
      const [r,g,b]=data.subarray(p,p+3),x=region.x+(p/4)%region.w,y=region.y+Math.floor(p/4/region.w);
      if(g-r>=12&&b-r>=8&&g>=b-15&&g>=40&&b>=30){teal++;locations.teal.push([x,y,r,g,b]);}
      if(g-r>=2&&g-b>=25&&r-b>=15&&g>=90&&r>=70){lime++;locations.lime.push([x,y,r,g,b]);}
    }
    return {width:img.naturalWidth,height:img.naturalHeight,teal,lime,locations};
  },{base64:png.toString('base64'),region:screenRegion});
  return {label,identity:observed,pose:position,pixel};
 }
 function matched(reference,actual){
  const a=reference.pose.player,b=actual.pose.player;
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.12,JSON.stringify({a,b}));
  const c=reference.pose.camera,d=actual.pose.camera;
  assert.ok(Math.hypot(c.x-d.x,c.y-d.y,c.z-d.z)<.40,JSON.stringify({c,d}));
  assert.equal(actual.identity.body,reference.identity.body);assert.deepEqual(actual.identity.sculpt,reference.identity.sculpt);
  assert.equal(actual.identity.rig.visibleTriangles,reference.identity.rig.visibleTriangles);
  assert.equal(actual.identity.rig.visibleSkinnedMeshes,reference.identity.rig.visibleSkinnedMeshes);
 }
 function earnedVisible(original,actual){
  assert.ok(actual.pixel.teal>=original.pixel.teal+8&&actual.pixel.lime>=original.pixel.lime+2,
    'Actual teal/lime footwear pixel proof missing '+JSON.stringify({original:{teal:original.pixel.teal,lime:original.pixel.lime},actual:{teal:actual.pixel.teal,lime:actual.pixel.lime}}));
 }
 function originalVisible(original,actual){
  assert.ok(actual.pixel.teal<=original.pixel.teal+3&&actual.pixel.lime<=original.pixel.lime+3,'Unequip did not restore original footprint colors');
 }
 async function openShop(){
  await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('808 Kicks'));
  await press(2,()=>!!document.querySelector('dialog.streetball-boutique[open]'));
  const view=await page.evaluate(()=>{const d=document.querySelector('dialog.streetball-boutique[open]');return {text:d.innerText,cards:[...d.querySelectorAll('[data-drop-id]')].map(c=>({id:c.dataset.dropId,text:c.innerText,buttons:[...c.querySelectorAll('button')].map(b=>b.getAttribute('aria-label'))}))};});
  assert.match(view.text,/Nothing is bought/);assert.match(view.text,/Court rep 2.*Label clout 0/);
  assert.equal(view.cards.length,6);assert.equal(view.cards.filter(c=>c.buttons.length===1).length,1);
  const first=view.cards.find(c=>c.id===drop);assert.match(first.text,/Unlocked|Equipped/);
  assert.ok(view.cards.filter(c=>c.id!==drop).every(c=>c.buttons.length===0&&c.text.includes('Locked')));
  return view;
 }
 async function closeShop(){await target('^Close$',shop);await press(0,()=>!document.querySelector('dialog.streetball-boutique[open]'));}
 async function gearAction(equip){
  const action=equip?'Equip':'Unequip',next=equip?'Unequip':'Equip';
  await target('^'+action+' Chester Court Lows$',shop);
  await press(0,({next,equip})=>!!document.querySelector('dialog.streetball-boutique[open] [aria-label="'+next+' Chester Court Lows"]')&&
    (window.__TGG_WORLD__.save.world.streetballMerch?.equipped?.sneakers??null)===(equip?'chester-court-lows':null),{next,equip});
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),initial=(await pose()).player;assert.equal(before.profile.cash,1466);assert.equal(before.profile.reputation,18);
 assert.ok(Math.hypot(initial.x-frontage.x,initial.z-frontage.z)<.22);assert.equal(readStreetball(before).settled[0],'chester:3v3:161anfz');assert.equal(chesterParkLadder(before).losses,1);
 invariants(before,before,false);const approach=await walk('kicks-frontage-to-native-marker',marker.x,marker.z,.24,true,[frontage,marker]);
 const initialRig=await identity();report.render={};
 const original=await viewedFootwear('original-render');report.render.original=original;
 report.initialMenu=await openShop();await page.screenshot({path:out+'/one-earned-five-locked.png'});
 await closeShop();invariants(await read(),before,false);
 const afterClose=await viewedFootwear('closed-without-change');report.render.cancel=afterClose;matched(original,afterClose);originalVisible(original,afterClose);
 await openShop();await gearAction(true);await page.screenshot({path:out+'/equipped-menu.png'});await closeShop();
 invariants(await read(),before,true);
 const equipped=await viewedFootwear('equipped-actual-render',original.identity);report.render.equipped=equipped;matched(original,equipped);earnedVisible(original,equipped);
 await openShop();await gearAction(false);await closeShop();invariants(await read(),before,false);
 const unequipped=await viewedFootwear('unequipped-actual-render',equipped.identity);report.render.unequipped=unequipped;matched(original,unequipped);originalVisible(original,unequipped);
 await openShop();await gearAction(true);await closeShop();invariants(await read(),before,true);
 const reequipped=await viewedFootwear('reequipped-actual-render',unequipped.identity);report.render.reequipped=reequipped;matched(original,reequipped);earnedVisible(original,reequipped);
 await walk('kicks-native-marker-to-public-frontage',frontage.x,frontage.z,.12,true,[frontage,marker]);
 const returned=(await pose()).player;assert.ok(Math.hypot(returned.x-frontage.x,returned.z-frontage.z)<.2);
 const outside=await viewedFootwear('public-return-earned-footwear');report.render.outside=outside;earnedVisible(original,outside);
 invariants(await read(),before,true);
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read(),restoredPose=(await pose()).player;invariants(restored,before,true);
 assert.ok(Math.hypot(restoredPose.x-returned.x,restoredPose.z-returned.z)<.22,JSON.stringify({returned,restoredPose}));
 const continued=await viewedFootwear('continued-earned-footwear');report.render.continued=continued;matched(outside,continued);earnedVisible(original,continued);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.ok(walked.every(w=>w.capsuleSamples>0&&w.maxStep<=.13&&w.minY>=.04&&w.maxY<=.13));
 Object.assign(report,{actualBrowser:true,beforeCash:before.profile.cash,afterCash:restored.profile.cash,careerRep:restored.profile.reputation,courtRep:readStreetball(restored).rep,ladder:chesterParkLadder(restored),actualEarnedShoe:readStreetballMerch(restored).equipped.sneakers,initial,approach,returned,restoredPose,walked,screenRegion,controllerFocus:trail,ordinarySaveUntouched:true,priorReceiptsPreserved:true,styleBoothUnchanged:true,continued:true,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS actual earned Chester Court Lows '+JSON.stringify({cash:restored.profile.cash,careerRep:restored.profile.reputation,courtRep:readStreetball(restored).rep,ladder:report.ladder,actualEarnedShoe:report.actualEarnedShoe,tealLime:Object.fromEntries(Object.entries(report.render).map(([k,v])=>[k,[v.pixel.teal,v.pixel.lime]])),continued:true,walked}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
