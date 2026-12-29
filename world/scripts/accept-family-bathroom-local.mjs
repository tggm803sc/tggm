/** Actual native private bathroom routines, using ordinary touch/ACT from an
 * isolated saved family-hall checkpoint. No gameplay/camera setters.
 */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const base=new URL(process.argv[2]);const out=process.argv[3];const room=process.argv[4];
assert.ok(['hall','ensuite'].includes(room),'Choose a labeled independent bathroom checkpoint');
assert.ok(out&&['127.0.0.1','localhost'].includes(base.hostname));
const qa='tgg-world:qa:family-house:saves:v1',canonical='tgg-world:saves:v1',sentinel='regular-career-do-not-modify';
const deadline=Date.now()+420000,evidence=[],frames=[],errors=[];
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'family-bathroom-routines-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
save.world.hour=10;save.world.timeOfDay='day';
const mem=new Map();assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
 player:room==='hall'?{x:-7.53,z:1.45,y:.03,heading:0}:{x:6.70,z:-7.96,y:0,heading:Math.PI},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:720,height:440},hasTouch:true,isMobile:true,storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:canonical,value:sentinel}]}]}});
const cdp=await page.context().newCDPSession(page);await page.emulateMedia({reducedMotion:'no-preference'});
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
  let previous=null,id=0,stable=0,samples=0,last=null;
  const timeout=setTimeout(()=>{cancelAnimationFrame(id);reject(Error('Released input did not settle at a rendered foot pose '+JSON.stringify({samples,stable,last})));},30000);
  const sample=()=>{
   const session=window.__TGG_WORLD__?.session,p=session?.debugPose();
   const neutral=p?.mode==='foot'&&p.player.speed<=.01&&!document.querySelector('.w-stick.engaged');
   const sceneReady=session?.debugState?.perf?.drawCalls>10&&!!document.querySelector('canvas[aria-label="TGG World play area"]');
   const still=previous&&p&&previous.scene===p.scene&&Math.hypot(previous.player.x-p.player.x,previous.player.z-p.player.z)<.015&&Math.abs(previous.player.y-p.player.y)<.015;
   samples++;last={neutral,sceneReady,still,speed:p?.player?.speed,draws:session?.debugState?.perf?.drawCalls,canvas:!!document.querySelector('canvas[aria-label="TGG World play area"]')};
   stable=neutral&&sceneReady&&still?stable+1:0;previous=p;
   if(stable>=2){clearTimeout(timeout);resolve(p);return;}
   id=requestAnimationFrame(sample);
  };id=requestAnimationFrame(sample);
 }));
}
async function neutralEnginePose(){
 const captured=await page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session,a=s.debugPose(),png=s.captureFrame(),b=s.debugPose();
  return {a,b,png,canvas:!!document.querySelector('canvas[aria-label="TGG World play area"]'),draws:s.debugState.perf.drawCalls,neutral:!document.querySelector('.w-stick.engaged')};
 });
 assert.ok(captured.neutral&&captured.canvas&&captured.draws>10);
 assert.ok(captured.a.player.speed<=.01&&captured.b.player.speed<=.01);
 assert.ok(Math.hypot(captured.a.player.x-captured.b.player.x,captured.a.player.z-captured.b.player.z)<.015);
 assert.ok(captured.png?.startsWith('data:image/png;base64,')&&Buffer.from(captured.png.split(',')[1],'base64').length>1000);
 return captured.b;
}

