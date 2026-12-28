/** Fixed authored Main Street capture only; separately run untouched normal route acceptance. */
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {PerspectiveCamera,Vector3} from 'three';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {weatherAt} from '../src/world/weather.js';
const [entry,out,phase]=process.argv.slice(2),qa='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-wet-qa-untouched';
const sha=x=>createHash('sha256').update(x).digest('hex');
const profiles=['performance','mobile-low'];
// QA camera only: exact north sidewalk projection y=.866 (prior y=1.025 outside).
const camera={x:20,y:5,z:2.5,tx:20,ty:.05,tz:9.4};
const spot={x:20,z:5.58,y:.12,heading:0};
const seeds={dry:24,wet:107};
const points={
 road:[[20,.06,10.5],[20,.06,13.5],[23,.06,10.5]],
 control:[[19.25,.12,5.58],[19.5,.12,5.58],[19,.12,5.58],[18.75,.12,5.58],[18.5,.12,5.58],[18.25,.12,5.58]],
 mark:[[20,.077,12.145],[20,.077,11.855],[23,.077,12.145]],
};
const targetNames={road:'chester-pavement-main',control:'chester-cut-sidewalks',mark:'chester-centre-lines'};
function projectAuthored(frame,point){
 // Actual session's recorded camera; same declared 970x690 viewport as baseline.
 const a=frame.camera,c=new PerspectiveCamera(a.fov,970/690,a.near,a.far);
 c.position.fromArray(a.position);c.quaternion.fromArray(a.quaternion);c.updateMatrixWorld(true);
 const v=new Vector3(...point).project(c);
 return {x:(v.x+1)/2,y:(1-v.y)/2,z:v.z};
}

