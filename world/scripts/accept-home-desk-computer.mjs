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
// QA-only: align the actual standing capsule with normal keyboard turns. The
// same authored right-monitor angle is reached independently in both builds.
async function alignRightMonitorHeading(page){
 if(input!=='keyboard')return;
 const target=Math.PI/2,tol=.025;
 const difference=h=>Math.atan2(Math.sin(target-h),Math.cos(target-h));
 const deadline=Date.now()+30000,trace=[];
 const read=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true}));
 const flush=()=>writeFile(out+'/heading-'+variant+'-'+trace[0]?.serial+'.json',JSON.stringify(trace,null,2));
 const stationary=async afterSerial=>{
  const rows=await page.evaluate(async({afterSerial,timeout})=>{
   const s=window.__TGG_WORLD__.session,read=()=>s.debugRenderAudit({frameEvidence:true});
   const start=performance.now(),observed=[];let previous=afterSerial,stable=[];
   while(performance.now()-start<timeout){
    await new Promise(requestAnimationFrame);const row=read();
    if(row.serial<=previous)continue;previous=row.serial;observed.push(row);
    const p=row.player,base=stable[0]?.player;
    const valid=p.mode==='foot'&&p.speed===0&&p.bodyRole==='idle'&&p.animation?.weight>=.95;
    if(!valid){stable=[];continue;}
    if(base&&Math.hypot(p.x-base.x,p.z-base.z)>.002)stable=[];
    stable.push(row);
    if(stable.length===3)return {observed,stable};
   }return {observed,stable,error:'stationary frames deadline'};
  },{afterSerial,timeout:Math.max(1,deadline-Date.now())});
  trace.push({event:'stationary-after-release',...rows});await flush();
  assert.equal(rows.error,undefined,'actual three stationary completed frames after release');
  assert.equal(rows.stable.length,3);
  return rows.stable.at(-1);
 };
 const initial=await read();trace.push({event:'initial',serial:initial.serial,frame:initial});await flush();
 const settled=await stationary(initial.serial),start=settled.player;
 assert.ok(Math.hypot(start.x-notes.x,start.z-notes.z)<.18,'actual settled notes approach radius');
 let frame=settled;
 for(;;){
  const p=frame.player,error=difference(p.heading);
  assert.equal(p.mode,'foot');assert.equal(p.speed,0);
  assert.ok(Math.hypot(p.x-start.x,p.z-start.z)<.02,'terminal turns do not move capsule');
  if(Math.abs(error)<=tol){trace.push({event:'aligned',frame,error});await flush();return;}
  assert.ok(Date.now()<deadline,'normal terminal keyboard heading did not converge');
  const key=error>0?'a':'d',sign=Math.sign(error);
  trace.push({event:'key-down',key,frame,error});await flush();
  await page.keyboard.down(key);
  try{
   await page.waitForFunction(({target,tol,sign,serial})=>{
    const row=window.__TGG_WORLD__.session.debugRenderAudit({frameEvidence:true});
    const e=Math.atan2(Math.sin(target-row.player.heading),Math.cos(target-row.player.heading));
    return row.serial>serial&&(Math.abs(e)<=tol||Math.sign(e)!==sign);
   },{target,tol,sign,serial:frame.serial},{timeout:Math.max(1,deadline-Date.now()),polling:'raf'});
  }finally{await page.keyboard.up(key);const release=await read();trace.push({event:'key-up',key,frame:release});await flush();frame=release;}
  frame=await stationary(frame.serial);
 }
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
 * Do not choose a cheaper render after seeing counts; preserve every observed
 * transition, natural completed frame and the original three sync captures. */
