/** Private native coffee-table fixture camera proof: exact overhead eye, no save write. */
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
 const {save}=createCareerSave({profile:{id:'coffee-fixture-design-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
 save.world.hour=10;save.world.timeOfDay='day';
 const mem=new Map();assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-6.78,z:5.95,y:.03,heading:-Math.PI/2},vehicle:null,seatId:null}),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
 const context=await browser.newContext({viewport:{width:720,height:440},hasTouch:true,isMobile:true,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
 async function load(){
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
  await page.waitForFunction(()=>{const s=window.__TGG_WORLD__?.session;return s?.debugState.sceneId==='scene-family-home'&&s.debugState.perf?.drawCalls>10&&!!document.querySelector('canvas[aria-label="TGG World play area"]');});
 }
 const state=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session;return {fixture:s.debugFamilyFixtures(),pose:s.debugPose().player,camera:s.debugPose().camera,hour:s.debugState.hour,cash:w.save.profile.cash,entry:w.save.world.entry,
  stored:JSON.parse(localStorage.getItem('tgg-world:qa:family-house:saves:v1')).slots[0].world?.life?.familyFixtures??null,
  sentinel:localStorage.getItem('tgg-world:saves:v1'),sameSession:window.__fixtureRefs?.s===s,sameCanvas:window.__fixtureRefs?.c===document.querySelector('canvas[aria-label="TGG World play area"]')};});
 const same=async()=>page.evaluate(()=>{window.__fixtureRefs={s:window.__TGG_WORLD__.session,c:document.querySelector('canvas[aria-label="TGG World play area"]')};});
 const snapshot=async(label)=>{const data=await state();assert.equal(data.sentinel,sentinel);assert.ok(data.sameCanvas&&data.sameSession);evidence.push({label,...data});await page.screenshot({path:out+'/'+label+'.png'});return data;};
 async function editor(){
   await page.keyboard.press('b');const dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();
   const editorLabel=await dialog.getAttribute('aria-label');console.log('Native editor '+editorLabel);assert.equal(editorLabel,'Chester Family House · Living room Build and Buy');
   await dialog.getByRole('button',{name:'Edit authored fixture',exact:true}).click();const panel=dialog.getByLabel('Authored fixture design');await panel.waitFor();return {dialog,panel,table:panel.getByLabel('Living room coffee table layout')};
 }


 async function framed(layout,x,z){
   const expected={x,z:z+.06,y:6.6*.62};
   await page.waitForFunction(({layout,expected})=>{
     const s=window.__TGG_WORLD__?.session,p=s?.debugPose()?.camera;
     return s?.debugFamilyFixtures()?.coffeeLayout===layout&&p&&Math.abs(p.x-expected.x)<.03&&Math.abs(p.z-expected.z)<.03&&Math.abs(p.y-expected.y)<.02;
   },{layout,expected});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const proof=await snapshot(layout+'-overhead-native-editor');
   assert.ok(proof.camera.x>-9&&proof.camera.x<-.85&&proof.camera.z>4.15&&proof.camera.z<7&&proof.camera.y>4);
   assert.equal(proof.stored,null);
   assert.equal(proof.fixture.plan.version,1);
   assert.equal(proof.fixture.coffeeLayout,layout);
 }
 await load();await same();const initial=await state();
 assert.equal(initial.stored,null);
 const e=await editor();
 await e.table.focus();await framed('west',-8.15,6.40);
 await e.table.selectOption('south');await framed('south',-7.55,6.68);
 await e.panel.getByRole('button',{name:'Discard fixture preview & return',exact:true}).click();await e.dialog.waitFor({state:'hidden'});
 const after=await state();assert.equal(after.fixture.coffeeLayout,'west');assert.equal(after.stored,null);assert.equal(after.cash,initial.cash);
 assert.deepEqual(after.entry,initial.entry);assert.equal(after.sentinel,sentinel);assert.ok(after.sameSession&&after.sameCanvas);assert.deepEqual(errors,[]);
 await writeFile(out+'/receipt.json',JSON.stringify({pass:true,scope:'native camera-only proof; two real table positions; disposable seeded QA career',evidence,after,errors},null,2));
}catch(error){console.error(error);if(page)console.error(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),fixture:window.__TGG_WORLD__?.session?.debugFamilyFixtures?.()})).catch(()=>null));await writeFile(out+'/partial-receipt.json',JSON.stringify({pass:false,evidence,error:String(error),errors},null,2));if(page)await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();}
