/** Actual in-game Ray invite and Chester Market patio meetup. Prior Local Set receipt fixture only, normal controller after initial Continue. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { chesterCrewEligible, CHESTER_HANGOUT_SEAT } from '../src/world/chester-crew.js';
import { readCrewHangout } from '../src/world/crew-hangouts.js';
import { CHESTER_SOCIAL_SITES } from '../src/world/game/chester-social-seats.js';
const [entry,out]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-not-chester-patio-test';
const hudAudit=process.env.TGG_FOOT_HUD_AUDIT??'',hudProfile=process.env.TGG_FOOT_HUD_PROFILE??'xbox970';
const hudViews={xbox970:[970,690],desktop1280:[1280,720],xbox1280:[1280,720]};
assert.ok(['','baseline','candidate'].includes(hudAudit));assert.ok(Object.hasOwn(hudViews,hudProfile));
const desktopAudit=Boolean(hudAudit&&hudProfile==='desktop1280');
const [width,height]=hudViews[hudProfile];
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Market Patio QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.day=2;save.world.hour=16;
save.world.chesterCareerRoute={receipts:{
 'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
 'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
 'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
 'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
 'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
}};
save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};

const sceneId='scene-neighborhood',contactId='ray-stackhouse',start={x:18,z:17.97};
assert.ok(chesterCrewEligible(save,contactId),'existing Family eligibility after labeled Moving Day fixture');
const patio=CHESTER_SOCIAL_SITES.find(s=>s.id==='market-patio');
const [playerSeat,guestSeat]=patio.present;
assert.ok(Math.abs(playerSeat.seat.approachX-23.49)<1e-8);
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:.06,heading:0},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={scope:'Authored fictional Ray Market patio hangout, no real telephone service or chemistry gain',fixture:['Moving Day','prior five Local Set receipts and reward, explicitly seeded','existing Market frontage exterior pose'],soundOff:true,normalSyntheticXbox:true};
let pageFailure;
try {
 const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Chester Market Patio QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__marketPatioPad=pad;window.__TGG_GEO__=true;
 });
 const errors=[],external=[],trail=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();pageFailure=page;page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const neutral=()=>page.evaluate(()=>new Promise(resolve=>{let n=0;const frame=()=>{if(++n>=3)resolve();else requestAnimationFrame(frame);};requestAnimationFrame(frame);}));
 async function press(index,predicate,arg,timeout=30000){
  await page.evaluate(index=>Object.assign(window.__marketPatioPad.buttons[index],{pressed:true,value:1,touched:true}),index);
  try{await page.waitForFunction(predicate,arg,{timeout});}
  catch(e){console.log('PAD FAILURE '+index+' '+JSON.stringify(await page.evaluate(()=>({focus:document.activeElement?.textContent,body:document.body.innerText.slice(0,1600),state:window.__TGG_WORLD__?.session?.debugState}))));throw e;}
  finally{await page.evaluate(index=>Object.assign(window.__marketPatioPad.buttons[index],{pressed:false,value:0,touched:false}),index);}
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
    const button=window.__marketPatioPad.buttons[index];let timer;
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
     const session=window.__TGG_WORLD__.session,pad=window.__marketPatioPad,start=performance.now();let distance=0,maxOffset=0,maxStep=0,minY=Infinity,maxY=-Infinity,prev=session.debugPose().player;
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



 const phone='.w-phone:not([hidden])';
 const layout=[];
 async function desktopInput(disconnect){
  if(!desktopAudit)return;
  // A real browser input-device switch, never a game world/pose write.
  await page.evaluate(disconnect=>{window.__marketPatioPad.connected=!disconnect;},disconnect);
  await page.waitForFunction(disconnect=>document.body.classList.contains('w-controller')===!disconnect,disconnect);
 }
 async function worldAct(predicate){
  if(!desktopAudit)return press(2,predicate);
  await page.keyboard.press('e');await page.waitForFunction(predicate);await neutral();
 }
 function snapshotFootHUD(){
   const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
   const visible=e=>{if(!e||e.closest('[hidden]')||e.classList.contains('hidden'))return false;const s=getComputedStyle(e);return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0&&e.getClientRects().length>0;};
   const overlap=(a,b)=>({left:Math.max(a.left,b.left),right:Math.min(a.right,b.right),top:Math.max(a.top,b.top),bottom:Math.min(a.bottom,b.bottom)});
   const area=r=>Math.max(0,r.right-r.left)*Math.max(0,r.bottom-r.top);
   const hud=document.querySelector('.w-hud--chester-foot:not(.w-hud--touch):not(.w-hud--road-corners)');if(!hud)throw Error('Not an eligible actual Chester-foot HUD');
   const stack=hud.querySelector('.w-center-stack'),buttons=[...hud.querySelectorAll('.w-hud-buttons button')].filter(visible),nodes=[...stack.querySelectorAll('.w-prompt,.w-toast,.w-subtitles,.w-tutorial')].filter(visible);
   const labels=nodes.map(n=>{const r=rect(n),textNode=n.querySelector('.w-prompt-label')||n,range=document.createRange();range.selectNodeContents(textNode);const textRects=[...range.getClientRects()].map(q=>({left:q.left,right:q.right,top:q.top,bottom:q.bottom}));
    const hits=buttons.map(b=>{const br=rect(b),o=overlap(r,br);if(!area(o))return null;const x=(o.left+o.right)/2,y=(o.top+o.bottom)/2,e=document.elementFromPoint(x,y);
     return {button:b.getAttribute('aria-label')||b.textContent,intersection:o,area:area(o),textOccludedArea:textRects.reduce((a,q)=>a+area(overlap(q,br)),0),topmostIsHudButton:e?.closest('button')===b};
    }).filter(Boolean);
    const stackRect=rect(stack),style=getComputedStyle(n);
    return {kind:n.className,copy:n.textContent,fontSize:style.fontSize,lineHeight:style.lineHeight,rect:r,textRects,hits,centerHitsSelf:n.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)),allTextInViewport:textRects.every(q=>q.left>=0&&q.top>=0&&q.right<=innerWidth&&q.bottom<=innerHeight),allTextInStack:textRects.every(q=>q.left>=stackRect.left-.1&&q.top>=stackRect.top-.1&&q.right<=stackRect.right+.1&&q.bottom<=stackRect.bottom+.1)};
   });
   return {viewport:[innerWidth,innerHeight],hud:hud.className,display:document.body.dataset.worldDisplay,controller:document.body.classList.contains('w-controller'),stack:rect(stack),bottom:getComputedStyle(stack).bottom,
    buttons:buttons.map(b=>{const r=rect(b);return {label:b.getAttribute('aria-label'),rect:r,centerHitsSelf:b.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))}}),labels};
 }
 let resolveImmediateFrame;
 const immediateFrame=new Promise(resolve=>{resolveImmediateFrame=resolve;});
 if(hudAudit){
  await context.addInitScript({content:'window.__tggFootSnapshot = '+snapshotFootHUD.toString()});
  // This callback requests the actual screenshot as soon as the naturally
  // visible, settled toast and prompt are observed in the page. It never
  // changes the toast, clocks, animation, or gameplay.
  await page.exposeBinding('__tggFootObservationReady',async(_source)=>{
   try{
    await page.screenshot({path:out+'/foot-hud-caught-up.png'});
    const stillVisible=await page.evaluate(()=>{const t=document.querySelector('.w-center-stack .w-toast');return !!t&&!t.classList.contains('hidden')&&/Caught up with Ray/.test(t.textContent??'');});
    resolveImmediateFrame({captured:true,toastStillVisibleAfterCapture:stillVisible});
   }catch(error){resolveImmediateFrame({captured:false,reason:String(error)});}
  });
 }
 async function armCaughtUp(){
  if(!hudAudit)return;
  await page.evaluate(()=>{
   if(typeof window.__tggFootSnapshot!=='function')throw Error('Missing read-only HUD probe');
   const stack=document.querySelector('.w-hud--chester-foot .w-center-stack');
   if(!stack)throw Error('Missing actual Chester stack');
   const marker={result:null,failure:null};window.__tggFootCaughtUp=marker;
   let frame=0,timer=0,observer=null,done=false;
   const finish=()=>{done=true;observer?.disconnect();cancelAnimationFrame(frame);clearTimeout(timer);};
   function sample(){
    if(done)return;
    const toast=stack.querySelector('.w-toast'),prompt=stack.querySelector('.w-prompt');
    if(!toast||!prompt||toast.hidden||toast.classList.contains('hidden')||prompt.hidden||prompt.classList.contains('hidden'))return;
    if(!/Caught up with Ray at Chester Market patio/i.test(toast.textContent??'')||!/stand up/i.test(prompt.textContent??''))return;
    if(Number(getComputedStyle(toast).opacity)<.999||Number(getComputedStyle(prompt).opacity)<.999)return;
    const result=window.__tggFootSnapshot();
    if(!result.labels.some(x=>x.kind==='w-toast'&&/Caught up with Ray/.test(x.copy)))return;
    marker.result=result;finish();
    // Observation only, triggers a normal screenshot request without touching TTL.
    void window.__tggFootObservationReady();
   }
   observer=new MutationObserver(sample);observer.observe(stack,{subtree:true,childList:true,attributes:true,characterData:true});
   const loop=()=>{sample();if(!done)frame=requestAnimationFrame(loop);};
   frame=requestAnimationFrame(loop);
   timer=setTimeout(()=>{marker.failure='No settled actual Catch up toast observed during its native lifetime';finish();},95000);
  });
 }
 async function measureHUD(phase,preCaptured=null){
  if(!hudAudit)return;
  if(!preCaptured){await page.waitForFunction(()=>{const p=document.querySelector('.w-hud--chester-foot .w-prompt');return p&&getComputedStyle(p).opacity==='1';});await neutral();}
  const result=preCaptured??await page.evaluate(()=>window.__tggFootSnapshot());
  assert.deepEqual(result.viewport,[width,height]);assert.notEqual(result.display,'tv');
  assert.equal(result.controller,!desktopAudit,'actual keyboard versus controller input mode');
  assert.equal(result.buttons.length,2);assert.ok(result.buttons.every(b=>b.centerHitsSelf),'Phone and Pause remain hit targets');
  const p=result.labels.find(x=>x.kind==='w-prompt');assert.ok(p?.centerHitsSelf,'actual prompt center remains a hit target');
  const toast=result.labels.find(x=>x.kind==='w-toast'&&/Caught up with Ray/.test(x.copy));
  if(phase==='caught-up')assert.ok(toast,'real newly settled meetup toast is visible');
  if(hudAudit==='candidate'){
   for(const x of result.labels){
    assert.deepEqual(x.hits,[],'stack item intersects actual Phone/Pause controls '+JSON.stringify(x));
    assert.ok(x.allTextInViewport&&x.allTextInStack,'text must remain visible in viewport and not clipped by stack');
    assert.ok(x.rect.left>=0&&x.rect.top>=0&&x.rect.right<=width&&x.rect.bottom<=height,'stack item is fully inside viewport');
   }
   const gap=Math.min(...result.buttons.map(b=>b.rect.top))-result.stack.bottom;
   assert.ok(gap>=10,'bottom control strip must have real 10px clearance');result.gap=gap;
  }else if(phase==='caught-up'){
   assert.ok(toast.hits.some(x=>x.topmostIsHudButton&&x.textOccludedArea>0),'baseline actual text occlusion and wrong hit target must be reproduced');
  }
  layout.push({phase,...result});console.log('FOOT_HUD '+JSON.stringify({phase,profile:hudProfile,version:hudAudit,stackBottom:result.stack.bottom,gap:result.gap,labels:result.labels.map(x=>({kind:x.kind,copy:x.copy,hits:x.hits}))}));
  if(!preCaptured)await page.screenshot({path:out+'/foot-hud-'+phase+'.png'});
 }

 const plan=async()=>readCrewHangout(await read());
 const callHistory=async()=>(await read()).world.phone?.calls??[];
 const prompt=copy=>page.waitForFunction(copy=>new RegExp(copy,'i').test(document.querySelector('.w-prompt:not([hidden]) .w-prompt-label')?.textContent??''),copy);
 const seating=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugSeating());
 function invariant(next,base){
  assert.equal(next.profile.cash,base.profile.cash);assert.equal(next.profile.reputation,base.profile.reputation);
  assert.deepEqual(next.progress,base.progress);
  for(const key of ['garage','entry','story','chesterCareerRoute','crewChemistry'])assert.deepEqual(next.world[key],base.world[key],key);
 }
 const near=(a,b,t=.4)=>Math.hypot(a.x-b.x,a.z-b.z)<t;
 async function openRay(){
  await press(9,()=>!!document.querySelector('.w-pause:not([hidden])'));
  await target('^Phone$','.w-pause');await press(0,()=>!!document.querySelector('.w-phone:not([hidden])'));
  const isContacts=await page.locator(phone+' .w-contact').count()>0;
  const isRay=await page.locator(phone+' .w-contact-detail .w-thread-head strong').textContent({timeout:500}).catch(()=>null)==='Ray Stackhouse';
  if(isRay)return;
  if(!isContacts){await target('^Contacts(?:, [0-9]+ waiting)?$',phone);await press(0,()=>!!document.querySelector('.w-phone:not([hidden]) .w-contact'));}
  await target('^(?:RS)?Ray Stackhouse',phone); // contact accessible card includes its avatar initials
  await press(0,()=>Array.from(document.querySelectorAll('.w-phone:not([hidden]) .w-contact-detail .w-thread-head strong')).some(e=>/Ray Stackhouse/.test(e.textContent)));
 }
 async function callRay(){
  const previous=(await callHistory()).length;
  await target('^Call$',phone);await press(0,n=>(window.__TGG_WORLD__.save.world.phone?.calls?.length??0)>n,previous);
  const calls=await callHistory();assert.equal(calls.at(-1).contactId,contactId);
  await page.getByRole('button',{name:'Meet at Chester Market patio',exact:true}).waitFor();
  return calls.at(-1);
 }
 async function book(){
  await target('^Meet at Chester Market patio$',phone);
  await press(0,()=>window.__TGG_WORLD__?.save?.world?.crewHangout?.stage==='planned');
  const booked=await plan();assert.equal(booked.kind,'chester');assert.equal(booked.contactId,contactId);return booked;
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read(),initial=(await pose()).player;
 assert.ok(near(initial,start));assert.equal(Object.keys(before.world.chesterCareerRoute.receipts).length,5);
 assert.equal(await plan(),null);assert.equal(before.world.lastCrewHangout??null,null);
 await openRay();
 // Preserve the intentional relationship schema: Ray has no industry card
 // and the exact authored fallback, whereas Maya's real standing remains visible.
 async function contactPresentation() {
  return page.evaluate(()=>{
   const detail=document.querySelector('.w-phone:not([hidden]) .w-contact-detail');
   const standing=detail.querySelector('.w-rel-card');
   return {name:detail.querySelector('.w-thread-head strong')?.textContent,
     literalNullNodes:[...detail.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()==='null').length,
     biography:detail.querySelector('.w-contact-bio')?.textContent,
     standing:standing?.querySelector('.w-rel-head')?.textContent??null,
     standingVisible:Boolean(standing&&standing.getClientRects().length&&getComputedStyle(standing).visibility!=='hidden'&&getComputedStyle(standing).display!=='none')};
  });
 }
 const rayContact=await contactPresentation();assert.equal(rayContact.name,'Ray Stackhouse');
 assert.equal(rayContact.literalNullNodes,0);assert.equal(rayContact.standing,null);assert.equal(rayContact.standingVisible,false);assert.equal(rayContact.biography,'No notes yet.');
 await page.screenshot({path:out+'/ray-contact-no-null.png'});
 await target('^Back to contacts$',phone);await press(0,()=>!!document.querySelector('.w-phone:not([hidden]) .w-contact'));
 await target('^(?:MO)?Maya Osei',phone);await press(0,()=>document.querySelector('.w-phone:not([hidden]) .w-contact-detail .w-thread-head strong')?.textContent==='Maya Osei');
 const mayaContact=await contactPresentation();assert.equal(mayaContact.name,'Maya Osei');assert.equal(mayaContact.literalNullNodes,0);assert.equal(mayaContact.standingVisible,true);assert.ok(mayaContact.standing?.includes('trust'),JSON.stringify(mayaContact));
 await page.screenshot({path:out+'/maya-contact-standing.png'});
 await target('^Back to contacts$',phone);await press(0,()=>!!document.querySelector('.w-phone:not([hidden]) .w-contact'));
 await target('^(?:RS)?Ray Stackhouse',phone);await press(0,()=>document.querySelector('.w-phone:not([hidden]) .w-contact-detail .w-thread-head strong')?.textContent==='Ray Stackhouse');
 assert.deepEqual(await contactPresentation(),rayContact);assert.deepEqual(await callHistory(),before.world.phone?.calls??[]);
 report.contactPresentation={ray:rayContact,maya:mayaContact};
 const call=await callRay(),first=await book();
 await page.screenshot({path:out+'/fictional-phone-booking.png'});
 await target('^Cancel meetup$',phone);await press(0,()=>!window.__TGG_WORLD__.save.world.crewHangout);
 invariant(await read(),before);assert.equal((await read()).world.lastCrewHangout??null,null);assert.equal(await plan(),null);
 const second=await book();assert.equal(second.id,first.id);
 report.cancelledFirstBooking=true;report.rebooked=second;report.call={contactId:call.contactId,at:call.at};
 await target('^Route to meetup$',phone);
 await press(0,()=>!document.querySelector('.w-phone:not([hidden])')&&window.__TGG_WORLD__.session.debugPose().navigation.target==='crew:chester');
 invariant(await read(),before);
 // Existing north/frontage sidewalk on south side of Main. Then use the
 // original public approach to the outdoor patio, avoiding building and furniture.
 const path=[start,{x:23.49,z:17.97},{x:23.49,z:20.15},{x:24.25,z:21.25},playerSeat.approach];
 const groundProof=await page.evaluate(path=>{
  const s=window.__TGG_WORLD__.session,colliders=s.debugColliders,samples=[],blocked=[];
  for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.2);
   for(let j=0;j<=n;j++){const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,g=s.debugGroundAt(x,z);
    samples.push({x,z,ground:g});const solids=colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+.39>c.minX&&x-.39<c.maxX&&z+.39>c.minZ&&z-.39<c.maxZ);
    if(solids.length)blocked.push({x,z,tags:solids.map(c=>c.tag)});
   }
  }
  return {samples,blocked};
 },path);
 assert.ok(groundProof.samples.every(s=>Number.isFinite(s.ground?.top)), 'actual existing ground on the entire route');
 assert.deepEqual(groundProof.blocked,[], 'actual existing 0.39m capsule clearance on the route');
 report.routeGround=groundProof;
 await walk('public-market-frontage',23.49,17.97,.24,true);
 await walk('east-side-public-approach',23.49,20.15,.24,true);
 await walk('near-guest-approach',24.25,21.25,.24,true);
 const approach=(await pose()).player;
 assert.ok(Math.hypot(approach.x-guestSeat.approach.x,approach.z-guestSeat.approach.z)<2);
 await desktopInput(true);
 await prompt('Meet Ray at .*patio'); // prompt only after original guest has actually arrived.
 const actualGuest=await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugNpcs().find(n=>n.id.endsWith('ray-stackhouse')&&Math.hypot(n.x-x,n.z-z)<.35),guestSeat.approach);
 assert.ok(actualGuest, 'original guest physically arrived at authored patio approach');report.actualGuest=actualGuest;
 await measureHUD('arrival');
 await page.screenshot({path:out+'/actual-ray-arrival.png'});
 assert.equal((await plan()).stage,'planned');assert.equal((await read()).world.lastCrewHangout??null,null);
 await worldAct(()=>window.__TGG_WORLD__.save.world.crewHangout?.stage==='met');
 assert.equal((await plan()).stage,'met');assert.equal((await read()).world.lastCrewHangout??null,null);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugLiveDialogue()===null);
 await desktopInput(false);
 await walk('actual-player-chair-approach',playerSeat.approach.x,playerSeat.approach.z,.18,true);
 await desktopInput(true);
 await prompt('sit.*patio');
 await worldAct(()=>!!window.__TGG_WORLD__.session.debugSeating().player);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
 const seated=await seating();assert.equal(seated.player.seat,CHESTER_HANGOUT_SEAT);assert.equal(seated.player.action,'crew-chester');
 // Actual standing/arrival alone did not settle; explicit seated Catch up is required.
 assert.equal((await read()).world.lastCrewHangout??null,null);invariant(await read(),before);
 await prompt('Catch up with Ray');await measureHUD('seated');await page.screenshot({path:out+'/actual-ray-seated.png'});
 await armCaughtUp();
 await worldAct(()=>window.__TGG_WORLD__.save.world.lastCrewHangout?.contactId==='ray-stackhouse');
 const done=await read(),receipt=done.world.lastCrewHangout;
 assert.equal(receipt.kind,'chester');assert.equal(receipt.id,second.id);assert.equal(receipt.contactId,contactId);assert.equal(await plan(),null);
 invariant(done,before);report.receipt=receipt;report.seated=seated.player;
 if(hudAudit){
  await page.waitForFunction(()=>window.__tggFootCaughtUp?.result||window.__tggFootCaughtUp?.failure,null,{timeout:95000});
  const observed=await page.evaluate(()=>window.__tggFootCaughtUp);
  assert.equal(observed.failure,null);assert.ok(observed.result);
  await measureHUD('caught-up',observed.result);
  report.caughtUpFrame=await Promise.race([immediateFrame,new Promise(resolve=>setTimeout(()=>resolve({captured:false,reason:'Immediate frame capture still pending'}),30000))]);
 }else await measureHUD('caught-up');
 await page.screenshot({path:out+'/actual-catchup-complete.png'});
 await prompt('stand up');await worldAct(()=>window.__TGG_WORLD__.session.debugSeating().player===null);
 const stood=(await pose()).player;assert.ok(near(stood,playerSeat.approach,.65));
 assert.deepEqual((await read()).world.lastCrewHangout,receipt);
 await page.screenshot({path:out+'/actual-standing.png'});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=(await pose()).player;
 assert.ok(near(restored,playerSeat.approach,1.65),JSON.stringify({stood,restored})); // Continue must remain at the patio, not the original frontage fixture.
 let saved=await read();assert.deepEqual(saved.world.lastCrewHangout,receipt);assert.equal(await plan(),null);invariant(saved,before);
 assert.equal((await callHistory()).at(-1).at,call.at);
 // Same prior logged in-game call must not start another completed meetup.
 await openRay();await page.getByRole('button',{name:'Meet at Chester Market patio',exact:true}).waitFor();await target('^Meet at Chester Market patio$',phone);
 await press(0,()=>Array.from(document.querySelectorAll('.w-toast')).some(el=>/Call again to book another meetup/i.test(el.textContent)));
 assert.equal(await plan(),null);assert.deepEqual((await read()).world.lastCrewHangout,receipt);invariant(await read(),before);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 report.continuePreserved=true;report.duplicateSameCallRejected=true;report.ordinarySaveUntouched=true;if(hudAudit){assert.equal(layout.length,3);report.footHud={version:hudAudit,profile:hudProfile,layout};}
 report.walks=walked;report.distance=walked.reduce((sum,w)=>sum+w.distance,0);report.stood=stood;report.restored=restored;report.controllerFocus=trail;report.errors=errors;report.external=external;
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));
 console.log('PASS Ray in-game Market patio '+JSON.stringify({distance:report.distance,receipt,seat:seated.player.seat,continued:true,duplicateSameCallRejected:true}));
 await context.close();
}catch(e){report.failure=String(e);if(pageFailure)await pageFailure.screenshot({path:out+'/failure.png'}).catch(()=>{});await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;}
finally{await browser.close();}