async function walk(x,z,name,radius=.52){
 const until=Math.min(deadline,Date.now()+85000);
 let best=Infinity,advancedAt=Date.now(),pulses=0,held=false,last=null;
 try{
  // Initial neutral pose also ensures the preceding waypoint or action did
  // not leave held controls. rAF observes simulation, final PNG confirms
  // an engine-renderable scene without changing player/camera coordinates.
  await skip();last=await neutralEnginePose();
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
   if(Date.now()-advancedAt>30000)throw Error('No settled ordinary movement progress toward '+name);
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

const state=()=>page.evaluate(({canonical})=>({
 pose:window.__TGG_WORLD__.session.debugPose(),home:window.__TGG_WORLD__.session.debugHomeDetails(),
 seat:window.__TGG_WORLD__.session.debugSeating().player,
 cash:window.__TGG_WORLD__.save.profile.cash,sentinel:localStorage.getItem(canonical),
 entry:window.__TGG_WORLD__.save.world.entry,care:window.__TGG_WORLD__.save.world.life?.bodyCare??{},
}),{canonical});
async function capture(id){
 const result=await page.evaluate(({canonical})=>{
  const w=window.__TGG_WORLD__,session=w.session;
  const sample=()=>({pose:session.debugPose(),home:session.debugHomeDetails(),seat:session.debugSeating().player,
   cash:w.save.profile.cash,sentinel:localStorage.getItem(canonical),entry:w.save.world.entry,care:w.save.world.life?.bodyCare??{}});
  const before=sample(),png=session.captureFrame(),after=sample();return {before,png,after};
 },{canonical});
 assert.ok(result.before.pose.player.speed<=.01&&result.after.pose.player.speed<=.01);
 assert.ok(Math.hypot(result.before.pose.player.x-result.after.pose.player.x,result.before.pose.player.z-result.after.pose.player.z)<.015);
 assert.equal(result.after.sentinel,sentinel);
 if(id.includes('flush'))assert.ok(result.before.home.privateBathroom.flush&&result.after.home.privateBathroom.flush);
 if(id.includes('clothed-seated'))assert.equal(result.after.seat?.phase,'seated');
 if(id.includes('running-clothed-wash'))assert.ok(result.after.home.water?.entered&&result.after.home.washing.active);
 assert.ok(result.png?.startsWith('data:image/png;base64,'));const png=Buffer.from(result.png.split(',')[1],'base64');assert.ok(png.length>1000);
 await writeFile(join(out,id+'.png'),png);frames.push({id,actual:result.after,renderedInCaptureTask:true,sha256:createHash('sha256').update(png).digest('hex')});
}
async function act(re){
 await page.waitForFunction(source=>new RegExp(source,'i').test(document.querySelector('.w-prompt-label')?.textContent||''),re.source,{timeout:25000});
 await page.locator('.w-touch-btn.interact').tap();
}
async function toilet(id,label,count){
 await act(/sit on the toilet/);
 await page.waitForFunction(id=>{const s=window.__TGG_WORLD__.session;return s.debugSeating().player?.seat===id&&s.debugSeating().player?.phase==='seated'&&s.debugHomeDetails().privateBathroom.use?.ready;},id);
 await capture(label+'-clothed-seated');
 await act(/stand and flush/);
 await page.waitForFunction(id=>{const s=window.__TGG_WORLD__.session;return !s.debugSeating().player&&s.debugHomeDetails().privateBathroom.flush?.id===id;},id);
 assert.equal((await state()).home.privateBathroom.completed,count);
 await capture(label+'-flush');
 await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugHomeDetails().privateBathroom.flush);
}
async function shower(id,label,routeIn,routeOut,top,previousCare,first){
 await act(/turn on the shower/);
 await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugHomeDetails().water?.id===id,id);
 if(first){
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomeDetails().water?.elapsed>=5.7);
  assert.deepEqual((await state()).care,previousCare,'outside running water does not award hygiene');
 }
 // The longer ensuite approach can legitimately outlast the outside-start
 // water cycle. Keep the previously passing hall route unchanged.
 const needsFreshStart=id==='chester-ensuite-shower';
 if(needsFreshStart){
  await act(/turn off the shower/);await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugHomeDetails().water);
  const stoppedOutside=await state();
  assert.deepEqual(stoppedOutside.care,previousCare,'stopping outside must not award hygiene');
  assert.ok(!stoppedOutside.home.water&&!stoppedOutside.home.washing.active);
  await record(label+' outside water stopped before dry entry',{care:stoppedOutside.care,water:stoppedOutside.home.water});
 }
 for(const [x,z,name,radius] of routeIn)await walk(x,z,name,radius);
 if(needsFreshStart){
  const dry=await state();assert.ok(Math.abs(dry.pose.player.y-top)<.025);
  assert.ok(!dry.home.water&&!dry.home.washing.active,'tray entry must remain dry before native ACT');
  assert.deepEqual(dry.care,previousCare,'dry tray entry must not award hygiene');
  await record(label+' dry grounded tray',{player:dry.pose.player,care:dry.care,water:dry.home.water});
  await act(/turn on the shower/);
 }
 await page.waitForFunction(id=>{const s=window.__TGG_WORLD__.session;return s.debugHomeDetails().water?.id===id&&s.debugHomeDetails().water?.entered&&s.debugHomeDetails().washing?.active;},id);
 const wet=await state();assert.ok(Math.abs(wet.pose.player.y-top)<.025);
 await capture(label+'-running-clothed-wash');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomeDetails().water?.wetElapsed>=5.6);
 const after=await state();
 if(first)assert.ok(after.care.shower,'completed real shower must credit hygiene');else assert.deepEqual(after.care,previousCare,'once/day care remains unchanged');
 await act(/turn off the shower/);await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugHomeDetails().water);
 for(const [x,z,name,radius] of routeOut)await walk(x,z,name,radius);
 assert.ok(!(await state()).home.washing.active);await capture(label+'-normal-exit');
 return after.care;
}
let pass=false,blocker=null;
try{
 await page.goto(base.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-family-home'&&window.__TGG_WORLD__.session.debugState.perf.drawCalls>10);
 await skip();const before=await state();assert.equal(before.sentinel,sentinel);
 const first=await neutralEnginePose();await record('Independent rendered neutral checkpoint',{room,player:first.player});
 let care;
 if(room==='hall'){
  await toilet('home-bath-toilet','01-hall-toilet',1);
  await walk(-6.62,1.45,'hall toilet return',.10);await walk(-6.62,2.60,'hall shower clear east control',.10);
  care=await shower('chester-shower','02-hall-shower',[[-7.81,2.60,'hall raised tray',.075]],[[-6.62,2.60,'hall shower outside',.10]],.12,before.care,true);
 }else{
  await toilet('home-ensuite-toilet','03-ensuite-toilet',1);
  await walk(6.59,-8.64,'ensuite shower control',.10);
  care=await shower('chester-ensuite-shower','04-ensuite-shower',[[6.59,-8.80,'ensuite approach corner',.075],[7.12,-8.80,'ensuite shower mouth',.075],[7.52,-9.16,'ensuite tray entry',.055],[7.52,-9.42,'ensuite raised bathing spot',.055]],[[7.52,-9.16,'ensuite bathing return',.055],[7.12,-8.80,'ensuite mouth return',.075],[6.59,-8.80,'ensuite corner return',.075],[6.59,-8.64,'ensuite shower exit',.075]],.085,before.care,true);
 }
 const after=await state();assert.equal(after.sentinel,sentinel);assert.equal(after.cash,before.cash);assert.deepEqual(after.entry,before.entry);assert.deepEqual(after.care,care);
 assert.deepEqual(errors,[]);pass=true;
}catch(error){blocker={message:error.message,state:await state().catch(()=>null),errors};console.error(blocker);process.exitCode=1;}
finally{clearTimeout(timer);await writeFile(join(out,'receipt.json'),JSON.stringify({pass,independentBathroomCheckpoint:room,uninterruptedWholeHouseRoute:false,normalMovement:true,noCameraSetters:true,ordinarySaveUntouched:pass,frames,evidence,errors,blocker},null,2));await browser.close().catch(()=>{});}
