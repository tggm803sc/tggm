/** Compare the one east-mouth pavement slab against the exact prior #1306 runtime.
 * Only a disposable Continue fixture and normal controller walking; no pose writes after load. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [entry,out,phase]=process.argv.slice(2);
const route=[{x:-16.5,z:16.93},{x:-11.1,z:16.93},{x:-11.1,z:18.42},{x:-7.2,z:18.42}];
const fixed={x:-11.1,z:18.42,y:.12,heading:Math.PI};
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-untouched-counter-east-mouth';
if(entry==='compare'){
  const load=async p=>JSON.parse(await readFile(out+'/'+p+'-receipt.json','utf8'));
  const a=await load('before'),b=await load('after');
  assert.deepEqual(a.static.colliders,b.static.colliders,'identical static collider list');
  assert.deepEqual(a.static.shops,b.static.shops,'identical actual shop geometry');
  assert.equal(b.static.initial.surfaces,a.static.initial.surfaces+1,'exactly one support surface');
  assert.equal(b.static.initial.colliders,a.static.initial.colliders);
  assert.deepEqual(a.static.outsideGround,b.static.outsideGround,'unchanged sampled ground outside patch');
  assert.ok(a.static.route.some(s=>s.center===0),'real old ground gap');
  assert.ok(a.walked[0].maxStep>=.119&&a.walked[1].maxStep>=.119,'both old steps actually walked');
  assert.ok(b.static.route.every(s=>Math.abs(s.center-.12)<1e-6),'all after centerline level');
  assert.ok(b.walked.every(w=>w.maxStep<=.015),'no step drop on same actual controller walk');
  assert.ok(b.static.patch.every(p=>Math.abs(p.top-.12)<1e-6),'after footprint level');
  assert.equal(a.fixed.pose.scene,b.fixed.pose.scene);
  assert.deepEqual(a.fixed.pose.player,b.fixed.pose.player,'same fixed fixture pose');
  assert.ok(Math.hypot(a.fixed.pose.camera.x-b.fixed.pose.camera.x,a.fixed.pose.camera.y-b.fixed.pose.camera.y,a.fixed.pose.camera.z-b.fixed.pose.camera.z)<.02,'matched fixed cameras');
  assert.deepEqual(a.fixed.quality,b.fixed.quality,'same render quality profile');
  assert.ok(b.fixed.meshes-a.fixed.meshes<=1,'one slab mesh at most, existing material');
  assert.ok(b.fixed.maxCalls-a.fixed.maxCalls<=3,'same small-mesh draw budget');
  assert.ok(b.fixed.maxTriangles-a.fixed.maxTriangles<=400,'same small-mesh triangle budget');
  const provenance=JSON.parse(await readFile(out+'/variant-provenance.json','utf8'));
  assert.equal(provenance.candidateHead,provenance.baselineHead);
  assert.equal(provenance.beforeBlob,'59b9ad7cf34fdc317e76094d776eef5773dceb1e');
  assert.equal(provenance.afterBlob,'9258006620e7c0b074c857b87e88450fcb51efaf');
  assert.equal(provenance.baselineOnlyTrackedChange,'world/src/world/game/chester-shop-frontage.js');
  assert.deepEqual(provenance.candidateTrackedChanges,[]);
  const summary={actualBrowser:true,normalSyntheticXbox:true,base:'97175931bc40dd8b1a7185bdc225f38c0f1b6cc2',sourceProvenance:provenance,before:{distance:a.walked.reduce((n,w)=>n+w.distance,0),steps:a.walked.map(w=>w.maxStep),groundSamples:a.static.route.length,traffic:a.traffic},after:{distance:b.walked.reduce((n,w)=>n+w.distance,0),steps:b.walked.map(w=>w.maxStep),groundSamples:b.static.route.length,traffic:b.traffic},drawDelta:b.fixed.maxCalls-a.fixed.maxCalls,triangleDelta:b.fixed.maxTriangles-a.fixed.maxTriangles,meshDelta:b.fixed.meshes-a.fixed.meshes,collidersIdentical:true,scope:'Level centerline only; original narrow frontage unchanged. Not an accessibility or real-world safety certification.'};
  await writeFile(out+'/comparison.json',JSON.stringify(summary,null,2));console.log('PASS COUNTER EAST MOUTH '+JSON.stringify(summary));process.exit(0);
}
const url=new URL(entry);assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');assert.ok(['before','after'].includes(phase));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={phase,actualBrowser:true,normalSyntheticXbox:true,noPositionOrClockWritesAfterFixture:true,silent:true};
async function session(view,fn){
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Counter Connector QA'}),backgroundId:'graft',careerId:'producer',now:10});
 let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
 save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
 save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
 save.world.day=2;save.world.hour=8;
 save.world.chesterCareerRoute={receipts:{
  'collect-kit':{id:'collect-kit',type:'pickup',count:1,seconds:0,cash:0,rep:0,at:30},
  'second-spin':{id:'second-spin',type:'beat',count:3,seconds:4.38,cash:0,rep:0,at:31},
  'court-relay':{id:'court-relay',type:'walk',count:3,seconds:10,cash:0,rep:0,at:32},
  'saluda-board':{id:'saluda-board',type:'setup',count:2,seconds:6,cash:0,rep:0,at:33},
  'square-show':{id:'square-show',type:'beat',count:3,seconds:3.8,cash:86,rep:7,at:34}
 }};
 save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:view,vehicle:null,seatId:null});
 const memory=new Map();assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
 const ctx=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 let page;
 try{
  await ctx.addInitScript(()=>{
    const pad={index:0,connected:true,mapping:'standard',id:'Synthetic Xbox Counter East QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__counterEastPad=pad;window.__TGG_GEO__=true;
  });
  const errors=[],external=[];await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url.origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
  page=await ctx.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok);}catch{return false;}});
  const initial=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  assert.ok(Math.hypot(initial.player.x-view.x,initial.player.z-view.z)<.03,'actual Continue fixture at correct point');
  const before=await page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const result=await fn(page);
  const after=await page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  for(const k of ['profile','progress'])assert.deepEqual(before[k],after[k]);
  for(const k of ['entry','story','garage','chesterCareerRoute'])assert.deepEqual(before.world[k],after.world[k]);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  return result;
 }catch(error){if(page)await page.screenshot({path:out+'/'+phase+'-failure-'+view.x+'.jpg',type:'jpeg',quality:75}).catch(()=>{});throw error;}
 finally{await ctx.close();}
}
try{
 await session({...route[0],y:.12,heading:0},async page=>{
  report.static=await page.evaluate(route=>{
   const s=window.__TGG_WORLD__.session,colliders=s.debugColliders,rows=[],patch=[],outsideGround=[];
   const hit=(x,z,r)=>colliders.filter(c=>(c.maxY??Infinity)>.12&&(c.minY??0)<1.66&&x+r>c.minX&&x-r<c.maxX&&z+r>c.minZ&&z-r<c.maxZ).map(c=>c.tag);
   for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.05);for(let j=0;j<=n;j++){const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;rows.push({x,z,center:s.debugGroundAt(x,z)?.top,blocked:hit(x,z,.42)});}}
   for(let i=0;i<=12;i++)for(let j=0;j<=4;j++){const x=-11.8+i*.1,z=16.84+j*.095;patch.push({x,z,top:s.debugGroundAt(x,z)?.top,blocked:hit(x,z,0)});}
   for(let i=0;i<=28;i++)for(let j=0;j<=20;j++){const x=-12.6+i*.1,z=16.2+j*.2;if(x>=-11.8&&x<=-10.6&&z>=16.84&&z<=17.22)continue;outsideGround.push({x,z,top:s.debugGroundAt(x,z)?.top});}
   return {initial:s.debugPose(),route:rows,patch,outsideGround,colliders,shops:s.debugChesterWalkInShops().map(({id,door,site,open})=>({id,door,site,open}))};
  },route);
  assert.ok(report.static.route.every(r=>Number.isFinite(r.center)&&!r.blocked.length));
  assert.ok(report.static.patch.every(r=>Number.isFinite(r.top)&&!r.blocked.length));
  if(phase==='after')assert.ok(report.static.route.every(r=>Math.abs(r.center-.12)<1e-6));
  report.traffic=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const s=window.__TGG_WORLD__.session,start=performance.now();let frames=0,localPassSamples=0,minGap=Infinity,closest=null,overlap=0,previousPass=false,passed=false;
    function sample(){const p=s.debugPose().player,boxes=[...(s.debugState.chesterLaneBodies||[])],bus=s.debugChesterBus?.();let nowPass=false;
      if(bus){const hX=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,hZ=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;const b={minX:bus.x-hX,maxX:bus.x+hX,minZ:bus.z-hZ,maxZ:bus.z+hZ,tag:'local-bus'};boxes.push(b);nowPass=p.x>b.minX&&p.x<b.maxX;if(nowPass)localPassSamples++;}
      for(const b of boxes){const dx=Math.max(0,b.minX-p.x-.42,p.x-.42-b.maxX),dz=Math.max(0,b.minZ-p.z-.42,p.z-.42-b.maxZ),gap=Math.hypot(dx,dz);if(gap<minGap){minGap=gap;closest={p,b,gap};}if(gap===0)overlap++;}
      frames++;if(previousPass&&!nowPass)passed=true;previousPass=nowPass;
      if(passed&&performance.now()-start>=5000)return resolve({frames,localPassSamples,minimumGap:minGap,closest,overlap});
      if(performance.now()-start>75000)return reject(Error('Local bus did not complete observed frontage pass: '+JSON.stringify({frames,localPassSamples,minGap,overlap})));
      requestAnimationFrame(sample);
    }requestAnimationFrame(sample);
  }));
  assert.ok(report.traffic.localPassSamples>0&&report.traffic.minimumGap>0&&report.traffic.overlap===0);
  report.walked=[];
  for(const mark of route.slice(1)){
   const walked=await page.evaluate(async ({x:tx,z:tz})=>{
    const s=window.__TGG_WORLD__.session,pad=window.__counterEastPad,start=performance.now();let distance=0,minY=Infinity,maxY=-Infinity,maxStep=0,trafficSamples=0,trafficOverlap=0,prev=s.debugPose().player;
    try{for(;;){const cur=s.debugPose().player,dx=tx-cur.x,dz=tz-cur.z,range=Math.hypot(dx,dz);distance+=Math.hypot(cur.x-prev.x,cur.z-prev.z);maxStep=Math.max(maxStep,Math.abs(cur.y-prev.y));minY=Math.min(minY,cur.y);maxY=Math.max(maxY,cur.y);prev=cur;
     const boxes=[...(s.debugState.chesterLaneBodies||[])],bus=s.debugChesterBus?.();if(bus){const hx=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,hz=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-hx,maxX:bus.x+hx,minZ:bus.z-hz,maxZ:bus.z+hz});}
     if(boxes.some(b=>cur.x+.42>b.minX&&cur.x-.42<b.maxX&&cur.z+.42>b.minZ&&cur.z-.42<b.maxZ))trafficOverlap++;trafficSamples++;
     if(range<.15)return {target:{x:tx,z:tz},pose:cur,distance,minY,maxY,maxStep,trafficSamples,trafficOverlap};
     if(performance.now()-start>95000)throw Error('Actual walk stuck '+JSON.stringify({cur,tx,tz,range}));
     const angle=Math.atan2(dx,dz)-cur.yaw-cur.orbitYaw,e=Math.atan2(Math.sin(angle),Math.cos(angle));
     pad.axes[0]=Math.abs(e)>.055?-Math.sign(e)*Math.min(.9,Math.max(.18,Math.abs(e)*1.55)):0;
     pad.axes[1]=Math.abs(e)<.075?-Math.min(.65,Math.max(.33,range*.55)):0;
     await new Promise(requestAnimationFrame);
    }}finally{pad.axes[0]=pad.axes[1]=0;}
   },mark);
   assert.equal(walked.trafficOverlap,0);assert.ok(walked.distance>0);report.walked.push(walked);
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  }
  await page.screenshot({path:out+'/'+phase+'-walk-end.jpg',type:'jpeg',quality:75});return true;
 });
 report.fixed=await session(fixed,async page=>{
  // Same stationary point and normal camera. Actual naturally completed frame samples;
  // no debug pose changes or artificially held clock. Footway is below and ahead of Jordan.
  const samples=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const s=window.__TGG_WORLD__.session,started=performance.now();let n=0,rows=[];
    const f=()=>{n++;const state=s.debugState,r=s.debugRenderAudit();
      if(n>=30&&state.hour>=8.12&&state.hour<=8.4&&r.calls>0&&r.triangles>0){rows.push({pose:s.debugPose(),calls:r.calls,triangles:r.triangles,meshes:r.meshes,quality:[state.perf.qualityStep,state.perf.drawScale,state.perf.shadowMapSize],hour:state.hour});}
      if(rows.length===12)return resolve(rows);
      if(performance.now()-started>90000||state.hour>8.4)return reject(Error('Fixed same-phase render samples unavailable '+JSON.stringify({n,hour:state.hour,rows:rows.length})));
      requestAnimationFrame(f);
    };requestAnimationFrame(f);
  }));
  assert.equal(samples.length,12);
  assert.ok(samples.every(s=>s.pose.player.speed===0&&Math.hypot(s.pose.player.x-fixed.x,s.pose.player.z-fixed.z)<.02&&Math.abs(s.pose.player.y-fixed.y)<.015));
  for(const s of samples)assert.deepEqual(s.quality,samples[0].quality,'stable render quality within same phase');
  const jpg=await page.screenshot({path:out+'/'+phase+'-fixed-east-mouth.jpg',type:'jpeg',quality:75});
  const hash=createHash('sha256').update(jpg).digest('hex');const enc=jpg.toString('base64');
  for(let i=0;i<enc.length;i+=10000)console.log('COUNTER FIXED FRAME '+phase+' '+i+' '+enc.slice(i,i+10000));
  return {pose:samples[0].pose,quality:samples[0].quality,meshes:Math.max(...samples.map(p=>p.meshes)),maxCalls:Math.max(...samples.map(s=>s.calls)),maxTriangles:Math.max(...samples.map(s=>s.triangles)),samples,hash};
 });
 await writeFile(out+'/'+phase+'-receipt.json',JSON.stringify(report,null,2));
 console.log('COUNTER EAST MOUTH '+JSON.stringify({phase,steps:report.walked.map(w=>w.maxStep),traffic:report.traffic,render:{calls:report.fixed.maxCalls,triangles:report.fixed.maxTriangles,meshes:report.fixed.meshes,hash:report.fixed.hash}}));
}finally{await browser.close();}
