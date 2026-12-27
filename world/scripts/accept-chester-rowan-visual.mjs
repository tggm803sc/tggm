/** Actual original Ms. Rowan A/B on the existing public north sidewalk;
 * fixed audit lens is QA only. Normal short walk, original public sidewalk
 * prompt absence, authored bark data and Continue. No new story, cash, route, or wardrobe save edits. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { NEIGHBOURS,SIDEWALKS } from '../src/world/life/neighborhood.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { blockedByCapsule,buildSurfaceIndex,groundAt } from '../src/world/game/foot-physics.js';
import { LADDER_STEPS } from '../src/world/game/render-budget.js';
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');assert.ok(['before','after'].includes(probe));
await mkdir(out,{recursive:true});
const row=NEIGHBOURS.find(n=>n.id==='rowan-parent'),sidewalk=SIDEWALKS.find(x=>x.id==='main-north');
const start={x:-44.2,z:sidewalk.z},end={x:-47.2,z:sidewalk.z};
const district=buildNeighbourhood({settings:{mobile:true,detail:'low'},includeStackhouse:false}),surfaces=buildSurfaceIndex(district.grounds);
const path=[];
for(let x=start.x;x>=end.x-.001;x-=.1){const z=start.z,g=groundAt(surfaces,x,z);assert.ok(g);assert.equal(blockedByCapsule(district.colliders,x,z,g.top),null);path.push({x,z,y:g.top});}
const initialY=path[0].y;
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Rowan Visual QA'}),backgroundId:'graft',careerId:'producer',now:10});
let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:false,sound:false,subtitles:true};
save.world.day=2;save.world.hour=16;
save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{...start,y:initialY,heading:-Math.PI/2},vehicle:null,seatId:null});
const memory=new Map(),qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-no-rowan-visual-proof';
assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'no-preference',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await context.addInitScript(()=>{const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Rowan QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__rowanPad=pad;window.__TGG_GEO__=true;});
 const errors=[],external=[],consoleErrors=[];
 await context.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol))return route.continue();external.push(req.origin);return route.abort();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});page.setDefaultTimeout(95000);
 const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
 const actor=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {npc:s.debugNpcs().find(n=>n.id==='rowan-parent'),visual:s.debugRowanVisual?.()??null,lease:s.debugNearHumanDetail()};});
 const ready=async()=>{
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok);}catch{return false;}});
 };
 async function capture(label){
  const img=await page.screenshot({path:out+'/'+probe+'-'+label+'.jpg',type:'jpeg',quality:90});
  const hash=createHash('sha256').update(img).digest('hex');
  if(label==='full'||label==='face'){const raw=img.toString('base64');for(let i=0;i<raw.length;i+=10000)console.log('ROWAN FRAME '+probe+'-'+label+' '+i+' '+raw.slice(i,i+10000));}
  return hash;
 }
 try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await ready();const before=await read(),first=await actor();
  assert.equal(first.npc.name,row.name);assert.equal(first.npc.x,row.x);assert.equal(first.npc.z,row.z);
  if(probe==='after'){
   await page.waitForFunction(()=>{const v=window.__TGG_WORLD__.session.debugRowanVisual();if(v?.failure)throw Error(v.failure);return v?.active;});
   const v=await actor();assert.equal(v.visual.fallbackVisible,false);assert.equal(v.lease.owner,row.id);
   assert.equal(v.lease.actors,1);assert.equal(v.lease.mixers,1);assert.ok(v.visual.meshes<=8&&v.visual.triangles<=45000);
   assert.ok(Math.abs(v.visual.height-v.visual.targetHeight)<=.015);assert.equal(v.visual.eyeFit.covered,0);assert.equal(v.visual.eyeFit.rays,6);
   assert.equal(v.visual.source,'female-suit');assert.equal(v.visual.hair,'auburn-updo');
  }
  const heading=Math.atan2(start.x-row.x,start.z-row.z);
  const camera={x:row.x+Math.sin(heading)*3.2,y:1.12,z:row.z+Math.cos(heading)*3.2,tx:row.x,ty:.96,tz:row.z};
  await page.evaluate(camera=>window.__TGG_WORLD__.session.debugObserve(camera),camera);
  const frames=await page.evaluate(({maxStep,heading,probe})=>new Promise((resolve,reject)=>{
   let serial=-1,settle=0,lastQuality='';const rows=[],started=performance.now();
   function f(){const s=window.__TGG_WORLD__.session,a=s.debugRenderAudit({frameEvidence:true}),v=s.debugNpcs().find(n=>n.id==='rowan-parent'),detail=s.debugRowanVisual?.()??null;
    if(a.serial!==serial){serial=a.serial;const q=JSON.stringify(a.quality);if(q!==lastQuality){settle=0;rows.length=0;lastQuality=q;}else settle++;}
    if(a.quality.qualityStep===maxStep&&settle>4&&Math.abs(v.heading-heading)<.004&&a.calls>0&&a.triangles>0&&rows.at(-1)?.render.serial!==a.serial&&(probe==='before'||detail?.active))rows.push({render:a,npc:v,visual:detail});
    if(rows.length>=6)return resolve(rows);
    if(performance.now()-started>95000)return reject(Error('No matched Rowan frames '+JSON.stringify({rows:rows.length,v,detail,a})));
    requestAnimationFrame(f);
   }requestAnimationFrame(f);
  }),{maxStep:LADDER_STEPS.length,heading,probe});
  for(const {render} of frames){assert.equal(render.player.mode,'foot');assert.ok(Math.hypot(render.player.x-start.x,render.player.z-start.z)<.02);assert.ok(render.calls<=900&&render.triangles<=900000);}
  const full=await capture('full');
  await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),{x:row.x+Math.sin(heading)*1.55,y:1.58,z:row.z+Math.cos(heading)*1.55,tx:row.x,ty:1.58,tz:row.z});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const face=await capture('face');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  // Normal short movement along the authored north sidewalk only.
  const walk=async target=>page.evaluate(async target=>{
   const s=window.__TGG_WORLD__.session,pad=window.__rowanPad,started=performance.now();let distance=0,prev=s.debugPose().player;
   try{for(;;){const p=s.debugPose().player,dx=target.x-p.x,dz=target.z-p.z,range=Math.hypot(dx,dz);distance+=Math.hypot(p.x-prev.x,p.z-prev.z);prev=p;
    if(range<.18)return {distance,x:p.x,z:p.z,y:p.y};
    if(performance.now()-started>95000)throw Error('Normal Rowan approach blocked '+JSON.stringify({p,target,range}));
    const err=Math.atan2(Math.sin(Math.atan2(dx,dz)-p.yaw-p.orbitYaw),Math.cos(Math.atan2(dx,dz)-p.yaw-p.orbitYaw));
    pad.axes[0]=Math.abs(err)>.055?-Math.sign(err)*Math.min(.9,Math.max(.18,Math.abs(err)*1.55)):0;
    pad.axes[1]=Math.abs(err)<.09?-Math.min(.68,Math.max(.33,range*.55)):0;await new Promise(requestAnimationFrame);
   }}finally{pad.axes[0]=pad.axes[1]=0;}
  },target);
  const arrived=await walk(end);assert.ok(arrived.distance>2.5);
  // Existing connected Chester homeObjectives own the public-sidewalk prompt;
  // ambientNpcTalk is not routed here. Observe actual ordinary UI without
  // inventing a talk action or triggering the authored Interact clip.
  const sidewalkProof=await page.evaluate(()=>new Promise(resolve=>{
    let count=0,last=-1;const observations=[];
    function frame(){const s=window.__TGG_WORLD__.session,r=s.debugRenderAudit({frameEvidence:true});
      if(r.serial!==last){last=r.serial;count++;observations.push({
        serial:r.serial,label:document.querySelector('.w-prompt-label')?.textContent||'',
        subtitles:document.querySelector('.w-subtitles:not(.hidden)')?.textContent||'',
        dialogue:s.debugLiveDialogue(),pose:s.debugPose().player});}
      if(count===6)return resolve(observations);requestAnimationFrame(frame);
    }requestAnimationFrame(frame);
  }));
  for(const observation of sidewalkProof){
    assert.ok(!/talk to Ms\\. Rowan/i.test(observation.label),"no invented public talk prompt");
    assert.ok(!observation.subtitles.includes('Drive safe. Everybody drives too fast on Main.'));
    assert.ok(!observation.dialogue);
    assert.ok(Math.hypot(observation.pose.x-row.x,observation.pose.z-row.z)<3.4);
  }
  const originalBark=row.lines.near;assert.equal(originalBark,'Drive safe. Everybody drives too fast on Main.');
  const near=await actor();
  if(probe==='after'){
    assert.equal(near.lease.owner,row.id);assert.equal(near.visual.role,'idle');
    assert.equal(near.visual.clip,'Idle');assert.ok(near.visual.clipTime>=0);
    const times=frames.map(v=>v.visual.clipTime);
    assert.equal(new Set(times).size,6,"actual authored idle animation advances across completed frames");
  }
  const nearHash=await capture('near');
  const returned=await walk(start);assert.ok(returned.distance>2.5);
  const final=await read();
  assert.equal(final.profile.cash,before.profile.cash);assert.equal(final.profile.reputation,before.profile.reputation);
  assert.deepEqual(final.progress,before.progress);assert.deepEqual(final.world.entry,before.world.entry);assert.deepEqual(final.world.chesterCareerRoute,before.world.chesterCareerRoute);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  const restored=await read();assert.equal(restored.profile.cash,before.profile.cash);assert.deepEqual(restored.progress,before.progress);assert.deepEqual(restored.world.entry,before.world.entry);
  if(probe==='after')await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRowanVisual()?.active===true);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const receipt={actualBrowser:true,probe,path,first,frames,full,face,nearHash,originalBark,near,sidewalkProof,arrived,returned,ordinarySaveUntouched:true,originalPromptAbsent:true};
  await writeFile(out+'/'+probe+'.json',JSON.stringify(receipt,null,2));console.log('ROWAN ACTUAL '+JSON.stringify({probe,full,face,originalBark,near,sidewalkProof,arrived,returned,frames:frames.map(x=>({calls:x.render.calls,triangles:x.render.triangles,visual:x.visual}))}));
 }catch(error){console.log('ROWAN HOLD '+JSON.stringify({error:String(error),actor:await actor().catch(()=>null),pose:await page.evaluate(()=>window.__TGG_WORLD__?.session?.debugPose?.()).catch(()=>null),prompt:await page.evaluate(()=>({label:document.querySelector('.w-prompt-label')?.textContent||'',subtitles:document.querySelector('.w-subtitles:not(.hidden)')?.textContent||''})).catch(()=>null),errors,external,consoleErrors}));await page.screenshot({path:out+'/'+probe+'-failure.jpg',type:'jpeg'});throw error;}
 finally{await context.close();}
}finally{await browser.close();}
