/** Deterministic render-budget oracle. The real controller route/grade/clearance
 * acceptance stays in accept-chester-church-east-walk.mjs. Separate disposable
 * fixed-camera fixtures isolate the actual renderer from differing arrival yaw.
 * Historical failure 51922584927: yaw 2.210 vs 2.180, draw 177 vs 189.
 * Tree-equivalent exact preview audit measured unchanged baseline at fixed
 * yaws 2.180 and 2.210: 182/227102 and 173/221384; corrected head: 184/227341
 * and 175/221623. The same old cap (+3 draw calls/+400 triangles) applies
 * independently at every identical settled frame; no runtime manipulation.
 * The original Motors car-meet crew naturally appears at 16.50 (four live
 * instanced meshes, observed +4 draws/+1980 triangles). Match six frames
 * on either side of that schedule boundary, never alter the game clock. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');await mkdir(out,{recursive:true});
assert.ok(['before','after'].includes(probe));
const views=[
 {id:'join',x:-154.9,z:-51.5,y:.101,heading:Math.PI},
 {id:'mid-2180',x:-115.25,z:-86.75,y:0,heading:2.180},
 {id:'mid-2210',x:-115.25,z:-86.75,y:0,heading:2.210},
 {id:'landing',x:-100.291,z:-137.549,y:0,heading:-2.9},
];
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-no-church-fixed-camera-proof-writes';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const captures=[];
try{
 for(const view of views){
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Outer Walk QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
  const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
  save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
  save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
  save.world.day=2;save.world.hour=16;
  save.world.chesterCareerRoute={receipts:{
   'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
   'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
   'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
  }};
  const fixture=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:view.x,z:view.z,y:view.y,heading:view.heading},vehicle:null,seatId:null});
  const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
  const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  try{
   await context.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox fixed Church camera QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__localSetPad=pad;window.__TGG_GEO__=true;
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


   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
   await target('^Continue',null);await press(0,()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
   await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok&&r.parts?.some(p=>p.name==='census-rail-context'&&p.draws===2));}catch{return false;}},null,{timeout:95000});
   const samples=await page.evaluate(()=>new Promise((resolve,reject)=>{
    let n=0;const result=[],counts={'crew-off':0,'crew-on':0},started=performance.now();
    const f=()=>{n++;const s=window.__TGG_WORLD__.session,state=s.debugState,hour=state.hour;
     const phase=hour>=16.30&&hour<=16.45?'crew-off':hour>=16.55&&hour<=16.70?'crew-on':null;
     if(n>=60&&phase&&counts[phase]<6){
      const render=s.debugRenderAudit();result.push({phase,ordinal:++counts[phase],frame:n,pose:s.debugPose(),calls:render.calls,triangles:render.triangles,meshes:render.meshes,qualityStep:state.perf.qualityStep,drawScale:state.perf.drawScale,shadowMapSize:state.perf.shadowMapSize,hour,timeOfDay:state.timeOfDay});
     }
     if(counts['crew-off']===6&&counts['crew-on']===6)resolve(result);
     else if(performance.now()-started>120000||hour>16.70)reject(Error('Natural stable game-clock phases not sampled: '+JSON.stringify({counts,hour,n})));
     else requestAnimationFrame(f);
    };requestAnimationFrame(f);
   }));
   assert.equal(samples.length,12);
   for(const phase of ['crew-off','crew-on'])assert.equal(samples.filter(x=>x.phase===phase).length,6);
   for(const sample of samples){assert.equal(sample.pose.scene,'scene-neighborhood');assert.equal(sample.pose.mode,'foot');assert.ok(Math.hypot(sample.pose.player.x-view.x,sample.pose.player.z-view.z)<.02);assert.ok(Math.abs(sample.pose.player.y-view.y)<.015);assert.ok(Math.abs(sample.pose.player.yaw-view.heading)<.002);assert.equal(sample.pose.player.speed,0);assert.ok(sample.calls>0&&sample.triangles>0);}
   await page.screenshot({path:out+'/'+probe+'-fixed-'+view.id+'.png',type:'png'});
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   captures.push({view,samples});
   console.log('FIXED CAMERA '+JSON.stringify({probe,id:view.id,samples:samples.map(({phase,ordinal,frame,calls,triangles,qualityStep,hour,timeOfDay})=>({phase,ordinal,frame,calls,triangles,qualityStep,hour,timeOfDay}))}));
  }finally{await context.close();}
 }
 await writeFile(out+'/'+probe+'-fixed-camera.json',JSON.stringify({actualBrowser:true,fixtureOnly:true,normalXboxContinue:true,noPositionMutationAfterFixture:true,views:captures},null,2));
}finally{await browser.close();}
