/** Focused actual route: normal touch across measured bathroom/sister doors.
 * Starts a disposable saved hall checkpoint, no gameplay/camera setters.
 */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {familyVisualDoorBoxes} from '../src/world/game/family-door-camera.js';
import {resolveCameraCollision} from '../src/world/game/vehicle-camera.js';
const base=new URL(process.argv[2]);const out=process.argv[3];
assert.ok(out&&['127.0.0.1','localhost'].includes(base.hostname));
const qa='tgg-world:qa:family-house:saves:v1',canonical='tgg-world:saves:v1',sentinel='regular-career-do-not-modify';
const deadline=Date.now()+480000,evidence=[],frames=[],errors=[];
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'family-door-camera-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
save.world.hour=10;save.world.timeOfDay='day';
const mem=new Map();assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
 player:{x:-1.59,z:1.78,y:.03,heading:0},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:720,height:440},hasTouch:true,isMobile:true,storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:canonical,value:sentinel}]}]}});
const cdp=await page.context().newCDPSession(page);await page.emulateMedia({reducedMotion:'reduce'});
page.setDefaultTimeout(65000);page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
const skip=async()=>{const b=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');if(await b.isVisible())await b.click();};
const timer=setTimeout(()=>browser.close().catch(()=>{}),Math.max(1,deadline-Date.now()));timer.unref();
async function record(name, value = {}) {
  evidence.push({ name, ...value });
  console.log(name, JSON.stringify(value));
}
// Pulse the real touch stick, release, then measure a neutral and stable
// simulation pose on consecutive animation frames. Never stop a held stick
// based on its pre-release coordinate (the older test overshot on release).
async function renderedTicks(count, limitMs=10000){
 return page.evaluate(({count,limitMs})=>new Promise((resolve,reject)=>{
  let delivered=0,id=0;
  const timeout=setTimeout(()=>{
    cancelAnimationFrame(id);
    // Always release at the existing deadline. A slow software renderer can
    // deliver some rather than every requested tick; the actual released,
    // settled pose and subsequent engine PNG still gate every waypoint.
    if(delivered>0)resolve({delivered,requested:count,partial:true});
    else reject(Error('Zero animation frames during bounded touch pulse'));
  },limitMs);
  const advance=()=>{if(++delivered>=count){clearTimeout(timeout);resolve({delivered,requested:count,partial:false});}else id=requestAnimationFrame(advance);};
  id=requestAnimationFrame(advance);
 }),{count,limitMs});
}
async function settledPose(){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  let previous=null,id=0,stable=0;
  const timeout=setTimeout(()=>{cancelAnimationFrame(id);reject(Error('Released input did not settle at a rendered foot pose'));},12000);
  const sample=()=>{
   const session=window.__TGG_WORLD__?.session,p=session?.debugPose();
   const neutral=p?.mode==='foot'&&p.player.speed<=.01&&!document.querySelector('.w-stick.engaged');
   const sceneReady=session?.debugState?.perf?.drawCalls>10&&!!document.querySelector('canvas[aria-label="TGG World play area"]');
   const still=previous&&p&&previous.scene===p.scene&&Math.hypot(previous.player.x-p.player.x,previous.player.z-p.player.z)<.015&&Math.abs(previous.player.y-p.player.y)<.015;
   stable=neutral&&sceneReady&&still?stable+1:0;previous=p;
   if(stable>=2){clearTimeout(timeout);resolve(p);return;}
   id=requestAnimationFrame(sample);
  };id=requestAnimationFrame(sample);
 }));
}
async function walk(x,z,name,radius=.52){
 const until=Math.min(deadline,Date.now()+55000);
 let best=Infinity,advancedAt=Date.now(),pulses=0,held=false,last=null;
 try{
  // Initial neutral pose also ensures the preceding waypoint or action did
  // not leave held controls. rAF observes simulation, final PNG confirms
  // an engine-renderable scene without changing player/camera coordinates.
  await skip();last=await settledPose();
  while(Date.now()<until&&pulses<72){
   assert.equal(last.scene,'scene-family-home','Route unexpectedly left family lot');
   const p=last.player,dx=x-p.x,dz=z-p.z,gap=Math.hypot(dx,dz);
   if(gap<=radius){
    const image=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(image?.startsWith('data:image/png;base64,'),'No engine frame at settled waypoint');
    const confirmed=await settledPose(),distance=Math.hypot(confirmed.player.x-x,confirmed.player.z-z);
    if(distance<=radius){await record('Walk '+name,{x:confirmed.player.x,z:confirmed.player.z,target:{x,z},radius,distance,pulses,released:true,speed:confirmed.player.speed});return;}
    last=confirmed;continue;
   }
   if(gap<best-.03){best=gap;advancedAt=Date.now();}
   if(Date.now()-advancedAt>20000)throw Error('No settled ordinary movement progress toward '+name);
   const angle=p.yaw+p.orbitYaw;
   // The actual HUD applies 0.18 deadzone, then rescales remaining travel.
   // Large gaps get a few frames at walking speed; near the target use a
   // one-frame low-strength nudge to avoid passing the strict radius.
   const strength=Math.max(.14,Math.min(.9,gap*.62)),raw=.18+.82*strength;
   const vx=(-dx*Math.cos(angle)+dz*Math.sin(angle))*raw/gap;
   const vy=-(dx*Math.sin(angle)+dz*Math.cos(angle))*raw/gap;
   const rect=await page.locator('.w-stick').boundingBox();assert.ok(rect,'No touch joystick in gameplay');
   const count=gap>4?8:gap>2.2?5:gap>.85?2:1;
   held=true;
   try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:rect.x+rect.width/2+rect.width*.38*vx,y:rect.y+rect.height/2+rect.width*.38*vy}]});
    const tickReceipt=await renderedTicks(count);
    assert.ok(tickReceipt.delivered>0&&tickReceipt.delivered<=count);
    if(tickReceipt.partial)await record('Partial bounded pulse released',{waypoint:name,...tickReceipt});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});held=false;}
   pulses++;last=await settledPose();
  }
  throw Error('Bounded touch pulse route blocked at '+name);
 }catch(error){await record('Waypoint blocked '+name,{message:error.message,target:{x,z},radius,pulses,settled:last,held});throw error;}
 finally{if(held)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});}
}

