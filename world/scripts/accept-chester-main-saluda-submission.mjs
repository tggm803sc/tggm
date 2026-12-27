/** Match only the original Main/Saluda public zebra's two sidewalk strips.
 * Actual fixed-camera day/profile comparison and separate normal controller
 * crossing on disposable save; no position/time mutation after Continue. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [entry,out,phase]=process.argv.slice(2);
// Same original fixed views, plus one clearance-checked real near-detail
// viewpoint. The latter's natural route crosses the existing 8m reservation.
const views=[
 {id:'east',x:-158.96,z:-189.10,y:0,heading:-2.3,target:{x:.2,y:.6},control:{x:.5,y:.7}},
 {id:'west',x:-166.34,z:-196.63,y:0,heading:-.85,target:{x:.5,y:.6},control:{x:.5,y:.4}},
 {id:'historic',x:-199.36,z:-175.92,y:0,heading:-1.51,target:{x:.4,y:.6},control:{x:.4,y:.9}},
 {id:'near',x:-193.5,z:-178.5,y:0,heading:-.7}
];
const stateClass=r=>r.events.some(e=>e.calls>0&&e.kind==='near')?'near':r.events.some(e=>e.calls>0&&e.kind==='proxy')?'proxy':'absent';
const signature=r=>JSON.stringify({actor:{ids:[...r.actor.ids].sort(),proxyCount:r.actor.proxyCount,nearActive:r.actor.nearActive},
 submitted:r.events.filter(e=>e.calls>0).map(({ancestry,kind,count,calls,triangles})=>({ancestry,kind,count,calls,triangles})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});
const frameKey=r=>JSON.stringify([signature(r),r.q.quality,r.q.camera,r.q.calls,r.q.triangles,r.q.player.mode,r.q.player.bodyRole,r.timeOfDay,r.weather]);
// First successor attempt recorded sub-picometre idle camera arithmetic noise
// (4.51e-13m and 2.78e-14 quaternion component); retain exact screenshot
// bracket keys and compare fixed frame cameras within 1e-8 only.
function sameCamera(a,b){
 for(const key of ['near','far','fov'])assert.equal(a[key],b[key]);
 for(const key of ['position','quaternion']){
  assert.equal(a[key].length,b[key].length);
  assert.ok(a[key].every((value,i)=>Math.abs(value-b[key][i])<=1e-8),'fixed camera numerical equivalence '+key);
 }
}
const maxima=rows=>({calls:Math.max(...rows.map(r=>r.q.calls)),triangles:Math.max(...rows.map(r=>r.q.triangles))});
const grouped=rows=>{const m=new Map();for(const r of rows){const k=signature(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;};
if(entry==='compare'){
 const load=async id=>JSON.parse(await readFile(out+'/'+id+'-receipt.json','utf8')),a=await load('before'),b=await load('after');
 assert.deepEqual(a.colliders,b.colliders);assert.equal(a.walkInitial.surfaces,b.walkInitial.surfaces);assert.equal(a.walkInitial.colliders,b.walkInitial.colliders);
 assert.equal(a.walk.length,b.walk.length);
 for(let i=0;i<a.walk.length;i++){const x=a.walk[i],y=b.walk[i];assert.deepEqual(x.target,y.target);assert.ok(Math.hypot(x.pose.x-y.pose.x,x.pose.z-y.pose.z)<.35);assert.ok(Math.abs(x.pose.y-y.pose.y)<.08);assert.ok(Math.abs(x.maxStep-y.maxStep)<.08);}
 const deltas=[];
 for(let i=0;i<views.length;i++){
  const x=a.fixed[i],y=b.fixed[i];assert.equal(x.id,y.id);assert.deepEqual(x.pose.player,y.pose.player);
  assert.ok(Math.hypot(x.pose.camera.x-y.pose.camera.x,x.pose.camera.y-y.pose.camera.y,x.pose.camera.z-y.pose.camera.z)<.02,'matched fixed camera');
  sameCamera(x.samples[0].q.camera,y.samples[0].q.camera);
  assert.deepEqual(x.quality,y.quality,'matched actual render profile');assert.equal(x.timeOfDay,y.timeOfDay,'same actual day phase');assert.equal(x.weather,y.weather,'same actual weather');
  if(x.id!=='near'){
   assert.deepEqual(x.rays.target.point,y.rays.target.point,'same target geometry');assert.equal(x.rays.target.name,y.rays.target.name);
   assert.deepEqual(x.rays.control,y.rays.control,'adjacent concrete control unchanged');
   if(x.id==='historic')assert.deepEqual(x.rays.target,y.rays.target,'historic brick control unchanged');
  }

  const aa=grouped(x.samples),bb=grouped(y.samples);
  assert.deepEqual([...aa.keys()].sort(),[...bb.keys()].sort(),'all observed natural submitted states match: '+x.id);
  for(const [k,rows] of aa){
   const others=bb.get(k),ac=maxima(rows),bc=maxima(others);
   assert.ok(x.captures.some(c=>c.accepted&&c.signature===k)&&y.captures.some(c=>c.accepted&&c.signature===k),'actual stable screenshot for each natural state');
   assert.ok(rows.length>0&&others.length>0);
   assert.equal(x.captures.find(c=>c.accepted&&c.signature===k).meshes,y.captures.find(c=>c.accepted&&c.signature===k).meshes,'same actual scene meshes at matched submitted state');
   assert.ok(bc.calls-ac.calls<=3,'original +3 draw budget, same actual submitted state '+x.id);
   assert.ok(bc.triangles-ac.triangles<=400,'original +400 triangle budget, same actual submitted state '+x.id);
   deltas.push({id:x.id,state:stateClass(rows[0]),samples:[rows.length,others.length],actualSubmitted:JSON.parse(k),before:ac,after:bc,calls:bc.calls-ac.calls,triangles:bc.triangles-ac.triangles});
  }
  for(const view of [x,y]){
   assert.equal(view.restoration.restored,true);assert.deepEqual(view.restoration.issues,[]);
   const needed=view.id==='west'?['absent','proxy']:view.id==='near'?['proxy','near']:[];
   for(const state of needed)assert.ok(view.samples.filter(r=>stateClass(r)===state).length>=12,'both natural direct-submission states: '+view.id+' '+state);
  }
 }
 assert.ok(a.continue.same&&b.continue.same);
 const result={actualBrowser:true,normalSyntheticXbox:true,scope:'Ordinary Main/Saluda public zebra landing material only, historic brick preserved',base:'4a78bf5660354d3d9d6da01f6103e599ee38b3e1',sameStaticColliders:true,sameGroundCount:true,sameRoute:true,continuePassed:true,drawDelta:deltas,beforeDistance:a.walk.reduce((n,w)=>n+w.distance,0),afterDistance:b.walk.reduce((n,w)=>n+w.distance,0)};
 await writeFile(out+'/comparison.json',JSON.stringify(result,null,2));console.log('PASS MAIN SALUDA SUBMISSION '+JSON.stringify(result));process.exit(0);
}
const url=new URL(entry);assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');assert.ok(['before','after'].includes(phase));
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-untouched-main-saluda';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report={phase,actualBrowser:true,normalSyntheticXbox:true,noPositionOrClockWritesAfterFixture:true,fixed:[]};
async function session(v,fn){
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Paving QA'}),backgroundId:'graft',careerId:'producer',now:10});
 let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
 save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
 save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
 save.world.day=2;save.world.hour=12;
 save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:{x:v.x,z:v.z,y:v.y,heading:v.heading},vehicle:null,seatId:null});
 const m=new Map();assert.ok(writeSave(save,{getItem:k=>m.get(k)??null,setItem:(k,x)=>m.set(k,x)}).ok);
 const ctx=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:m.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 let page;
 try{
  await ctx.addInitScript(()=>{const pad={index:0,connected:true,mapping:'standard',id:'Chester Paving QA',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});window.__pavingPad=pad;window.__TGG_GEO__=true;});
  const external=[],errors=[];await ctx.route('**/*',q=>{const x=new URL(q.request().url());if(x.origin===url.origin||['data:','blob:'].includes(x.protocol))return q.continue();external.push(x.origin);return q.abort();});
  page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(95000);
  async function resume(){await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();await page.waitForFunction(()=>{try{return window.__TGG_WORLD__.session.debugPose().scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished&&window.__TGG_GEO_REPORT__?.some(r=>r.slug==='chester'&&r.ok);}catch{return false;}});}
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
  const first=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  assert.ok(Math.hypot(first.player.x-v.x,first.player.z-v.z)<.04,'actual recorded route fixture');
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save)),before=await read();
  const result=await fn(page,resume);
  const after=await read();for(const k of ['profile','progress'])assert.deepEqual(before[k],after[k]);
  for(const k of ['entry','story','garage','chesterCareerRoute'])assert.deepEqual(before.world[k],after.world[k]);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  return result;
 }catch(e){if(page)await page.screenshot({path:out+'/'+phase+'-failure-'+v.id+'.jpg',type:'jpeg',quality:75}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
try{
 for(const v of views){
  const result=await session(v,async page=>{
   // New successor never infers a pedestrian from total render cost or a ray.
   // Observer is temporarily injected into BOTH exact QA builds and explicitly
   // stopped/restored; raw completed frames and failed screenshot brackets stay.
   await page.waitForFunction(()=>{const f=window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true});return f.player.mode==='foot'&&f.player.speed===0&&f.quality.profile==='mobile-low'&&f.quality.qualityStep===5;},null,{timeout:80000});
   if(v.id==='near'){
    const clearance=await page.evaluate(v=>{const s=window.__TGG_WORLD__.session;return {ground:s.debugGroundAt(v.x,v.z),overlap:s.debugColliders.filter(c=>v.x+.42>c.minX&&v.x-.42<c.maxX&&v.z+.42>c.minZ&&v.z-.42<c.maxZ)};},v);
    assert.deepEqual(clearance.overlap,[],'near fixture on naturally clear authored ground');
   }
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterRenderSubmissions1354('start'));
   const raw=[],samples=[],captures=[];let serial=0,restoration=null,screenshotIndex=0;
   const read=since=>page.evaluate(since=>window.__TGG_WORLD__.session.debugChesterRenderSubmissions1354('read',since),since);
   const ingest=result=>{
    assert.deepEqual(result.issues,[]);
    for(const r of result.records){
      assert.ok(r.serial>serial&&r.serial===r.q.serial&&r.scene==='scene-neighborhood');
      serial=r.serial;raw.push(r);
      assert.ok(r.actor&&r.events.every(e=>e.serial===r.serial&&e.calls>=0&&e.triangles>=0));
      assert.ok(r.events.filter(e=>e.calls>0).every(e=>['near','proxy'].includes(e.kind)&&e.count>0));
      if(r.q.quality.profile==='mobile-low'&&r.q.quality.qualityStep===5&&r.hour>=12&&r.hour<=12.85&&r.q.calls>0&&r.q.triangles>0&&r.q.player.speed===0&&Math.hypot(r.q.player.x-v.x,r.q.player.z-v.z)<.04){
       samples.push(r);
      }
    }
   };
   try{
    const start=performance.now(),needed=v.id==='west'?['absent','proxy']:v.id==='near'?['proxy','near']:[];
    for(;;){
      await page.waitForFunction(last=>window.__TGG_WORLD__.session.debugChesterRenderSubmissions1354('read',last).records.length>0,serial,{timeout:30000});
      ingest(await read(serial));
      const last=samples.at(-1);if(!last)continue;
      const k=signature(last),stable=samples.slice(-3).length===3&&samples.slice(-3).every(r=>frameKey(r)===frameKey(last));
      const accepted=captures.some(c=>c.accepted&&c.signature===k);
      if(!accepted&&stable&&raw.at(-1).serial===last.serial&&screenshotIndex<20){
       const anchor=last,filename=phase+'-'+v.id+'-'+stateClass(anchor)+'-'+screenshotIndex+'.jpg';screenshotIndex++;
       const meshes=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit().meshes);
       const jpeg=await page.screenshot({path:out+'/'+filename,type:'jpeg',quality:78});
       const bracket=await read(serial),actual=bracket.records;
       ingest(bracket);
       const good=actual.length>0&&actual.every(r=>frameKey(r)===frameKey(anchor));
       captures.push({accepted:good,filename,hash:createHash('sha256').update(jpeg).digest('hex'),signature:k,state:stateClass(anchor),first:anchor.serial,last:actual.at(-1)?.serial??anchor.serial,meshes,bracket:actual.map(r=>r.serial)});
      }
      const signatures=[...grouped(samples).keys()],complete=signatures.every(key=>captures.some(c=>c.accepted&&c.signature===key));
      if(samples.length>=18&&complete&&needed.every(k=>samples.filter(r=>stateClass(r)===k).length>=12))break;
      if(performance.now()-start>170000||raw.at(-1)?.hour>12.85)throw Error('No reliable natural matching render states '+JSON.stringify({view:v.id,samples:samples.length,states:[...grouped(samples)].map(([k,rows])=>({k,count:rows.length})),captures}));
    }
   }finally{
    restoration=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterRenderSubmissions1354('stop'));
    await writeFile(out+'/'+phase+'-'+v.id+'-raw-submissions.json',JSON.stringify({raw,samples,captures,restoration},null,2));
   }
   assert.equal(restoration.restored,true);assert.deepEqual(restoration.issues,[]);
   assert.ok(samples.every((r,i)=>!i||r.serial>samples[i-1].serial));
   for(const r of samples){assert.deepEqual(r.q.quality,samples[0].q.quality);assert.equal(r.timeOfDay,samples[0].timeOfDay);assert.equal(r.weather,samples[0].weather);sameCamera(r.q.camera,samples[0].q.camera);}
   const rays=v.id==='near'?null:await page.evaluate(v=>{const s=window.__TGG_WORLD__.session;return {target:s.debugPick(v.target)[0],control:s.debugPick(v.control)[0]};},v);
   if(rays){
    assert.equal(rays.target.name,v.id==='historic'?'chester-historic-pavers':'chester-downtown-brick-sidewalks');
    assert.equal(rays.control.name,'chester-church-east-pavement');
    if(phase==='before'&&v.id!=='historic')assert.equal(rays.target.color,'b09683');
   }
   const pose=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
   return {id:v.id,pose,rays,quality:samples[0].q.quality,timeOfDay:samples[0].timeOfDay,weather:samples[0].weather,samples,captures,restoration};
  });report.fixed.push(result);
 }
 await session({...views[0],id:'walk'},async(page,resume)=>{
  report.walkInitial=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());report.colliders=await page.evaluate(()=>window.__TGG_WORLD__.session.debugColliders);
  const route=[{x:-159.45,z:-189.56},{x:-162.715,z:-192.912},{x:-165.981,z:-196.264},{x:-166.34,z:-196.63},{x:-168.48,z:-194.80}];
  report.walk=[];
  for(const target of route){
   const row=await page.evaluate(async t=>{
    const s=window.__TGG_WORLD__.session,pad=window.__pavingPad,wall=performance.now();let prev=s.debugPose().player,distance=0,maxStep=0,frames=0;
    try{for(;;){const p=s.debugPose().player,dx=t.x-p.x,dz=t.z-p.z,r=Math.hypot(dx,dz);distance+=Math.hypot(p.x-prev.x,p.z-prev.z);maxStep=Math.max(maxStep,Math.abs(p.y-prev.y));prev=p;frames++;
     const boxes=[...(s.debugState.chesterLaneBodies||[])],bus=s.debugChesterBus?.();if(bus){const hx=Math.abs(Math.sin(bus.heading))*3.1+Math.abs(Math.cos(bus.heading))*1.1,hz=Math.abs(Math.cos(bus.heading))*3.1+Math.abs(Math.sin(bus.heading))*1.1;boxes.push({minX:bus.x-hx,maxX:bus.x+hx,minZ:bus.z-hz,maxZ:bus.z+hz});}
     if(boxes.some(b=>p.x+.42>b.minX&&p.x-.42<b.maxX&&p.z+.42>b.minZ&&p.z-.42<b.maxZ))throw Error('Unexpected live traffic overlap');
     if(r<.16)return {target:t,pose:p,distance,maxStep,frames};if(performance.now()-wall>75000)throw Error('Actual route stuck '+JSON.stringify(p));
     const e=Math.atan2(Math.sin(Math.atan2(dx,dz)-p.yaw-p.orbitYaw),Math.cos(Math.atan2(dx,dz)-p.yaw-p.orbitYaw));pad.axes[0]=Math.abs(e)>.055?-Math.sign(e)*Math.min(.9,Math.max(.18,Math.abs(e)*1.55)):0;pad.axes[1]=Math.abs(e)<.075?-Math.min(.65,Math.max(.33,r*.55)):0;await new Promise(requestAnimationFrame);
    }}finally{pad.axes[0]=pad.axes[1]=0;}
   },target);report.walk.push(row);
  }
  const endpoint=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
  assert.ok(Math.hypot(endpoint.x+168.48,endpoint.z+194.80)<.25);
  await page.screenshot({path:out+'/'+phase+'-walk-end.jpg',type:'jpeg',quality:78});
  await page.reload({waitUntil:'domcontentloaded'});await resume();const restored=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
  report.continue={endpoint,restored,same:Math.hypot(endpoint.x-restored.x,endpoint.z-restored.z)<.30};
  assert.ok(report.continue.same,'normal Continue restores crossed-route checkpoint '+JSON.stringify(report.continue));
 });
 await writeFile(out+'/'+phase+'-receipt.json',JSON.stringify(report,null,2));
 console.log('SALUDA SUBMISSION '+JSON.stringify({phase,walk:report.walk,continue:report.continue,fixed:report.fixed.map(({id,samples,captures,restoration})=>({id,samples:samples.length,states:captures.filter(c=>c.accepted).map(c=>({state:c.state,hash:c.hash,signature:c.signature,first:c.first,last:c.last})),restoration}))}));
}finally{await browser.close();}
