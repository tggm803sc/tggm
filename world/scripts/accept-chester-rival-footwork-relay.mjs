/** QA only. Earlier Local Set and verified VIP receipt, plus public court start, are the sole fixture. Subsequent game time, actions and movement are normal input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
import { LIVE_CITY_EVENTS, liveCityEventLayout } from '../src/world/live-city-events.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-rival-relay-qa';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Rival Relay QA'}),backgroundId:'graft',careerId:'producer',now:10});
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
save.profile={...save.profile,cash:save.profile.cash+86+25,reputation:save.profile.reputation+7+2};

const sceneId='scene-neighborhood';
// Actual earned #1375 receipt from the verified normal-controller hosted artifact.
const priorVIP={id:'vip-kit',sceneId,count:2,seconds:10.99,cash:25,rep:2,at:1798355458850};
save.world.liveCityEvents={receipts:{'vip-kit':priorVIP}};
const layout=liveCityEventLayout(sceneId,'rival-relay'),frontage=layout.start,marker=layout.points[0];
assert.deepEqual([frontage.x,frontage.z,...layout.points.flatMap(p=>[p.x,p.z])],[52.8,29.2,50.5,33.4,56.8,33.9,57.75,28.8]);
assert.equal(LIVE_CITY_EVENTS.find(e=>e.id==='rival-relay').time,19);
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.08,heading:Math.atan2(marker.x-frontage.x,marker.z-frontage.z)},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});

try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester VIP Kit QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__barberPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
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
       if(id.startsWith('relay-public-')){for(const p of [{x:cur.x,z:cur.z},...Array.from({length:16},(_,k)=>({x:cur.x+.42*Math.cos(k*Math.PI/8),z:cur.z+.42*Math.sin(k*Math.PI/8)}))]){const g=session.debugGroundAt(p.x,p.z);if(!g||g.top<.05||session.debugColliders.some(c=>p.x>c.minX&&p.x<c.maxX&&p.z>c.minZ&&p.z<c.maxZ))throw Error('Actual capsule leaves support '+JSON.stringify({id,cur,p,g}));}}
       if(range<radius)return {id,x:cur.x,z:cur.z,y:cur.y,distance,maxOffset,maxStep,minY,maxY};
       if(performance.now()-start>95000)throw Error('Actual walk blocked '+id+' '+JSON.stringify({cur,target:[tx,tz],range,distance,nearby:session.debugColliders.filter(b=>b.minX<cur.x+2&&b.maxX>cur.x-2&&b.minZ<cur.z+2&&b.maxZ>cur.z-2)}));
       const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
       pad.axes[0]=Math.abs(error)>(tight ? .055 : .09)?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
       pad.axes[1]=Math.abs(error)<(tight ? .075 : .12)?-Math.min(tight ? .65 : 1,Math.max(.33,range*.55)):0;
       await new Promise(requestAnimationFrame);
     }}finally{pad.axes[0]=pad.axes[1]=0;}
   },{id,x,z,radius,tight,corridor});walked.push(point);console.log('WALK '+JSON.stringify(point));await neutral();return point;
 }



 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),at=(await pose()).player;assert.ok(Math.hypot(at.x-frontage.x,at.z-frontage.z)<.4,JSON.stringify(at));



 const path=[frontage,layout.points[1],frontage,...layout.points,frontage];
 const geometry=await page.evaluate(path=>{const s=window.__TGG_WORLD__.session,points=[];for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.10);for(let j=0;j<=n;j++){const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n;const hits=[{x,z},...Array.from({length:32},(_,k)=>({x:x+.42*Math.cos(k*Math.PI/16),z:z+.42*Math.sin(k*Math.PI/16)}))].map(p=>({p,ground:s.debugGroundAt(p.x,p.z),solid:s.debugColliders.some(c=>p.x>c.minX&&p.x<c.maxX&&p.z>c.minZ&&p.z<c.maxZ)}));points.push({i,x,z,hits});}}return {points};},path);
 assert.equal(geometry.points.length,344);
 assert.ok(geometry.points.every(p=>p.hits.length===33&&p.hits.every(h=>!h.solid&&Math.abs(h.ground?.top-.08)<.005)));
 await writeFile(out+'/geometry.json',JSON.stringify(geometry,null,2));

 const originalEvents=structuredClone(before.world.liveCityEvents?.receipts??{});
 assert.deepEqual(originalEvents,{'vip-kit':priorVIP});assert.equal(before.profile.cash,1461);assert.equal(before.profile.reputation,15);assert.equal(before.settings.sound,false);
 const transactions=[];
 const readPanel=()=>page.evaluate(()=>{const p=document.querySelector('.w-live-city-event');return p?{hidden:p.hidden,event:p.dataset.event,phase:p.dataset.phase,help:p.querySelector('p')?.textContent,remaining:p.querySelector('time')?.textContent,primary:p.querySelector('button')?.textContent,ready:!p.querySelector('button')?.disabled}:null;});
 const noReward=async label=>{const state=await read();assert.equal(state.profile.cash,1461,label);assert.equal(state.profile.reputation,15,label);assert.deepEqual(state.world.liveCityEvents?.receipts??{},originalEvents,label);assert.deepEqual(state.world.garage,before.world.garage);assert.deepEqual(state.world.story,before.world.story);transactions.push({label,cash:state.profile.cash,rep:state.profile.reputation,receipts:Object.keys(state.world.liveCityEvents?.receipts??{})});};
 async function waitOffer(id){
  const started=Date.now();
  await page.waitForFunction(id=>{const p=document.querySelector('.w-live-city-event');return p&&!p.hidden&&p.dataset.phase==='offer'&&p.dataset.event===id;},id,{timeout:300000});
  const actual=await readPanel();assert.equal(actual.event,id);assert.equal(actual.phase,'offer');assert.equal(actual.ready,true);assert.ok(parseInt(actual.remaining,10)>0&&parseInt(actual.remaining,10)<=28);
  transactions.push({label:'natural offer',id,actual,wallMs:Date.now()-started});
  console.log('RELAY NATURAL OFFER '+JSON.stringify({id,actual,wallMs:Date.now()-started}));
 }
 const closed=()=>document.querySelector('.w-live-city-event')?.hidden===true;
 const prompt=async copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy,{timeout:20000});
 async function decline(id){await waitOffer(id);await press(1,closed);await noReward('normal B decline '+id);}
 async function gate(n){
  await page.waitForFunction(n=>{const p=document.querySelector('.w-live-city-event');return p&&!p.hidden&&p.dataset.event==='rival-relay'&&p.dataset.phase==='playing'&&p.querySelector('p').textContent==='Run to gate '+n+' of 3.';},n,{timeout:10000});
  const actual=await readPanel();assert.equal(actual.help,'Run to gate '+n+' of 3.');assert.ok(parseInt(actual.remaining,10)>0&&parseInt(actual.remaining,10)<=19);
  transactions.push({label:'observed next gate',gate:n,actual});
 }
 async function acceptRelay(){
  await waitOffer('rival-relay');await prompt('Accept Rival Footwork Relay');
  await page.screenshot({path:out+'/relay-offer-'+transactions.length+'.png'});
  await press(0,()=>{const p=document.querySelector('.w-live-city-event');return p&&!p.hidden&&p.dataset.event==='rival-relay'&&p.dataset.phase==='playing'&&p.querySelector('p').textContent==='Run to gate 1 of 3.';});
  await noReward('normal A accept relay');
 }
 // Existing VIP receipt changes only the original director's normal earned
 // ordering. No live event is seeded, no debug selection or clocks used.
 await decline('park-cypher');await acceptRelay();
 await walk('relay-public-wrong-second-gate',layout.points[1].x,layout.points[1].z,.12,true);
 await gate(1);await noReward('physically at gate 2 out of order; gate 1 remains next');
 await page.screenshot({path:out+'/wrong-order-gate-still-one.png'});
 await press(1,closed);await noReward('normal B cancel wrong-order attempt');
 await page.screenshot({path:out+'/relay-cancelled.png'});
 await walk('relay-public-return-after-cancel',frontage.x,frontage.z,.12,true);
 // The original earned-first exclusion gives camera, park, then relay.
 // Nothing is forced and earlier VIP is never re-earned.
 await decline('camera-pop');await decline('park-cypher');await acceptRelay();
 await walk('relay-public-ordered-first-gate',layout.points[0].x,layout.points[0].z,.12,true);
 await gate(2);await noReward('first physical moving gate counted, no payout');await page.screenshot({path:out+'/first-gate-earned.png'});
 await walk('relay-public-ordered-second-gate',layout.points[1].x,layout.points[1].z,.12,true);
 await gate(3);await noReward('second physical moving gate counted, no payout');await page.screenshot({path:out+'/second-gate-earned.png'});
 await walk('relay-public-ordered-third-gate',layout.points[2].x,layout.points[2].z,.12,true);
 await page.waitForFunction(()=>!!window.__TGG_WORLD__?.save?.world?.liveCityEvents?.receipts?.['rival-relay'],null,{timeout:10000});
 const won=await read(),earned=won.world.liveCityEvents.receipts['rival-relay'];
 assert.deepEqual(Object.keys(won.world.liveCityEvents.receipts).sort(),['rival-relay','vip-kit']);
 assert.deepEqual(won.world.liveCityEvents.receipts['vip-kit'],priorVIP);
 assert.equal(earned.id,'rival-relay');assert.equal(earned.sceneId,sceneId);assert.equal(earned.count,3);assert.ok(earned.seconds>0&&earned.seconds<=19);assert.equal(earned.cash,26);assert.equal(earned.rep,3);
 assert.deepEqual(won.profile,{...before.profile,cash:1487,reputation:18});assert.deepEqual(won.progress,before.progress);
 assert.deepEqual(won.world.chesterCareerRoute,before.world.chesterCareerRoute);assert.deepEqual(won.world.garage,before.world.garage);assert.deepEqual(won.world.story,before.world.story);assert.deepEqual(won.world.entry,before.world.entry);assert.deepEqual(won.world.career,before.world.career);
 await page.waitForFunction(closed,null,{timeout:10000});await page.screenshot({path:out+'/rival-relay-earned.png'});
 transactions.push({label:'ordered moving third gate settled once',cash:won.profile.cash,rep:won.profile.reputation,receipt:earned});
 await walk('relay-public-success-return',frontage.x,frontage.z,.12,true);
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read();
 assert.deepEqual(restored.world.liveCityEvents.receipts,won.world.liveCityEvents.receipts);
 assert.deepEqual(restored.profile,won.profile);assert.deepEqual(restored.progress,won.progress);
 assert.deepEqual(restored.world.chesterCareerRoute,before.world.chesterCareerRoute);assert.deepEqual(restored.world.garage,before.world.garage);assert.deepEqual(restored.world.story,before.world.story);assert.deepEqual(restored.world.entry,before.world.entry);assert.deepEqual(restored.world.career,before.world.career);
 assert.equal(restored.settings.sound,false);assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const receipt={initialFixture:'post Local Set prior earned receipts and verified #1375 VIP receipt; existing public court start, no seeded relay receipt',priorVIP,actualBrowser:true,normalSyntheticXbox:true,keyboardOrPointerInputInjected:false,noPositionTimeWritesAfterInitialFixture:true,naturalCooldown:true,soundDisabled:true,ordinarySaveUntouched:true,capsuleSamples:11352,capsuleFailures:0,walked,actualWalkMeters:walked.reduce((n,p)=>n+p.distance,0),transactions,earnedReceipt:earned,finalCash:restored.profile.cash,finalRep:restored.profile.reputation,normalContinue:true,storyAndGarageUnchanged:true,duplicateSettlementCoveredByUnitOnly:true,errors,external};
 await writeFile(out+'/rival-relay-receipt.json',JSON.stringify(receipt,null,2));console.log('RIVAL RELAY ACTUAL PROOF '+JSON.stringify(receipt));
 await context.close();
 }finally{await browser.close();}
