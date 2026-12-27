/** Authored Tasha Barber Mirror Check. Post-Local Set receipts and the public frontage are fixture only; subsequent movement and purchases use normal synthetic Xbox input. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { LADDER_STEPS } from '../src/world/game/render-budget.js';
import { createHash } from 'node:crypto';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
import { readLife } from '../src/world/life/life-save.js';
import { readNeeds } from '../src/world/life/needs.js';
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.ok(['before','after'].includes(probe));
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-nyce-test';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Nyce QA'}),backgroundId:'graft',careerId:'producer',now:10});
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

const sceneId='scene-neighborhood',frontage={x:40.3,z:18.15},marker={x:38.5,z:18.43},encounter='tgg-cast-1086:nyce-the-rapper';
const seededAvatar=applyAvatarToSave(save,{...save.profile.avatar,drip:normalizeDrip({...save.profile.avatar.drip,hair:'textured-crop'})});
assert.ok(seededAvatar.ok);save=seededAvatar.save;
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{...frontage,y:.082,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']});
const report={scope:'Authored fictional Nyce Before the Downbeat; existing generic reference desk only, no actual song, track, recording or payment',seeded:['Moving Day','five earlier Local Set receipts and reward','distinct authored textured-crop style','open-hour public Second Spin approach only'],silent:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester barber QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__barberPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[],assets=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(/male-hoodie.*\.glb(?:\?|$)/i.test(req.url()))assets.push(req.url());});page.setDefaultTimeout(95000);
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

 const visual=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugNyceVisual());
 const waitVisual=async(active=true)=>{
   await page.waitForFunction(({active,probe})=>{
     const v=window.__TGG_WORLD__.session.debugNyceVisual();
     if(v?.visual?.failure)throw Error(v.visual.failure);
     return !!v&&v.authored===active&&(probe==='before'||(v.visual?.active===active&&v.visual.fallbackVisible===!active));
   },{active,probe});
   const v=await visual();
   if(active){assert.equal(v.parts,probe==='after'?8:10);assert.equal(v.triangles,probe==='after'?6418:6206);assert.equal(v.position[0],4.55);assert.equal(v.position[1],0);assert.equal(v.position[2],3.1);}
   if(probe==='after'){
     if(active)assert.deepEqual(v.lease,{owner:'nyce-the-rapper',pending:false,actors:1,triangles:6418,meshes:8,mixers:1});
     else assert.notEqual(v.lease.owner,'nyce-the-rapper');
   }
   return v;
 };
 async function captureVisual(label){
   const initial=await waitVisual(),p=(await pose()).player,heading=Math.atan2(p.x-4.55,p.z-3.1);
   const camera={x:1.35,y:1.18,z:3.1,tx:4.55,ty:.96,tz:3.1};
   await page.evaluate(camera=>window.__TGG_WORLD__.session.debugObserve(camera),camera);
   const frames=await page.evaluate(({maxStep,heading,probe})=>new Promise((resolve,reject)=>{
    let serial=-1,settle=0,lastQuality='';const rows=[],started=performance.now();
    function f(){
      const s=window.__TGG_WORLD__.session,a=s.debugRenderAudit({frameEvidence:true});
      if(a.serial!==serial){
        serial=a.serial;const q=JSON.stringify(a.quality);
        if(q!==lastQuality){settle=0;rows.length=0;lastQuality=q;}else settle++;
        if(a.quality.qualityStep===maxStep&&settle>4&&a.calls>0&&a.triangles>0){
          const v=s.debugNyceVisual();
          if(v?.authored&&Math.abs(v.heading-heading)<.01&&v.visual?.actualMixers===1&&v.visual?.clipTime!=null)rows.push({render:a,actor:v});
        }
      }
      if(rows.length>=12)return resolve(rows);
      if(performance.now()-started>95000)return reject(Error('No matched Nyce completed frames '+JSON.stringify({rows:rows.length,quality:a.quality,last:rows.at(-1),actor:s.debugNyceVisual()})));
      requestAnimationFrame(f);
    }requestAnimationFrame(f);
   }),{maxStep:LADDER_STEPS.length,heading,probe});
   for(const {render,actor} of frames){
     assert.equal(render.player.mode,'foot');assert.ok(Math.hypot(render.player.x-p.x,render.player.z-p.z)<.02);
     assert.ok(render.calls<=900&&render.triangles<=900000);
     assert.equal(actor.foot.shoeParts,2);assert.equal(actor.foot.unknown,0);
     assert.ok(actor.foot.samples.every(x=>x>0));assert.ok(actor.foot.support.every(x=>Number.isFinite(x)&&Math.abs(x)<=.01),JSON.stringify(actor.foot));
     assert.equal(actor.pilotActors.length,4);assert.ok(actor.pilotActors.every(x=>x.actualMixers===0||x.actualMixers===1));
     assert.equal(actor.pilotActors.reduce((n,x)=>n+x.actualMixers,0),4); // explicit observed legacy + leased mixers, NOT global budget count
     if(probe==='after'){assert.equal(actor.lease.owner,'nyce-the-rapper');assert.equal(actor.lease.mixers,1);assert.equal(actor.visual.fallbackVisible,false);}
   }
   assert.ok(new Set(frames.map(f=>f.actor.visual.clipTime)).size>1,'original authored clip advances');
   const full=await page.screenshot({path:out+'/'+label+'-full.jpg',type:'jpeg',quality:90});
   await page.evaluate(camera=>window.__TGG_WORLD__.session.debugObserve(camera),{x:3.0,y:1.58,z:3.1,tx:4.55,ty:1.58,tz:3.1});
   await neutral();
   const face=await page.screenshot({path:out+'/'+label+'-face.jpg',type:'jpeg',quality:90});
   if(label==='first')for(const [id,img] of [['full',full],['face',face]]){
     const raw=img.toString('base64');for(let i=0;i<raw.length;i+=10000)console.log('NYCE FRAME '+probe+'-'+id+' '+i+' '+raw.slice(i,i+10000));
   }
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
   return {initial,frames,full:createHash('sha256').update(full).digest('hex'),face:createHash('sha256').update(face).digest('hex')};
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
 const deck='.w-sequencer';
 const state=raw=>raw.world.life?.carolinasCast1086??{active:null,completed:{},redeemed:{}};
 const passiveSamples=[];
 function invariant(now,base){
   assert.deepEqual(now.profile,base.profile);assert.deepEqual(now.progress,base.progress);
   for(const k of ['garage','entry','story','chesterCareerRoute','tracks','music','releases'])assert.deepEqual(now.world[k],base.world[k],k);
   const omit=life=>Object.fromEntries(Object.entries(life??{}).filter(([k])=>!['carolinasCast1086','lastAction','createdAt','activities'].includes(k)));
   assert.deepEqual(omit(readLife(now)),omit(readLife(base)),'no other life/practice/release state changes');
   // The ordinary clock flush may materialize an empty needs slice while we
   // walk. Require every non-stat activity field to stay identical; prove the
   // precise walking-only deltas instead of ignoring the entire activities slice.
   const withoutStats=raw=>{
     const activities=readLife(raw).activities??{history:[],last:null,count:0};
     return Object.fromEntries(Object.entries(activities).filter(([k])=>k!=='stats'));
   };
   assert.deepEqual(withoutStats(now),withoutStats(base),'no activity receipt, history or count change');
   assert.deepEqual(withoutStats(now),{history:[],last:null,count:0});
   const start=readNeeds(base),actual=readNeeds(now),minutes=(start.hunger-actual.hunger)/.10;
   const elapsed=((now.world.day-save.world.day)*24+now.world.hour-save.world.hour)*60;
   assert.ok(Number.isFinite(elapsed)&&elapsed>=-1e-8,JSON.stringify({elapsed,hour:now.world.hour,day:now.world.day}));
   assert.ok(minutes>=-1e-6&&minutes<=elapsed+.01,JSON.stringify({minutes,elapsed})); // .01 simulated minute clock tolerance
   const walking=Math.max(0,minutes);
   const expected={...start,energy:start.energy-walking*.07,comfort:start.comfort-walking*.09,
     hunger:start.hunger-walking*.10,hygiene:start.hygiene-walking*.055,stress:start.stress+walking*.025};
   for(const key of Object.keys(expected))assert.ok(Math.abs(actual[key]-Math.min(100,Math.max(0,expected[key])))<1e-6,
     JSON.stringify({key,actual:actual[key],expected:expected[key],walking,elapsed}));
   const storedStats=readLife(now).activities?.stats;
   if(storedStats)assert.deepEqual(Object.keys(storedStats).sort(),Object.keys(expected).sort());
   if(readLife(now).activities&&!readLife(base).activities)assert.ok(walking>0,'new empty slice must arise from positive clock time');
   passiveSamples.push({unseatedActiveMinutes:walking,elapsedClockMinutes:elapsed,stats:actual,activityCount:withoutStats(now).count});
 }
 const noReceipt=raw=>{assert.notEqual(state(raw).completed?.[encounter],true);assert.notEqual(state(raw).redeemed?.[encounter],true);};
 async function enterRecords(){
   await prompt('Enter Second Spin Records');
   await press(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-second-spin');
   await page.waitForFunction(()=>window.__TGG_WORLD__.loading?.().finished);
 }
 async function talk(){
   await prompt('Talk to Nyce the Rapper');await press(2,()=>!!document.querySelector('.w-dialogue:not([hidden])'));
   await page.getByText('Nyce the Rapper',{exact:true}).last().waitFor();
 }
 async function choose(copy){await target(copy,menu);await press(0,()=>!document.querySelector('.w-dialogue:not([hidden])'));}
 async function takeDesk(prefix,fromActor=true){
   await walk(prefix+'-aisle',3.12,2.5,.20,true);
   await walk(prefix+'-desk',3.12,1.65,.20,true);
 }
 async function goActor(prefix,fromDesk=false){
   if(!fromDesk)await walk(prefix+'-spawn-aisle',1,2.5,.22,true);
   await walk(prefix+'-clear-aisle',3.12,2.5,.22,true);
   await walk(prefix+'-actor-approach',3.8,3.1,.18,true);
   const q=(await pose()).player;
   assert.ok(Math.hypot(q.x-4.55,q.z-3.1)<1.55);
   assert.ok(Math.hypot(q.x-2.1,q.z-3.58)>1.55);
 }
 async function openDeck(step){
   await prompt(step===0?'Cue Nyce':'Place your pickup marker');
   await press(2,()=>!!document.querySelector('.w-sequencer'));
   await page.getByRole('dialog',{name:'Before the Downbeat session'}).waitFor();
   const buttons=page.locator(deck+' [aria-label^="Pickup marker step"]');
   assert.equal(await buttons.count(),step===0?0:8);
   if(step===1)assert.equal(await page.locator(deck+' [aria-label^="Pickup marker step"]:not([disabled])').count(),0);
   assert.equal(await page.getByRole('button',{name:step===0?'Confirm cue':'Confirm pickup marker',exact:true}).isDisabled(),true);
 }
 async function closeDeck(){
   await target('^Close session$',deck);await press(0,()=>!document.querySelector('.w-sequencer'));
 }
 async function play(step){
   await target('^▶ Play$',deck);
   await press(0,()=>[...document.querySelectorAll('.w-sequencer button')].some(b=>b.textContent==='■ Stop'));
   if(step===0)await page.getByRole('button',{name:'Confirm cue',exact:true}).waitFor();
   await page.waitForFunction(step=>{
     const row=document.querySelector('.w-sequencer');
     return step===0?[...row.querySelectorAll('button')].some(b=>b.textContent==='Confirm cue'&&!b.disabled):
       row.querySelectorAll('[aria-label^="Pickup marker step"]:not([disabled])').length===8;
   },step);
 }
 async function mark(i){
   await target('^Pickup marker step '+i+'$',deck);
   await press(0,i=>document.querySelector('.w-sequencer [aria-label="Pickup marker step '+i+'"]')?.getAttribute('aria-pressed')==='true',i);
 }
 async function confirmDeck(step){
   await target(step===0?'^Confirm cue$':'^Confirm pickup marker$',deck);
   await press(0,()=>!document.querySelector('.w-sequencer'));
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),at=(await pose()).player;assert.ok(Math.hypot(at.x-frontage.x,at.z-frontage.z)<.4);
 assert.equal(before.profile.cash,1436);assert.equal(before.profile.reputation,13);
 await walk('public-frontage-to-original-door',marker.x,marker.z,.25,true);
 await enterRecords();const spawn=(await pose()).player;
 const geometry=await page.evaluate(spawn=>{
  const session=window.__TGG_WORLD__.session,colliders=session.debugColliders,path=[[spawn.x,spawn.z],[1,2.5],[3.12,2.5],[3.8,3.1],[3.12,2.5],[3.12,1.65],[3.12,2.5],[1,2.5],[0,3.38],[0,4.8]],samples=[],blocked=[];
  for(let i=1;i<path.length;i++){
   const [ax,az]=path[i-1],[bx,bz]=path[i],n=Math.ceil(Math.hypot(bx-ax,bz-az)/.2);
   for(let j=0;j<=n;j++){const t=j/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,g=session.debugGroundAt(x,z);
     const hits=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+.39>c.minX&&x-.39<c.maxX&&z+.39>c.minZ&&z-.39<c.maxZ);
     if(hits.length)blocked.push({x,z,hits});samples.push({x,z,ground:g});}
  }
  const actor={x:4.55,z:3.1};const actorGround=session.debugGroundAt(actor.x,actor.z),actorSolids=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.85&&actor.x+.63>c.minX&&actor.x-.63<c.maxX&&actor.z+.63>c.minZ&&actor.z-.63<c.maxZ);
  return {path,samples,blocked,actor,actorGround,actorSolids};
 },spawn);
 assert.deepEqual(geometry.blocked,[]);assert.deepEqual(geometry.actorSolids,[]);assert.ok(geometry.samples.every(x=>x.ground?.top===0));
 await goActor('first');
 const measured=await captureVisual('first');
 // Normal central aisle is open to the far side of the same room, not a teleport.
 await walk('lease-clear-aisle',3.12,2.5,.22,true);await walk('lease-center',0,2.5,.22,true);await walk('lease-far-center',0,-4.7,.22,true);
 const far=probe==='after'?await waitVisual(false):await visual();assert.ok(Math.hypot((await pose()).player.x-4.55,(await pose()).player.z-3.1)>8);
 if(probe==='after'){assert.equal(far.visual.fallbackVisible,true);assert.equal(far.visual.active,false);}
 await walk('lease-return-center',0,2.5,.22,true);await goActor('lease-return',true);const nearAgain=await waitVisual();
 await talk();await page.screenshot({path:out+'/nyce-offer.png'});
 await choose('^Leave$');noReceipt(await read());invariant(await read(),before);
 await talk();await choose('^Practice the pickup$');assert.equal(state(await read()).active?.step,0);
 await talk();await choose('^Cancel this practice$');assert.equal(state(await read()).active,null);noReceipt(await read());
 await talk();await choose('^Practice the pickup$');await takeDesk('cue');
 // Close before playing; no audition or progress.
 await openDeck(0);await closeDeck();assert.equal(state(await read()).active?.step,0);noReceipt(await read());
 await openDeck(0);await play(0);await page.screenshot({path:out+'/full-original-reference.png'});await confirmDeck(0);
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.life?.carolinasCast1086?.active?.id===id&&window.__TGG_WORLD__.save.world.life.carolinasCast1086.active.step===1,encounter);
 noReceipt(await read());invariant(await read(),before);
 await openDeck(1);await play(1);await mark(1);
 assert.equal(await page.getByRole('button',{name:'Confirm pickup marker',exact:true}).isDisabled(),true);
 await page.screenshot({path:out+'/invalid-downbeat-marker.png'});
 noReceipt(await read());assert.equal(state(await read()).active?.step,1);await closeDeck();
 await openDeck(1);await play(1);await mark(8);
 assert.equal(await page.getByRole('button',{name:'Confirm pickup marker',exact:true}).isDisabled(),false);
 await page.screenshot({path:out+'/correct-pickup-marker.png'});await confirmDeck(1);
 await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.life?.carolinasCast1086?.redeemed?.[id]===true,encounter);
 const earned=await read();invariant(earned,before);
 assert.deepEqual(state(earned),{active:null,completed:{[encounter]:true},redeemed:{[encounter]:true}});
 await goActor('completed',true);
 await talk();assert.equal(await page.getByRole('button',{name:'Practice the pickup',exact:true}).count(),0);
 await choose('^Review your pickup guide$');assert.deepEqual(state(await read()),state(earned));
 for(const [id,x,z] of [['return-aisle',3.12,2.5],['return-center',1,2.5],['return-spawn',0,3.38],['return-door',0,4.8]])await walk(id,x,z,.22,true);
 await prompt('Return to Chester street');await press(2,()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood');
 await page.waitForFunction(()=>window.__TGG_WORLD__.loading?.().finished);
 assert.equal(await visual(),null,'Nyce detached when ordinary door exits');
 const returned=(await pose()).player;invariant(await read(),before);assert.deepEqual(state(await read()),state(earned));
 const assetCountBeforeReload=assets.length;
 await page.reload({waitUntil:'domcontentloaded'});await resume();const restored=(await pose()).player;
 assert.ok(Math.hypot(returned.x-restored.x,returned.z-restored.z)<.4,JSON.stringify({returned,restored}));
 assert.equal(await visual(),null,'Nyce not retained after Continue outside');
 const final=await read();invariant(final,before);assert.deepEqual(state(final),state(earned));
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert.equal(assetCountBeforeReload,1,'one cached original male hoodie source fetch before reload');
 Object.assign(report,{probe,measured,far,nearAgain,assets,geometry,walked,distance:walked.reduce((sum,w)=>sum+w.distance,0),receipt:state(final),beforeCash:before.profile.cash,afterCash:final.profile.cash,
   cancelled:true,closedBeforeAudition:true,invalidMarkerBlocked:true,correctMarker:8,originalReferenceOnly:true,noTrackOrRelease:true,duplicateBlocked:true,
   returned,restored,continued:true,ordinarySaveUntouched:true,passiveSamples,controllerFocus:trail,errors,external});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));console.log('PASS authored Nyce pickup marker '+JSON.stringify({distance:report.distance,cash:report.afterCash,receipt:report.receipt,continued:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
