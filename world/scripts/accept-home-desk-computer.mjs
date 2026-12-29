/** Disposable original bedroom monitor acceptance through normal controls. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay,completeMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {SETTLE_FRAMES,MEASURE_FRAMES,validateCapture} from './storefront-frame-oracle.mjs';
const [entry,out,input='keyboard',variant='candidate']=process.argv.slice(2),url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.ok(['keyboard','touch','gamepad'].includes(input));
const touch=input==='touch',pad=input==='gamepad',baseline=variant==='baseline';
const power={x:-4.48,z:-5.05},notes={x:-3.88,z:-5.05},outside={x:-4.08,z:-3.92};
const sentinel='ordinary-career-protected-desk-qa';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Jordan QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
async function fixture(moving=false){
 let save=createCareerSave({profile:{...profile,cash:6500},now:20}).save;
 if(moving){for(const id of ['wake','dress','phone','pack'])save=completeMovingDay(save,id,21).save;}
 else save=skipMovingDay(save,21).save;
 save={...save,settings:{...save.settings,sound:false},world:{...save.world,hour:10,day:3}};
 save=withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{...power,y:0,heading:Math.PI},vehicle:null,seatId:null});
 const data=new Map();assert.ok(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
 const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},hasTouch:touch,isMobile:touch,reducedMotion:pad?'reduce':'no-preference',serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 if(pad)await context.addInitScript(()=>{
  const pad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  window.__deskPad=pad;Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await context.addInitScript(()=>{
  const original=CanvasRenderingContext2D.prototype.fillRect;window.__deskAtlas=null;
  CanvasRenderingContext2D.prototype.fillRect=function(...args){
   const result=original.apply(this,args);if(this.canvas.dataset?.tggDeskAtlas==='left-right')window.__deskAtlas=this.canvas;return result;
  };
 });
 const page=await context.newPage();page.setDefaultTimeout(80000);
 const cdp=touch?await context.newCDPSession(page):null,errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url.origin+'/')&&['media','fetch','xhr'].includes(r.resourceType()))external.push(r.url());});
 assert.ok((await page.goto(url.href,{waitUntil:'load'}))?.ok());
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugHomePhysicalControls);
 // Safe staged approach only, then all movement and act through normal gameplay controls.
 await page.evaluate(({x,z})=>{
  const {session}=window.__TGG_WORLD__;
  if(session.debugScene()?.sceneId!=='scene-family-home')session.enterScene('scene-family-home');
  session.skipCinematic?.();session.applyProfile('mobile-low');session.debugTeleport(x,z,Math.PI);
 },power);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHomePhysicalControls());
 return {context,page,cdp,errors,external};
}
const state=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugHomePhysicalControls()?.desk);
const pose=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function waitState(page,expected){
 await page.waitForFunction(w=>{const d=window.__TGG_WORLD__.session.debugHomePhysicalControls()?.desk;return d&&Object.entries(w).every(([k,v])=>d[k]===v);},expected);
}
async function act(page,pattern,expected){
 const prompt=page.getByRole('button',{name:pattern});await prompt.waitFor({state:'visible'});
 if(touch)await prompt.tap();
 else if(pad){await page.evaluate(()=>Object.assign(window.__deskPad.buttons[2],{pressed:true,value:1,touched:true}));try{if(expected)await waitState(page,expected);else await page.waitForTimeout(500);}finally{await page.evaluate(()=>Object.assign(window.__deskPad.buttons[2],{pressed:false,value:0,touched:false}));await page.waitForTimeout(300);}}
 else await page.keyboard.press('e');
 if(expected)await waitState(page,expected);
}
async function walk(world,target){
 const {page,cdp}=world;
 if(pad){
  return page.evaluate(async mark=>{
   const s=window.__TGG_WORLD__.session,axes=window.__deskPad.axes,began=performance.now();
   try{for(;;){const p=s.debugPose().player,dx=mark.x-p.x,dz=mark.z-p.z,range=Math.hypot(dx,dz);
    if(range<.16)return p;if(performance.now()-began>30000)throw Error('normal desk walk stuck');
    const angle=Math.atan2(dx,dz)-p.yaw-p.orbitYaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
    axes[0]=Math.abs(error)>.09?Math.max(-.8,Math.min(.8,-error*1.55)):0;
    axes[1]=Math.abs(error)<.12?-Math.min(.70,Math.max(.35,range*.55)):0;
    await new Promise(requestAnimationFrame);
   }}finally{axes[0]=axes[1]=0;}
  },target);
 }
 const began=Date.now();let point=null;
 if(touch){
  const b=await page.locator('.w-stick').boundingBox();assert.ok(b);point={x:b.x+b.width/2,y:b.y+b.height/2,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 }
 try{for(;;){
  const p=await pose(page),dx=target.x-p.x,dz=target.z-p.z,gap=Math.hypot(dx,dz);
  if(gap<.18)return p;if(Date.now()-began>30000)throw Error('normal desk walk stuck '+JSON.stringify(p));
  const yaw=p.yaw+p.orbitYaw;
  if(touch){
   const right=(-Math.cos(yaw)*dx+Math.sin(yaw)*dz)/gap,forward=(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/gap,scale=gap<.38?15:24;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,x:point.x+right*scale,y:point.y-forward*scale}]});await page.waitForTimeout(80);
  }else{
   const angle=Math.atan2(dx,dz)-yaw,error=Math.atan2(Math.sin(angle),Math.cos(angle));
   const key=Math.abs(error)>.26?(error>0?'a':'d'):'w';
   await page.keyboard.down(key);await page.waitForTimeout(65);await page.keyboard.up(key);await page.waitForTimeout(35);
  }
 }}finally{if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
}
async function sourceCapture(page,label){
 const raw=await page.evaluate(()=>{
  const c=window.__deskAtlas;if(!c||c.width!==512||c.height!==144)return [];
  return ['family-desk-monitor-left','family-desk-monitor-right'].map((name,i)=>{
   const region=c.getContext('2d').getImageData(i*256,0,256,144),crop=document.createElement('canvas');crop.width=256;crop.height=144;crop.getContext('2d').putImageData(region,0,0);
   return {name,width:256,height:144,pixels:Array.from(region.data),png:crop.toDataURL('image/png')};
  });
 });
 assert.equal(raw.length,2);
 return await Promise.all(raw.map(async x=>{
  assert.equal(x.width,256);assert.equal(x.height,144);assert.ok(x.png.startsWith('data:image/png;base64,'));
  const bytes=Buffer.from(x.png.split(',')[1],'base64');await writeFile(out+'/'+label+'-'+x.name+'.png',bytes);
  return {name:x.name,hash:hash(Buffer.from(x.pixels)),width:x.width,height:x.height};
 }));
}
/** Keyboard A/B uses a predeclared naturally settled actual graphics state.
 * Heading is measurement-only staging, like the fixed camera, NOT input proof.
 * The ordinary input walk stops within its positional tolerance and can leave
 * different yaws in the two lanes; the QA facing hook makes this independent
 * state reproducible. Preserve and restore the exact original standing heading
 * before continuing any ordinary interaction. Never move the player, change
 * quality, choose a cheaper frame, or discard an observation. */
