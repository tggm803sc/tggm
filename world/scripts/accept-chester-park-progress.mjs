/** Actual loopback packaged browser test. Prior Local Set receipts are seeded;
 * all State Park gates and resulting receipt are earned by regular inputs. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {chesterCareerView} from '../src/world/chester-career-route.js';
import {CHESTER_STATE_PARK_TRAIL} from '../src/world/game/chester-state-park-trail.js';

const [entry,out,device='xbox']=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
assert.ok(['xbox','mobile','mobile360','desktop','tv'].includes(device));await mkdir(out,{recursive:true});
const mobile=device.startsWith('mobile'),xbox=device==='xbox',tv=device==='tv';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Park Progress QA'}),backgroundId:'graft',careerId:'producer',now:10});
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
const sceneId='scene-neighborhood',[start,...marks]=CHESTER_STATE_PARK_TRAIL;
assert.equal(chesterCareerView(save,{sceneId,stateParkTrail:CHESTER_STATE_PARK_TRAIL}).current.id,'state-park-trail');
save=withWorldPosition(save,{version:1,sceneId,mode:'foot',player:{x:start.x,z:start.z,y:.12,heading:0},vehicle:null,seatId:null});
const memory=new Map(),qa='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-not-for-state-park-card';
assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={device,fixtureOnlyEarlierShow:true,earlierReceipts:5,movement:'normal input, real animation frames',walks:[],distant:[],errors:[],external:[]};
let page;
try{
 const context=await browser.newContext({
   viewport:mobile?{width:device==='mobile360'?360:390,height:device==='mobile360'?800:844}:tv?{width:1280,height:720}:{width:970,height:690},
   ...(mobile?{hasTouch:true,isMobile:true,deviceScaleFactor:1,userAgent:'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'}:{}),
   ...(tv?{userAgent:'Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/5.0 Chrome/108.0.0.0 TV Safari/537.36'}:{}),
   reducedMotion:'reduce',serviceWorkers:'block',
   storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qa,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}
 });
 await context.addInitScript(({xbox})=>{
  window.__TGG_GEO__=true;
  if(xbox){const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Park Progress QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__parkPad=pad;}
 },{xbox});
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();report.external.push(req.origin);return route.abort();});
 page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.setDefaultTimeout(95000);
 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
 const frame=()=>page.evaluate(()=>new Promise(requestAnimationFrame));
 const neutral=async()=>{await frame();await frame();};
 const card=page.getByRole('complementary',{name:'Chester Local Set'});
 async function resume(){
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
   await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok));
   if(xbox)await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
   await neutral();
 }
 function invariant(state,base){
   assert.equal(state.profile.cash,base.profile.cash);assert.equal(state.profile.reputation,base.profile.reputation);
   assert.deepEqual(state.progress,base.progress);
   for(const k of ['garage','entry','story'])assert.deepEqual(state.world[k],base.world[k],k);
   for(const [k,v] of Object.entries(base.world.chesterCareerRoute.receipts))assert.deepEqual(state.world.chesterCareerRoute.receipts[k],v);
 }
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
 const before=await read();const at=await pose();assert.ok(Math.hypot(at.x-start.x,at.z-start.z)<.25);
 await card.waitFor();assert.equal(await card.getAttribute('data-stage'),'state-park-trail');
 report.prompt={label:await page.locator('.w-prompt-label').innerText(),hint:await page.locator('.w-prompt-hint').innerText()};
 assert.match(report.prompt.label,/Start State Park lookout walk/);
 assert.ok(await card.getByRole('button',{name:'Start State Park lookout walk'}).isEnabled());
 report.startLayout=await assertLayout();
 await page.screenshot({path:out+'/start.png'});
 async function activate(){
   if(xbox){
    await page.evaluate(()=>Object.assign(window.__parkPad.buttons[0],{pressed:true,value:1,touched:true}));
    try{await page.waitForFunction(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');}
    finally{await page.evaluate(()=>Object.assign(window.__parkPad.buttons[0],{pressed:false,value:0,touched:false}));}
   }else if(mobile){
    const b=page.locator('.w-touch-btn.interact');await b.waitFor();const rect=await b.boundingBox();
    await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
   }else await page.keyboard.press('e');
   await page.waitForFunction(()=>document.querySelector('.w-chester-route-card:not([hidden])')?.dataset.active==='yes');
   await neutral();
 }
 await activate();
 report.activeLayout=await assertLayout();
 let touchCDP=null,stickBox=null;
 if(mobile){touchCDP=await context.newCDPSession(page);const stick=page.locator('.w-stick');await stick.waitFor();stickBox=await stick.boundingBox();assert.ok(stickBox.width>20&&stickBox.height>20);}
 const held=new Set();
 async function keys(want){for(const k of [...held])if(!want.has(k)){await page.keyboard.up(k);held.delete(k);}for(const k of want)if(!held.has(k)){await page.keyboard.down(k);held.add(k);}}
 async function walk(point){
   let trace;
   if(xbox){
     trace=await page.evaluate(async point=>{
       const s=window.__TGG_WORLD__.session,pad=window.__parkPad,start=performance.now();let distance=0,prev=s.debugPose().player,maxY=prev.y;
       try{for(;;){
         const cur=s.debugPose().player,dx=point.x-cur.x,dz=point.z-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;maxY=Math.max(maxY,cur.y);
         if(range<.28)return {x:cur.x,z:cur.z,y:cur.y,distance,maxY};
         if(performance.now()-start>95000)throw Error('Xbox walking blocked '+JSON.stringify({point,cur}));
         const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
         pad.axes[0]=Math.abs(error)>.055?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
         pad.axes[1]=Math.abs(error)<.075?-Math.min(.75,Math.max(.33,range*.55)):0;
         await new Promise(requestAnimationFrame);
       }}finally{pad.axes[0]=pad.axes[1]=0;}
     },point);
   }else{
     let prev=await pose(),distance=0,maxY=prev.y,started=Date.now(),touchActive=false;
     try{
       if(mobile){
         await touchCDP.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stickBox.x+stickBox.width/2,y:stickBox.y+stickBox.height/2,id:1}]});
         touchActive=true;
       }
       for(;;){
         const cur=await pose(),dx=point.x-cur.x,dz=point.z-cur.z,range=Math.hypot(dx,dz),heading=cur.yaw+cur.orbitYaw;
         distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);prev=cur;maxY=Math.max(maxY,cur.y);
         if(range<.60){trace={x:cur.x,z:cur.z,y:cur.y,distance,maxY};break;}
         if(Date.now()-started>95000)throw Error('Actual walk blocked '+JSON.stringify({device,point,cur,range}));
         if(mobile){
           // Physical CDP touch pointer on the visible joystick, not direct touch-state writes.
           const mag=.18+.82*Math.min(.85,Math.max(.38,range*.55)),r=stickBox.width*.38*mag;
           const right=(Math.sin(heading)*dz-Math.cos(heading)*dx)/range,forward=(Math.sin(heading)*dx+Math.cos(heading)*dz)/range;
           await touchCDP.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:stickBox.x+stickBox.width/2+r*right,y:stickBox.y+stickBox.height/2-r*forward,id:1}]});
         }else{
           const angle=Math.atan2(dx,dz)-heading,error=Math.atan2(Math.sin(angle),Math.cos(angle));
           const want=new Set();if(Math.abs(error)>.20)want.add(error>0?(tv?'ArrowLeft':'a'):(tv?'ArrowRight':'d'));
           if(Math.abs(error)<.45)want.add(tv?'ArrowUp':'w');
           await keys(want);
         }
         await frame();
       }
     }finally{if(touchActive)await touchCDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await keys(new Set());}
   }
   await neutral();assert.ok(trace.maxY<.35);report.walks.push({id:point.id,...trace});return trace;
 }
 async function assertLayout(){
   const layout=await page.evaluate(()=>{
     const element=document.querySelector('.w-chester-route-card'),r=element.getBoundingClientRect();
     const inside=r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;
     const intersect=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1;
     let blockers=[];
     for(const el of document.querySelectorAll('.w-stick,.w-touch-btn,.w-minimap-wrap,.w-hud-buttons button,.w-prompt:not([hidden]),.w-objectives:not([hidden]),.w-stats:not([hidden])')){
       const s=getComputedStyle(el),b=el.getBoundingClientRect();
       if(el.closest('[hidden]')||s.display==='none'||s.visibility==='hidden'||s.opacity==='0'||!b.width||!b.height)continue;
       if(intersect(r,b))blockers.push(el.className);
     }
     return {inside,blockers,viewport:{width:innerWidth,height:innerHeight},rect:{x:r.x,y:r.y,w:r.width,h:r.height},pointerEvents:getComputedStyle(element).pointerEvents};
   });
   assert.ok(layout.inside&&layout.pointerEvents==='none',JSON.stringify(layout));
   if(mobile)assert.deepEqual(layout.blockers,[],JSON.stringify(layout));
   return layout;
 }
 async function validateDistant(i,next){
   const cur=await pose(),range=Math.hypot(cur.x-next.x,cur.z-next.z);
   assert.ok(range>10,'must actually be beyond old visibility cutoff');
   await card.waitFor({state:'visible'});
   assert.equal(await card.getAttribute('data-active'),'yes');
   assert.match(await card.innerText(),new RegExp('Checkpoint '+i+'/4'));
   assert.equal(await card.locator('button').isVisible(),false);
   assert.equal(await card.locator('button').isDisabled(),true);
   const layout=await assertLayout();
   report.distant.push({checkpoint:i,range,copy:await card.innerText(),layout});
   invariant(await read(),before);
   assert.equal((await read()).world.chesterCareerRoute.receipts['state-park-trail'],undefined);
   await page.screenshot({path:out+'/distant-checkpoint-'+i+'.png'});
 }
 // All second/third/fourth checkpoints have >10m gaps after the preceding gate.
 // No remote button or quest advancement: progress is display-only.
 for(let i=0;i<marks.length;i++){
   await walk(marks[i]);
   if(i<marks.length-1)await validateDistant(i+2,marks[i+1]);
 }
 await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__.save.world.chesterCareerRoute.receipts['state-park-trail']));
 const final=await read();invariant(final,before);
 const receipt=final.world.chesterCareerRoute.receipts['state-park-trail'];assert.equal(receipt.count,4);assert.equal(receipt.cash,0);assert.equal(receipt.rep,0);
 report.receipt=receipt;assert.equal(report.distant.length,3);await card.waitFor({state:'hidden'});assert.equal(await card.isVisible(),false);
 await page.screenshot({path:out+'/earned.png'});
 await page.reload({waitUntil:'domcontentloaded'});await resume();let restored=await read();invariant(restored,before);assert.deepEqual(restored.world.chesterCareerRoute,final.world.chesterCareerRoute);
 await card.waitFor({state:'hidden'});assert.equal(await card.isVisible(),false);assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.continuePreserved=true;report.regularSaveUntouched=true;
 await page.screenshot({path:out+'/continued.png'});
 await writeFile(out+'/receipt.json',JSON.stringify(report,null,2));
 console.log('PASS',device,JSON.stringify({distant:report.distant,receipt,written:report.regularSaveUntouched,continue:report.continuePreserved}));
 await context.close();
}catch(e){
 report.failure=String(e);
 if(page)await page.screenshot({path:out+'/failure.png'}).catch(()=>{});
 await writeFile(out+'/failure.json',JSON.stringify(report,null,2));throw e;
}finally{await browser.close();}
