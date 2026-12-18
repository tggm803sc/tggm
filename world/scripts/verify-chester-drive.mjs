// Place under world/scripts, run against a loopback QA build. All movement
// after the one disposable Garage Continue checkpoint uses Chromium inputs.
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const world=resolve(process.env.TGG_WORLD_PATH||new URL('..',import.meta.url).pathname);
const load=name=>import(pathToFileURL(resolve(world,name)));
const {chromium}=await load('node_modules/playwright/index.mjs');
const {createCareerSave,SAVE_KEY,writeSave}=await load('src/world/save.js');
const {withWorldPosition}=await load('src/world/world-position.js');
const {FAMILY_GARAGE_START}=await load('src/world/game/family-driveway-link.js');
const {CHESTER_HOUSE_SETBACK}=await load('src/world/life/chester-property-layout.js');
const {CHESTER_PARK_GATE}=await load('src/world/game/chester-saluda-park-link.js');
const {sc9LanePoints}=await load('src/world/life/chester-sc9-route.js');
const [address,out='/tmp/chester-live-drive-proof']=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const durableDir=process.env.TGG_DURABLE_EVIDENCE;
if(durableDir)await mkdir(durableDir,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1', sentinel='normal-save-do-not-change-chester-drive';
const original=createCareerSave({profile:{id:'chester-drive-browser-proof',name:'Jordan QA',cash:950,careerId:'producer'}}).save;
const save={...original,settings:{...original.settings,displayProfile:'mobile',reducedMotion:true,sound:false},
  world:{...original.world,entry:{...original.world.entry,stage:'family-home',vehicleId:'family-sedan',starterGaragePending:false}}};
const memory=new Map();
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'vehicle',
  player:{...FAMILY_GARAGE_START,y:0},vehicle:{...FAMILY_GARAGE_START,id:'family-sedan'},seatId:'driver'}),
 {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
assert.ok(memory.get(SAVE_KEY),'disposable Continue save exists');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
 '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:480,height:300},hasTouch:true,reducedMotion:'reduce',
 storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
   {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
const errors=[],steps=[],held=new Set();
page.on('pageerror',e=>errors.push(e.message));
page.on('console',e=>{if(e.type()==='error'&&/shader|webglprogram/i.test(e.text()))errors.push(e.text());});
page.setDefaultTimeout(32500);
function record(label,data={}){steps.push({label,...data});console.log('STEP',label,JSON.stringify(data));}
const query=(fn,params)=>page.evaluate(fn,params);
const read=()=>query(()=>{const s=window.__TGG_WORLD__.session;return {scene:s.debugPose().scene,car:s.debugDriveState(),pose:s.debugPose()};});
const prompt=()=>query(()=>document.querySelector('.w-prompt-label')?.textContent?.trim()||'');
const frame=()=>query(()=>new Promise(resolve=>{ const id=setTimeout(resolve,350); requestAnimationFrame(()=>{clearTimeout(id);resolve();}); }));
const norm=x=>Math.atan2(Math.sin(x),Math.cos(x));
async function keys(...next){
 let current=new Set(next);
 for(const k of held)if(!current.has(k)){await page.keyboard.up(k);held.delete(k);}
 for(const k of current)if(!held.has(k)){await page.keyboard.down(k);held.add(k);}
}
async function brake(label){
 try {
   await keys('Space');
   await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.28,null,{timeout:21000,polling:100});
 } finally {await keys();}
 record(label,(await read()).car);
}
async function capture(label) {
 const value=await query(()=>{
   const s=window.__TGG_WORLD__.session;
   return {image:s.captureFrame(), profile:s.graphics().profile, pose:s.debugPose(),car:s.debugDriveState()};
 });
 assert.equal(value.profile,'mobile-low');
 const png=Buffer.from(value.image.split(',')[1]||'','base64');
 assert.ok(value.image.startsWith('data:image/png;base64,')&&png.length>9000,`blank checkpoint: ${label}`);
 await writeFile(resolve(out,label+'.png'),png);
 if(durableDir)await writeFile(resolve(durableDir,label+'.png'),png);
 const {image:_,...data}=value;
 record(label,{...data,screenshot:label+'.png'});
}
async function pullWest(){
 let phase=0,cross=false,flip=1; // mirror the opening garage's alternating forward/reverse maneuver
 if(process.env.TGG_START_EAST==='1')flip=-1;
 const deadline=Date.now()+135000;
 try {
  while(Date.now()<deadline){
    let {scene,car}=await read();
    assert.ok(car.canDrive,JSON.stringify({scene,car}));
    if(!cross&&scene==='scene-neighborhood'){
      cross=true;
      const xAtMouth=car.x-(car.z-11.85)*Math.tan(car.heading);
      assert.ok(Math.abs(xAtMouth-12.2)<1.05&&car.speed>0,JSON.stringify({xAtMouth,car}));
      record('garage-physical-main-street',{xAtMouth,car});
    }
    const h=flip*-car.heading;
    if(cross&&phase===0&&h>=.93)phase=1;
    if(phase===1&&h>=1.72)phase=2;
    if(phase===2&&h>=2.13)phase=3;
    if(phase===3&&h<=1.58){
      record(flip===1?'main-westbound':'main-eastbound',car);return car;
    }
    const turn=cross||car.z>=9.35+CHESTER_HOUSE_SETBACK;
    const steer=(phase===1||phase===3)?-1:turn?1:0;
    const throttle=phase===1?(car.speed>-1.65?-1:0):(car.speed<2.55?1:0);
    await keys(...[steer&&((steer*flip)>0?'d':'a'),throttle&&(throttle>0?'w':'s')].filter(Boolean));
    await frame();
  }
 }finally{await keys();}
 throw Error('garage turn timed out '+JSON.stringify({phase,cross,result:await read()}));
}
function alongSegment(a,b,car){
 const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
 return {dx,dz,len,along:((car.x-a[0])*dx+(car.z-a[1])*dz)/len,
   offset:Math.abs((car.x-a[0])*dz-(car.z-a[1])*dx)/len};
}
async function follow(label,points,{cruise=9,limit=240000,maxError=4.4}={}){
 const first=await read();
 assert.equal(first.scene,'scene-neighborhood');
 points=[[first.car.x,first.car.z],...points];
 let i=0,peak=0,last,notify=Date.now()+16000;
 const deadline=Date.now()+limit;
 try{
  while(Date.now()<deadline){
   const {scene,car}=await read(); last=car;
   assert.ok(scene==='scene-neighborhood'&&car.canDrive,JSON.stringify({label,scene,car}));
   const a=points[i],b=points[i+1],c=points[i+2];
   const {len,dx,dz,along,offset}=alongSegment(a,b,car);
   const remaining=len-along;
   peak=Math.max(peak,offset);
   if(offset>maxError)throw Error(`${label} left path at ${i} by ${offset.toFixed(2)} m: ${JSON.stringify(car)}`);
   if(remaining<=1.35&&offset<=2.15){
    if(c){i+=1;continue;}
    record(label,{car,maxLateralError:+peak.toFixed(2)});return car;
   }
   const ahead=Math.min(8,Math.max(2.7,car.speed*.53));
   let t=Math.max(0,Math.min(1,(along+ahead)/len)),x=a[0]+dx*t,z=a[1]+dz*t;
   if(c&&remaining<ahead){
     const l=Math.hypot(c[0]-b[0],c[1]-b[1]);
     t=Math.min(.62,(ahead-Math.max(0,remaining))/l);x=b[0]+(c[0]-b[0])*t;z=b[1]+(c[1]-b[1])*t;
   }
   // Aim beyond the final stop by a metre so the car cannot oscillate
   // across a sub-metre end marker; braking is a separate, real input.
   if(!c&&remaining<3){x=b[0]+dx/len*1.7;z=b[1]+dz/len*1.7;}
   const error=norm(Math.atan2(x-car.x,z-car.z)-car.heading);
   let cap=Math.abs(error)>.24?Math.min(4.2,cruise):cruise;
   if(remaining<9)cap=Math.min(cap,c?5.0:2.65);
   const want=[Math.abs(error)>.072?(error>0?'a':'d'):null,car.speed<cap-.26?'w':null,
     car.speed>cap+.85?'Space':null].filter(Boolean);
   await keys(...want);
   if(Date.now()>notify){
     console.log('DRIVING',label,i,JSON.stringify(car)); notify=Date.now()+16000;
   }
   await frame();
  }
 }finally{await keys();}
 throw Error(`${label} stalled at ${i}: ${JSON.stringify(last)}`);
}
const touch=await page.context().newCDPSession(page);
let touchDown=false;
async function stopStick(){if(touchDown)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});touchDown=false;}
async function walkTo(x,z,label){
 const deadline=Date.now()+45000;
 try {
  while(Date.now()<deadline){
   const {pose}=await read(); const p=pose.player;
   const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
   if(d<.65){record('walk-'+label,p);return;}
   const h=p.yaw+p.orbitYaw, strength=Math.min(.92,Math.max(.35,d*.53));
   const r=await page.locator('.w-stick').boundingBox();
   assert.ok(r,'touch HUD stick must be available for foot navigation');
   const reach=r.width*.37*strength/d;
   const pt={id:1,x:r.x+r.width/2+(-dx*Math.cos(h)+dz*Math.sin(h))*reach,
       y:r.y+r.height/2+(-dx*Math.sin(h)-dz*Math.cos(h))*reach};
   await touch.send('Input.dispatchTouchEvent',{type:touchDown?'touchMove':'touchStart',touchPoints:[pt]});touchDown=true;
   await frame();
  }
 }finally{await stopStick();}
 throw Error('foot route stalled '+label+JSON.stringify(await read()));
}
const downtownInbound=[[-147,14],[-156,13.8],[-160,9],[-160,-55],[-163.2,-64.4],
 [-198.9,-112.5],[-214.3,-131.45],[-215.8,-135.2],[-198.3,-149.1],[-196.4,-150.5],[-192,-149.8]];
