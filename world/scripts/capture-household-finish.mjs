/** Matched staging inside the actual family home. No normal-controls or physical hardware claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, hasTouch: true });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Household QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  await page.waitForFunction(() => {
    const s=window.__TGG_WORLD__.session;
    return s.debugState.sceneId==='scene-family-home' && s.debugNpcs().filter(n=>n.bodyStatus==='authored').length===3;
  });
  // Use the real bedside prompt before staging matched observer cameras.
  await page.getByText(/press E to get out of bed/i).first().waitFor({state:'visible'});
  await page.locator('.w-touch-btn.interact').tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'),null,{timeout:45000});
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.cinematicActive,null,{timeout:45000});
  // Let the accessibility overlay and end-of-cinematic fade clear before matching shots.
  await page.waitForTimeout(1800);
  await page.evaluate(() => window.__TGG_WORLD__.session.debugSetHour(10));
  const rows=await page.evaluate(()=>window.__TGG_WORLD__.session.debugNpcs());
  const IDs=['denise-stackhouse','ray-stackhouse','nia-stackhouse'];
  const frames=[];
  for(const id of IDs){
    const npc=rows.find(n=>n.id===id);
    assert.equal(npc.bodyStatus,'authored');
    // Use authored anchor headings, not the mutable NPC look-at yaw.
    const yaw={'denise-stackhouse':-.4,'ray-stackhouse':1.2,'nia-stackhouse':4.07}[id]-.35;
    const aheadX=Math.sin(yaw),aheadZ=Math.cos(yaw);
    const x=npc.x+aheadX*.90,z=npc.z+aheadZ*.90;
    const pose={x,y:1.11,z,tx:npc.x,ty:.94,tz:npc.z};
    const actual=await page.evaluate(p=>window.__TGG_WORLD__.session.debugObserve(p),pose);
    await page.waitForTimeout(750);
    const stats=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session;
      const f=s.debugFrameStats();
      return {scene:s.debugState.sceneId,frame:s.debugState.perf,deviceP50Ms:f.p50Ms,deviceP95Ms:f.p95Ms};
    });
    assert.equal(stats.scene,'scene-family-home');
    assert.ok(stats.frame.drawCalls>10);
    await page.screenshot({path:join(out,prefix+'-'+id+'.png')});
    frames.push({npc,actual,draws:stats.frame.drawCalls,triangles:stats.frame.triangles,
      rollingSoftwareP50Ms:stats.deviceP50Ms,rollingSoftwareP95Ms:stats.deviceP95Ms});
  }
  assert.deepEqual(errors,[]);
  await writeFile(join(out,prefix+'.json'),JSON.stringify({staged:true,touchViewport:true,wakeViaTouch:true,frames},null,2));
  console.log(JSON.stringify(frames));
} finally {await browser.close();}
