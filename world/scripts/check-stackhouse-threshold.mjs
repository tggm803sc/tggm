import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Front Walk QA');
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
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugState.sceneId === 'scene-family-home');
  if (await page.evaluate(() => Boolean(window.__TGG_WORLD__.session.debugBody()?.openingBed))) {
    await page.locator('.w-touch-btn.interact').tap();
    await page.waitForFunction(() => !window.__TGG_WORLD__.session.debugBody()?.openingBed);
  }
  const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
  // Isolated fixture start; every plotted point after this is actual held touch.
  await page.evaluate(() => window.__TGG_WORLD__.session.debugTeleport(0, 5.8, 0));
  const cdp = await page.context().newCDPSession(page);
  const rect = await page.locator('.w-stick').boundingBox();
  assert.ok(rect);
  const samples = [];
  await page.evaluate(() => {
    window.thresholdSamples = [];
    const sample = (t) => {
      if (!window.thresholdSamples) return;
      window.thresholdSamples.push({t, ...window.__TGG_WORLD__.session.debugPose()});
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  async function walk(sign, target) {
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{
      id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2+sign*rect.width*0.28,
    }]});
    try { await page.waitForFunction(({sign,target}) => {
      const p = window.__TGG_WORLD__.session.debugPose().player;
      return sign < 0 ? p.z >= target : p.z <= target;
    }, {sign,target}, {timeout:75000}); }
    finally { await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]}); }
    samples.push(await pose());
  }
  await walk(-1, 8.3);
  assert.equal(samples[0].scene, 'scene-family-home', 'porch must be the same scene as the living room');
  await page.screenshot({path:join(out,prefix+'-porch.png'),scale:'css'});
  await walk(-1, 11.25);
  assert.equal(samples[1].scene,'scene-neighborhood');
  await walk(1, 8.3);
  assert.equal(samples[2].scene,'scene-family-home');
  await walk(1, 6.3);
  assert.equal(samples[3].scene,'scene-family-home');
  const trace = await page.evaluate(() => {
    const samples = window.thresholdSamples;
    window.thresholdSamples = null;
    return samples;
  });
  const handoffs = [];
  let maxStep = 0;
  let maxGapMs = 0;
  for (let i = 1; i < trace.length; i++) {
    const a=trace[i-1], b=trace[i];
    const move=Math.hypot(b.player.x-a.player.x,b.player.z-a.player.z);
    maxStep=Math.max(maxStep,move);
    maxGapMs=Math.max(maxGapMs,b.t-a.t);
    assert.ok(move < 0.48, 'player teleport: '+JSON.stringify({a,b,move}));
    if (a.scene !== b.scene) {
      const camera=Math.hypot(b.camera.x-a.camera.x,b.camera.y-a.camera.y,b.camera.z-a.camera.z);
      assert.ok(camera < 1.25, 'camera snap at region seam: '+JSON.stringify({a,b,camera}));
      assert.ok(Math.abs(b.player.yaw-a.player.yaw) < 0.04);
      assert.ok(b.player.speed > 0, 'held touch stopped at region seam');
      handoffs.push({from:a.scene,to:b.scene,z:b.player.z,move,camera,gapMs:b.t-a.t});
    }
  }
  assert.equal(handoffs.length,2);
  assert.ok(handoffs.every(({z})=>Math.abs(z-10.85)<0.3));
  assert.deepEqual(errors,[]);
  await writeFile(join(out,prefix+'.json'),JSON.stringify({input:'emulated Android-size Chromium touch',stagedOnce:true,samples,handoffs,maxStep,maxGapMs,trace},null,2));
  console.log(JSON.stringify({handoffs,maxStep,maxGapMs}));
} finally { await browser.close(); }
