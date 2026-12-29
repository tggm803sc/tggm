/** Native sectional design, same real game session, private QA career and reload. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const url=process.argv[2],out=process.argv[3];assert.ok(url&&out&&['127.0.0.1','localhost'].includes(new URL(url).hostname));
const qa='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-save-do-not-modify';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const deadline=setTimeout(()=>browser.close().catch(()=>{}),420000);deadline.unref();
let page;const errors=[],evidence=[],verified=[];
try{
 const {save}=createCareerSave({profile:{id:'sectional-fixture-design-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
 save.world.hour=10;save.world.timeOfDay='day';
 const mem=new Map();assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-4.4,z:5.55,y:.03,heading:-Math.PI/2},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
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
   await dialog.getByRole('button',{name:'Edit authored fixture',exact:true}).click();const panel=dialog.getByLabel('Authored fixture design');await panel.waitFor();return {dialog,panel,sectional:panel.getByLabel('Living room sectional layout'),table:panel.getByLabel('Living room coffee table layout')};
 }

 const assertLayout=(data,layout)=>{
  const dz=layout==='wall'?-.43:0;const f=data.fixture,near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,JSON.stringify({a,b}));
  assert.equal(f.sectionalLayout,layout);assert.equal(f.sectionalColliders.length,3);assert.equal(f.sectionalSeats.length,2);
  const sofa=f.sectionalColliders.find(row=>row.tag==='sofa');near(sofa.minZ,4.15+dz);near(sofa.maxZ,5.05+dz);
  for(const seat of f.sectionalSeats){near(seat.z,4.72+dz);near(seat.approachZ,5.60+dz);}
  const visual=f.sectionalVisual;near(visual.find(v=>v.name==='sofa-base').z,4.60+dz);near(visual.find(v=>v.name==='sofa-chaise-cushion').z,5.00+dz);near(visual.find(v=>v.name==='sofa-accent-pillow').z,4.49+dz);
  assert.equal(f.coffeeLayout,'west');
 };
 const waitLayout=layout=>page.waitForFunction(layout=>window.__TGG_WORLD__.session.debugFamilyFixtures()?.sectionalLayout===layout,layout);
 await load();await same();
 const initial=await snapshot('01-original-world');assertLayout(initial,'original');assert.equal(initial.stored,null);
 const e=await editor(),paused=await state();
 await e.sectional.focus();await snapshot('02-original-native-editor');
 await e.sectional.selectOption('wall');await waitLayout('wall');
 const preview=await snapshot('03-wall-native-preview');assertLayout(preview,'wall');
 assert.equal(preview.stored,null);assert.equal(preview.hour,paused.hour);assert.equal(preview.fixture.plan.version,1);
 verified.push('actual native paused preview moved existing visual anchors and collider/seat rows');
 await e.panel.getByRole('button',{name:'Undo fixture edit',exact:true}).click();await waitLayout('original');
 await e.sectional.selectOption('wall');await waitLayout('wall');
 await e.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await e.dialog.waitFor({state:'hidden'});
 const applied=await snapshot('04-applied-wall-world');assertLayout(applied,'wall');
 assert.deepEqual(applied.stored,{version:3,mirror:'original',coffeeTable:'west',sectional:'wall'});
 assert.deepEqual(applied.fixture.plan,applied.stored);assert.equal(applied.cash,initial.cash);assert.deepEqual(applied.entry,initial.entry);assert.ok(Math.hypot(applied.pose.x-initial.pose.x,applied.pose.z-initial.pose.z)<.05);
 verified.push('native Apply persisted v3 without scene/session replacement');
 // Walk the new standing seat approach with ordinary touch input, not a debug relocation.
 const cdp=await context.newCDPSession(page),stick=await page.locator('.w-stick').boundingBox();assert.ok(stick);
 async function walk(x,z){
  let active=false;try{const until=Date.now()+60000;while(Date.now()<until){
   const p=(await state()).pose,dx=x-p.x,dz=z-p.z,gap=Math.hypot(dx,dz);if(gap<.17&&p.speed===0)return;
   const a=p.yaw+p.orbitYaw,k=Math.min(.65,Math.max(.36,gap*.7));
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:stick.x+stick.width*(.5+.38*k*(-dx*Math.cos(a)+dz*Math.sin(a))/gap),y:stick.y+stick.height*(.5-.38*k*(dx*Math.sin(a)+dz*Math.cos(a))/gap)}]});active=true;
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});active=false;
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  }}finally{if(active)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  const p=(await state()).pose;assert.ok(Math.hypot(p.x-x,p.z-z)<.25,JSON.stringify({target:{x,z},p}));
 }
 await walk(-4.86,5.17);
 await page.waitForFunction(()=>/sit on the sofa/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
 const walked=await snapshot('05-ordinary-walk-to-wall-sofa');assert.ok(Math.hypot(walked.pose.x+4.86,walked.pose.z-5.17)<.25);
 verified.push('ordinary touch to relocated couch standing interaction');
 await load();await same();const resumed=await snapshot('06-continued-persisted-wall');assertLayout(resumed,'wall');assert.deepEqual(resumed.stored,applied.stored);
 verified.push('Continue restored v3 couch geometry, seat and collider');
 const discard=await editor();await discard.sectional.selectOption('original');await waitLayout('original');
 await discard.panel.getByRole('button',{name:'Discard fixture preview & return',exact:true}).click();await discard.dialog.waitFor({state:'hidden'});
 const restored=await snapshot('07-discard-restored-wall');assertLayout(restored,'wall');assert.deepEqual(restored.stored,applied.stored);verified.push('discard restored wall layout and exact saved record');
 const reset=await editor();await reset.sectional.selectOption('original');await waitLayout('original');
 await reset.panel.getByRole('button',{name:'Apply fixture design & return',exact:true}).click();await reset.dialog.waitFor({state:'hidden'});
 await load();await same();const final=await snapshot('08-continue-restored-original');assertLayout(final,'original');
 assert.deepEqual(final.stored,{version:3,mirror:'original',coffeeTable:'west',sectional:'original'});assert.equal(final.cash,initial.cash);assert.deepEqual(final.entry,initial.entry);assert.deepEqual(errors,[]);
 verified.push('saved original preset and Continue restored it');
 await writeFile(out+'/receipt.json',JSON.stringify({pass:true,scope:'authored sectional, native same-session design, private QA career',normalInput:true,ordinarySaveUntouched:true,clockPaused:true,verified,evidence,errors},null,2));
}catch(error){console.error(error);await writeFile(out+'/partial-receipt.json',JSON.stringify({pass:false,verified,evidence,error:String(error),errors},null,2));if(page)await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{clearTimeout(deadline);await browser.close().catch(()=>{});}
