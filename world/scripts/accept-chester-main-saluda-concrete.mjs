/** Match only the original Main/Saluda public zebra's two sidewalk strips.
 * Actual fixed-camera day/profile comparison and separate normal controller
 * crossing on disposable save; no position/time mutation after Continue. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import * as THREE from 'three';
import {createCrowd} from '../src/world/game/crowd-figures.js';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [entry,out,phase]=process.argv.slice(2);
// Exact existing low-profile courthouse shopper render signature, independent
// of the material change. It naturally enters the west camera's 38m range.
const visitorRoot=new THREE.Group(),visitor=createCrowd({count:1,seed:68,coats:['#c69572','#557262','#746e9a']});
visitor.addTo(visitorRoot);visitor.setVisible(1);
const visitorCost={calls:0,triangles:0};
visitorRoot.traverse(m=>{if(m.isInstancedMesh&&m.visible&&m.count>0){visitorCost.calls++;visitorCost.triangles+=(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3*m.count;}});
assert.deepEqual(visitorCost,{calls:6,triangles:4774});
const views=[
 {id:'east',x:-158.96,z:-189.10,y:0,heading:-2.3,target:{x:.2,y:.6},control:{x:.5,y:.7}},
 {id:'west',x:-166.34,z:-196.63,y:0,heading:-.85,target:{x:.5,y:.6},control:{x:.5,y:.4}},
 {id:'historic',x:-199.36,z:-175.92,y:0,heading:-1.51,target:{x:.4,y:.6},control:{x:.4,y:.9}}
];
if(entry==='compare'){
 const load=async id=>JSON.parse(await readFile(out+'/'+id+'-receipt.json','utf8')),a=await load('before'),b=await load('after');
 assert.deepEqual(a.colliders,b.colliders);assert.equal(a.walkInitial.surfaces,b.walkInitial.surfaces);assert.equal(a.walkInitial.colliders,b.walkInitial.colliders);
 assert.equal(a.walk.length,b.walk.length);
 for(let i=0;i<a.walk.length;i++){const x=a.walk[i],y=b.walk[i];assert.deepEqual(x.target,y.target);assert.ok(Math.hypot(x.pose.x-y.pose.x,x.pose.z-y.pose.z)<.35);assert.ok(Math.abs(x.pose.y-y.pose.y)<.08);assert.ok(Math.abs(x.maxStep-y.maxStep)<.08);}
 for(let i=0;i<views.length;i++){
  const x=a.fixed[i],y=b.fixed[i];assert.equal(x.id,y.id);assert.deepEqual(x.pose.player,y.pose.player);
  assert.ok(Math.hypot(x.pose.camera.x-y.pose.camera.x,x.pose.camera.y-y.pose.camera.y,x.pose.camera.z-y.pose.camera.z)<.02,'matched fixed camera');
  assert.deepEqual(x.quality,y.quality,'matched actual render profile');assert.equal(x.timeOfDay,y.timeOfDay,'same actual day phase');assert.equal(x.weather,y.weather,'same actual weather');
  assert.deepEqual(x.rays.target.point,y.rays.target.point,'same target geometry in scene');assert.equal(x.rays.target.name,y.rays.target.name);
  assert.deepEqual(x.rays.control,y.rays.control,'adjacent concrete control unchanged');
  if(x.id==='historic')assert.deepEqual(x.rays.target,y.rays.target,'historic brick control unchanged');
  assert.equal(x.meshes,y.meshes,'same number of scene meshes');
  if(x.id==='west'){
    const maxima=rows=>({calls:Math.max(...rows.map(r=>r.calls)),triangles:Math.max(...rows.map(r=>r.triangles))});
    for(const view of [x,y]){
      const a=view.shopper.states.absent,p=view.shopper.states.present;
      assert.ok(a.length>=12&&p.length>=12,'both distinct natural shopper states measured');
      assert.ok(view.shopper.evidence.some(e=>e.state==='present'&&e.picks.length>0)&&view.shopper.evidence.some(e=>e.state==='absent'&&!e.picks.length),'actual ray provenance for both natural states');
      const aa=maxima(a),pp=maxima(p);
      assert.deepEqual({calls:pp.calls-aa.calls,triangles:pp.triangles-aa.triangles},visitorCost,'natural visitor render increment independently matches exact original source');
    }
    for(const state of ['absent','present']){
      const aa=maxima(x.shopper.states[state]),bb=maxima(y.shopper.states[state]);
      assert.ok(bb.calls-aa.calls<=3,'original small render draw budget, same natural '+state+' state');
      assert.ok(bb.triangles-aa.triangles<=400,'original triangle budget, same natural '+state+' state');
    }
  }
  assert.ok(y.maxCalls-x.maxCalls<=3,'original small render draw budget');
  assert.ok(y.maxTriangles-x.maxTriangles<=400,'original triangle budget');
 }
 assert.ok(a.continue.same&&b.continue.same);
 const result={actualBrowser:true,normalSyntheticXbox:true,scope:'Main/Saluda Main Street existing ordinary sidewalk strip material only; historic brick controls unchanged.',base:'359b4febe333b5fa6e19008e1065ce1f14a457ae',sameStaticColliders:true,sameGroundCount:true,sameRoute:true,continuePassed:true,drawDelta:b.fixed.map((x,i)=>({id:x.id,calls:x.maxCalls-a.fixed[i].maxCalls,triangles:x.maxTriangles-a.fixed[i].maxTriangles})),beforeDistance:a.walk.reduce((n,w)=>n+w.distance,0),afterDistance:b.walk.reduce((n,w)=>n+w.distance,0)};
 await writeFile(out+'/comparison.json',JSON.stringify(result,null,2));console.log('PASS MAIN SALUDA CONCRETE '+JSON.stringify(result));process.exit(0);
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
   // First attempt retained: cached debugState.perf was sampled during an
   // adaptive 4→5 transition. Use existing completed-render serial provenance,
   // full live quality, and never compare incomplete/adapting renderer frames.
   await page.waitForFunction(()=>{const f=window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true});return f.player.mode==='foot'&&f.player.speed===0&&f.quality.profile==='mobile-low'&&f.quality.qualityStep===5;},null,{timeout:80000});
   const capture=await page.evaluate(v=>new Promise((resolve,reject)=>{
    // The west view includes a naturally culled courthouse visitor. Detect it
    // using the existing read-only world ray against its entire known route,
    // not by guessing a state from the measured cost or hiding any actor.
    const west=v.id==='west',states={absent:[],present:[]},evidence=[],raw=[];
    let signature=null,shopperState=null;
    function shopperRays(q,s){
      const [cx,cy,cz]=q.camera.position,[qx,qy,qz,qw]=q.camera.quaternion;
      const ix=-qx,iy=-qy,iz=-qz,tan=Math.tan(q.camera.fov*Math.PI/360),aspect=innerWidth/innerHeight,found=[];
      for(let i=0;i<=30;i++)for(const y of [.63,1.03,1.43]){
        const t=i/30,vx=-201.08+6.02*t-cx,vy=y-cy,vz=-172.04-1.27*t-cz;
        // Rotate the world vector by the camera quaternion inverse.
        const tx=2*(iy*vz-iz*vy),ty=2*(iz*vx-ix*vz),tz=2*(ix*vy-iy*vx);
        const x=vx+qw*tx+iy*tz-iz*ty,yy=vy+qw*ty+iz*tx-ix*tz,z=vz+qw*tz+ix*ty-iy*tx;
        if(z>=0)continue;
        const sx=(x/(-z*tan*aspect)+1)/2,sy=(1-yy/(-z*tan))/2;
        if(sx<=0||sx>=1||sy<=0||sy>=1)continue;
        const hit=s.debugPick({x:sx,y:sy}).find(h=>h.trail.includes('chester-downtown-shoppers'));
        if(hit)found.push({screen:[sx,sy],hit});
      }
      return found;
    }
    const s=window.__TGG_WORLD__.session,started=performance.now(),observations=[];let previous=s.debugRenderAudit({frameEvidence:true}).serial,rows=[],key=null;
    const frame=()=>{const q=s.debugRenderAudit({frameEvidence:true}),state=s.debugState;
     if(q.serial>previous){
      previous=q.serial;const quality=JSON.stringify(q.quality);
      if(quality!==key){observations.push({serial:q.serial,hour:state.hour,quality:q.quality});rows=[];key=quality;}
      if(q.quality.profile==='mobile-low'&&q.quality.qualityStep===5&&state.hour>=12&&state.hour<=12.85&&q.calls>0&&q.triangles>0){
       const row={serial:q.serial,pose:s.debugPose(),calls:q.calls,triangles:q.triangles,hour:state.hour,timeOfDay:state.timeOfDay,weather:state.weather.id,quality:q.quality};
       rows.push(row);
       if(west){
         const next=q.calls+':'+q.triangles;
         if(next!==signature||shopperState===null){
           signature=next;const picks=shopperRays(q,s);shopperState=picks.length?'present':'absent';
           evidence.push({serial:q.serial,hour:state.hour,calls:q.calls,triangles:q.triangles,state:shopperState,picks:picks.slice(0,6)});
         }
         raw.push({...row,state:shopperState});states[shopperState].push(row);
       }
      }
      if(west&&states.absent.length>=12&&states.present.length>=12){
        // Retain all observed completed frames for each natural state; no
        // late frame is omitted. Aggregate budget includes both state maxima.
        return resolve({samples:raw,settled:[],observations,shopper:{states,evidence,raw}});
      }
      if(!west&&rows.length>=18)return resolve({samples:rows.slice(-12),settled:rows.slice(0,-12),observations,shopper:null});
     }
     if(performance.now()-started>150000||state.hour>12.85)return reject(Error('No stable distinct completed fixed renders and both natural shopper states '+JSON.stringify({observations,count:rows.length,states:{absent:states.absent.length,present:states.present.length},evidence})));
     requestAnimationFrame(frame);
    };requestAnimationFrame(frame);
   }),v);
   const samples=capture.samples;
   if(v.id==='west'){assert.ok(samples.length>=24);assert.ok(capture.shopper.states.absent.length>=12&&capture.shopper.states.present.length>=12);}else assert.equal(samples.length,12);assert.ok(samples.every(s=>s.pose.player.speed===0&&Math.hypot(s.pose.player.x-v.x,s.pose.player.z-v.z)<.04));
   for(let i=0;i<samples.length;i++){const s=samples[i];assert.deepEqual(s.quality,samples[0].quality);assert.equal(s.timeOfDay,samples[0].timeOfDay);assert.equal(s.weather,samples[0].weather);if(i)assert.ok(s.serial>samples[i-1].serial,'distinct completed render serial');}
   const rays=await page.evaluate(v=>{const s=window.__TGG_WORLD__.session;return {target:s.debugPick(v.target)[0],control:s.debugPick(v.control)[0]};},v);
   assert.equal(rays.target.name,v.id==='historic'?'chester-historic-pavers':'chester-downtown-brick-sidewalks');
   assert.equal(rays.control.name,'chester-church-east-pavement');
   // Material arrays are not exposed by this existing read-only debug ray.
   // Source group contract certifies selected material; actual pixels below
   // show the change. Never infer a texture from the ray's missing array field.
   if(phase==='before'&&v.id!=='historic')assert.equal(rays.target.color,'b09683');
   const beforeScreenshot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
   const jpeg=await page.screenshot({path:out+'/'+phase+'-'+v.id+'.jpg',type:'jpeg',quality:78}),hash=createHash('sha256').update(jpeg).digest('hex'),base64=jpeg.toString('base64');
   const afterScreenshot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
   assert.deepEqual(beforeScreenshot.quality,samples[0].quality);assert.deepEqual(afterScreenshot.quality,samples[0].quality);
   assert.ok(afterScreenshot.serial>=beforeScreenshot.serial&&beforeScreenshot.serial>=samples.at(-1).serial);
   const meshes=await page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit().meshes);
   for(let i=0;i<base64.length;i+=10000)console.log('SALUDA CONCRETE FRAME '+phase+' '+v.id+' '+i+' '+base64.slice(i,i+10000));
   return {id:v.id,pose:samples[0].pose,rays,quality:samples[0].quality,timeOfDay:samples[0].timeOfDay,weather:samples[0].weather,maxCalls:Math.max(...samples.map(s=>s.calls)),maxTriangles:Math.max(...samples.map(s=>s.triangles)),meshes,samples,settled:capture.settled,qualityObservations:capture.observations,shopper:capture.shopper,beforeScreenshot,afterScreenshot,hash};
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
 console.log('SALUDA CONCRETE '+JSON.stringify({phase,walk:report.walk,continue:report.continue,fixed:report.fixed.map(({id,maxCalls,maxTriangles,meshes,hash,rays})=>({id,maxCalls,maxTriangles,meshes,hash,rays}))}));
}finally{await browser.close();}