const state=()=>page.evaluate(({canonical})=>({pose:window.__TGG_WORLD__.session.debugPose(),doors:window.__TGG_WORLD__.session.debugDoorStates(),cash:window.__TGG_WORLD__.save.profile.cash,sentinel:localStorage.getItem(canonical),entry:window.__TGG_WORLD__.save.world.entry}),{canonical});
async function frame(id,doorId,hingeSide){
 const s=await state(),door=s.doors.find(d=>d.id===doorId);
 assert.ok(door&&door.open>=.9,'actual passage leaf was not open');
 const target={x:s.pose.player.x,y:s.pose.player.y+1.25,z:s.pose.player.z};
 const boxes=familyVisualDoorBoxes({...door,hingeX:door.x,hingeZ:door.z,hingeSide,swing:Math.PI*.55,thickness:.055});
 const ray=resolveCameraCollision(target,s.pose.camera,boxes);
 assert.ok(!ray.collided,'actual settled camera-to-player ray crosses visible opened door');
 const data=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());assert.ok(data?.startsWith('data:image/png;base64,'));
 const png=Buffer.from(data.split(',')[1],'base64');assert.ok(png.length>1000);
 await writeFile(join(out,id+'.png'),png);
 frames.push({id,actual:s.pose,door,ray,ordinarySaveUntouched:s.sentinel===sentinel,cash:s.cash,sha256:createHash('sha256').update(png).digest('hex')});
 console.log(id,JSON.stringify(frames.at(-1)));
}
let pass=false,blocker=null;
try{
 await page.goto(base.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-family-home'&&window.__TGG_WORLD__.session.debugState.perf.drawCalls>10);
 await skip();const before=await state();assert.equal(before.sentinel,sentinel);
 await walk(-4.34,1.91,'normal bathroom entry',.18);await frame('01-bathroom-clear','chester-family-bathroom',1);
 await walk(-1.6,1.91,'normal bathroom exit',.26);await walk(-1.5,-1,'north hall',.35);
 await walk(-2,-5.7,'sister hall',.30);await walk(-2,-8.48,'normal sister entry',.25);
 await frame('02-sister-clear','chester-sister-bedroom',-1);
 const after=await state();assert.equal(after.sentinel,sentinel);assert.equal(after.cash,before.cash);assert.deepEqual(after.entry,before.entry);
 assert.deepEqual(errors,[]);pass=true;
}catch(error){blocker={message:error.message,pose:await pose().catch(()=>null),errors};console.error(blocker);process.exitCode=1;}
finally{clearTimeout(timer);await writeFile(join(out,'receipt.json'),JSON.stringify({pass,stagedHallCheckpoint:true,normalMovement:true,noCameraSetters:true,ordinarySaveUntouched:pass,frames,evidence,errors,blocker},null,2));await browser.close().catch(()=>{});}