async function matchedPicture(page,label){
 await page.waitForFunction(()=>{
  const s=window.__TGG_WORLD__.session,f=s.debugRenderAudit({frameEvidence:true});
  return f.player?.mode==='foot'&&f.player.speed===0&&f.player.bodyRole==='idle'&&f.player.animation?.weight>=.95&&f.quality?.profile==='mobile-low'&&f.quality.qualityStep===5;
 },null,{timeout:80000});
 try{
  const result=await page.evaluate(async({settle,measure})=>{
   const s=window.__TGG_WORLD__.session,read=()=>s.debugRenderAudit({frameEvidence:true});
   const beforeSet=read(),view=s.debugObserve({x:-4.18,y:1.5,z:-4.15,tx:-4.18,ty:1.05,tz:-6.02}),afterSet=read();
   const samples=[],sync=[];let serial=afterSet.serial,started=performance.now(),png=null;
   while(samples.length<settle+measure){
    await new Promise(requestAnimationFrame);const row=read();
    if(row.serial>serial){samples.push(row);serial=row.serial;}
    if(performance.now()-started>65000)return {beforeSet,afterSet,view,samples,sync,error:'completed frame deadline'};
   }
   // Keep the original three synchronous actual canvas renders, after the
   // separately measured natural completed frames. Capture type matters:
   // render counters can accumulate across this additional render.
   for(let i=0;i<3;i++){
    await new Promise(requestAnimationFrame);const before=read();
    const captured=s.captureFrame(canvas=>({png:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height,frame:read()}));
    if(!captured?.png)return {beforeSet,afterSet,view,samples,sync,error:'completed frame capture unavailable'};
    const after=read();png=captured.png;
    sync.push({before,frame:captured.frame,after,width:captured.width,height:captured.height});
   }
   const beforeScreenshot=sync[0].before,afterScreenshot=sync.at(-1).after;
   return {png,view,series:{beforeSet,afterSet,samples,beforeScreenshot,afterScreenshot,screenshotInterval:{firstSerial:beforeScreenshot.serial,lastSerial:afterScreenshot.serial,exactMetricFrame:false}},sync,exactCanvasSerial:sync.at(-1).frame.serial};
  },{settle:SETTLE_FRAMES,measure:MEASURE_FRAMES});
  const png=result.png;delete result.png;
  await writeFile(out+'/'+label+'-frame-evidence.json',JSON.stringify(result,null,2));
  if(png?.startsWith('data:image/png;base64,'))await writeFile(out+'/'+label+'-context.png',Buffer.from(png.split(',')[1],'base64'));
  assert.ok(!result.error,result.error);
  assert.ok(png?.startsWith('data:image/png;base64,'));
  validateCapture(result.series,label);
   if(label==='baseline-static-right'||label==='checked'){
    const all=[...result.series.samples,result.series.beforeScreenshot,result.series.afterScreenshot,...result.sync.flatMap(x=>[x.before,x.frame,x.after])];
    for(const f of all){const h=f.player.heading;assert.ok(Math.abs(Math.atan2(Math.sin(Math.PI/2-h),Math.cos(Math.PI/2-h)))<=.025,label+' actual completed terminal heading');}
   }
  assert.equal(result.sync.length,3);
  for(const [i,row] of result.sync.entries()){
   assert.deepEqual(row.frame,row.after,label+' exact synchronous canvas render metadata '+i);
   assert.ok(row.frame.serial>row.before.serial,label+' additional completed sync render');
   assert.deepEqual({width:row.width,height:row.height},row.frame.quality.buffer,label+' actual canvas buffer size');
   const bracket={...result.series,beforeScreenshot:row.before,afterScreenshot:row.after,screenshotInterval:{firstSerial:row.before.serial,lastSerial:row.after.serial,exactMetricFrame:false}};
   validateCapture(bracket,label+' sync '+i);
  }
  const frames=result.sync.map(({frame})=>({calls:frame.calls,triangles:frame.triangles,pose:frame.player,profile:frame.quality.profile}));
  const receipt={calls:Math.max(...frames.map(f=>f.calls)),triangles:Math.max(...frames.map(f=>f.triangles)),view:result.view,frames,series:result.series,sync:result.sync,exactCanvasSerial:result.exactCanvasSerial};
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
  const render=await picture(page,'baseline-static-left');await walk(world,notes);if(input==='keyboard')await alignRightMonitorHeading(page);const rightRender=await picture(page,'baseline-static-right');await checkInvariant(world,before);
  await writeFile(out+'/baseline.json',JSON.stringify({render,rightRender,actualBrowser:true},null,2));
 }else{
  await waitState(page,{powered:false,app:'off',checked:false});
  const initial=await sourceCapture(page,'off'),offRender=await picture(page,'off');
  const initialPose=await pose(page);assert.ok(Math.hypot(initialPose.x-power.x,initialPose.z-power.z)<.20);
  await act(page,/switch on the desk computer/i,{powered:true,app:'home',checked:false});
  const on=await sourceCapture(page,'on'),onRender=await picture(page,'on');
  assert.ok(Math.hypot((await pose(page)).x-initialPose.x,(await pose(page)).z-initialPose.z)<.02,'standing use does not move capsule');
  await walk(world,notes);if(input==='keyboard')await alignRightMonitorHeading(page);await act(page,/open TGG Notes/i,{powered:true,app:'notes',checked:false});const note=await sourceCapture(page,'notes');
  await act(page,/check the demo plan item/i,{powered:true,app:'notes',checked:true});const checked=await sourceCapture(page,'checked');if(input==='keyboard'){await alignRightMonitorHeading(page);await waitState(page,{powered:true,app:'notes',checked:true});}const checkedRender=await picture(page,'checked');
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
