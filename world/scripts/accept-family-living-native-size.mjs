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
const deadline=Date.now()+720000,qa='tgg-world:qa:family-house:saves:v1',canonical='tgg-world:saves:v1',sentinel='regular-native-house-design-guard';
await mkdir(out,{recursive:true});const evidence=[],errors=[];
const {save}=createCareerSave({profile:{id:'native-house-size-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
const follow=process.env.TGG_NATIVE_SEGMENT==='continue';
const seed=follow?changeFamilyFixtures(save,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset:'medium'}).save:save;
const start=follow?{x:-4.73,z:5.62,y:.03,heading:-Math.PI/2}:{x:-3.9,z:4.4,y:.03,heading:Math.PI/2};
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

const native=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session;return{
 fixture:s.debugFamilyFixtures(),pose:s.debugPose().player,camera:s.debugPose().camera,cash:w.save.profile.cash,entry:w.save.world.entry,
 stored:JSON.parse(localStorage.getItem('tgg-world:qa:family-house:saves:v1')).slots[0].world?.life?.familyFixtures??null,
 sentinel:localStorage.getItem('tgg-world:saves:v1'),sameSession:window.__houseRefs?.s===s,
 sameCanvas:window.__houseRefs?.c===document.querySelector('canvas[aria-label="TGG World play area"]')};});