const normal=(a,b)=>Math.abs(a-b)<=1e-8;
if(entry==='compare'){
 const a=JSON.parse(await readFile(out+'/before.json','utf8')),b=JSON.parse(await readFile(out+'/after.json','utf8'));
 const deltas=[];
 for(let i=0;i<a.views.length;i++){
  const x=a.views[i],y=b.views[i];
  assert.equal(x.id,y.id);assert.equal(x.profile,y.profile);assert.deepEqual(x.pose,y.pose);assert.deepEqual(x.locked,y.locked);
  assert.deepEqual(x.colliders,y.colliders);assert.deepEqual(x.ground,y.ground);
  assert.deepEqual(x.rays,y.rays);assert.deepEqual(x.weather,y.weather);
  assert.deepEqual(x.light,y.light);assert.equal(x.hour,y.hour);
  assert.deepEqual(x.material.maps,y.material.maps);assert.deepEqual(x.material.dry,y.material.dry);
  assert.equal(x.material.chester,false);assert.equal(y.material.chester,true);
  const pairs=[];
  for(const u of x.frames)for(const v of y.frames){
   if(JSON.stringify(u.quality)!==JSON.stringify(v.quality))continue;
   if(u.counters.calls!==v.counters.calls||u.counters.triangles!==v.counters.triangles||u.counters.textures!==v.counters.textures)continue;
   if(!u.camera.position.every((n,j)=>normal(n,v.camera.position[j]))||!u.camera.quaternion.every((n,j)=>normal(n,v.camera.quaternion[j])))continue;
   assert.equal(u.camera.fov,v.camera.fov);assert.equal(u.camera.near,v.camera.near);assert.equal(u.camera.far,v.camera.far);
   if(x.id.endsWith('dry')){
    // Strict exact decoded static road/control pixels, not a tolerant JPEG comparison.
    if(u.road.hash!==v.road.hash||u.control.hash!==v.control.hash)continue;
   }else{
    // Readability: no black wash or clip, static sidewalk stays within 4 levels,
    // asphalt luminance difference must be nonzero and localized.
    if(u.road.hash===v.road.hash||Math.abs(u.control.mean-v.control.mean)>4||v.road.mean<15||v.road.clipped>.02)continue;
    if(Math.abs(v.mark.mean-v.road.mean)<Math.max(8,Math.abs(u.mark.mean-u.road.mean)*.9))continue;
   }
   pairs.push({before:u.file,after:v.file,roadMean:[u.road.mean,v.road.mean],controlMean:[u.control.mean,v.control.mean],roadHash:[u.road.hash,v.road.hash],markContrast:[Math.abs(u.mark.mean-u.road.mean),Math.abs(v.mark.mean-v.road.mean)],counters:u.counters});
  }
  assert.ok(pairs.length>=1,'no matched valid completed A/B frame '+x.id);
  if(x.id.endsWith('dry')){const {chester:_,...before}=x.material,{chester:__,...after}=y.material;assert.deepEqual(before,after);}
  else {assert.ok(y.material.roughness<x.material.roughness&&y.material.metalness<x.material.metalness&&y.material.envMapIntensity>x.material.envMapIntensity);}
  deltas.push({id:x.id,pairs});
 }
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);assert.deepEqual(a.external,[]);assert.deepEqual(b.external,[]);
 await writeFile(out+'/comparison.json',JSON.stringify({base:'1ae1816f17333ed199b1dde72661be435d0b514e',fixedCapture:true,normalRouteSeparate:true,deltas},null,2));console.log('PASS actual fixed Chester wet road comparison');process.exit(0);
}
assert.ok(['before','after'].includes(phase));const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});const result={phase,views:[],errors:[],external:[]};
let locked=phase==='after'?JSON.parse(await readFile(out+'/roi-lock.json','utf8')):null;
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 for(const profile of profiles)for(const [condition,seed] of Object.entries(seeds)){
  const id=profile+'-'+condition,{profile:playerProfile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Weather QA'}),backgroundId:'graft',careerId:'producer',now:10});
  let save=skipMovingDay(createCareerSave({profile:playerProfile,now:20}).save,21).save;
  save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'chester'};
  save.settings={...save.settings,profile,displayProfile:profile,sound:false,reducedMotion:true,weatherFx:true};
  Object.assign(save.world,{day:3,hour:10.5,weatherSeed:seed});
  save=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',player:spot,vehicle:null,seatId:null});
  const mem=new Map();assert.ok(writeSave(save,{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok);
  const ctx=await browser.newContext({viewport:{width:970,height:690},reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  await ctx.addInitScript(()=>{window.__TGG_GEO__=true;});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(['data:','blob:'].includes(u.protocol))return route.continue();if(u.origin!==url.origin||/\/(music|audio\/tgg-catalog|face-scan-kit)\//i.test(u.pathname)){result.external.push(u.pathname);return route.abort();}return route.continue();});
  const page=await ctx.newPage();page.setDefaultTimeout(95000);page.on('pageerror',e=>result.errors.push(e.message));page.on('console',m=>{if(/shader error|THREE.WebGLProgram|VALIDATE_STATUS|context lost/i.test(m.text()))result.errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)result.errors.push(r.status()+' '+new URL(r.url()).pathname);});
  try{
   await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
   await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-neighborhood'&&window.__TGG_WORLD__.loading?.().finished);
   await page.evaluate(({profile,camera})=>{const s=window.__TGG_WORLD__.session;s.applyProfile(profile);s.skipCinematic?.();s.debugObserve(camera);s.debugSetHour(10.5);},{profile,camera});
   await page.waitForFunction(()=>{const s=window.__TGG_WORLD__.session;try{return s.debugChesterWetSurfaceQA().material.maps.every(m=>m?.width>0&&m?.height>0);}catch{return false;}});
   // Verify independent projection against original observer's actual north point.
   // No observer/runtime changes; freeze baseline winning world points before any pixel sampling.
   const current=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterWetSurfaceQA());
   const reference=projectAuthored(current.frame,[20,.12,5.58]);
   for(const key of ['x','y','z'])assert.ok(normal(reference[key],current.projections.control[1][key]),'actual camera projection mismatch '+key);
   const projected=Object.fromEntries(Object.entries(points).map(([label,qq])=>[label,qq.map((point,index)=>({...projectAuthored(current.frame,point),point,index}))]));
   const observation=await page.evaluate(({projected,locked,targetNames})=>{
    const s=window.__TGG_WORLD__.session,found={},attempts=[];
    for(const [label,name] of Object.entries(targetNames)){const radius=label==='mark'?.001:.008;
     for(const {x,y,z,point,index} of projected[label]){
      if(z< -1||z>1||x<radius||x>1-radius||y<radius||y>1-radius){attempts.push({label,name,x,y,z,point,index,radius,inside:false});continue;}
      const coords=[[x,y],[x-radius,y-radius],[x-radius,y+radius],[x+radius,y-radius],[x+radius,y+radius]];
      const hits=coords.map(([a,b])=>s.debugPick({x:a,y:b}));
      const rays=hits.map(h=>h[0]),accepted=rays.every(r=>r?.name===name);
      attempts.push({label,name,x,y,z,point,index,radius,inside:true,accepted,coords,hits});
      // First baseline dry chooses only by strict authored ray identity, never pixels.
      // All other profiles/weather/builds must use that one exact world-point index.
      if(accepted&&!found[label]&&(!locked||locked[label].index===index))found[label]={x,y,radius,point,index,rays:rays.map(({name,trail,map,materialType,geometry,point})=>({name,trail,map,materialType,geometry,point}))};
     }
    }return {found,attempts,projected,locked,frame:s.debugChesterWetSurfaceQA().frame};
   },{projected,locked,targetNames});
   await writeFile(out+'/'+phase+'-'+id+'-ray-diagnostics.json',JSON.stringify(observation,null,2));
   const pick=observation.found;
   if(!pick.road||!pick.control||!pick.mark){
    // Failure context is deliberately unqualified, never used by A/B acceptance.
    try{
     const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
     if(png?.startsWith('data:image/png;base64,'))await writeFile(out+'/'+phase+'-'+id+'-unqualified.png',Buffer.from(png.split(',')[1],'base64'));
     await page.screenshot({path:out+'/'+phase+'-'+id+'-unqualified-context.png'});
    }catch(e){await writeFile(out+'/'+phase+'-'+id+'-capture-error.txt',String(e));}
    for(const [label,name] of Object.entries(targetNames))assert.ok(pick[label],'No authored '+name+' ROI at fixed camera and locked candidate');
   }
   if(!locked){
    assert.equal(phase,'before');assert.equal(id,'performance-dry');
    locked=Object.fromEntries(Object.entries(pick).map(([label,p])=>[label,{point:p.point,index:p.index,x:p.x,y:p.y,radius:p.radius}]));
    await writeFile(out+'/roi-lock.json',JSON.stringify(locked,null,2));
   }else for(const [label,p] of Object.entries(pick)){
    const q=locked[label];
    assert.deepEqual(p.point,q.point);assert.equal(p.index,q.index);assert.equal(p.radius,q.radius);
    assert.ok(normal(p.x,q.x)&&normal(p.y,q.y),'locked actual projection mismatch '+label);
   }
   const evidence=await page.evaluate(({camera,spot})=>{const s=window.__TGG_WORLD__.session;s.debugSetHour(10.5);s.debugObserve(camera);const e=s.debugChesterWetSurfaceQA();return {...e,pose:s.debugPose().player,colliders:s.debugColliders,ground:[s.debugGroundAt(spot.x,spot.z),s.debugGroundAt(20,12)]};},{camera,spot});
   assert.equal(evidence.frame.quality.profile,profile);
   const expected=weatherAt({day:3,hour:10.5,seed});for(const key of ['id','rain','wetness'])assert.equal(evidence.weather[key],expected[key]);
   assert.ok(Math.hypot(evidence.pose.x-spot.x,evidence.pose.z-spot.z)<.25);
   const view={id,profile,pose:evidence.pose,colliders:evidence.colliders,ground:evidence.ground,weather:evidence.weather,light:evidence.light,hour:evidence.hour,material:evidence.material,rays:pick,locked,frames:[]};result.views.push(view);
   for(let i=0;i<6;i++){
    const frame=await page.evaluate(async({camera,pick})=>{
     const s=window.__TGG_WORLD__.session;await new Promise(r=>requestAnimationFrame(r));s.debugSetHour(10.5);s.debugObserve(camera);
     // Existing captureFrame renders synchronously. Observer samples the exact resulting serial.
     const png=s.captureFrame();if(!png?.startsWith('data:image/png;base64,'))throw Error('Actual captured PNG unavailable');
     const e=s.debugChesterWetSurfaceQA();const image=await createImageBitmap(await (await fetch(png)).blob());
     const c=new OffscreenCanvas(image.width,image.height),g=c.getContext('2d');g.drawImage(image,0,0);const regions={};
     for(const [label,p] of Object.entries(pick)){
      const r=Math.max(1,Math.floor(p.radius*Math.min(image.width,image.height))),x=Math.round(p.x*image.width),y=Math.round(p.y*image.height);
      const a=g.getImageData(x-r,y-r,2*r+1,2*r+1).data;let sum=0,clip=0;for(let k=0;k<a.length;k+=4){sum+=.2126*a[k]+.7152*a[k+1]+.0722*a[k+2];if(a[k]===255&&a[k+1]===255&&a[k+2]===255)clip++;}
      regions[label]={bytes:Array.from(a),mean:sum/(a.length/4),clipped:clip/(a.length/4)};
     }image.close();return {png,e,regions};
    },{camera,pick});
    assert.equal(frame.e.hour,10.5);assert.deepEqual(frame.e.weather,evidence.weather);
    assert.ok(frame.e.counters.serial>0);assert.equal(frame.e.counters.serial,frame.e.frame.serial);
    assert.equal(frame.e.counters.calls,frame.e.frame.calls);assert.equal(frame.e.counters.triangles,frame.e.frame.triangles);
    assert.deepEqual(frame.e.material,evidence.material);
    const file=phase+'-'+id+'-'+i+'.png';await writeFile(out+'/'+file,Buffer.from(frame.png.split(',')[1],'base64'));
    const stats=Object.fromEntries(Object.entries(frame.regions).map(([key,{bytes,...rest}])=>[key,{hash:sha(Buffer.from(bytes)),...rest}]));
    view.frames.push({file,quality:frame.e.frame.quality,camera:frame.e.frame.camera,counters:frame.e.counters,...stats});
   }
   await page.screenshot({path:out+'/'+phase+'-'+id+'-context.png'});
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  }catch(error){
   // Preserve any later gate failure, distinct from accepted A/B results.
   await writeFile(out+'/'+phase+'-'+id+'-failed-gate.txt',String(error));
   try{
    const png=await page.evaluate(()=>window.__TGG_WORLD__?.session?.captureFrame());
    if(png?.startsWith('data:image/png;base64,'))await writeFile(out+'/'+phase+'-'+id+'-failed-gate-unqualified.png',Buffer.from(png.split(',')[1],'base64'));
    await page.screenshot({path:out+'/'+phase+'-'+id+'-failed-gate-context.png'});
   }catch(e){await writeFile(out+'/'+phase+'-'+id+'-failed-gate-capture-error.txt',String(e));}
   throw error;
  }finally{await ctx.close();await writeFile(out+'/'+phase+'.json',JSON.stringify(result,null,2));}
 }
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);
}finally{await browser.close();}
