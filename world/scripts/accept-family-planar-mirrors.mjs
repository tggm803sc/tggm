/** Disposable actual-game mirror comparison. Walk with normal touch input;
 * then hold the documented QA observation camera fixed for genuine A/B pixels.
 * No player teleport, ordinary save write, or externally supplied imagery.
 * Default scope is all four mirrors; --sister-only is a quick bounded proof.
 */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const [url,out,...options]=process.argv.slice(2);
assert.ok(url&&out&&['127.0.0.1','localhost'].includes(new URL(url).hostname));
const onlySister=options.includes('--sister-only'),deadline=Date.now()+(onlySister?180000:780000);
const qa='tgg-world:qa:family-house:saves:v1',canonical='tgg-world:saves:v1',sentinel='ordinary-save-do-not-modify';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let page,cdp,context;
const evidence=[],errors=[];let allNormalVisible=true;
const record=async(label,data)=>{
 evidence.push({label,...data});await writeFile(out+'/partial-receipt.json',JSON.stringify({pass:false,evidence,errors},null,2));
 console.log(label,JSON.stringify(data));
};
const state=()=>page.evaluate(({qa,canonical})=>{
 const w=window.__TGG_WORLD__,s=w.session,pose=s.debugPose();
 return {mirror:s.debugFamilyMirrors(),camera:pose.camera,player:pose.player,scene:pose.scene,
  perf:s.debugState.perf,cash:w.save.profile.cash,entry:w.save.world.entry,
  stored:JSON.parse(localStorage.getItem(qa)).slots[0].world?.life?.familyFixtures??null,
  sentinel:localStorage.getItem(canonical),sameSession:window.__mirrorRefs?.s===s,
  sameCanvas:window.__mirrorRefs?.c===document.querySelector('canvas[aria-label="TGG World play area"]')};
},{qa,canonical});
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
async function walk(x,z,name,radius=.24){
 const until=Math.min(deadline,Date.now()+55000);let held=false,progress=Infinity,pulses=0;
 try{
  while(Date.now()<until&&pulses<85){
   const data=await state(),p=data.player,dx=x-p.x,dz=z-p.z,gap=Math.hypot(dx,dz);
   assert.equal(data.scene,'scene-family-home');
   if(gap<=radius){await record('walk '+name,{x:p.x,z:p.z,target:[x,z],distance:gap,pulses});return;}
   if(gap<progress)progress=gap;
   const angle=p.yaw+p.orbitYaw,raw=.18+.82*Math.max(.18,Math.min(.9,gap*.62));
   const vx=(-dx*Math.cos(angle)+dz*Math.sin(angle))*raw/gap,vy=-(dx*Math.sin(angle)+dz*Math.cos(angle))*raw/gap;
   const rect=await page.locator('.w-stick').boundingBox();assert.ok(rect,'touch stick visible');
   held=true;
   try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,
     x:rect.x+rect.width/2+rect.width*.38*vx,y:rect.y+rect.height/2+rect.width*.38*vy}]});
    for(let i=0;i<(gap>3?5:gap>1.2?2:1);i++)await paint();
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});held=false;}
   await paint();await paint();pulses++;
  }
  throw Error('Bounded ordinary walk failed: '+name+' '+JSON.stringify((await state()).player));
 }finally{if(held)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});}
}
async function frame(label){
 const shot=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
 assert.ok(shot?.startsWith('data:image/png;base64,'),'Actual engine-rendered PNG');
 const bytes=Buffer.from(shot.split(',')[1],'base64');await writeFile(out+'/'+label+'.png',bytes);
 return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash('sha256').update(bytes).digest('hex')};
}
async function lookNormally(tx,tz){
 const canvas=page.locator('canvas[aria-label="TGG World play area"]');
 const box=await canvas.boundingBox();assert.ok(box);
 // Use the game's real pointer-drag look path, never assign yaw/heading.
 for(let i=0;i<8;i++){
  const p=(await state()).player;
  let delta=Math.atan2(tx-p.x,tz-p.z)-(p.yaw+p.orbitYaw);
  while(delta>Math.PI)delta-=Math.PI*2;while(delta< -Math.PI)delta+=Math.PI*2;
  if(Math.abs(delta)<.06)return;
  const dx=Math.max(-180,Math.min(180,-delta/.005));
  const x=box.x+box.width*.5,y=box.y+box.height*.37;
  await page.mouse.move(x,y);await page.mouse.down();
  try{await page.mouse.move(x+dx,y,{steps:2});}finally{await page.mouse.up();}
  await paint();await paint();
 }
}
async function compare(label,name,view){
 assert.ok(Date.now()<deadline,'Overall test deadline');
 // Normal walking/look preceded this explicit observation camera; no player
 // mutation. Fix that same camera for the ordinary fallback and active pixels.
 await lookNormally(view.tx,view.tz);await paint();await paint();
 let normalVisible=true;
 try{await page.waitForFunction(name=>window.__TGG_WORLD__.session.debugFamilyMirrors()?.active===name,name,{timeout:12000});}
 catch{normalVisible=false;allNormalVisible=false;}
 const before=await state(),normalFrame=await frame(label+'-normal-view');
 await page.evaluate(v=>window.__TGG_WORLD__.session.debugObserve(v),view);
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugFamilyMirrorPreview(false));
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugFamilyMirrors()?.active===null);
 await paint();await paint();
 const off=await state(),baseline=await frame(label+'-static');
 assert.equal(off.mirror.active,null);
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugFamilyMirrorPreview(true));
 await page.waitForFunction(({name,frames})=>{
  const mirror=window.__TGG_WORLD__.session.debugFamilyMirrors();
  if(mirror?.cadenceHeld)throw Error('Reflection held by measured cadence: '+mirror.cadenceReason);
  return mirror?.active===name&&mirror.frames>frames&&!mirror.failed&&!mirror.cadenceHeld&&mirror.lastDraws>0;
 },{name,frames:off.mirror.frames},{timeout:60000});
 await paint();await paint();
 const on=await state(),reflected=await frame(label+'-reflected');
 assert.equal(on.mirror.active,name);assert.equal(on.mirror.failed,false);
 assert.ok(on.mirror.buffer[0]<=256&&on.mirror.buffer[1]<=256);
 assert.deepEqual(on.camera,off.camera);assert.deepEqual(on.player,off.player);
 for(const k of ['x','y','z','heading','yaw','orbitYaw'])assert.equal(on.player[k],before.player[k],k);assert.notEqual(reflected.sha256,baseline.sha256);
 assert.equal(on.cash,before.cash);assert.deepEqual(on.entry,before.entry);
 assert.deepEqual(on.stored,before.stored);assert.equal(on.sentinel,sentinel);
 assert.ok(on.sameCanvas&&on.sameSession);assert.deepEqual(errors,[]);
 await record(label,{baseline,reflected,normalLook:before,normalFrame,normalVisible,camera:on.camera,player:on.player,pass:on.mirror,mirrorName:name});
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
}
try{
 const {save}=createCareerSave({profile:{id:'planar-mirror-qa',name:'Jordan QA',cash:4000,careerId:'producer'}});
 save.world.hour=10;save.world.timeOfDay='day';
 // Use the already-supported saved touch setting and the actual HUD's
 // narrow viewport policy (wide >=900px suppresses the stick).
 save.settings.touchControls=true;
 const mem=new Map();
 assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
 player:{x:-2.6,z:-8.53,y:.03,heading:Math.PI/2},vehicle:null,seatId:null}),
 {getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
 context=await browser.newContext({viewport:{width:720,height:440},hasTouch:true,isMobile:true,reducedMotion:'reduce',
 storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:[{name:qa,value:mem.get(SAVE_KEY)},{name:canonical,value:sentinel}]}]}});
 page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
 await page.goto(url,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>{const s=window.__TGG_WORLD__?.session;return s?.debugState.sceneId==='scene-family-home'&&s.debugState.perf?.drawCalls>10&&s.debugFamilyMirrors()?.mirrors===4;});
 const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');if(await skip.isVisible())await skip.click();
 await page.locator('.w-stick').waitFor({state:'visible',timeout:15000});
 await record('normal input profile',await page.evaluate(()=>({touch:!!document.querySelector('.w-hud--touch'),wide:matchMedia('(min-width: 900px)').matches,fine:matchMedia('(pointer: fine)').matches})));
 await page.evaluate(()=>{window.__mirrorRefs={s:window.__TGG_WORLD__.session,c:document.querySelector('canvas[aria-label="TGG World play area"]')};});
 cdp=await context.newCDPSession(page);
 await walk(-2.25,-8.53,'sister mirror approach',.15);
 await compare('sister','sister-bedroom-mirror-glass',{x:-2.8,y:1.62,z:-9.10,tx:-1.274,ty:1.60,tz:-8.53});
 if(!onlySister){
  await walk(-2,-8.5,'sister doorway lane');await walk(-2,-7.75,'sister doorway');await walk(-2,-5.7,'hall through door',.30);
  await walk(-1.5,-1,'north hall',.40);await walk(-.8,.35,'hall clear approach');await walk(-1.7,.35,'hall mirror',.18);
  await compare('hall','family-hall-mirror-glass',{x:-.85,y:1.55,z:-.27,tx:-2.79,ty:1.55,tz:.35});
  await walk(-1.6,1.91,'bath approach');await walk(-4.44,1.91,'bath through door');await walk(-5.6,2.12,'bath vanity approach');await walk(-5.6,1.83,'bath mirror',.14);
  await compare('bathroom','family-bathroom-mirror-glass',{x:-6.2,y:1.72,z:2.65,tx:-5.6,ty:1.72,tz:.735});
  await walk(-5.6,2.12,'bath exit vanity');await walk(-4.44,1.91,'bath exit');await walk(-1.6,1.91,'hall return');
  await walk(-1.5,-1,'north hall return',.4);await walk(-2,-5.7,'parents hall approach',.3);await walk(1.65,-5.4,'parents door approach',.3);
  await walk(4.60,-5.4,'parents bedroom',.3);await walk(5.05,-6.55,'ensuite door approach',.24);await walk(5.05,-8.38,'ensuite through door',.24);
  await walk(6.2,-8.38,'ensuite vanity approach');await walk(6.2,-8.83,'ensuite mirror',.18);
  await compare('ensuite','family-ensuite-mirror-glass',{x:5.65,y:1.55,z:-8.0,tx:6.2,ty:1.44,tz:-9.9725});
 }
 assert.deepEqual(errors,[]);await writeFile(out+'/receipt.json',JSON.stringify({pass:true,scope:onlySister?'sister-only':'all four rooms',normalWalk:true,allNormalVisible,matchedQaCamera:true,ordinarySaveUntouched:true,evidence,errors,requiresVisualInspection:true},null,2));
}catch(error){console.error(error);await writeFile(out+'/partial-receipt.json',JSON.stringify({pass:false,error:String(error),evidence,errors},null,2));if(page){console.error(await state().catch(()=>null));await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});}process.exitCode=1;}
finally{await browser.close();}
