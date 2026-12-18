import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { CHAPTER_ONE_KIT, completeMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [url,out]=process.argv.slice(2);
const parsed=new URL(url);
assert(parsed.protocol==='http:'&&['127.0.0.1','localhost'].includes(parsed.hostname));
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='regular-career-motion-qa-must-not-write';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let page,context;
const failures=[];
const motion=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugItemMotion());
const slot=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
const waitForState=predicate=>page.waitForFunction(predicate,null,{timeout:75000,polling:100});
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const base=createCareerSave({profile:createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Motion QA'}),
 backgroundId:'graft',careerId:'producer',now:10}).profile,now:20}).save;
async function open(save,x,z,{reducedMotion='no-preference',mobile=false}={}){
 await context?.close();
 const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const pose={version:1,sceneId:'scene-family-home',mode:'foot',player:{x,z,y:0,heading:0},vehicle:null,seatId:null};
 assert(writeSave(withWorldPosition(save,pose),store).ok);
 context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:960,height:640},hasTouch:mobile,isMobile:mobile,reducedMotion,
  storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[{name:qaKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 page=await context.newPage();
 page.setDefaultTimeout(40000);
 page.on('pageerror',error=>{failures.push(String(error));console.error('PAGE ERROR',error.message);});
 page.on('console',entry=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(entry.text()))failures.push(entry.text());});
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await resume();
 await page.evaluate(([x,z])=>{
  const s=window.__TGG_WORLD__.session;
  // A fresh career can override its initial position with the wake sequence;
  // place the disposable test actor at the shelf/table. Interactions below
  // are normal keyboard/touch, and ownership still comes from the real save.
  s.applyProfile('mobile-low');
  s.skipCinematic?.();
  s.debugTeleport(x,z,0);
 },[x,z]);
}
async function resume(){
 // Keyboard activation doesn't wait for a pointer ACK from the newly
 // mounted WebGL scene. The actual pickup is still tested by touch below.
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
 await waitForState(()=>window.__TGG_WORLD__?.session?.debugItemMotion?.());
}
// Use animation state, not a fixed RAF count: software-rendered CI can
// finish the gesture long before it renders dozens of idle frames.
async function waitSample(bucket){
 return page.waitForFunction(key=>window[key]?.done,bucket,{timeout:75000,polling:200})
  .then(()=>page.evaluate(key=>window[key].frames,bucket));
}
async function capture(bucket,kind,target=null){
 await page.evaluate(([key,kind,target])=>{
  const receipt=window[key]={frames:[],done:false};
  const deadline=performance.now()+74000;
  let sawPickup=false;
  function sample(){
   const value=window.__TGG_WORLD__.session.debugItemMotion()[kind];
   if(value!==null){
    if(kind==='pickup'){
     sawPickup ||= value.active;
     if(value.active)receipt.frames.push(value);
     receipt.done=sawPickup&&!value.active;
    }else{
     receipt.frames.push(value);
     if(target.yaw!==undefined){
      const angle=value.yaw-target.yaw;
      receipt.done=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.002;
     }else{
      receipt.done=Math.abs(value.position[0]-target.x)<.002;
     }
    }
   }
   if(!receipt.done&&performance.now()<deadline)requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 },[bucket,kind,target]);
}
try {
 const ready=['wake','family'].reduce((s,id)=>completeMovingDay(s,id,21).save,base);
 await open(ready,CHAPTER_ONE_KIT.x,CHAPTER_ONE_KIT.z);
 await page.getByText(/Press E to pick up your studio notebook and car keys/i).first().waitFor({state:'visible'});
 await capture('__pickupMotionFrames','pickup');
 await page.keyboard.press('e');
 const active=await waitSample('__pickupMotionFrames');
 assert(active.length>3,'A real input should animate for several rendered frames');
 assert(active.some(frame=>frame.hand&&frame.gripGap!==null),'Visible character arm tracks the item');
 assert(active.some(frame=>distance(frame.items[0].position,active[0].items[0].position)>.025),'The physical notebook moves away from the shelf before hiding');
 assert.equal((await slot()).world.entry.chapterOneKit,true,'The original pickup persists once');
 await waitForState(()=>!window.__TGG_WORLD__.session.debugItemMotion().pickup.active);
 assert((await motion()).pickup.items.every(item=>!item.visible));
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 assert.equal((await slot()).world.entry.chapterOneKit,true);
 assert.equal((await motion()).pickup.active,false,'Reload should not replay the pickup');
 console.log('Pickup animation and Continue verified');

 await open(ready,CHAPTER_ONE_KIT.x,CHAPTER_ONE_KIT.z,{reducedMotion:'reduce',mobile:true});
 await page.getByRole('button',{name:/pick up your studio notebook and car keys/i}).tap();
 await waitForState(()=>window.__TGG_WORLD__.save.world.entry.chapterOneKit===true);
 assert.equal((await motion()).pickup.active,false,'Reduced Motion still grants the item immediately');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 console.log('Reduced Motion touch pickup verified');

 // Stand at the overlapping table/chair spot. The meal wins while the
 // opening objective is pending; afterward the same chair is still usable.
 await open(completeMovingDay(base,'wake',21).save,4.4,3.6);
 await page.getByRole('button',{name:/talk to your mother/i}).waitFor({state:'visible',timeout:90000});
 await page.keyboard.press('e');
 await waitForState(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('family'));
 assert.equal((await slot()).world.entry.movingDay.done.includes('breakfast'),false);
 // Move away naturally so input leaves the conversation before staging the
 // original overlapping chair/plate QA point in the same career.
 await page.keyboard.down('d');
 try{await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugLiveDialogue?.());}
 finally{await page.keyboard.up('d');}
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(5.30,3.27,0));
 await page.getByText(/Press E to eat something/i).first().waitFor({state:'visible'});
 await page.keyboard.press('e');
 await waitForState(()=>Number.isInteger(window.__TGG_WORLD__.save.world.life?.family?.mealDay));
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.bite>=1,null,{timeout:90000});
 const seated=await page.evaluate(()=>window.__TGG_WORLD__.session.debugSeating().player);
 assert.match(seated.seat,/home-dining-/);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.cleared===true,null,{timeout:90000});
 assert.equal((await slot()).world.entry.movingDay.done.filter(action=>action==='breakfast').length,1);
 await page.keyboard.down('w');
 try{await waitForState(()=>window.__TGG_WORLD__.session.debugSeating().player===null);}
 finally{await page.keyboard.up('w');}
 console.log('Breakfast priority and dining chair verified');

 // Start just outside meal range but within the dining chair's approach.
 // Once seated, ACT must eat without standing up or paying twice.
 await open(ready,5.30,2.98,{mobile:true});
 await page.getByRole('button',{name:/sit on the dining chair/i}).tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
 await page.getByRole('button',{name:/eat something/i}).tap();
 await page.waitForFunction(()=>{
  const {save,session}=window.__TGG_WORLD__;
  return save.world.entry.movingDay.done.includes('breakfast') &&
    Number.isInteger(save.world.life?.family?.mealDay) &&
    session.debugSeating().player?.phase==='seated';
 });
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.active===true);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.cleared===true,null,{timeout:90000});
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);

 await open(base,-1,4.55);
 await page.keyboard.press('b');
 const dialog=page.getByRole('dialog',{name:/Chester Family House .* Build and Buy/});
 await dialog.getByRole('button',{name:'2D Floor Plan',exact:true}).click();
 await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption('flat-screen-tv');
 const first=dialog.getByRole('button',{name:'Grid -2.25, 6.25',exact:true});
 await first.press('Enter');
 await waitForState(()=>{
  const p=window.__TGG_WORLD__.session.debugItemMotion().preview;
  return p&&Math.abs(p.position[0]+2.25)<.002&&Math.abs(p.position[2]-6.25)<.002;
 });
 const start=(await motion()).preview;
 // Clicking a grid cell can rebuild that cell and blur it; focus a stable
 // dialog button before sending the real R key.
 await dialog.getByRole('button',{name:'Rotate 90°',exact:true}).focus();
 await capture('__buildRotationFrames','preview',{yaw:start.yaw+Math.PI/2});
 await page.keyboard.press('r');
 const rotation=await waitSample('__buildRotationFrames');
 const gap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
 assert(rotation.some(frame=>gap(frame.yaw,start.yaw)>.015&&gap(frame.yaw,start.yaw)<Math.PI/2-.015),'R shows an intermediate turn, not a snap');
 const second=dialog.getByRole('button',{name:'Grid -2.5, 6.25',exact:true});
 await capture('__buildDragFrames','preview',{x:-2.5});
 await second.press('Enter');
 const glide=await waitSample('__buildDragFrames');
 assert(glide.some(frame=>frame.position[0]<-2.26&&frame.position[0]>-2.49),'The existing preview glides between snapped targets');
 await page.screenshot({path:out+'/chester-build-motion-preview.png'});
 assert.deepEqual(failures,[]);
 await writeFile(out+'/chester-item-motion.json',JSON.stringify({desktop:true,reducedMotionTouch:true,pickupFrames:active.length,
  rotationFrames:rotation.length,dragFrames:glide.length,familyChair:seated.seat,standing:true,talkedToDeniseBeforeBreakfast:true,familyMeal:true,seatedTouchMeal:true,unchangedRegularSave:true},null,2));
 console.log('PASS real E pickup reach/tuck and Continue, reduced-motion touch, and real B/R spring plus gliding preview, and breakfast priority/sit/stand/seated ACT');
} catch(error) {
 console.error(error);
 console.error(await page?.evaluate(()=>({
  pose:window.__TGG_WORLD__?.session?.debugPose?.(),hud:document.querySelector('.w-prompt')?.textContent,
  samples:Object.fromEntries(['__pickupMotionFrames','__buildRotationFrames','__buildDragFrames']
   .map(key=>[key,window[key]?.frames.length??null])),
 })).catch(()=>null));
 await page?.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});
 process.exitCode=1;
} finally { await browser.close(); }
