import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
const [url,label,out] = process.argv.slice(2);
assert.equal(new URL(url).hostname,'127.0.0.1');
assert.ok(['before','after'].includes(label));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try {
  const page=await browser.newPage({viewport:{width:520,height:800},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  await page.route('**/*', route=>new URL(route.request().url()).origin===new URL(url).origin ? route.continue() : route.abort());
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(45000);
  const tap=name=>page.getByRole('button',{name}).first().tap();
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await tap(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('2B Desk Visual QA');
  await tap(/^continue$/i);await page.locator('.w-card-choice').first().tap();
  await tap(/^continue$/i);await tap(/^continue$/i);
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).tap();
  await tap(/^continue$/i);await tap(/^start career$/i);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().tap({noWaitAfter:true});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home',null,{timeout:90000});
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-apartments',{spawn:{x:14.8,z:.56,heading:Math.PI}});
    s.debugSetDay(2);s.debugSetHour(14);
  });
  const shots=[['aisle',{x:15.55,y:1.62,z:1.0,tx:14.64,ty:.88,tz:-1.47}],['desk',{x:15.77,y:1.45,z:-.07,tx:14.50,ty:.83,tz:-1.37}]];
  const receipt=[];
  for(const [name,pose] of shots){
    const view=await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),pose);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const frame=await page.screenshot({path:join(out,label+'-'+name+'.png'),timeout:28000});
    assert.ok(frame.length>15000,'matched scene frame must not be blank');
    receipt.push({name,view});
  }
  const state=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  assert.equal(state.scene,'scene-apartments');
  assert.deepEqual(errors,[]);
  await writeFile(join(out,label+'.json'),JSON.stringify({staged:true,device:'hosted Chromium mobile viewport',viewport:page.viewportSize(),receipt},null,2));
} finally { await browser.close(); }