const pin=()=>page.evaluate(()=>{window.__houseRefs={s:window.__TGG_WORLD__.session,c:document.querySelector('canvas[aria-label="TGG World play area"]')};});
async function continueCareer(saveFirst=false){
 if(saveFirst){
  await page.getByRole('button',{name:/^pause/i}).first().click();
  await page.getByRole('button',{name:/save career/i}).click();
  await page.getByText('Career saved.',{exact:true}).waitFor();
  await page.reload({waitUntil:'domcontentloaded'});
 }else await page.goto(base.href,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugState.sceneId==='scene-family-home'&&window.__TGG_WORLD__.session.debugState.perf.drawCalls>10);
 await skip();await settledPose();await pin();
}
async function editor(){
 await page.keyboard.press('b');
 const dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();
 await dialog.getByRole('button',{name:'Edit authored fixture',exact:true}).click();
 const panel=dialog.getByLabel('Authored fixture design');await panel.waitFor();
 return {dialog,panel,width:panel.getByLabel('Living room size'),table:panel.getByLabel('Living room coffee table layout'),couch:panel.getByLabel('Living room sectional layout')};
}
async function waitWidth(id){
 await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugFamilyFixtures()?.livingPreset===id,id,{timeout:30000});
}
const min=id=>id==='wide'?-12:-10.5;
function assertWidth(q,id){assert.equal(q.fixture.livingPreset,id);assert.equal(q.fixture.livingRoom.minX,min(id));assert.equal(q.fixture.livingGround.minX,min(id));assert.equal(q.fixture.sectionalLayout,'wall');assert.equal(q.sentinel,sentinel);}
async function snap(label,id,{editor=false}={}){
 if(!editor)await settledPose();else await renderedTicks(2,20000);
 const q=await native();assertWidth(q,id);assert.ok(q.sameSession&&q.sameCanvas);
 const image=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
 assert.ok(image?.startsWith('data:image/png;base64,'));
 const png=Buffer.from(image.split(',')[1],'base64');assert.ok(png.length>1000);
 await writeFile(join(out,label+'-engine.png'),png);await page.screenshot({path:join(out,label+'-ui.png')});
 await record(label,{inEngine:true,width:id,area:(3-min(id))*3.5,...q});
 return q;
}
let pass=false,blocker=null;
try{
 await continueCareer();
 const initial=await snap(follow?'01-independent-medium-seeded-continue':'01-wide-initial',follow?'medium':'wide');
 let applied;
 if(follow){
   assert.deepEqual(initial.stored,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset:'medium'});
   assert.ok(Math.hypot(initial.pose.x-start.x,initial.pose.z-start.z)<.25);
   applied=initial;await record('Independent saved-plan checkpoint; no uninterrupted prior career claim',{start,stored:initial.stored});
 }else{
 assert.equal(initial.stored,null);assert.ok(Math.hypot(initial.pose.x+3.9,initial.pose.z-4.4)<.25);
 const edit=await editor();
 await edit.width.focus();await snap('02-wide-native-editor','wide',{editor:true});
 await edit.width.selectOption('medium');await waitWidth('medium');
 const preview=await snap('03-medium-native-preview','medium',{editor:true});assert.equal(preview.stored,null);
 await edit.panel.getByRole('button',{name:'Undo fixture edit',exact:true}).click();await waitWidth('wide');
 await edit.width.selectOption('medium');await waitWidth('medium');
 await edit.table.selectOption('south');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyFixtures().coffeeLayout==='south');
 await edit.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await edit.dialog.waitFor({state:'hidden'});
 applied=await snap('04-medium-saved-same-session','medium');
 assert.deepEqual(applied.stored,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset:'medium'});
 assert.ok(Math.hypot(applied.pose.x-initial.pose.x,applied.pose.z-initial.pose.z)<.05);
 assert.equal(applied.cash,initial.cash);assert.deepEqual(applied.entry,initial.entry);
 await walk(-3.9,5.6,'living aisle entry',.16);await walk(-4.86,5.64,'couch front clear',.16);
 }
 await walk(-7.14,5.64,'west sofa aisle',.20);
 await walk(-9.8,5.64,'medium wing ordinary movement',.22);await capture('05-medium-wing-walk');
 await continueCareer(true);const medium=await snap('06-continue-medium','medium');
 assert.deepEqual(medium.stored,applied.stored);assert.ok(Math.hypot(medium.pose.x+9.8,medium.pose.z-5.64)<.35);
 const discard=await editor();await discard.width.selectOption('wide');await waitWidth('wide');
 await snap('07-wide-preview','wide',{editor:true});
 await discard.panel.getByRole('button',{name:'Discard fixture preview & return',exact:true}).click();await discard.dialog.waitFor({state:'hidden'});
 const restored=await snap('08-discard-restored-medium','medium');assert.deepEqual(restored.stored,applied.stored);
 const expand=await editor();await expand.width.selectOption('wide');await waitWidth('wide');
 await expand.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await expand.dialog.waitFor({state:'hidden'});
 await snap('09-wide-saved','wide');await walk(-11,5.64,'newly expanded west zone by normal input',.22);
 await capture('10-expanded-walk-actual');
 await continueCareer(true);const wide=await snap('11-continue-wide','wide');
 assert.deepEqual(wide.stored,{...applied.stored,livingPreset:'wide'});assert.ok(Math.hypot(wide.pose.x+11,wide.pose.z-5.64)<.36);
 const blocked=await editor();await blocked.width.selectOption('medium');
 await blocked.panel.getByRole('status').filter({hasText:/clear|blocked|removed/i}).waitFor();
 assertWidth(await native(),'wide');await blocked.panel.getByRole('button',{name:'Discard fixture preview & return',exact:true}).click();await blocked.dialog.waitFor({state:'hidden'});
 await walk(-7.14,5.64,'return through chaise and coffee aisle',.22);await walk(-4.86,5.64,'east sofa approach',.20);
 await walk(-3.9,5.6,'lobby return bypass lamp',.18);await walk(-3.9,4.4,'north living aisle',.23);await walk(-1.6,4.2,'living entry',.23);await walk(-1.6,2.8,'hall return',.30);await capture('12-hall-gallery-return');
 const end=await native();assert.equal(end.cash,initial.cash);assert.deepEqual(end.entry,initial.entry);assert.equal(end.sentinel,sentinel);assert.deepEqual(errors,[]);pass=true;
}catch(error){blocker={message:error.message,pose:await pose().catch(()=>null),prompt:await prompt.textContent({timeout:2000}).catch(()=>null)};console.error(blocker);await page.screenshot({path:join(out,'failure.png'),timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{clearTimeout(timer);await writeFile(join(out,'receipt.json'),JSON.stringify({pass,scope:follow?'Independent seeded saved medium-plan Continue from last neutral checkpoint, ordinary walk, native wide Apply/Save/Continue and shrink guard; no uninterrupted previous-career claim':'Native B same-session room shell + fixture save, ordinary touch route through both sizes, Continue and shrink guard',normalInput:true,regularSaveUntouched:pass,actualRenderedFrames:evidence.filter(x=>x.inEngine).length,evidence,errors,blocker},null,2));await browser.close().catch(()=>{});}
