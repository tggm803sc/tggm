import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [base,out]=process.argv.slice(2);
const u=new URL(base);
assert.ok(u.protocol==='http:' && u.hostname==='127.0.0.1' && u.pathname==='/world.html'
  && !u.search && !u.hash && !u.username && !u.password && out,'Disposable local World build required.');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let page,context;
const errors=[];
const throttle=0.28;
try {
  context=await browser.newContext({viewport:{width:1000,height:650},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block',
    recordVideo:{dir:out,size:{width:900,height:584}}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===u.origin?r.continue():r.abort());
  page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(70000);
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
  const click=name=>page.getByRole('button',{name}).first().click();
  const next=()=>click(/^continue$/i);
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('North Overpass QA');
  await next();await page.locator('.w-card-choice').first().click();await next();await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();await next();await click(/^start career$/i);
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first().click();
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session);
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.click();
  await page.evaluate(()=>{
    const {save,session}=window.__TGG_WORLD__;
    if(save.world.garage.activeVehicleId!=='family-sedan')throw new Error('Expected family Horizon');
    // One fixture of starting position. All later movement is stock analog touch.
    // z=640 deck is north of Richburg, before the z=700 state-line board.
    delete save.world.entry.starterGaragePending;
    session.syncSave(save);
    session.applyProfile('mobile-low');
    session.setJourney('charlotte');
    session.enterScene('scene-corridor');
    session.debugEnterVehicle('driver');
    session.debugDrive({x:10.6,z:606,speed:0,heading:0});
    session.debugSetHour(12);
  });
  await page.waitForFunction(()=>{
    const s=window.__TGG_WORLD__.session;
    return s.debugDriveState().canDrive && s.debugState.sceneId==='scene-corridor';
  });
  const start=await page.evaluate(()=>{
    const qa=window.__q015={frames:[],stills:[],active:false,finished:false};
    const row=(ts=performance.now())=>{
      const {save,session}=window.__TGG_WORLD__, s=session.debugState;
      const d=session.debugDriveState(), p=session.debugVehicleCameraFrame();
      return {ms:Math.round(ts),scene:s.sceneId,vehicle:s.vehicle,drive:d,camera:p,
        motion:session.vehicleMotion(),profile:session.graphics().profile,hits:s.trafficHits,
        violations:s.violations,cash:save.profile.cash,condition:save.world.garage.vehicles.find(v=>v.id==='family-sedan').condition};
    };
    qa.row=row;
    const gates=[['01-approach',618],['02-bridge-mouth',633],['03-under-deck',640],['04-body-out-camera-under',648],['05-camera-clear',657]];
    const sample=ts=>{
      if(qa.finished)return;
      if(qa.active){
        const f=row(ts),prior=qa.frames.at(-1);
        // Record each new observed game state, ignoring idle RAF duplicates.
        if(!prior || f.drive.z!==prior.drive.z || f.drive.speed!==prior.drive.speed)qa.frames.push(f);
        if(gates.length && f.drive.z>=gates[0][1]){
          const [name,z]=gates.shift();
          qa.stills.push({name,z,frame:f,png:window.__TGG_WORLD__.session.captureFrame()});
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    return row();
  });
  assert.equal(start.vehicle,'family-sedan');
  assert.equal(start.camera.mode,'chase');
  assert.ok(Math.abs(start.drive.z-606)<.12 && Math.abs(start.drive.speed)<.05,JSON.stringify(start));
  console.log('Q015 start',JSON.stringify(start));
  // Hold constant analog forward input through the existing HUD. The stock
  // deadzone is 0.18 and stick radius 0.38*width. Full W exceeded 16.7 m/s
  // before the span in the earlier run; no driving laws are toggled here.
  const stick=page.locator('.w-stick');
  await stick.waitFor({state:'visible'});
  const r=await stick.boundingBox();
  assert.ok(r && r.width>40 && r.height>40,'No real touch stick is available');
  const cdp=await context.newCDPSession(page);
  await page.evaluate(()=>{window.__q015.active=true;});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
    id:1,x:r.x+r.width/2,y:r.y+r.height/2-r.width*0.38*(0.18+0.82*throttle)}]});
  try{
    await page.waitForFunction(()=>window.__q015.frames.at(-1)?.drive.z>=660,null,{timeout:145000});
  }finally{
    await page.evaluate(()=>{window.__q015.finished=true;});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  const {frames,stills}=await page.evaluate(()=>window.__q015);
  const bridgeFrames=frames.filter(f=>f.drive.z>=634 && f.drive.z<=646);
  const check=frames.filter(f=>f.drive.z>=620);
  const after=frames.at(-1);
  const relative=f=>[f.camera.camera.x-f.drive.x,f.camera.camera.y,f.camera.camera.z-f.drive.z];
  const diff=(a,b)=>Math.hypot(...a.map((n,k)=>n-b[k]));
  const steps=check.slice(1).map((f,i)=>{
    const p=check[i];
    return {z:f.drive.z,dz:f.drive.z-p.drive.z,speedDrop:Math.max(0,p.drive.speed-f.drive.speed),
      cameraOffset:diff(relative(p),relative(f)),fov:Math.abs(p.camera.fov-f.camera.fov),pitch:Math.abs(f.motion.pitch-p.motion.pitch),
      roll:Math.abs(f.motion.roll-p.motion.roll),heave:Math.abs(f.motion.heave-p.motion.heave),
      aimOffset:diff([p.camera.target.x-p.drive.x,p.camera.target.y,p.camera.target.z-p.drive.z],
        [f.camera.target.x-f.drive.x,f.camera.target.y,f.camera.target.z-f.drive.z])};
  });
  const max=(name,items=steps)=>Math.max(...items.map(s=>s[name]));
  const underLens=frames.filter(f=>f.camera.camera.z>=635 && f.camera.camera.z<=645);
  const wheelChange=Math.abs(check.at(-1).motion.spin-check[0].motion.spin);
  const nearby=steps.filter(s=>s.z>=633&&s.z<=653);
  const cameraStillInfo=[];
  for(const {name,z,frame,png} of stills){
    assert.match(png??'',/^data:image\/png;base64,/u);
    await writeFile(join(out,name+'.png'),Buffer.from(png.split(',')[1],'base64'));
    cameraStillInfo.push({name,z,frame});
  }
  const receipt={fixture:'Actual stock northbound through-lane x10.6 below the authored northern decorative overpass at z640. One stationary approach stage, then ordinary emulated touch HUD joystick held at ~28% forward throughout; no camera change, mock collision, terrain/suspension override or deck driving.',
    browser:browser.version(),graphics:start.profile, daylight:'noon fixture',start,after,nativeFrames:cameraStillInfo,count:frames.length,
    underBodySamples:bridgeFrames.length,underLensSamples:underLens.length,peakSpeed:Math.max(...frames.map(f=>f.drive.speed)),
    cameraMaxUnderDeckY:Math.max(...underLens.map(f=>f.camera.camera.y)),
    heavePeak:Math.max(...bridgeFrames.map(f=>Math.abs(f.motion.heave))),wheelChange,
    largestApproachSteps:Object.fromEntries(['dz','speedDrop','cameraOffset','aimOffset','fov','pitch','roll','heave'].map(k=>[k,max(k)])),
    largestBridgeSteps:Object.fromEntries(['dz','speedDrop','cameraOffset','aimOffset','fov','pitch','roll','heave'].map(k=>[k,max(k,nearby)])),
    errors};
  await writeFile(join(out,'receipt.json'),JSON.stringify(receipt,null,2));
  console.log('Q015 receipt',JSON.stringify({...receipt,nativeFrames:cameraStillInfo.map(f=>[f.name,f.frame.drive.z,f.frame.camera.camera.z])}));
  assert.equal(stills.length,5);
  assert.ok(bridgeFrames.length>=4 && underLens.length>=4,'Insufficient rendered samples through span.');
  assert.ok(after.drive.z>=660 && after.camera.camera.z>645,'Looked back before the chase lens cleared the span.');
  assert.ok(steps.every(s=>s.dz>0 && s.dz<3.1),'Stopped or jumped through the span.');
  assert.ok(frames.every(f=>f.scene===start.scene && f.drive.canDrive && Math.abs(f.drive.x-10.6)<.25
    && Math.abs(f.drive.heading)<.04 && f.profile===start.profile),'Lane, scene, driver or profile drift.');
  assert.ok(frames.every(f=>f.motion.source==='active' && f.condition===start.condition && f.hits===start.hits
    && f.violations===start.violations && f.cash===start.cash && f.drive.speed<16.7),'Collision, violation, vehicle damage or inactive stock rig.');
  assert.ok(frames.every(f=>f.camera.mode==='chase' && !f.camera.inside && !f.camera.info.collision?.collided && !f.camera.info.collision?.fallback),'Clipped or changed stock chase camera.');
  assert.ok(underLens.every(f=>f.camera.camera.y<5.6),'Chase lens intrudes into the authored overhead beams.');
  assert.ok(max('speedDrop',nearby)<.60 && max('cameraOffset',nearby)<.85 && max('aimOffset',nearby)<.85 && max('fov',nearby)<4,
    'Unexpected braking or eye/aim offset pop under the bridge.');
  assert.ok(max('pitch',nearby)<.055 && max('roll',nearby)<.055 && max('heave',nearby)<.075 && wheelChange>1,
    'Unexpected stock body motion discontinuity or wheel motion not exercised.');
  assert.deepEqual(errors,[]);
}finally{
  if(page){
    try{
      const rows=await page.evaluate(()=>window.__q015?.frames??[]);
      await writeFile(join(out,'trace.json'),JSON.stringify(rows));
    }catch(e){console.error('Trace unavailable',e.message);}
  }
  await context?.close();
  await browser.close();
}