const MATCHED_HEADING=Object.freeze({
 'baseline-static-left':Math.PI,off:Math.PI,on:Math.PI,
 'baseline-static-right':Math.PI/2,checked:Math.PI/2,
});
const headingGap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function assertPoseStagingOnly(a,b,label){
 for(const key of ['serial','calls','triangles','textures'])assert.equal(a[key],b[key],label+' unchanged '+key);
 assert.deepEqual(a.quality,b.quality,label+' unchanged graphics quality');
 assert.deepEqual(a.camera,b.camera,label+' unchanged camera');
 assert.deepEqual({...a.player,heading:b.player.heading},b.player,label+' unchanged standing position and state except heading');
}
async function matchedPicture(page,label){
 const targetHeading=MATCHED_HEADING[label];assert.ok(Number.isFinite(targetHeading),label+' predeclared measurement heading');
 await page.waitForFunction(()=>{
  const s=window.__TGG_WORLD__.session,f=s.debugRenderAudit({frameEvidence:true});
  return f.player?.mode==='foot'&&f.player.speed===0&&f.player.bodyRole==='idle'&&f.player.animation?.weight>=.95&&f.quality?.profile==='mobile-low'&&f.quality.qualityStep===5;
 },null,{timeout:80000});
 try{
  const result=await page.evaluate(async({settle,measure,targetHeading})=>{
   const s=window.__TGG_WORLD__.session,read=()=>s.debugRenderAudit({frameEvidence:true});
   const poseStaging={targetHeading,prior:read(),orbitYaw:s.debugPose().player.orbitYaw};
   // These fixtures start with zero orbit and use only normal keys. Do not
   // reset camera orbit or guess a restored yaw if the fixture has changed.
   if(poseStaging.orbitYaw!==0)return {poseStaging,error:'nonzero ordinary orbit before measurement'};
   s.debugFace(targetHeading);
   poseStaging.normalized=read();
   try{
   const beforeSet=read(),view=s.debugObserve({x:-4.18,y:1.5,z:-4.15,tx:-4.18,ty:1.05,tz:-6.02}),afterSet=read();
   const samples=[],sync=[];let serial=afterSet.serial,started=performance.now(),png=null;
   while(samples.length<settle+measure){
    await new Promise(requestAnimationFrame);const row=read();
    if(row.serial>serial){samples.push(row);serial=row.serial;}
    if(performance.now()-started>65000)return {poseStaging,beforeSet,afterSet,view,samples,sync,error:'completed frame deadline'};
   }
   // Keep the original three synchronous actual canvas renders, after the
   // separately measured natural completed frames. Capture type matters:
   // render counters can accumulate across this additional render.
   for(let i=0;i<3;i++){
    await new Promise(requestAnimationFrame);const before=read();
    const captured=s.captureFrame(canvas=>({png:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height,frame:read()}));
    if(!captured?.png)return {poseStaging,beforeSet,afterSet,view,samples,sync,error:'completed frame capture unavailable'};
    const after=read();png=captured.png;
    sync.push({before,frame:captured.frame,after,width:captured.width,height:captured.height});
   }
   const beforeScreenshot=sync[0].before,afterScreenshot=sync.at(-1).after;
   return {png,view,poseStaging,series:{beforeSet,afterSet,samples,beforeScreenshot,afterScreenshot,screenshotInterval:{firstSerial:beforeScreenshot.serial,lastSerial:afterScreenshot.serial,exactMetricFrame:false}},sync,exactCanvasSerial:sync.at(-1).frame.serial};
   }finally{
    poseStaging.beforeRestore=read();
    // Zero orbit was explicitly verified, so the actual pre-stage heading is
    // the original exact foot yaw. No position setter or teleport is involved.
    s.debugFace(poseStaging.prior.player.heading);
    poseStaging.restored=read();
   }
  },{settle:SETTLE_FRAMES,measure:MEASURE_FRAMES,targetHeading});
  const png=result.png;delete result.png;
  await writeFile(out+'/'+label+'-frame-evidence.json',JSON.stringify(result,null,2));
  if(png?.startsWith('data:image/png;base64,'))await writeFile(out+'/'+label+'-context.png',Buffer.from(png.split(',')[1],'base64'));
  assert.ok(!result.error,result.error);
  assert.ok(png?.startsWith('data:image/png;base64,'));
  const staged=result.poseStaging;
  assert.equal(staged.orbitYaw,0,label+' ordinary fixture orbit');
  assert.equal(staged.targetHeading,targetHeading,label+' predeclared heading');
  assertPoseStagingOnly(staged.prior,staged.normalized,label+' measurement heading only');
  assertPoseStagingOnly(staged.beforeRestore,staged.restored,label+' restore ordinary heading only');
  assert.deepEqual([staged.prior.player.x,staged.prior.player.y,staged.prior.player.z],
    [staged.restored.player.x,staged.restored.player.y,staged.restored.player.z],label+' original standing location preserved');
  assert.ok(headingGap(staged.normalized.player.heading,targetHeading)<1e-9,label+' applied actual matched heading');
  assert.ok(headingGap(staged.restored.player.heading,staged.prior.player.heading)<1e-9,label+' exact original heading restored before next input');
  for(const row of [...result.series.samples,...result.sync.flatMap(x=>[x.before,x.frame,x.after])]){
   assert.ok(headingGap(row.player.heading,targetHeading)<1e-9,label+' normalized heading on actual completed frame');
  }
  validateCapture(result.series,label);
  assert.equal(result.sync.length,3);
  for(const [i,row] of result.sync.entries()){
   assert.deepEqual(row.frame,row.after,label+' exact synchronous canvas render metadata '+i);
   assert.ok(row.frame.serial>row.before.serial,label+' additional completed sync render');
   assert.deepEqual({width:row.width,height:row.height},row.frame.quality.buffer,label+' actual canvas buffer size');
   const bracket={...result.series,beforeScreenshot:row.before,afterScreenshot:row.after,screenshotInterval:{firstSerial:row.before.serial,lastSerial:row.after.serial,exactMetricFrame:false}};
   validateCapture(bracket,label+' sync '+i);
  }
  const frames=result.sync.map(({frame})=>({calls:frame.calls,triangles:frame.triangles,pose:frame.player,profile:frame.quality.profile}));
  const receipt={calls:Math.max(...frames.map(f=>f.calls)),triangles:Math.max(...frames.map(f=>f.triangles)),view:result.view,frames,series:result.series,sync:result.sync,exactCanvasSerial:result.exactCanvasSerial,poseStaging:result.poseStaging};
  console.log('DESK MATCHED FRAME '+label+' '+JSON.stringify({calls:receipt.calls,triangles:receipt.triangles,view:receipt.view,quality:receipt.sync.at(-1).frame.quality,serial:receipt.exactCanvasSerial}));
  return receipt;
 }finally{await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());}
}
async function picture(page,label){
 if(input==='keyboard')return matchedPicture(page,label);
 const result=await page.evaluate(async()=>{
  const s=window.__TGG_WORLD__.session,view=s.debugObserve({x:-4.18,y:1.5,z:-4.15,tx:-4.18,ty:1.05,tz:-6.02});
  const frames=[];let png;
  for(let i=0;i<3;i++){
   await new Promise(r=>requestAnimationFrame(r));
   const captured=s.captureFrame(canvas=>({png:canvas.toDataURL('image/png'),render:s.debugRenderAudit(),pose:s.debugPose().player,profile:s.playtestContext().profile}));
   if(!captured?.png)throw Error('completed frame capture unavailable');png=captured.png;frames.push({render:captured.render,pose:captured.pose,profile:captured.profile});
  }
  return {png,frames,view,render:{calls:Math.max(...frames.map(f=>f.render.calls)),triangles:Math.max(...frames.map(f=>f.render.triangles))}};
 });
 assert.ok(result.png.startsWith('data:image/png;base64,')&&result.render.calls>0);
 await writeFile(out+'/'+label+'-context.png',Buffer.from(result.png.split(',')[1],'base64'));
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 const receipt={...result.render,view:result.view,frames:result.frames.map(f=>({calls:f.render.calls,triangles:f.render.triangles,pose:f.pose,profile:f.profile}))};console.log('DESK COMPLETED FRAME '+label+' '+JSON.stringify(receipt));return receipt;
}
async function checkInvariant(world,before){
 const {page,errors,external}=world;
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry})),before);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}
try{
 const world=await fixture(),{page}=world;
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry}));
 if(baseline){
  const render=await picture(page,'baseline-static-left');await walk(world,notes);const rightRender=await picture(page,'baseline-static-right');await checkInvariant(world,before);
  await writeFile(out+'/baseline.json',JSON.stringify({render,rightRender,actualBrowser:true},null,2));
 }else{
  await waitState(page,{powered:false,app:'off',checked:false});
  const initial=await sourceCapture(page,'off'),offRender=await picture(page,'off');
  const initialPose=await pose(page);assert.ok(Math.hypot(initialPose.x-power.x,initialPose.z-power.z)<.20);
  await act(page,/switch on the desk computer/i,{powered:true,app:'home',checked:false});
  const on=await sourceCapture(page,'on'),onRender=await picture(page,'on');
  assert.ok(Math.hypot((await pose(page)).x-initialPose.x,(await pose(page)).z-initialPose.z)<.02,'standing use does not move capsule');
  await walk(world,notes);await act(page,/open TGG Notes/i,{powered:true,app:'notes',checked:false});const note=await sourceCapture(page,'notes');
  await act(page,/check the demo plan item/i,{powered:true,app:'notes',checked:true});const checked=await sourceCapture(page,'checked'),checkedRender=await picture(page,'checked');
  const paints=(await state(page)).paintCount;await page.waitForTimeout(700);assert.equal((await state(page)).paintCount,paints,'idle never redraws the panels');
  await act(page,/uncheck the demo plan item/i,{powered:true,app:'notes',checked:false});const unchecked=await sourceCapture(page,'unchecked');
  assert.deepEqual(unchecked,note);await walk(world,power);await act(page,/switch off the desk computer/i,{powered:false,app:'off',checked:false});
  const finalOff=await sourceCapture(page,'off-again');assert.deepEqual(initial,finalOff);
  for(let i=0;i<2;i++){assert.notEqual(initial[i].hash,on[i].hash);assert.notEqual(on[i].hash,note[i].hash);assert.notEqual(note[i].hash,checked[i].hash);}
  await act(page,/switch on the desk computer/i,{powered:true});await walk(world,outside);await waitState(page,{powered:false});
  await walk(world,power);await act(page,/switch on the desk computer/i,{powered:true});
  const pause=page.getByRole('button',{name:'Pause',exact:true});if(touch)await pause.tap();else await pause.click();
  await waitState(page,{powered:false,app:'off'});const menuOff=await sourceCapture(page,'menu-off');assert.deepEqual(menuOff,initial);
  await checkInvariant(world,before);assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugSeating().player),null);
  await page.reload({waitUntil:'load'});await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await waitState(page,{powered:false,app:'off',checked:false});await checkInvariant(world,before);
  await world.context.close();
  // Separate disposable Moving Day prerequisite fixture; normal ACT must still pack music gear, never open the computer.
  const moving=await fixture(true);const mp=moving.page;
  await waitState(mp,{powered:false});assert.equal(await mp.evaluate(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('gear')),false);
  console.log('DESK MOVING DAY BEFORE '+JSON.stringify({pose:await pose(mp),prompt:await mp.locator('.w-prompt-label').innerText()}));
  if(pad){await mp.getByRole('button',{name:/unplug and pack the studio gear/i}).waitFor({state:'visible'});await mp.evaluate(()=>Object.assign(window.__deskPad.buttons[2],{pressed:true,value:1,touched:true}));try{await mp.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('gear'));}finally{console.log('DESK MOVING DAY HELD '+JSON.stringify(await mp.evaluate(()=>({pose:window.__TGG_WORLD__.session.debugPose().player,prompt:document.querySelector('.w-prompt-label')?.textContent,button:window.__deskPad.buttons[2],done:window.__TGG_WORLD__.save.world.entry.movingDay.done}))));await mp.evaluate(()=>Object.assign(window.__deskPad.buttons[2],{pressed:false,value:0,touched:false}));}}
  else {await act(mp,/unplug and pack the studio gear/i);await mp.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('gear'));}
  assert.equal((await state(mp)).powered,false);
  assert.equal(await mp.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);assert.deepEqual(moving.errors,[]);assert.deepEqual(moving.external,[]);
  await moving.context.close();
  const receipt={input,actualBrowser:true,standing:true,normalInput:true,stagedApproachOnly:true,initial,on,note,checked,unchecked,finalOff,menuOff,offRender,onRender,checkedRender,rangeOff:true,menuOffVerified:true,reloadSessionReset:true,movingDayGear:true,ordinarySaveUnchanged:true,externalRequests:0};
  await writeFile(out+'/candidate.json',JSON.stringify(receipt,null,2));console.log('PASS TGG actual desk computer',JSON.stringify(receipt));
 }
}finally{await browser.close();}
