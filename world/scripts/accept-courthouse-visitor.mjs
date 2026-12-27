/** Real browser A/B: same authored plaza, same fixed pose/camera/profile, natural visitor route.
 * A/B uses disposable fixture, not a claim of actual physical hardware. Normal Xbox traversal is separate. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { LADDER_STEPS } from '../src/world/game/render-budget.js';
import { withWorldPosition } from '../src/world/world-position.js';
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');assert.ok(['before','after'].includes(probe));await mkdir(out,{recursive:true});
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Courthouse Visitor QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
save.world.hour=16;save.world.day=2;
const end={x:-199.5,z:-175.9},turn={x:-189.25,z:-176.5};
const fixture=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{...end,y:0,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map();assert.ok(writeSave(fixture,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const sentinel='ordinary-career-no-courthouse-visitor-proof-writes',qaKey='tgg-world:qa:family-house:saves:v1';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 const errors=[],external=[];
 await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox visitor QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__localSetPad=pad;window.__TGG_GEO__=true;
 });
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 const ready=async()=>{
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok)&&window.__TGG_WORLD__.session.debugChesterDowntownVisitors()?.people?.length;}catch{return false;}});
 };
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready();
 const before=await page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const info=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterDowntownVisitors());
 if(probe==='after')await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterDowntownVisitors().visitorVisual?.active===true);
 const first=await info();assert.equal(first.budget,1);assert.equal(first.people[0].id,'courthouse-visitor');
 if(probe==='after'){assert.equal(first.proxyCount,0);assert.ok(first.visitorVisual.triangles<=45000);assert.ok(first.visitorVisual.meshes<=8);}
 // Existing audit camera, not a movement mutation. Frame the licensed route
 // from the southern pedestrian approach. Both variants use the exact lens.
 const camera={x:-198.5,y:1.65,z:-176.9,tx:-198.5,ty:1.0,tz:-172.6};
 await page.evaluate(camera=>window.__TGG_WORLD__.session.debugObserve(camera),camera);
 const frames=await page.evaluate(maxStep=>new Promise((resolve,reject)=>{
  let serial=-1,settle=0,lastQuality='';const rows=[],start=performance.now();
  function sample(){
   const s=window.__TGG_WORLD__.session,a=s.debugRenderAudit({frameEvidence:true}),v=s.debugChesterDowntownVisitors(),p=v.people[0];
   if(a.serial!==serial){
     serial=a.serial;
     const quality=JSON.stringify(a.quality);
     if(quality!==lastQuality){lastQuality=quality;settle=0;rows.length=0;}
     else settle++;
   }
   // Same authored midpoint, moving east; don't compare opposing animation/route phases.
   if(a.quality.qualityStep===maxStep&&settle>4&&p?.moving&&Math.abs(p.x+198.5)<.65&&p.heading>0&&p.heading<Math.PI&&a.calls>0&&a.triangles>0&&rows.at(-1)?.render.serial!==a.serial){
    rows.push({render:a,visitor:v});
   }
   if(rows.length>=6){resolve(rows);return;}
   if(performance.now()-start>90000){reject(Error('No matched completed route frames '+JSON.stringify({rows:rows.length,visitor:v,render:a})));return;}
   requestAnimationFrame(sample);
  }requestAnimationFrame(sample);
 }),LADDER_STEPS.length);
 const shot=await page.screenshot({path:out+'/'+probe+'-visitor.jpg',type:'jpeg',quality:90});
 const hash=createHash('sha256').update(shot).digest('hex');
 const raw=shot.toString('base64');for(let i=0;i<raw.length;i+=10000)console.log('VISITOR FRAME '+probe+' '+i+' '+raw.slice(i,i+10000));
 console.log('REAL VISITOR '+JSON.stringify({probe,first,hash,render:frames.map(x=>({calls:x.render.calls,triangles:x.render.triangles,quality:x.render.quality,pose:x.visitor.people[0]}))}));
 for(const {render,visitor} of frames){
  assert.equal(render.player.mode,'foot');assert.ok(Math.hypot(render.player.x-end.x,render.player.z-end.z)<.02);
  assert.ok(render.calls<=900&&render.triangles<=900000,'existing mobile-low absolute budget');
  if(probe==='after'){assert.equal(visitor.proxyCount,0);assert.ok(visitor.visitorVisual.active);assert.equal(visitor.visitorVisual.role,'walk');assert.ok(Number.isFinite(visitor.visitorVisual.clipTime));}
 }
 if(probe==='after')assert.ok(new Set(frames.map(x=>x.visitor.visitorVisual.clipTime)).size>1,'actual authored clip advances');
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 // From the same fixture, normal synthetic Xbox axes traverse the already
 // verified public ribbon away from and back to the visitor; no teleport.
 const walked=[];
 const walk=async mark=>{
  const value=await page.evaluate(async mark=>{
   const s=window.__TGG_WORLD__.session,pad=window.__localSetPad,start=performance.now();let previous=s.debugPose().player,distance=0;
   try{for(;;){
    const p=s.debugPose().player,dx=mark.x-p.x,dz=mark.z-p.z,range=Math.hypot(dx,dz);distance+=Math.hypot(p.x-previous.x,p.z-previous.z);previous=p;
    if(range<.18)return {x:p.x,z:p.z,distance};
    if(performance.now()-start>95000)throw Error('Normal walk blocked '+JSON.stringify({mark,p,range}));
    const angle=Math.atan2(dx,dz)-p.yaw-p.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
    pad.axes[0]=Math.abs(error)>.055?-Math.sign(error)*Math.min(.9,Math.max(.18,Math.abs(error)*1.55)):0;
    pad.axes[1]=Math.abs(error)<.075?-Math.min(.65,Math.max(.33,range*.55)):0;await new Promise(requestAnimationFrame);
   }}finally{pad.axes[0]=pad.axes[1]=0;}
  },mark);walked.push(value);
 };
 if(probe==='after'){
  // Beyond the near range for the whole visitor route, with ordinary player movement.
  await walk(turn);
  await page.waitForFunction(()=>{const v=window.__TGG_WORLD__.session.debugChesterDowntownVisitors();return !v.visitorVisual.active&&v.proxyCount===1;});
  await walk(end);
  await page.waitForFunction(()=>{const v=window.__TGG_WORLD__.session.debugChesterDowntownVisitors();return v.visitorVisual.active&&v.proxyCount===0;});
  await page.screenshot({path:out+'/after-context.jpg',type:'jpeg',quality:85});
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterDowntownVisitors().visitorVisual.active);
 }
 const final=await page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 assert.equal(final.profile.cash,before.profile.cash);assert.equal(final.profile.reputation,before.profile.reputation);
 assert.deepEqual(final.world.entry,before.world.entry);assert.deepEqual(final.world.chesterCareerRoute,before.world.chesterCareerRoute);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(out+'/'+probe+'.json',JSON.stringify({actualBrowser:true,fixtureOnlyAB:true,probe,hash,frames,walked,ordinarySaveUntouched:true,errors,external},null,2));
}finally{await browser.close();}
