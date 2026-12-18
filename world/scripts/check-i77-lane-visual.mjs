/**
 * Staged visual evidence only. Checks a fixed pose; not normal-control acceptance.
 * Usage: node scripts/check-i77-lane-visual.mjs <base-url> <evidence-folder> <label>
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const [base, destination, label] = process.argv.slice(2);
assert.ok(base && destination && /^(before|after)$/.test(label));
await mkdir(destination, { recursive:true });
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport:{ width:1240, height:960 }, serviceWorkers:'block' });
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.setDefaultTimeout(45000);
  await page.goto(new URL('world.html',base+'/').href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('SC-9 Visual QA');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next(); await page.locator('.w-card-choice').first().click();
  await next(); await next(); await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-family-home',null,{timeout:90000});
  await page.evaluate(() => {
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-corridor');
    s.debugEnterVehicle('driver');
    s.debugSetDay(1);s.debugSetHour(13);
    const initial=s.debugDrive({x:2.6,z:41,heading:0});
    if(!initial) throw new Error('Could not stage the car.');
  });
  await page.waitForFunction(()=>['i77','rock-hill','fort-mill'].every(slug=>window.__TGG_GEO_REPORT__?.some(entry=>entry.slug===slug&&entry.ok)),
    null,{timeout:60000});
  const samples=[];
  for(const [id,pose] of [
    ['sc9-blue-sign',{x:2.6,z:41,heading:0}],
    ['northbound-merge',{x:2.6,z:94,heading:0}],
    ['southbound-exit',{x:21.4,z:162,heading:Math.PI}],
    ['southbound-ramp',{x:13.2,z:92,heading:Math.atan2(-23,-72)}],
  ]){
    const evidence=await page.evaluate(pose=>{
      const s=window.__TGG_WORLD__.session;
      return {pose:s.debugDrive(pose),state:s.debugState,geo:window.__TGG_GEO_REPORT__};
    },pose);
    assert.equal(evidence.pose?.scene,'scene-corridor');
    // SwiftShader can take seconds per frame; wait for actual animation frames.
    await page.evaluate(()=>new Promise(resolve=>{let count=0;const frame=()=>++count>=5?resolve():requestAnimationFrame(frame);requestAnimationFrame(frame);}));
    await page.screenshot({path:path.join(destination,`${label}-${id}.png`),timeout:20000});
    samples.push({id,...evidence});
  }
  await writeFile(path.join(destination,`${label}.json`),JSON.stringify({staged:true,label,pageErrors,samples},null,2)+'\n');
  assert.deepEqual(pageErrors,[]);
}finally{await browser.close();}
