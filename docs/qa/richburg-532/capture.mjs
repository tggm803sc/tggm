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
  const page = await browser.newPage({viewport:{width:1200,height:760},serviceWorkers:'block',reducedMotion:'reduce'});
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
  await page.waitForFunction(()=>['i77','rock-hill','fort-mill'].every(slug=>window.__TGG_GEO_REPORT__?.some(entry=>entry.slug===slug&&entry.ok)),null,{timeout:65000});
  const cases=[
    ['01-entry-approach',{x:27.6,z:471,heading:Math.PI},'Southbound through-lane view of the entry at z=454'],
    ['02-entry-close',{x:27.6,z:460,heading:Math.PI},'Close view of the entry seam'],
    ['03-service-after-entry',{x:33.5,z:443,heading:Math.atan2(13.6,-37)},'Service-road stripe beyond the entry'],
    ['04-rejoin-service',{x:36.4,z:248,heading:Math.atan2(-12.6,-38)},'Service-road view toward the return at z=227'],
    ['05-rejoin-through-lane',{x:27.6,z:242,heading:Math.PI},'Through-lane view of the rejoin at z=227'],
    ['06-rejoin-close',{x:27.6,z:234,heading:Math.PI},'Close view of the return seam'],
  ];
  const receipt=[];
  const animationFrames=()=>page.evaluate(()=>new Promise(resolve=>{let i=0;const step=()=>++i>=5?resolve():requestAnimationFrame(step);requestAnimationFrame(step)}));
  for(const [id,pose,description] of cases){
    await page.evaluate(pose=>window.__TGG_WORLD__.session.debugDrive(pose),pose);
    await animationFrames();
    const shot=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session;
      return {state:s.debugPose(),drive:s.debugDriveState(),frame:s.debugVehicleCameraFrame(),weather:s.debugState?.weather};
    });
    assert.equal(shot.state.scene,'scene-corridor');
    assert.equal(shot.frame.mode,'cockpit');
    assert.equal(shot.drive.canDrive,true);
    assert.ok(Math.abs(shot.frame.van.x-pose.x)<0.5 && Math.abs(shot.frame.van.z-pose.z)<0.5,'staged pose stayed in place');
    assert.equal(shot.frame.inside,null,'camera must not be inside a building collider');
    await page.screenshot({path:path.join(dir,id+'.png'),timeout:25000});
    receipt.push({id,description,requested:pose,frame:shot.frame,weather:shot.weather});
    console.log('CAPTURE',id,JSON.stringify(shot.frame));
  }
  await writeFile(path.join(dir,'frames.json'),JSON.stringify({
    source:process.env.SOURCE_SHA,artifact:16677981151,staged:true,camera:'cockpit',
    viewport:page.viewportSize(),errors,blockedOffOrigin:[...blocked],receipt
  },null,2)+'\n');
  await writeFile(path.join(dir,'README.md'),[
    '# Richburg southbound ramp driver-view frames',
    '',
    'Exact tested merge `1448cabb965465f5f1d860c89258fa1c40b6d108`, reusing [Extended Beta #420](https://github.com/tggm803sc/tggm/actions/runs/49117758271) build.',
    'Actual game cockpit, staged disposable positions, hosted Chromium. No public preview or physical-device test. These are visual-review inputs, not a claim of a continuous drive.',
    '',
    ...cases.flatMap(([id,,description])=>['## '+description,'','!['+description+']('+id+'.png)','']),
    '[Camera coordinates and capture conditions](frames.json).',''
  ].join('\n'));
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
