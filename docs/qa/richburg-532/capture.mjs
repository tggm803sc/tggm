// Exact-build visual QA; stages disposable cockpit positions, never live saves.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
const [entry,dir] = process.argv.slice(2);
assert.ok(dir && new URL(entry).hostname === '127.0.0.1','loopback only');
await mkdir(dir,{recursive:true});
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage({viewport:{width:1060,height:680},serviceWorkers:'block',reducedMotion:'reduce'});
  const blocked = new Set(), errors = [];
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.origin === new URL(entry).origin) return route.continue();
    blocked.add(url.origin);
    return route.abort();
  });
  page.on('pageerror',error => errors.push(error.message));
  page.setDefaultTimeout(50000);
  await page.goto(entry,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Richburg Visual QA');
  const next = () => page.getByRole('button',{name:/^continue$/i}).first().click();
  await next(); await page.locator('.w-card-choice').first().click();
  await next(); await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home',null,{timeout:90000});
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-corridor');
    s.debugEnterVehicle('driver');
    for(let day=1;day<=31;day++){
      s.debugSetDay(day); s.debugSetHour(13);
      if((s.debugState?.weather?.rain??0)<0.1)break;
    }
    s.debugDrive({x:27.5,z:472,heading:Math.PI});
    const camera=s.debugSetVehicleCamera('cockpit');
    if(!camera)throw new Error('Could not select the cockpit.');
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive,null,{timeout:60000});
  // These service ramps are authored in the corridor scene. Distant streamed
  // districts are not needed to judge the paint on either ramp.
  await page.waitForFunction(()=>{
    const s=window.__TGG_WORLD__?.session;
    const scene=s?.debugScene();
    return scene?.sceneId==='scene-corridor' && scene.meshes>100;
  },null,{timeout:35000});
  const cases=[
    ['01-entry-cockpit-glance',{x:27.6,z:462,heading:Math.PI},'Cockpit glance at the entry seam','cockpit',-0.78,0.04],
    ['02-entry-hood-boundary',{x:27.6,z:463,heading:Math.PI},'Unobstructed hood view of the entry and through lane','hood',-0.25,0.02],
    ['03-entry-service-continuity',{x:34.9,z:439,heading:Math.atan2(13.6,-37)},'Hood view along service paint after entry','hood',0,0.02],
    ['04-return-service-continuity',{x:41,z:262,heading:Math.atan2(-12.6,-38)},'Hood view along service paint to the return seam','hood',0,0.02],
    ['05-return-hood-boundary',{x:27.6,z:235,heading:Math.PI},'Unobstructed hood view of the rejoin and through lane','hood',-0.27,0.02],
    ['06-return-cockpit-glance',{x:27.6,z:236,heading:Math.PI},'Cockpit glance at the rejoin seam','cockpit',-0.85,0.04],
  ];
  const receipt=[];
  const animationFrames=()=>page.evaluate(()=>new Promise(resolve=>{let i=0;const step=()=>++i>=5?resolve():requestAnimationFrame(step);requestAnimationFrame(step)}));
  for(const [id,pose,description,mode,yaw,pitch] of cases){
    await page.evaluate(({pose,mode,yaw,pitch})=>{
      const s=window.__TGG_WORLD__.session;
      s.debugDrive(pose);
      s.debugSetVehicleCamera(mode);
      s.debugCamera({yaw,pitch});
    },{pose,mode,yaw,pitch});
    await animationFrames();
    const shot=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session;
      return {state:s.debugPose(),drive:s.debugDriveState(),frame:s.debugVehicleCameraFrame(),weather:s.debugState?.weather};
    });
    assert.equal(shot.state.scene,'scene-corridor');
    assert.equal(shot.frame.mode,mode);
    assert.equal(shot.drive.canDrive,true);
    assert.ok(Math.abs(shot.frame.van.x-pose.x)<0.5 && Math.abs(shot.frame.van.z-pose.z)<0.5,'staged pose stayed in place');
    assert.equal(shot.frame.inside,null,'camera must not be inside a building collider');
    await page.screenshot({path:path.join(dir,id+'.png'),timeout:25000});
    receipt.push({id,description,requested:pose,frame:shot.frame,weather:shot.weather});
    console.log('CAPTURE',id,JSON.stringify(shot.frame));
  }
  await writeFile(path.join(dir,'frames.json'),JSON.stringify({
    source:process.env.SOURCE_SHA,artifact:16677981151,staged:true,camera:'cockpit-glance and hood',
    viewport:page.viewportSize(),errors,blockedOffOrigin:[...blocked],receipt
  },null,2)+'\n');
  await writeFile(path.join(dir,'README.md'),[
    '# Richburg southbound ramp detail views',
    '',
    'Exact tested merge `1448cabb965465f5f1d860c89258fa1c40b6d108`, reusing [Extended Beta #420](https://github.com/tggm803sc/tggm/actions/runs/49117758271) build.',
    'Actual game cockpit glance and unobstructed hood views, staged disposable positions, hosted Chromium. No public preview or physical-device test. These are visual-review inputs, not a claim of a continuous drive.',
    '',
    ...cases.flatMap(([id,,description])=>['## '+description,'','!['+description+']('+id+'.png)','']),
    '[Camera coordinates and capture conditions](frames.json).',''
  ].join('\n'));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
