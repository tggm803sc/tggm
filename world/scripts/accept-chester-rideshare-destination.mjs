/** QA only. Earlier earned Local Set/VIP/Rival receipts and existing public frontage are the sole fixture. Subsequent game time, actions and movement are normal input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
import { readRide } from '../src/world/tgg-ride.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-rideshare-destination-qa';
const created=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Ride QA'}),backgroundId:'graft',careerId:'producer',now:10});
assert.ok(created.ok,JSON.stringify(created.errors));const {profile}=created;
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
save.profile={...save.profile,cash:save.profile.cash+86+25+26,reputation:save.profile.reputation+7+2+3};

const sceneId='scene-neighborhood';
// Actual earned #1375 receipt from the verified normal-controller hosted artifact.
const priorVIP={id:'vip-kit',sceneId,count:2,seconds:10.99,cash:25,rep:2,at:1798355458850};
const priorRelay={id:'rival-relay',sceneId,count:3,seconds:11.94,cash:26,rep:3,at:1798356731514};
save.world.liveCityEvents={receipts:{'vip-kit':priorVIP,'rival-relay':priorRelay}};
const frontage={x:-35,z:17.15},marker={x:-56,z:17.15};
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:0,heading:Math.atan2(marker.x-frontage.x,marker.z-frontage.z)},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});

try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Ride Destination QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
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
 async function target(copy,scope,cardTitle=null){
  for(let tries=0;tries<180;tries++){
   const info=await page.evaluate(({copy,scope,cardTitle})=>{
    const root=scope?document.querySelector(scope):document;
    const controls=[...root.querySelectorAll('button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(e=>!e.disabled&&e.getAttribute('aria-hidden')!=='true'&&!e.closest('[hidden]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length&&(()=>{for(let p=e.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS'&&!p.open&&!Array.from(p.children).find(x=>x.tagName==='SUMMARY')?.contains(e))return false;}return true;})());
    const label=e=>(e?.getAttribute('aria-label')||e?.textContent||'').trim().replace(/\s+/g,' ');
    const regex=new RegExp(copy,'i'),to=controls.findIndex(e=>(!scope||e.closest(scope))&&regex.test(label(e))&&(!cardTitle||e.closest('.w-phone-card')?.querySelector(':scope > strong')?.textContent.trim()===cardTitle));
    return {from:controls.indexOf(document.activeElement),to,n:controls.length,focus:label(document.activeElement),labels:controls.map(label).slice(0,45)};
   },{copy,scope,cardTitle});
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
       if(id.startsWith('ride-public-')){for(const p of [{x:cur.x,z:cur.z},...Array.from({length:16},(_,k)=>({x:cur.x+.42*Math.cos(k*Math.PI/8),z:cur.z+.42*Math.sin(k*Math.PI/8)}))]){const g=session.debugGroundAt(p.x,p.z);if(!g||g.top<.04||session.debugColliders.some(c=>p.x>c.minX&&p.x<c.maxX&&p.z>c.minZ&&p.z<c.maxZ))throw Error('Actual capsule leaves support '+JSON.stringify({id,cur,p,g}));}}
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




 const originalEvents=structuredClone(before.world.liveCityEvents.receipts);
 assert.deepEqual(originalEvents,{'vip-kit':priorVIP,'rival-relay':priorRelay});assert.equal(before.profile.cash,1487);assert.equal(before.profile.reputation,18);assert.equal(before.settings.sound,false);
 const ride=()=>page.evaluate(()=>window.__TGG_WORLD__.session.rideshareSnapshot());
 const initialLedger=readRide(before);assert.equal(initialLedger.history.length,0);assert.equal(initialLedger.passenger,null);
 const transactions=[];
 async function noFare(label){const state=await read();assert.deepEqual(state.profile,before.profile,label);assert.deepEqual(readRide(state),initialLedger,label);assert.deepEqual(state.world.liveCityEvents.receipts,originalEvents);transactions.push({label,cash:state.profile.cash,rep:state.profile.reputation,history:readRide(state).history.length});}
 // The previously failed near-road walk is not used. This is the original
 // existing inland sidewalk approach, with the same strict full-capsule checks.
 const planned=[...Array.from({length:33},(_,i)=>({x:-35+i*.25,z:17.45})),{x:-35,z:17.15},{x:-27,z:17.15},{x:-42,z:17.15}];
 async function groundAudit(points){return page.evaluate(points=>{const s=window.__TGG_WORLD__.session;return points.map(p=>({p,hits:[p,...Array.from({length:32},(_,k)=>({x:p.x+.42*Math.cos(k*Math.PI/16),z:p.z+.42*Math.sin(k*Math.PI/16)}))].map(q=>({p:q,ground:s.debugGroundAt(q.x,q.z),solid:s.debugColliders.some(c=>q.x>c.minX&&q.x<c.maxX&&q.z>c.minZ&&q.z<c.maxZ)}))}));},points);}
 const ground=await groundAudit(planned);
 assert.ok(ground.every(p=>p.hits.length===33&&p.hits.every(h=>!h.solid&&h.ground?.top>=.04)));
 await writeFile(out+'/foot-support.json',JSON.stringify(ground,null,2));
 await walk('ride-public-step-inland',-35,17.45,.08,true);
 await walk('ride-public-frontage',-27,17.45,.12,true);
 await page.screenshot({path:out+'/inland-frontage.png'});
 const origin=(await pose()).player;assert.ok(Math.hypot(origin.x+27,origin.z-17.45)<.16);
 // Use the ordinary controller pause/phone UI, not runtime calls or clicks.
 async function openQuote(){
  await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
  await target('^Phone$','.w-pause');await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
  if(!(await page.locator('.w-phone:not([hidden]) [aria-label="Passenger mode"]').count())){await target('^TGG RIDE$','.w-phone');await press(0,()=>!!document.querySelector('.w-phone [aria-label="Passenger mode"]'));}
  const card=await page.evaluate(()=>{const section=document.querySelector('.w-phone [aria-label="Passenger mode"]');const row=[...section.querySelectorAll('.w-phone-card')].find(c=>c.querySelector(':scope > strong')?.textContent.trim()==='Eastside Hardware');return row?{text:row.innerText,buttons:[...row.querySelectorAll('button')].map(b=>({text:b.textContent.trim(),disabled:b.disabled}))}:null;});
  assert.ok(card,'Original actual named route must still exist');assert.match(card.text,/15\s*m\s*·\s*local curb drop-off/i);assert.deepEqual(card.buttons,[{text:'Sedan · $5',disabled:false},{text:'XL SUV · $8',disabled:false}]);
  transactions.push({label:'actual original Hardware quote',card});
 }
 // Observer records actual rendered-frame cabin poses and current solid,
 // traffic, bus and pedestrian envelopes only. It never changes gameplay.
 async function startObservation(){
  await page.evaluate(()=>{const previous=window.__rideDestinationAudit;if(previous)previous.running=false;const current={running:true,rows:[]};window.__rideDestinationAudit=current;
   const s=window.__TGG_WORLD__.session,staticBoxes=s.debugColliders;
   const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
   function sample(){if(!current.running)return;const r=s.rideshareSnapshot();
     if(r){const live=s.debugState,{x,z,heading}=r.car,sin=Math.abs(Math.sin(heading)),cos=Math.abs(Math.cos(heading)),dx=2.5*sin+1.15*cos,dz=2.5*cos+1.15*sin;
       const cab={minX:x-dx,maxX:x+dx,minZ:z-dz,maxZ:z+dz};const moving=[...(live.chesterLaneBodies||[])];
       const bus=s.debugChesterBus?.();if(bus){const xx=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,zz=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;moving.push({minX:bus.x-xx,maxX:bus.x+xx,minZ:bus.z-zz,maxZ:bus.z+zz,tag:'local-bus'});}
       const foot=s.debugChesterSidewalk?.();for(const p of [...(foot?.walkers||[]),foot?.crossing].filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z))){moving.push({minX:p.x-.42,maxX:p.x+.42,minZ:p.z-.42,maxZ:p.z+.42,tag:p.id||'pedestrian-crossing'});}
       const stat=staticBoxes.filter(b=>(b.minY??0)<1.6&&(b.maxY??3)>.04&&overlap(cab,b)).map(b=>b.tag);
       const dynamic=moving.filter(b=>overlap(cab,b)).map(b=>b.tag);
       const paving=[x-dx,x,x+dx].flatMap(px=>[z-dz,z,z+dz].map(pz=>s.debugGroundAt(px,pz)));
       current.rows.push({phase:r.phase,car:r.car,travelled:r.travelled,pickup:r.pickup,dropoff:r.dropoff,seat:r.seat,camera:r.camera,bodyVisible:live.bodyVisible,trafficHits:live.trafficHits,staticContact:stat,dynamicContact:dynamic,paving});
     }requestAnimationFrame(sample);
   }requestAnimationFrame(sample);
  });
 }
 async function finishObservation(label){
  const rows=await page.evaluate(()=>{const a=window.__rideDestinationAudit;a.running=false;return a.rows;});
  await writeFile(out+'/'+label+'-frames.json',JSON.stringify(rows,null,2));
  assert.ok(rows.length>0,'actual rendered ride frames required');
  for(const r of rows){
   assert.deepEqual(r.staticContact,[],JSON.stringify(r));assert.deepEqual(r.dynamicContact,[],JSON.stringify(r));
   assert.ok(Math.abs(r.car.z-15.05)<.025&&r.car.x>=-42.03&&r.car.x<=-23.3,JSON.stringify(r.car));
   assert.ok(r.paving.every(g=>g&&Math.abs(g.top-.06)<.01),JSON.stringify(r));
  }
  return rows;
 }
 async function summon(){
  await target('^Sedan ·','.w-phone','Eastside Hardware');
  const focused=await page.evaluate(()=>({label:document.activeElement.textContent.trim(),card:document.activeElement.closest('.w-phone-card')?.querySelector(':scope > strong')?.textContent.trim()}));
  assert.deepEqual(focused,{label:'Sedan · $5',card:'Eastside Hardware'});
  await press(0,()=>['dispatch','waiting'].includes(window.__TGG_WORLD__?.session?.rideshareSnapshot()?.phase));
  const actual=await ride();assert.ok(actual&&Math.abs(actual.pickup.z-17.15)<.02&&Math.abs(actual.pickup.x-origin.x)<.25);
  assert.ok(Math.hypot(actual.dropoff.x+42,actual.dropoff.z-17.15)<.02,JSON.stringify(actual));
  const curb=await groundAudit([actual.pickup,actual.dropoff]);assert.ok(curb.every(p=>p.hits.every(h=>!h.solid&&h.ground?.top>=.04)));
  await noFare('actual dispatch, no charge');
  return actual;
 }
 await openQuote();await page.screenshot({path:out+'/actual-quote.png'});
 await startObservation();await summon();
 await press(1,()=>!window.__TGG_WORLD__?.session?.rideshareSnapshot());
 const cancelledFrames=await finishObservation('cancelled');await noFare('normal B cancelled dispatch, no fare');
 await page.screenshot({path:out+'/dispatch-cancelled.png'});
 await openQuote();await startObservation();const dispatched=await summon();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.rideshareSnapshot()?.phase==='waiting',null,{timeout:95000});
 const waiting=await ride();assert.deepEqual(waiting.pickup,dispatched.pickup);assert.deepEqual(waiting.dropoff,dispatched.dropoff);
 assert.ok(Math.hypot((await pose()).player.x-waiting.pickup.x,(await pose()).player.z-waiting.pickup.z)<1.5);
 await page.getByRole('button',{name:/Board TGG Ride/}).waitFor();await noFare('actual vehicle waiting at original pickup');
 await page.screenshot({path:out+'/actual-pickup.png'});
 await press(2,()=>['boarding','aboard'].includes(window.__TGG_WORLD__?.session?.rideshareSnapshot()?.phase));
 await page.waitForFunction(()=>{const r=window.__TGG_WORLD__?.session?.rideshareSnapshot();return r?.phase==='aboard'&&r.camera==='passenger-window';},null,{timeout:20000});
 const seated=await ride();assert.equal(seated.seat,'passenger');assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.bodyVisible),false);
 await noFare('actual normal X boarded and passenger-window, no fare');
 await page.screenshot({path:out+'/passenger-window.png'});
 // No B or other input after boarding; the original driver must reach the
 // booked endpoint, not Requested curb stop. Never force traffic or position.
 await page.waitForFunction(()=>!window.__TGG_WORLD__?.session?.rideshareSnapshot(),null,{timeout:95000});
 const arrivedRows=await finishObservation('completed');
 const phaseList=[...new Set(arrivedRows.map(r=>r.phase))];
 for(const phase of ['dispatch','waiting','boarding','aboard','alighting','dropped-off'])assert.ok(phaseList.includes(phase),JSON.stringify(phaseList));
 const travelled=arrivedRows.filter(r=>['aboard','alighting','dropped-off'].includes(r.phase));
 assert.ok(travelled.some(r=>r.phase==='aboard'&&r.camera==='passenger-window'&&r.bodyVisible===false));
 assert.equal(Math.max(...travelled.map(r=>r.travelled)),15,'full booked distance, never alternate early stop');
 assert.ok(travelled.every((r,i)=>i===0||r.travelled>=travelled[i-1].travelled));
 const arrived=await read(),ledger=readRide(arrived),receipt=ledger.passenger;
 assert.ok(receipt);assert.equal(receipt.toName,'Eastside Hardware');assert.equal(receipt.metres,15);assert.equal(receipt.fare,5);assert.equal(receipt.total,5);assert.equal(receipt.classId,'sedan');assert.equal(receipt.phase,'dropped-off');assert.equal(receipt.toId,'dropoff:'+sceneId);
 assert.equal(ledger.history.length,1);assert.deepEqual(ledger.history[0],receipt);
 assert.deepEqual(arrived.profile,{...before.profile,cash:1482});assert.deepEqual(arrived.progress,before.progress);assert.deepEqual(arrived.world.liveCityEvents.receipts,originalEvents);
 assert.deepEqual(arrived.world.garage,before.world.garage);assert.deepEqual(arrived.world.story,before.world.story);assert.deepEqual(arrived.world.chesterCareerRoute,before.world.chesterCareerRoute);
 const alighted=await pose();assert.equal(alighted.mode,'foot');assert.ok(Math.hypot(alighted.player.x-waiting.dropoff.x,alighted.player.z-waiting.dropoff.z)<.15);
 assert.ok((await groundAudit([alighted.player]))[0].hits.every(h=>!h.solid&&h.ground?.top>=.04));
 await page.screenshot({path:out+'/hardware-full-destination.png'});
 transactions.push({label:'actual automatic full destination alight, one fictional fare',receipt,cash:arrived.profile.cash,rep:arrived.profile.reputation});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await read(),restoredPose=await pose();
 assert.deepEqual(restored.profile,arrived.profile);assert.deepEqual(restored.progress,arrived.progress);assert.deepEqual(readRide(restored),ledger);
 assert.deepEqual(restored.world.liveCityEvents.receipts,originalEvents);assert.deepEqual(restored.world.garage,before.world.garage);assert.deepEqual(restored.world.story,before.world.story);assert.deepEqual(restored.world.chesterCareerRoute,before.world.chesterCareerRoute);
 assert.equal(await ride(),null);assert.equal(restoredPose.mode,'foot');assert.ok(Math.hypot(restoredPose.player.x-alighted.player.x,restoredPose.player.z-alighted.player.z)<.5,'normal Continue must preserve actual Hardware curb, not fallback');assert.equal(restored.settings.sound,false);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await page.screenshot({path:out+'/continued-hardware-curb.png'});
 const proof={initialFixture:'earlier earned Local Set and exact #1375/#1377 VIP/Rival receipts; prior verified public frontage, no seeded ride',actualBrowser:true,normalSyntheticXbox:true,noPositionTimeWritesAfterInitialFixture:true,soundDisabled:true,ordinarySaveUntouched:true,walked,transactions,actualRoute:{pickup:waiting.pickup,dropoff:waiting.dropoff,fullMetres:15},phaseList,frameCount:arrivedRows.length,cancelledFrameCount:cancelledFrames.length,staticContact:0,dynamicContact:0,capsuleSamples:planned.length*33,receipt,finalCash:restored.profile.cash,finalRep:restored.profile.reputation,normalContinue:true,alighted,restoredPose,garageStoryEarlierReceiptsUnchanged:true,duplicateCoveredByUnitOnly:true,errors,external};
 await writeFile(out+'/rideshare-destination-receipt.json',JSON.stringify(proof,null,2));console.log('CHESTER FULL DESTINATION ACTUAL '+JSON.stringify(proof));
 await context.close();
 }finally{await browser.close();}
