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

  const approaches = [['entry', 465], ['rejoin', 242]];
  const receipts = [];
  const readPose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
  for (const [name, z] of approaches) {
    await page.evaluate(z=>{
      const s=window.__TGG_WORLD__.session;
      s.debugDrive({x:27.6,z,heading:Math.PI});
      if(!s.debugSetVehicleCamera('hood')) throw Error('No hood camera');
      s.debugCamera({yaw:-0.25,pitch:0.02});
    },z);
    const before=await readPose();
    assert.ok(Math.abs(before.z-z)<0.5 && before.canDrive);
    let previous=before.z;
    const snapshots=[];
    // Stage only once per mouth; the car and camera then move under normal input.
    await page.keyboard.down('w');
    try {
      for (let i=0;i<4;i++) {
        await page.waitForFunction(last => {
          const state=window.__TGG_WORLD__.session.debugDriveState();
          return state.canDrive && state.speed>0.15 && state.z<last-1.6;
        },previous,{timeout:16000});
        const at=await readPose();
        previous=at.z;
        assert.ok(at.x>24 && at.x<31.6,'car must stay in the southbound carriageway');
        const file=name+'-'+String(i+1)+'.png';
        await page.screenshot({path:path.join(dir,file),timeout:16000});
        snapshots.push({file,x:at.x,z:at.z,speed:at.speed});
      }
    } finally { await page.keyboard.up('w'); }
    assert.ok(before.z-previous>6.4,'driver camera must cover the mouth under motion');
    console.log('RICHBURG MOTION',name,JSON.stringify(snapshots));
    receipts.push({name,start:{x:before.x,z:before.z},snapshots});
  }
  assert.deepEqual(errors,[]);
  await writeFile(path.join(dir,'motion.json'),JSON.stringify({
    source:process.env.GITHUB_SHA ?? null, stagedStarts:true, normalKeyboardAfterStaging:true,
    camera:'hood', browser:'hosted Chromium', receipts
  },null,2)+'\n');
}finally{await browser.close();}
