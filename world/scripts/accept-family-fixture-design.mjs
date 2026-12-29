/** Native paused Build/Buy, real persisted QA career, ordinary movement and reload. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const url=process.argv[2],out=process.argv[3];assert.ok(url&&out&&['127.0.0.1','localhost'].includes(new URL(url).hostname));
const qa='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-do-not-modify';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let page;const errors=[],evidence=[],verified=[];
try{
 const {save}=createCareerSave({profile:{id:'fixture-design-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
 save.world.hour=10;save.world.timeOfDay='day';
 const mem=new Map();assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-2,z:-8.5,y:.03,heading:Math.PI/2},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
 const context=await browser.newContext({viewport:{width:720,height:440},hasTouch:true,isMobile:true,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
 async function load(){
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
  await page.waitForFunction(()=>{const s=window.__TGG_WORLD__?.session;return s?.debugState.sceneId==='scene-family-home'&&s.debugState.perf?.drawCalls>10&&!!document.querySelector('canvas[aria-label="TGG World play area"]');});
 }
 const state=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session;return {fixture:s.debugFamilyFixtures(),pose:s.debugPose().player,hour:s.debugState.hour,cash:w.save.profile.cash,entry:w.save.world.entry,
  stored:JSON.parse(localStorage.getItem('tgg-world:qa:family-house:saves:v1')).slots[0].world?.life?.familyFixtures??null,
  sentinel:localStorage.getItem('tgg-world:saves:v1'),sameSession:window.__fixtureRefs?.s===s,sameCanvas:window.__fixtureRefs?.c===document.querySelector('canvas[aria-label="TGG World play area"]')};});
 const same=async()=>page.evaluate(()=>{window.__fixtureRefs={s:window.__TGG_WORLD__.session,c:document.querySelector('canvas[aria-label="TGG World play area"]')};});
 const snapshot=async(label)=>{const data=await state();assert.equal(data.sentinel,sentinel);assert.ok(data.sameCanvas&&data.sameSession);evidence.push({label,...data});await page.screenshot({path:out+'/'+label+'.png'});return data;};
 async function editor(){
   await page.keyboard.press('b');const dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();
   const editorLabel=await dialog.getAttribute('aria-label');console.log('Native editor '+editorLabel);assert.equal(editorLabel,'Chester Family House · Living room Build and Buy');
   await dialog.getByRole('button',{name:'Edit authored fixture',exact:true}).click();const panel=dialog.getByLabel('Authored fixture design');await panel.waitFor();return {dialog,panel,height:panel.getByLabel('Sister bedroom mirror height')};
 }
 await load();await same();
 const initial=await snapshot('01-original');assert.equal(initial.fixture.height,1.60);assert.equal(initial.stored,null);verified.push('legacy-original');
 const e=await editor(),paused=await state();
 await e.height.selectOption('higher');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyFixtures()?.height===1.75);
 let preview=await snapshot('02-preview');assert.equal(preview.stored,null);assert.equal(preview.fixture.plan.mirror,'original');assert.equal(preview.hour,paused.hour);verified.push('preview-only-clock-paused');
 await e.panel.getByRole('button',{name:'Undo fixture edit',exact:true}).click();assert.equal((await state()).fixture.height,1.60);
 await e.height.selectOption('higher');await e.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await e.dialog.waitFor({state:'hidden'});
 const saved=await snapshot('03-applied');assert.deepEqual(saved.fixture.plan,{version:1,mirror:'higher'});assert.deepEqual(saved.stored,saved.fixture.plan);assert.equal(saved.fixture.height,1.75);assert.equal(saved.cash,initial.cash);assert.deepEqual(saved.entry,initial.entry);verified.push('native-apply-saved-higher');
 // Ordinary touch joystick: move Jordan across his existing clear bedroom lane.
 const cdp=await context.newCDPSession(page),stick=await page.locator('.w-stick').boundingBox();assert.ok(stick);
 let active=false;
 try{const until=Date.now()+60000;const target={x:-2,z:-7.75};while(Date.now()<until){
  const p=(await state()).pose,dx=target.x-p.x,dz=target.z-p.z,gap=Math.hypot(dx,dz);if(gap<.2)break;
  const a=p.yaw+p.orbitYaw,k=Math.min(.65,Math.max(.36,gap*.7));
  // Release each ordinary pulse, then inspect the settled pose. At slow
  // software-rendered frame cadence a continuously held stick can move
  // beyond the target between observing it and receiving the release.
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:stick.x+stick.width*(.5+.38*k*(-dx*Math.cos(a)+dz*Math.sin(a))/gap),y:stick.y+stick.height*(.5-.38*k*(dx*Math.sin(a)+dz*Math.cos(a))/gap)}]});
  active=true;await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});active=false;
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 }}finally{if(active)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 const walked=await snapshot('04-normal-walk');assert.ok(Math.hypot(walked.pose.x+2,walked.pose.z+7.75)<.25);assert.ok(Math.hypot(walked.pose.x-saved.pose.x,walked.pose.z-saved.pose.z)>.4);verified.push('normal-walk-strict-endpoint');
 await load();await same();const resumed=await snapshot('05-reloaded');assert.deepEqual(resumed.fixture.plan,{version:1,mirror:'higher'});assert.equal(resumed.fixture.height,1.75);assert.equal(resumed.fixture.glassHeight,1.75);verified.push('continue-reloaded-higher');
 const restore=await editor();await restore.panel.getByRole('button',{name:'Reset original fixture',exact:true}).click();assert.equal((await state()).fixture.height,1.60);
 await restore.panel.getByRole('button',{name:'Discard fixture preview & return',exact:true}).click();await restore.dialog.waitFor({state:'hidden'});const discarded=await snapshot('05b-discard-restored');assert.equal(discarded.fixture.height,1.75);assert.deepEqual(discarded.stored,{version:1,mirror:'higher'});verified.push('discard-atomic-restore');
 const reset=await editor();await reset.panel.getByRole('button',{name:'Reset original fixture',exact:true}).click();await reset.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await reset.dialog.waitFor({state:'hidden'});
 const restored=await snapshot('06-reset-saved');assert.equal(restored.fixture.height,1.60);assert.deepEqual(restored.stored,{version:1,mirror:'original'});verified.push('reset-saved-original');
 await load();await same();const final=await snapshot('07-reset-reloaded');assert.equal(final.fixture.height,1.60);assert.deepEqual(final.stored,{version:1,mirror:'original'});assert.equal(final.cash,initial.cash);assert.deepEqual(errors,[]);verified.push('reset-continued-original');
 await writeFile(out+'/receipt.json',JSON.stringify({pass:true,scope:'single authored mirror height, private QA career',normalInput:true,ordinarySaveUntouched:true,clockPaused:true,applyReloadReset:true,verified,evidence,errors},null,2));
}catch(error){console.error(error);await writeFile(out+'/partial-receipt.json',JSON.stringify({pass:false,verified,evidence,error:String(error),errors},null,2));if(page){const failure=await page.evaluate(()=>({dialog:document.querySelector('dialog[open]')?.getAttribute('aria-label'),prompt:document.querySelector('.w-prompt-label')?.textContent,pose:window.__TGG_WORLD__?.session?.debugPose?.(),fixture:window.__TGG_WORLD__?.session?.debugFamilyFixtures?.()})).catch(()=>null);console.error(JSON.stringify({failure}));}if(page)await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();}
