/** Real game input in a disposable QA career, once seeded at the measured
 * front-lawn approach. No debug teleport/observer, no structural save. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const url=process.argv[2],out=process.argv[3];
assert.ok(url&&out&&['127.0.0.1','localhost'].includes(new URL(url).hostname));
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='regular-career-construction-test-must-not-change';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let page;const errors=[],evidence=[];
const record=(label,value)=>{evidence.push({label,...value});console.log(JSON.stringify({label,...value}));};
try{
 const base=createCareerSave({profile:{id:'construction-trial-qa',name:'Jordan QA',cash:4000,careerId:'producer'}}).save;
 const mem=new Map();
 const checkpoint={version:1,sceneId:'scene-family-home',mode:'foot',player:{x:5.5,z:14.8,y:0,heading:0},vehicle:null,seatId:null};
 assert.ok(writeSave(withWorldPosition(base,checkpoint),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
 const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:[{name:qaKey,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 page=await context.newPage();page.setDefaultTimeout(90000);
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState.sceneId==='scene-family-home' && !!document.querySelector('canvas[aria-label="TGG World play area"]') && window.__TGG_WORLD__.session.debugState.perf?.drawCalls>10);
 const state=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__,s=w.session;return {scene:s.debugState.sceneId,pose:s.debugPose().player,hour:s.debugState.hour,
  trial:s.debugFamilyConstructionTrial(),cash:w.save.profile.cash,furniture:w.save.world?.life?.familyFurniture??null,yard:w.save.world?.life?.familyYard??null,entry:w.save.world.entry,
  sentinel:localStorage.getItem('tgg-world:saves:v1'),sameSession:window.__constructionRefs?.session===s,canvasPresent:!!document.querySelector('canvas[aria-label="TGG World play area"]'),sameCanvas:window.__constructionRefs?.canvas===document.querySelector('canvas[aria-label="TGG World play area"]')};});
 await page.evaluate(()=>window.__constructionRefs={session:window.__TGG_WORLD__.session,canvas:document.querySelector('canvas[aria-label="TGG World play area"]')});
 const before=await state();assert.equal(before.sentinel,sentinel);assert.ok(Math.hypot(before.pose.x-5.5,before.pose.z-14.8)<.2);assert.ok(before.canvasPresent&&before.sameCanvas&&before.sameSession);
 const clean=value=>{assert.equal(value.cash,before.cash);assert.deepEqual(value.furniture,before.furniture);assert.deepEqual(value.yard,before.yard);assert.deepEqual(value.entry,before.entry);assert.equal(value.sentinel,sentinel);assert.ok(value.canvasPresent&&value.sameCanvas&&value.sameSession);assert.equal(value.scene,before.scene);};
 await page.keyboard.press('b');
 let dialog=page.getByRole('dialog',{name:/Chester Family House.*Build and Buy/});await dialog.waitFor();
 await dialog.getByRole('button',{name:'Construction trial (session only)',exact:true}).click();
 const editor=dialog.getByLabel('Construction trial editor');await editor.waitFor();
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyConstructionTrial()?.area===9);
 const paused=await state();clean(paused);assert.equal(paused.trial.editing,true);assert.equal(paused.trial.liveWalls,0);
 assert.equal(await dialog.locator('button[aria-label="Apply layout"]').isDisabled(),true);
 await editor.getByLabel('Trial room depth',{exact:true}).selectOption('4');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyConstructionTrial()?.area===12);
 await editor.getByLabel('Trial room width',{exact:true}).selectOption('2');
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyConstructionTrial()?.area===8);
 await editor.getByRole('button',{name:'Undo trial edit',exact:true}).click();
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyConstructionTrial()?.area===12);
 await editor.getByRole('button',{name:'Redo trial edit',exact:true}).click();
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyConstructionTrial()?.area===8);
 await editor.getByRole('button',{name:'Reset trial',exact:true}).click();
 await editor.getByRole('button',{name:'Validate trial',exact:true}).click();
 await editor.getByText(/9 m²/).waitFor();const edited=await state();clean(edited);
 assert.equal(edited.hour,paused.hour,'simulation clock paused during structural editing');
 await page.screenshot({path:out+'/construction-editor.png'});record('constructed and validated while paused',{area:edited.trial.area,route:edited.trial.route,clock:edited.hour,originalFurnitureUnchanged:true});
 await editor.getByRole('button',{name:'Walk trial (disposable QA only)',exact:true}).click();
 await dialog.waitFor({state:'hidden'});await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyConstructionTrial()?.walking===true);
 let live=await state();clean(live);assert.ok(live.trial.liveWalls>0&&live.trial.groundCount===9);
 const cdp=await context.newCDPSession(page),paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 async function walk(x,z,label,radius=.18){
  let sent=false;
  const until=Date.now()+90000;
  try{
   while(Date.now()<until){
    const {pose:p}=await state();
    const dx=x-p.x,dz=z-p.z,gap=Math.hypot(dx,dz);
    if(gap<=radius){record(label,{x:p.x,z:p.z});return;}
    const a=p.yaw+p.orbitYaw,strength=Math.max(.37,Math.min(.85,gap*.6));
    const vx=(-dx*Math.cos(a)+dz*Math.sin(a))*strength/gap,vy=-(dx*Math.sin(a)+dz*Math.cos(a))*strength/gap;
    const stick=await page.locator('.w-stick').boundingBox();assert.ok(stick,'normal touch joystick missing');
    await cdp.send('Input.dispatchTouchEvent',{type:sent?'touchMove':'touchStart',touchPoints:[{id:1,x:stick.x+stick.width*(.5+.38*vx),y:stick.y+stick.height*(.5+.38*vy)}]});
    sent=true;await paint();
   }
   throw Error('Normal walk blocked: '+label+' '+JSON.stringify(await state()));
  }finally{if(sent)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 }
 await walk(5.5,17.5,'walk into constructed room');
 live=await state();clean(live);assert.equal(live.trial.walking,true);
 await page.screenshot({path:out+'/construction-walk.png'});
 // Re-entry uses the actual B input and removes the transient structure on
 // the already-grounded safe lawn, rather than teleporting to an exit.
 const inside=live.pose;
 await page.keyboard.press('b');await dialog.waitFor();const restored=await state();clean(restored);
 assert.equal(restored.trial.walking,false);assert.equal(restored.trial.visible,false);assert.equal(restored.trial.liveWalls,0);
 assert.ok(Math.hypot(restored.pose.x-inside.x,restored.pose.z-inside.z)<.1,'undo did not teleport');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 await walk(5.5,19.6,'walk through former trial wall on restored original lawn');
 const final=await state();clean(final);assert.equal(final.trial.visible,false);assert.equal(final.trial.liveWalls,0);
 await page.screenshot({path:out+'/construction-restored.png'});
 assert.deepEqual(errors,[]);
 await writeFile(out+'/receipt.json',JSON.stringify({pass:true,seededApproach:true,normalInput:true,sameScene:true,sameSession:true,sameCanvas:true,
  clockPaused:true,regularSaveUntouched:true,cashFurnitureEntryUnchanged:true,temporaryConstructionRemoved:true,errors,evidence},null,2));
}catch(error){console.error(error);if(page)await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();}
