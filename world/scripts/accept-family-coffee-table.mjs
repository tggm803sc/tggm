/** Actual Chromium family coffee-table route. Initial position is a fresh,
 * isolated QA career at the living entrance, restored by normal Continue;
 * no position/camera writes or teleport during the test. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCareerSave,writeSave,SAVE_KEY } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
const base=new URL(process.argv[2]),out=process.argv[3];assert.ok(out&&['127.0.0.1','localhost'].includes(base.hostname));
const deadline=Date.now()+300000,qa='tgg-world:qa:family-house:saves:v1',canonical='tgg-world:saves:v1',sentinel='regular-coffee-table-career-guard';
await mkdir(out,{recursive:true});const evidence=[],errors=[];
const {save}=createCareerSave({profile:{id:'coffee-table-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
const mem=new Map();assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-1.6,z:4.2,y:.03,heading:Math.PI/2},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const timer=setTimeout(()=>browser.close().catch(()=>{}),Math.max(1,deadline-Date.now()));timer.unref();
const page=await browser.newPage({viewport:{width:720,height:440},hasTouch:true,isMobile:true,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:canonical,value:sentinel}]}]}});
page.setDefaultTimeout(50000);const cdp=await page.context().newCDPSession(page);
page.on('pageerror',error=>errors.push(error.message));page.on('console',line=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(line.text()))errors.push(line.text());});
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
const prompt=page.locator('.w-prompt-label');
const skip=async()=>{const button=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');if(await button.isVisible())await button.click();};
const state=()=>page.evaluate(({canonical,qa})=>{const s=window.__TGG_WORLD__.save;return{profile:s.profile,entry:s.world.entry,cash:s.profile.cash,activities:s.world.life?.activities??null,sentinel:localStorage.getItem(canonical),qa:!!localStorage.getItem(qa)};},{canonical,qa});
async function record(name,data={}){evidence.push({name,...data});console.log(name,JSON.stringify(data));}
// Pulse the real touch stick, release, then measure a neutral and stable
// simulation pose on consecutive animation frames. Never stop a held stick
// based on its pre-release coordinate (the older test overshot on release).
async function renderedTicks(count, limitMs=10000){
 await page.evaluate(({count,limitMs})=>new Promise((resolve,reject)=>{
  let remaining=count,id=0;
  const timeout=setTimeout(()=>{cancelAnimationFrame(id);reject(Error('No animation frames during bounded touch pulse'));},limitMs);
  const advance=()=>{if(--remaining<=0){clearTimeout(timeout);resolve();}else id=requestAnimationFrame(advance);};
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
 const until=Math.min(deadline,Date.now()+45000);
 let best=Infinity,advancedAt=Date.now(),pulses=0,held=false,last=null;
 try{
  // Initial neutral pose also ensures the preceding waypoint or action did
  // not leave held controls. rAF observes simulation, final PNG confirms
  // an engine-renderable scene without changing player/camera coordinates.
  await skip();last=await settledPose();
  while(Date.now()<until&&pulses<50){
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
    await renderedTicks(count);
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});held=false;}
   pulses++;last=await settledPose();
  }
  throw Error('Bounded touch pulse route blocked at '+name);
 }catch(error){await record('Waypoint blocked '+name,{message:error.message,target:{x,z},radius,pulses,settled:last,held});throw error;}
 finally{if(held)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});}
}

async function capture(name){const p=await settledPose();const image=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());assert.ok(image?.startsWith('data:image/png;base64,'));const png=Buffer.from(image.split(',')[1],'base64');assert.ok(png.length>1000);await writeFile(join(out,name+'.png'),png);await record(name,{inEngine:true,player:p.player,camera:p.camera,prompt:await prompt.textContent()});}
async function requirePrompt(re){await page.waitForFunction(source=>new RegExp(source,'i').test(document.querySelector('.w-prompt-label')?.textContent||''),re.source,{timeout:10000});}
let pass=false,blocker=null;
try{
 await page.goto(base.href,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugState.sceneId==='scene-family-home'&&window.__TGG_WORLD__.session.debugState.perf.drawCalls>10);await skip();
 const initial=await settledPose();assert.ok(Math.hypot(initial.player.x+1.6,initial.player.z-4.2)<.25,'Initial QA fixture failed to restore');const before=await state();assert.equal(before.sentinel,sentinel);assert.ok(before.qa);
 await walk(-3.9,4.4,'living entrance north lane',.23);await walk(-3.9,5.60,'couch aisle entry',.18);await walk(-4.86,5.60,'right couch approach',.15);await requirePrompt(/sit on the sofa/i);await capture('01-right-couch-clear');
 await walk(-7.14,5.60,'former table lane westbound',.15);await requirePrompt(/sit on the sofa/i);await capture('02-left-couch-clear');
 await walk(-6.78,5.95,'Atlas reading approach',.15);await requirePrompt(/read the atlas of echoes/i);await capture('03-atlas-reading-prompt');
 await walk(-7.14,5.60,'west couch return',.15);await walk(-4.86,5.60,'former table lane eastbound',.15);await capture('04-eastbound-clear');
 await walk(-4.58,6.10,'original living TV controls',.14);await requirePrompt(/switch (on|off) the TV/i);await capture('05-tv-controls');
 await walk(-4.56,5.55,'original bookshelf radio reach',.15);await requirePrompt(/Family Bluetooth speaker/i);await capture('06-radio-controls');
 const after=await state();assert.deepEqual(after.profile,before.profile);assert.deepEqual(after.entry,before.entry);assert.equal(after.cash,before.cash);assert.equal(after.sentinel,sentinel);assert.ok(after.qa);assert.equal(after.activities?.count??0,before.activities?.count??0);assert.deepEqual(after.activities?.history??[],before.activities?.history??[]);assert.deepEqual(errors,[]);pass=true;
}catch(error){blocker={message:error.message,pose:await pose().catch(()=>null),prompt:await prompt.textContent({timeout:2000}).catch(()=>null)};console.error(blocker);await page.screenshot({path:join(out,'failure.png'),timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{clearTimeout(timer);await writeFile(join(out,'receipt.json'),JSON.stringify({pass,scope:'initial disposable career at living entry, usual touch input west and east, standing fixture prompts',normalInput:true,regularSaveUntouched:pass,actualRenderedFrames:evidence.filter(x=>x.inEngine).length,evidence,errors,blocker},null,2));await browser.close().catch(()=>{});}
