/** Actual native Build / Buy catalog, paid once in isolated QA career.
 * Authored couch only; normal gameplay seating and reload in same game. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const url=process.argv[2],out=process.argv[3];assert.ok(url&&out&&['127.0.0.1','localhost'].includes(new URL(url).hostname));
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='ordinary-career-do-not-modify',catalogId='tgg-studio-808-rear-loveseat';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const errors=[],verified=[];let page;
try{
 const {save}=createCareerSave({profile:{id:'authored-loveseat-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
 save.world.hour=10;save.world.timeOfDay='day';
 const mem=new Map();const pos={version:1,sceneId:'scene-family-home',mode:'foot',player:{x:-2.98,z:4.405,y:.03,heading:-Math.PI/2},vehicle:null,seatId:null};
 assert.ok(writeSave(withWorldPosition(save,pos),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
 const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:[{name:qaKey,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 page=await context.newPage();page.setDefaultTimeout(90000);
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
 async function load(){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-family-home'&&window.__TGG_WORLD__.session.debugState.perf?.drawCalls>10);
 }
 const state=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session;return {cash:w.save.profile.cash,items:w.save.world.life?.familyFurniture?.room.items||[],pose:s.debugPose().player,scene:s.debugState.sceneId,entry:w.save.world.entry,
   placed:s.debugPlacedFurniture(),seated:s.debugSeating().player,prompt:document.querySelector('.w-prompt-label')?.textContent,missions:w.save.progress?.missionsCompleted,sentinel:localStorage.getItem('tgg-world:saves:v1')};});
 await load();const before=await state();assert.equal(before.sentinel,sentinel);assert.equal(before.items.length,0);
 await page.screenshot({path:out+'/01-before.png'});
 await page.keyboard.press('b');const dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();
 await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption(catalogId);
 await dialog.getByLabel('Furnishing room',{exact:true}).selectOption('living');
 await dialog.getByRole('button',{name:'2D Floor Plan',exact:true}).click();
 await dialog.getByRole('button',{name:'Enlarge floor grid (up to 13×13)',exact:true}).click();
 await dialog.getByRole('button',{name:'Rotate 90°',exact:true}).click();await dialog.getByRole('button',{name:'Rotate 90°',exact:true}).click();await dialog.getByRole('button',{name:'Rotate 90°',exact:true}).click();
 await dialog.getByRole('button',{name:'Grid -4.25, 4.76',exact:true}).click();
 await dialog.getByRole('button',{name:'Grid -4, 4.76',exact:true}).click();
 await dialog.getByRole('button',{name:'Place / move',exact:true}).click();
 await page.screenshot({path:out+'/02-authored-catalog-preview.png'});
 assert.equal((await state()).cash,before.cash);assert.equal((await state()).items.length,0);
 await dialog.getByRole('button',{name:'Apply layout',exact:true}).click();await dialog.waitFor({state:'hidden'});
 const applied=await state();assert.equal(applied.cash,before.cash-285);assert.equal(applied.items.length,1);assert.equal(applied.items[0].catalogId,catalogId);
 const i=applied.items[0];assert.deepEqual([i.x,i.z,i.rotation],[-4,4.76,90]);assert.deepEqual(applied.entry,before.entry);
 const name='bought:'+i.id;assert.ok(applied.placed.some(p=>p.name===name&&p.meshes===4&&p.collider));verified.push('native-catalog-one-purchase');
 await page.screenshot({path:out+'/03-applied-real-couch.png'});
 await page.waitForFunction(()=>/sit.*studio 808 rear loveseat/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
 await page.keyboard.press('e');await page.waitForFunction(id=>{const seat=window.__TGG_WORLD__.session.debugSeating().player;return seat?.phase==='seated'&&seat.seat.startsWith(id+':');},name);
 const seated=await state();assert.equal(seated.sentinel,sentinel);
 assert.equal(seated.seated.action,null,'seated ambient Dad talk must not own ACT');
 assert.match(seated.prompt,/stand up/i);
 const fit=seated.seated.loveseatFit;assert.ok(Array.isArray(fit)&&fit.length===2,'actual authored fit');
 for(const leg of fit)assert.ok(leg.gap<.015&&leg.knee[0]>-3.46&&leg.ankle[0]>-3.46,JSON.stringify(leg));
 const mesh=await page.evaluate(()=>window.__TGG_WORLD__.session.debugLoveseatFit());
 assert.ok(mesh&&mesh.vertices>1000&&mesh.base===0&&mesh.deep===0&&mesh.armDeep===0&&mesh.backDeep===0&&mesh.maxPen<=.025&&mesh.maxArmPen<=.025&&mesh.contact>0,JSON.stringify(mesh));
 assert.ok(mesh.floor>=mesh.groundY-.012&&mesh.floor<=mesh.groundY+.035,JSON.stringify(mesh));
 verified.push('actual-skinned-floor-cushion-and-stand-prompt');
 await page.screenshot({path:out+'/04-seated.png'});
 await page.keyboard.press('e');await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player===null);
 const stood=await state();assert.equal(stood.cash,applied.cash);assert.deepEqual(stood.entry,applied.entry);assert.deepEqual(stood.missions,applied.missions);assert.equal(stood.sentinel,sentinel);verified.push('ordinary-E-stand-no-reward');
 await page.screenshot({path:out+'/05-stand.png'});
 await load();const restored=await state();assert.equal(restored.cash,applied.cash);assert.deepEqual(restored.items,applied.items);assert.ok(restored.placed.some(p=>p.name===name&&p.meshes===4&&p.collider));assert.equal(restored.sentinel,sentinel);verified.push('continue-restored-couch-once');
 await page.screenshot({path:out+'/06-continue.png'});assert.deepEqual(errors,[]);
 await writeFile(out+'/receipt.json',JSON.stringify({pass:true,ordinaryCareerUntouched:true,originalStudioAsset:true,actualCatalogUI:true,onePurchase:true,normalSitStand:true,persistedReload:true,verified,before,applied,seated,fit,mesh,stood,restored,errors},null,2));
}catch(error){console.error(error);if(page){const failure=await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),seating:window.__TGG_WORLD__?.session?.debugSeating?.(),mesh:window.__TGG_WORLD__?.session?.debugLoveseatFit?.(),prompt:document.querySelector('.w-prompt-label')?.textContent,sentinel:localStorage.getItem('tgg-world:saves:v1')})).catch(()=>null);await writeFile(out+'/partial-receipt.json',JSON.stringify({pass:false,verified,error:String(error),failure,errors},null,2));console.error(JSON.stringify({failure}));}if(page)await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();}
