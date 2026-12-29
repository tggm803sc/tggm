/** Actual Chromium native living-room resize, persisted fixtures and ordinary walking. Initial position is a fresh,
 * isolated QA career at the living entrance, restored by normal Continue;
 * no position/camera writes or teleport during the test. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCareerSave,writeSave,SAVE_KEY } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { changeFamilyFixtures } from '../src/world/life/family-fixtures.js';
const base=new URL(process.argv[2]),out=process.argv[3];assert.ok(out&&['127.0.0.1','localhost'].includes(base.hostname));
const deadline=Date.now()+720000,qa='tgg-world:qa:family-house:saves:v1',canonical='tgg-world:saves:v1',sentinel='regular-native-house-furnish-guard';
await mkdir(out,{recursive:true});const evidence=[],errors=[];
const {save}=createCareerSave({profile:{id:'native-house-furnish-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
const follow=true;
const seed=follow?changeFamilyFixtures(save,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset:'medium'}).save:save;
const start=follow?{x:-9.64,z:5.64,y:.03,heading:-Math.PI/2}:{x:-3.9,z:4.4,y:.03,heading:Math.PI/2};
const mem=new Map();assert.ok(writeSave(withWorldPosition(seed,{version:1,sceneId:'scene-family-home',mode:'foot',player:start,vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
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
  let remaining=count,id=0,delivered=0;
  const timeout=setTimeout(()=>{cancelAnimationFrame(id);if(delivered>0)resolve(delivered);else reject(Error('No animation frames during bounded touch pulse'));},limitMs);
  const advance=()=>{delivered++;if(--remaining<=0){clearTimeout(timeout);resolve(delivered);}else id=requestAnimationFrame(advance);};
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
 const until=Math.min(deadline,Date.now()+90000);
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
   const count=gap>4?4:gap>2.2?3:gap>.85?2:1;
   held=true;
   try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:rect.x+rect.width/2+rect.width*.38*vx,y:rect.y+rect.height/2+rect.width*.38*vy}]});
    const delivered=await renderedTicks(count);if(delivered<count)await record('Positive partial touch frame delivery',{requested:count,delivered});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});held=false;}
   pulses++;last=await settledPose();
  }
  throw Error('Bounded touch pulse route blocked at '+name);
 }catch(error){await record('Waypoint blocked '+name,{message:error.message,target:{x,z},radius,pulses,settled:last,held});throw error;}
 finally{if(held)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});}
}

async function capture(name){const p=await settledPose();const image=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());assert.ok(image?.startsWith('data:image/png;base64,'));const png=Buffer.from(image.split(',')[1],'base64');assert.ok(png.length>1000);await writeFile(join(out,name+'.png'),png);await record(name,{inEngine:true,player:p.player,camera:p.camera,prompt:await prompt.textContent()});}
async function requirePrompt(re){await page.waitForFunction(source=>new RegExp(source,'i').test(document.querySelector('.w-prompt-label')?.textContent||''),re.source,{timeout:10000});}


const native=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session,stored=JSON.parse(localStorage.getItem('tgg-world:qa:family-house:saves:v1')).slots[0];return{
 fixture:s.debugFamilyFixtures(),pose:s.debugPose().player,camera:s.debugPose().camera,cash:w.save.profile.cash,entry:w.save.world.entry,
 stored:stored.world?.life?.familyFixtures??null,room:stored.world?.life?.familyFurniture?.room??null,placed:s.debugPlacedFurniture(),
 sentinel:localStorage.getItem('tgg-world:saves:v1'),sameSession:window.__houseRefs?.s===s,
 sameCanvas:window.__houseRefs?.c===document.querySelector('canvas[aria-label="TGG World play area"]')};});
const pin=()=>page.evaluate(()=>{window.__houseRefs={s:window.__TGG_WORLD__.session,c:document.querySelector('canvas[aria-label="TGG World play area"]')};});
// Actual engine captureFrame renders the active scene and reads pixels in
// one task. At a neutral post-Continue checkpoint this is a stronger fresh
// visual observation than waiting for a fixed count of idle rAF callbacks.
async function snap(label,{ui=false}={}){
 const before=await native();assert.equal(before.sentinel,sentinel);assert.ok(before.sameSession&&before.sameCanvas);
 assert.ok(before.pose.speed<=.01,'Neutral observed checkpoint required');
 const result=await page.evaluate(()=>{const s=window.__TGG_WORLD__.session,a=s.debugPose(),png=s.captureFrame(),b=s.debugPose();return{a,b,png};});
 assert.ok(result.png?.startsWith('data:image/png;base64,'));assert.ok(result.a.player.speed<=.01&&result.b.player.speed<=.01);
 assert.ok(Math.hypot(result.a.player.x-result.b.player.x,result.a.player.z-result.b.player.z)<.015);
 const png=Buffer.from(result.png.split(',')[1],'base64');assert.ok(png.length>1000);
 await writeFile(join(out,label+'-engine.png'),png);if(ui)await page.screenshot({path:join(out,label+'-ui.png')});
 const after=await native();assert.ok(Math.hypot(after.pose.x-before.pose.x,after.pose.z-before.pose.z)<.015);
 assert.equal(after.sentinel,sentinel);await record(label,{inEngine:true,renderedInCaptureTask:true,...after});return after;
}
async function load(saveFirst=false){
 if(saveFirst){
   await page.getByRole('button',{name:/^pause/i}).first().click();await page.getByRole('button',{name:/save career/i}).click();
   await page.getByText('Career saved.',{exact:true}).waitFor();await page.reload({waitUntil:'domcontentloaded'});
 }else await page.goto(base.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugState.sceneId==='scene-family-home'&&window.__TGG_WORLD__.session.debugState.perf.drawCalls>10);
 await skip();await pin();
}
async function build(){await page.keyboard.press('b');const dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();return dialog;}
async function sizeEditor(){
 const dialog=await build();await dialog.getByRole('button',{name:'Edit authored fixture',exact:true}).click();
 const panel=dialog.getByLabel('Authored fixture design');await panel.waitFor();return{dialog,panel,width:panel.getByLabel('Living room size')};
}
async function waitWidth(id){await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugFamilyFixtures()?.livingPreset===id,id,{timeout:50000});}
let pass=false,blocker=null;
try{
 await load();const initial=await snap('01-independent-medium-continue');
 assert.equal(initial.fixture.livingPreset,'medium');assert.equal(initial.fixture.livingRoom.minX,-10.5);
 assert.ok(Math.hypot(initial.pose.x+9.64,initial.pose.z-5.64)<.25);
 assert.deepEqual(initial.stored,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset:'medium'});
 assert.equal(initial.room,null);assert.equal(initial.cash,4000);
 const e=await sizeEditor();await e.width.selectOption('wide');await waitWidth('wide');
 const preview=await snap('02-actual-wide-preview',{ui:true});assert.equal(preview.fixture.livingRoom.minX,-12);
 assert.equal(preview.stored.livingPreset,'medium');
 await e.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await e.dialog.waitFor({state:'hidden'});
 const wide=await snap('03-actual-wide-apply');assert.equal(wide.stored.livingPreset,'wide');
 assert.equal(wide.cash,4000);assert.ok(Math.hypot(wide.pose.x-initial.pose.x,wide.pose.z-initial.pose.z)<.05);
 await walk(-11,5.64,'newly expanded west living area',.25);await snap('04-ordinary-touch-wide-wing');
 const blocked=await sizeEditor();await blocked.width.selectOption('medium');
 await blocked.panel.getByRole('status').filter({hasText:/clear|blocked|removed/i}).waitFor();
 const refused=await native();assert.equal(refused.fixture.livingPreset,'wide');assert.equal(refused.stored.livingPreset,'wide');
 await blocked.panel.getByRole('button',{name:'Discard fixture preview & return',exact:true}).click();await blocked.dialog.waitFor({state:'hidden'});
 const dialog=await build();const ai=dialog.getByLabel('TGG AI whole-house furnishings');await ai.waitFor();
 await ai.getByRole('button',{name:'Preview whole-house furnishing plan',exact:true}).click();
 await ai.getByRole('status').filter({hasText:/8 proposed pieces/i}).waitFor();
 const staged=await snap('05-native-ai-furnishing-draft',{ui:true});assert.equal(staged.cash,4000);assert.equal(staged.room,null);
 const labels=await ai.locator('li').allTextContents();assert.equal(labels.length,10);
 await record('Native whole-house plan', {report:labels,previewOnly:true,ordinarySaveUntouched:true});
 await dialog.getByRole('button',{name:'Apply layout',exact:true}).click();await dialog.waitFor({state:'hidden'});
 const furnished=await snap('06-native-ai-furnish-applied');assert.equal(furnished.cash,3313);
 assert.equal(furnished.room.items.length,8);assert.equal(furnished.placed.length,8);
 assert.ok(furnished.placed.every(p=>p.meshes>0));assert.equal(furnished.stored.livingPreset,'wide');
 assert.deepEqual(furnished.entry,initial.entry);
 await load(true);
 const continued=await snap('07-save-continue-wide-and-furnished',{ui:true});
 assert.equal(continued.fixture.livingPreset,'wide');assert.deepEqual(continued.room,furnished.room);
 assert.deepEqual(continued.stored,furnished.stored);assert.equal(continued.cash,3313);assert.equal(continued.placed.length,8);
 assert.ok(Math.hypot(continued.pose.x-furnished.pose.x,continued.pose.z-furnished.pose.z)<.35);
 assert.deepEqual(continued.entry,initial.entry);assert.deepEqual(errors,[]);
 pass=true;
}catch(error){blocker={message:error.message,pose:await pose().catch(()=>null),prompt:await prompt.textContent({timeout:2000}).catch(()=>null)};console.error(blocker);await page.screenshot({path:join(out,'failure.png'),timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{clearTimeout(timer);await writeFile(join(out,'receipt.json'),JSON.stringify({pass,scope:'Independent medium checkpoint from prior actual neutral pose; native wide Apply, ordinary movement to wider room, guard, actual whole-house native AI furnishing preview/Apply and Save/Continue',normalInput:true,regularSaveUntouched:pass,actualRenderedFrames:evidence.filter(x=>x.inEngine).length,evidence,errors,blocker},null,2));await browser.close().catch(()=>{});}
