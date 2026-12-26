/** Authored Tasha Barber Mirror Check. Post-Local Set receipts and the public frontage are fixture only; subsequent movement and purchases use normal synthetic Xbox input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-mirror-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Mirror QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=12;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

const sceneId='scene-neighborhood',frontage={x:803,z:27.5},marker={x:805.2,z:24},paid={x:803,z:22.65},encounter='tgg-cast-1086:tasha-barber';
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.082,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Authored fictional Tasha Mirror Check using actual loaded and drawn hairstyle previews; no haircut or payment',seeded:['Moving Day','five earlier Local Set receipts and reward','distinct authored textured-crop style','open-hour public frontage pose only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester barber QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__barberPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__barberPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__barberPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__barberPad.buttons[index];let timer;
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
     const session=window.__TGG_WORLD__.session,pad=window.__barberPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
     const nearest=p=>Math.min(...corridor.slice(1).map((b,i)=>{const a=corridor[i],dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)}));
     try{for(;;){
       const cur=session.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
       if(corridor){const offset=nearest(cur);maxOffset=Math.max(maxOffset,offset);if(offset>.33)throw Error('Player capsule leaves 1.50m marked route '+JSON.stringify({id,cur,offset}));}
       if(id.startsWith('main-zebra-crossing')||corridor){
        const live=session.debugState,boxes=[...(live.chesterLaneBodies||[])];
        const bus=session.debugChesterBus?.();if(bus){const x=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,z=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-x,maxX:bus.x+x,minZ:bus.z-z,maxZ:bus.z+z,tag:'local-bus'});}
        if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))throw Error('Traffic contact during actual zebra walk');
       }
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }



 const prompt=copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy);
 const menu='.w-dialogue:not([hidden])';
 const studio='.w-avatar-studio.is-live-wardrobe[aria-label="Mirror Check"]';
 const openMenu=async()=>{await prompt('Talk to Tasha Barber');await press(2,()=>!!document.querySelector('.w-dialogue:not([hidden])'));await page.getByText('Tasha Barber',{exact:true}).last().waitFor();};
 async function select(copy){const scope=(await page.locator(menu).getAttribute('data-pad-choice'))!==null?menu:null;await target(copy,scope);}
 async function choose(copy){await select(copy);await press(0,()=>!document.querySelector('.w-dialogue:not([hidden])'));}
 function state(raw){return raw.world.life?.carolinasCast1086??{active:null,completed:{},redeemed:{}};}
 function invariant(now,base){assert.deepEqual(now.profile,base.profile);assert.deepEqual(now.progress,base.progress);for(const k of ['garage','entry','story','chesterCareerRoute'])assert.deepEqual(now.world[k],base.world[k],k);}
 function noReceipt(raw){assert.notEqual(state(raw).completed?.[encounter],true);assert.notEqual(state(raw).redeemed?.[encounter],true);}
 async function openMirror(){
  await openMenu();await choose('^Open style preview$');
  await page.locator(studio).waitFor();
  await page.waitForFunction(()=>document.querySelector('.w-avatar-studio[aria-label="Mirror Check"]')?.dataset.mirrorRendered!==undefined);
  assert.equal(await page.locator(studio+' #studio-save').count(),0);
  assert.equal(await page.locator(studio+' .w-studio-look-save').count(),0);
  assert.deepEqual((await page.locator(studio+' [data-drip-id]').evaluateAll(es=>es.map(e=>e.dataset.dripId))).sort(),['short-locs','textured-crop','wave-fade']);
  assert.equal(await page.locator(studio+' canvas').count(),1);
 }
 async function renderLook(label,id,file){
  const prior=Number(await page.locator(studio).getAttribute('data-mirror-frame'));
  await target('^'+label+'
  await page.waitForFunction(()=>document.querySelector('.is-live-wardrobe .w-studio-status')?.textContent.includes('Casual Man · CC0'));
  assert.equal(await page.locator(studio+' [data-drip-id="'+id+'"]').getAttribute('aria-pressed'),'true');
  await page.screenshot({path:out+'/'+file+'.png'});
 }
 async function closeMirror(){await target('^Close preview$',studio);await press(0,()=>!document.querySelector('.w-avatar-studio[aria-label="Mirror Check"]'));}
 function near(p,q,tolerance=.35){return Math.hypot(p.x-q.x,p.z-q.z)<tolerance;}
 async function identity(){
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity.status==='licensed');
  return page.evaluate(()=>({identity:window.__TGG_WORLD__.session.playerIdentity,body:window.__TGG_WORLD__.session.playerBody,sculpt:window.__TGG_WORLD__.session.debugAvatarBodySculpt()}));
 }
 const sampleGround=()=>page.evaluate(({frontage,marker})=>{
   const session=window.__TGG_WORLD__.session,colliders=session.debugColliders,samples=[],blocked=[];
   const n=Math.ceil(Math.hypot(marker.x-frontage.x,marker.z-frontage.z)/.2);
   for(let i=0;i<=n;i++){
    const t=i/n,x=frontage.x+(marker.x-frontage.x)*t,z=frontage.z+(marker.z-frontage.z)*t,g=session.debugGroundAt(x,z);
    samples.push({x,z,ground:g});
    const solids=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+.39>c.minX&&x-.39<c.maxX&&z+.39>c.minZ&&z-.39<c.maxZ);
    if(solids.length)blocked.push({x,z,tags:solids.map(c=>c.tag)});
   }
   return {samples,blocked};
 },{frontage,marker});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),beforePose=(await pose()).player;
 assert.ok(near(beforePose,frontage));assert.equal(before.profile.cash,1436);assert.equal(before.profile.reputation,13);assert.equal(before.profile.avatar.drip.hair,'textured-crop');
 assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,5);
 report.ground=await sampleGround();
 assert.ok(report.ground.samples.every(s=>Number.isFinite(s.ground?.top)));
 assert.deepEqual(report.ground.blocked,[]);
 report.beforeIdentity=await identity();
 await walk('frontage-to-tasha',marker.x,marker.z,.24,true);
 const atTasha=(await pose()).player;
 await openMenu();await page.screenshot({path:out+'/tasha-offer.png'});
 await choose('^Leave$');invariant(await read(),before);noReceipt(await read());
 await openMenu();await choose('^Compare two looks$');noReceipt(await read());
 await openMirror();await renderLook('Wave fade','wave-fade','first-attempt-one-style');
 noReceipt(await read());assert.equal(state(await read()).active?.step,1);invariant(await read(),before);await closeMirror();
 await openMenu();await choose('^Cancel this practice$');
 assert.equal(state(await read()).active,null);noReceipt(await read());invariant(await read(),before);
 await openMenu();await choose('^Compare two looks$');await openMirror();
 await renderLook('Wave fade','wave-fade','preview-wave-fade');noReceipt(await read());
 await renderLook('Wave fade','wave-fade','repeat-same-style');noReceipt(await read());
 await renderLook('Short loc cleanup','short-locs','preview-short-locs');
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.life?.carolinasCast1086?.redeemed?.[id]===true,encounter);
 const earned=await read();invariant(earned,before);assert.deepEqual(state(earned),{active:null,completed:{[encounter]:true},redeemed:{[encounter]:true}});
 await closeMirror();
 await openMenu();assert.equal(await page.getByRole('button',{name:'Compare two looks',exact:true}).count(),0);
 await choose('^Review your mirror check$');assert.deepEqual(state(await read()),state(earned));
 await walk('tasha-to-paid-barber',paid.x,paid.z,.24,true);
 await prompt('Chester Barbershop');await press(2,()=>!!document.querySelector('.w-dialogue:not([hidden])'));
 await page.getByRole('dialog',{name:'Conversation'}).getByText('Wave fade · $24',{exact:true}).waitFor();
 await page.screenshot({path:out+'/unchanged-paid-barber.png'});await choose('^Leave$');
 invariant(await read(),before);assert.deepEqual(state(await read()),state(earned));
 await walk('paid-barber-to-public-frontage',frontage.x,frontage.z,.24,true);
 const returned=(await pose()).player;assert.ok(near(returned,frontage));
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=(await pose()).player;assert.ok(near(restored,returned,.40));
 const final=await read();invariant(final,before);assert.deepEqual(state(final),state(earned));
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 Object.assign(report,{beforeCash:before.profile.cash,afterCash:final.profile.cash,style:final.profile.avatar.drip.hair,receipt:state(final),firstAttemptCancelled:true,distinctRenderedStyles:['wave-fade','short-locs'],duplicateBlocked:true,paidBarberUnchanged:true,atTasha,returned,restored,continued:true,ordinarySaveUntouched:true,walked,distance:walked.reduce((sum,w)=>sum+w.distance,0),controllerFocus:trail,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS authored Tasha Mirror Check '+JSON.stringify({distance:report.distance,cash:report.afterCash,retainedStyle:report.style,receipt:report.receipt,continued:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
,studio);
  await press(0,({id,prior})=>{const p=document.querySelector('.w-avatar-studio[aria-label="Mirror Check"]');return p?.dataset.mirrorRendered===id&&Number(p.dataset.mirrorFrame)>prior;},{id,prior});
  await page.waitForFunction(()=>document.querySelector('.is-live-wardrobe .w-studio-status')?.textContent.includes('Casual Man · CC0'));
  assert.equal(await page.locator(studio+' [data-drip-id="'+id+'"]').getAttribute('aria-pressed'),'true');
  await page.screenshot({path:out+'/'+file+'.png'});
 }
 async function closeMirror(){await target('^Close preview$',studio);await press(0,()=>!document.querySelector('.w-avatar-studio[aria-label="Mirror Check"]'));}
 function near(p,q,tolerance=.35){return Math.hypot(p.x-q.x,p.z-q.z)<tolerance;}
 async function identity(){
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity.status==='licensed');
  return page.evaluate(()=>({identity:window.__TGG_WORLD__.session.playerIdentity,body:window.__TGG_WORLD__.session.playerBody,sculpt:window.__TGG_WORLD__.session.debugAvatarBodySculpt()}));
 }
 const sampleGround=()=>page.evaluate(({frontage,marker})=>{
   const session=window.__TGG_WORLD__.session,colliders=session.debugColliders,samples=[],blocked=[];
   const n=Math.ceil(Math.hypot(marker.x-frontage.x,marker.z-frontage.z)/.2);
   for(let i=0;i<=n;i++){
    const t=i/n,x=frontage.x+(marker.x-frontage.x)*t,z=frontage.z+(marker.z-frontage.z)*t,g=session.debugGroundAt(x,z);
    samples.push({x,z,ground:g});
    const solids=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+.39>c.minX&&x-.39<c.maxX&&z+.39>c.minZ&&z-.39<c.maxZ);
    if(solids.length)blocked.push({x,z,tags:solids.map(c=>c.tag)});
   }
   return {samples,blocked};
 },{frontage,marker});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),beforePose=(await pose()).player;
 assert.ok(near(beforePose,frontage));assert.equal(before.profile.cash,1436);assert.equal(before.profile.reputation,13);assert.equal(before.profile.avatar.drip.hair,'textured-crop');
 assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,5);
 report.ground=await sampleGround();
 assert.ok(report.ground.samples.every(s=>Number.isFinite(s.ground?.top)));
 assert.deepEqual(report.ground.blocked,[]);
 report.beforeIdentity=await identity();
 await walk('frontage-to-tasha',marker.x,marker.z,.24,true);
 const atTasha=(await pose()).player;
 await openMenu();await page.screenshot({path:out+'/tasha-offer.png'});
 await choose('^Leave$');invariant(await read(),before);noReceipt(await read());
 await openMenu();await choose('^Compare two looks$');noReceipt(await read());
 await openMirror();await renderLook('Wave fade','wave-fade','first-attempt-one-style');
 noReceipt(await read());invariant(await read(),before);await closeMirror();
 await openMenu();await choose('^Cancel this practice$');
 assert.equal(state(await read()).active,null);noReceipt(await read());invariant(await read(),before);
 await openMenu();await choose('^Compare two looks$');await openMirror();
 await renderLook('Wave fade','wave-fade','preview-wave-fade');noReceipt(await read());
 await renderLook('Short loc cleanup','short-locs','preview-short-locs');
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.life?.carolinasCast1086?.redeemed?.[id]===true,encounter);
 const earned=await read();invariant(earned,before);assert.deepEqual(state(earned),{active:null,completed:{[encounter]:true},redeemed:{[encounter]:true}});
 await closeMirror();
 await openMenu();assert.equal(await page.getByRole('button',{name:'Compare two looks',exact:true}).count(),0);
 await choose('^Review your mirror check$');assert.deepEqual(state(await read()),state(earned));
 await walk('tasha-to-paid-barber',paid.x,paid.z,.24,true);
 await prompt('Chester Barbershop');await press(2,()=>!!document.querySelector('.w-dialogue:not([hidden])'));
 await page.getByRole('dialog',{name:'Conversation'}).getByText('Wave fade · $24',{exact:true}).waitFor();
 await page.screenshot({path:out+'/unchanged-paid-barber.png'});await choose('^Leave$');
 invariant(await read(),before);assert.deepEqual(state(await read()),state(earned));
 await walk('paid-barber-to-public-frontage',frontage.x,frontage.z,.24,true);
 const returned=(await pose()).player;assert.ok(near(returned,frontage));
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=(await pose()).player;assert.ok(near(restored,returned,.40));
 const final=await read();invariant(final,before);assert.deepEqual(state(final),state(earned));
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 Object.assign(report,{beforeCash:before.profile.cash,afterCash:final.profile.cash,style:final.profile.avatar.drip.hair,receipt:state(final),firstAttemptCancelled:true,distinctRenderedStyles:['wave-fade','short-locs'],duplicateBlocked:true,paidBarberUnchanged:true,atTasha,returned,restored,continued:true,ordinarySaveUntouched:true,walked,distance:walked.reduce((sum,w)=>sum+w.distance,0),controllerFocus:trail,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS authored Tasha Mirror Check '+JSON.stringify({distance:report.distance,cash:report.afterCash,retainedStyle:report.style,receipt:report.receipt,continued:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
