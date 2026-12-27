/** Real browser: matched original vs detailed park jogger, plus an explicit QA
 * fixture-positioned same-session courthouse→park→courthouse asset lifecycle.
 * Gate inputs and short walk are normal, no claim of walking between distant landmarks. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { sampleChesterParkTrail,CHESTER_STATE_PARK_SCENE_ID,CHESTER_STATE_PARK_SPAWN } from '../src/world/game/chester-state-park.js';
import { CHESTER_PARK_GATE } from '../src/world/game/chester-saluda-park-link.js';
import { LADDER_STEPS } from '../src/world/game/render-budget.js';
const [entry,out,probe]=process.argv.slice(2),url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
assert.ok(['before','after'].includes(probe));await mkdir(out,{recursive:true});
const sentinel='ordinary-save-no-near-human-lifecycle-proof',qaKey='tgg-world:qa:family-house:saves:v1';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const end={x:-199.5,z:-175.9},parkFixture=sampleChesterParkTrail(310);
async function contextFor(scene,at){
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Near Human QA'}),backgroundId:'graft',careerId:'producer',now:10});
 let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
 save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
 save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
 save.world.day=2;save.world.hour=16;
 // Existing timed-park gate fixture: prior receipts seeded only, no new reward.
 save.world.chesterCareerRoute={receipts:{'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34},'state-park-trail':{id:'state-park-trail',type:'walk',count:4,seconds:120,cash:0,rep:0,at:35}}};
 save.profile={...save.profile,cash:save.profile.cash+86,reputation:save.profile.reputation+7};
 save=withWorldPosition(save,{version:1,sceneId:scene,mode:'foot',player:{x:at.x,z:at.z,y:at.y??0,heading:at.heading??0},vehicle:null,seatId:null});
 const bytes=new Map();assert.ok(writeSave(save,{getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)}).ok);
 const ctx=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:bytes.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 const errors=[],external=[],assetRequests=[];
 await ctx.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox near human QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__nearHumanPad=pad;window.__TGG_GEO__=true;
 });
 await ctx.route('**/*',route=>{const req=new URL(route.request().url());if(req.origin===url.origin||['data:','blob:'].includes(req.protocol)){if(/casual-man-mobile[^/]*\.glb/.test(req.pathname))assetRequests.push(req.pathname);return route.continue();}external.push(req.origin);return route.abort();});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 try{await page.waitForFunction(scene=>{try{return window.__TGG_WORLD__.session.debugPose().scene===scene&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok);}catch{return false;}},scene);}catch(error){console.log('FIXTURE FAILURE '+JSON.stringify(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),loading:window.__TGG_WORLD__?.loading?.(),body:document.body.innerText.slice(0,1200)}))));await page.screenshot({path:out+'/'+probe+'-fixture-failure.jpg',type:'jpeg'});throw error;}
 return {ctx,page,errors,external,assetRequests};
}
const read=page=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
async function normalGate(page,label,scene){
 await page.waitForFunction(label=>document.querySelector('.w-prompt-label')?.textContent?.includes(label),label);
 await page.evaluate(()=>Object.assign(window.__nearHumanPad.buttons[2],{pressed:true,touched:true,value:1}));
 try{await page.waitForFunction(scene=>window.__TGG_WORLD__.session.debugPose().scene===scene,scene,{timeout:30000});}
 finally{await page.evaluate(()=>Object.assign(window.__nearHumanPad.buttons[2],{pressed:false,touched:false,value:0}));}
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
const place=(page,p)=>page.evaluate(p=>window.__TGG_WORLD__.session.debugTeleport(p.x,p.z,p.heading??0),p);
async function assertNoWrite({page,errors,external},before){
 const after=await read(page);assert.equal(after.profile.cash,before.profile.cash);assert.equal(after.profile.reputation,before.profile.reputation);
 assert.deepEqual(after.world.entry,before.world.entry);assert.deepEqual(after.world.chesterCareerRoute,before.world.chesterCareerRoute);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}
async function screenshot(page,label){
 const img=await page.screenshot({path:out+'/'+label+'.jpg',type:'jpeg',quality:90});
 const hash=createHash('sha256').update(img).digest('hex'),raw=img.toString('base64');
 for(let i=0;i<raw.length;i+=10000)console.log('PARK FRAME '+label+' '+i+' '+raw.slice(i,i+10000));
 return hash;
}
try{
 const env=await contextFor('scene-neighborhood',CHESTER_PARK_GATE);
 try{
  const {page}=env,before=await read(page);
  await normalGate(page,'Enter Chester State Park',CHESTER_STATE_PARK_SCENE_ID);
  await page.waitForFunction(()=>!!window.__TGG_WORLD__.session.debugParkJoggers());
  // Fixed audit pose only after normal authored gate entry. No save schema change.
  await place(page,parkFixture);
  const a=sampleChesterParkTrail(303),b=sampleChesterParkTrail(305),dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);
  const target=sampleChesterParkTrail(304);
  const camera={x:target.x+dz/L*4.2,y:1.72,z:target.z-dx/L*4.2,tx:target.x,ty:.98,tz:target.z};
  await page.evaluate(camera=>window.__TGG_WORLD__.session.debugObserve(camera),camera);
  const frames=await page.evaluate(({probe,maxStep})=>new Promise((resolve,reject)=>{
   let serial=-1,settle=0,lastQuality='';const rows=[],started=performance.now();
   function f(){
    const s=window.__TGG_WORLD__.session,v=s.debugParkJoggers(),a=s.debugRenderAudit({frameEvidence:true}),lease=s.debugNearHumanDetail();
    if(a.serial!==serial){serial=a.serial;const q=JSON.stringify(a.quality);if(q!==lastQuality){settle=0;rows.length=0;lastQuality=q;}else settle++;}
    if(settle>4&&a.quality.qualityStep===maxStep&&v&&v.distance>=302&&v.distance<=306&&
      (probe==='before'?v.visible:v.active&&v.clip==='run')&&rows.at(-1)?.render.serial!==a.serial)rows.push({render:a,jogger:v,lease});
    if(rows.length>=6)return resolve(rows);
    if(performance.now()-started>95000||v?.distance>307)return reject(Error('Matched park route frames unavailable '+JSON.stringify({rows:rows.length,v,a,lease})));
    requestAnimationFrame(f);
   }requestAnimationFrame(f);
  }),{probe,maxStep:LADDER_STEPS.length});
  const hash=await screenshot(page,probe+'-park-jogger');
  for(const row of frames){const a=row.render;assert.equal(a.player.mode,'foot');assert.ok(Math.hypot(a.player.x-parkFixture.x,a.player.z-parkFixture.z)<.02);
   assert.ok(a.calls<=900&&a.triangles<=900000);
   if(probe==='after'){assert.equal(row.jogger.visible,false);assert.equal(row.jogger.role,'jog');assert.equal(row.lease.owner,'park-jogger-1');assert.equal(row.lease.actors,1);assert.equal(row.lease.mixers,1);assert.equal(row.lease.triangles,39080);}
  }
  if(probe==='after')assert.ok(new Set(frames.map(x=>x.jogger.clipTime)).size>1);
  await assertNoWrite(env,before);await writeFile(out+'/'+probe+'-park.json',JSON.stringify({actualBrowser:true,hash,frames},null,2));
  console.log('PARK MATCHED CAPTURE '+JSON.stringify({probe,hash,frames:frames.map(x=>({draws:x.render.calls,triangles:x.render.triangles,q:x.render.quality,route:x.jogger.distance,lease:x.lease}))}));
 }finally{await env.ctx.close();}
 if(probe==='after'){
  const env=await contextFor('scene-neighborhood',end);
  try{
   const {page,assetRequests}=env,before=await read(page),evidence=[];
   const snapshot=()=>page.evaluate(()=>({scene:window.__TGG_WORLD__.session.debugPose().scene,lease:window.__TGG_WORLD__.session.debugNearHumanDetail(),visitor:window.__TGG_WORLD__.session.debugChesterDowntownVisitors(),park:window.__TGG_WORLD__.session.debugParkJoggers()}));
   await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugNearHumanDetail()?.owner==='courthouse-visitor'&&window.__TGG_WORLD__.session.debugNearHumanDetail().actors===1);
   evidence.push(await snapshot());const initialAssetRequests=assetRequests.length;assert.ok(initialAssetRequests>=1);
   // Existing QA fixture positioning ONLY between distant landmarks; the
   // actual normal E prompt, enter/return and short walk are not debug actions.
   await place(page,CHESTER_PARK_GATE);
   await normalGate(page,'Enter Chester State Park',CHESTER_STATE_PARK_SCENE_ID);
   await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugNearHumanDetail()?.owner===null);
   evidence.push(await snapshot());
   const park=await snapshot();await place(page,sampleChesterParkTrail(park.park.distance+5));
   await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugNearHumanDetail()?.owner==='park-jogger-1'&&window.__TGG_WORLD__.session.debugNearHumanDetail().actors===1);
   evidence.push(await snapshot());
   const normalWalk=await page.evaluate(async()=>{
    const s=window.__TGG_WORLD__.session,pad=window.__nearHumanPad,start=performance.now();let total=0,prev=s.debugPose().player;
    try{for(;;){
      const p=s.debugPose().player,v=s.debugParkJoggers(),dx=v.position[0]-p.x,dz=v.position[2]-p.z,range=Math.hypot(dx,dz);
      total+=Math.hypot(p.x-prev.x,p.z-prev.z);prev=p;
      if(!v.active&&!v.visible&&total>.2)return {total,range,lease:s.debugNearHumanDetail()};
      if(performance.now()-start>15000)throw Error('Short normal jogger approach failed '+JSON.stringify({total,range,v}));
      const err=Math.atan2(Math.sin(Math.atan2(dx,dz)-p.yaw-p.orbitYaw),Math.cos(Math.atan2(dx,dz)-p.yaw-p.orbitYaw));
      pad.axes[0]=Math.abs(err)>.055?-Math.sign(err)*Math.min(.9,Math.max(.18,Math.abs(err)*1.55)):0;
      pad.axes[1]=Math.abs(err)<.16?-.68:0;await new Promise(requestAnimationFrame);
    }}finally{pad.axes[0]=pad.axes[1]=0;}
   });
   assert.equal(normalWalk.lease.actors,0);evidence.push(await snapshot());
   await place(page,CHESTER_STATE_PARK_SPAWN);
   await normalGate(page,'Return to the Chester trailhead','scene-neighborhood');
   await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugNearHumanDetail()?.owner===null);
   evidence.push(await snapshot());await place(page,end);
   await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugNearHumanDetail()?.owner==='courthouse-visitor'&&window.__TGG_WORLD__.session.debugNearHumanDetail().actors===1);
   evidence.push(await snapshot());assert.equal(assetRequests.length,initialAssetRequests,'same cached mobile GLB, no repeat fetch');
   await assertNoWrite(env,before);
   await writeFile(out+'/same-session-lifecycle.json',JSON.stringify({actualBrowser:true,normalGateInput:true,qaFixturePositioning:true,normalWalk,evidence,assetRequests,initialAssetRequests},null,2));
   console.log('SAME SESSION LIFECYCLE '+JSON.stringify({normalWalk,leaseSequence:evidence.map(x=>x.lease),assetRequests}));
  }finally{await env.ctx.close();}
 }
}finally{await browser.close();}