const downtownOutbound=[[-159,-148.3],[-133,-147.7],[-95,-146.4],[-52,-144.6],[-40,-144],[-36.24,-140],
 [-36.24,-69],[-39,-64],[-61,-64],[-65,-60],[-65,-49],[-69,-45],[-153,-45],[-159.6,-42],
 [-160,6],[-155,9.55],[-140,9.55]];
const east=sc9LanePoints(-2.45);
const west=sc9LanePoints(2.45);
const byX=(a,b,x)=>[x,a.z+(b.z-a.z)*(x-a.x)/(b.x-a.x)];
const x746=byX(east[6],east[7],746);
const x866=byX(west[6],west[7],866);
try {
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive,null,{timeout:70000,polling:150});
 await query(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.debugSetHour(13.8);s.skipCinematic?.();});
 let start=await read();
 assert.equal(start.scene,'scene-family-home');
 assert.ok(Math.hypot(start.car.x-FAMILY_GARAGE_START.x,start.car.z-FAMILY_GARAGE_START.z)<.12);
 record('continue-disposable-family-garage',start.car);await capture('01-family-garage');
 await pullWest();
 await follow('main-west-and-downtown-seam',downtownInbound,{cruise:8.3,maxError:5});
 await capture('02-main-gadsden-courthouse');
 await follow('gadsden-new-connector-back-to-main',downtownOutbound,{cruise:7.5,maxError:4.9});
 await follow('main-to-chester-bypass-western-return',[[55,9.55],[140,9.55],...east.slice(0,7).map(p=>[p.x,p.z]),x746,
   [750,x746[1]-3.7],[752,58],[752,42],[755,36],[775,33.9],[828,33.9],[844,33.9]],{cruise:15.7,maxError:5.1,limit:320000});
 await capture('03-cochran-motors-yard');
 await follow('bypass-eastern-return-and-new-woods-ferry-link',[[870,33.9],[875,36],[875,48],[874.6,63],[874,69.5],[872,73.2],x866,
   ...[...west.slice(0,7)].reverse().map(p=>[p.x,p.z]),[158,14.45],[70,14.45],[-35,14.45],[-92,14.45],
   [-97.5,16],[-99,21],[-99,88],[-101,93.9],[-110,94],[-115.6,93.4],[-117.8,90.2],[-117.8,86.4],[-119.6,84.0]],{cruise:14.9,maxError:5.35,limit:350000});
 await brake('park-on-woods-ferry-apron');
 await capture('04-woods-ferry-state-park-approach');
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().mode==='foot',null,{timeout:27000});
 const foot=await read();
 if(Math.abs(foot.pose.player.x-CHESTER_PARK_GATE.x)>.35)await walkTo(CHESTER_PARK_GATE.x,foot.pose.player.z,'around-parked-car');
 await walkTo(CHESTER_PARK_GATE.x,CHESTER_PARK_GATE.z,'state-park-gate');
 assert.match(await prompt(),/enter chester state park/i);
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-state-park',null,{timeout:30000});
 await capture('05-state-park-trailhead');
 assert.equal(await query(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);
 record('completed-real-input-only',{normalSaveUntouched:true});
} catch (e) {
 console.error('FAIL LIVE CHESTER',e.message);
 record('incomplete',{reason:e.message,state:await read().catch(()=>null),prompt:await prompt().catch(()=>null)});
 throw e;
} finally {
 await stopStick().catch(()=>{});
 await keys().catch(()=>{});
 const receipt=JSON.stringify({steps,errors},null,2);
 await writeFile(resolve(out,'receipt.json'),receipt);
 if(durableDir)await writeFile(resolve(durableDir,'receipt.json'),receipt);
 await browser.close();
}
