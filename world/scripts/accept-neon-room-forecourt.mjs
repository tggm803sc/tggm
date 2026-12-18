/** Matched desktop Chromium camera on the exact same Meridian frontage and save. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, out] = process.argv.slice(2);
assert(url && out, 'Pass the local built World URL and evidence directory.');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, hasTouch: true });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Meridian Forecourt QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click({ noWaitAfter: true, force: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  console.log('Disposable World session loaded');
  const pose = { x: 46.6, y: 4.1, z: -24, tx: 45.7, ty: 1.6, tz: -33.8 };
  const camera = await page.evaluate(pose => {
    const s = window.__TGG_WORLD__.session;
    s.enterScene('scene-district',{spawn:{x:49,z:-31,heading:0}});
    s.debugSetHour(12);
    return s.debugObserve(pose);
  }, pose);
  const wait = (mode, loaded = null) => page.waitForFunction(({mode, loaded}) => {
    const session = window.__TGG_WORLD__.session;
    const f = session.debugNeonForecourt();
    return f?.mode === mode && (loaded == null || f.delivery?.loaded === loaded);
  }, { mode, loaded }, { timeout: 150000 });
  const read = () => page.evaluate(() => {
    const w = window.__TGG_WORLD__;
    const s = w.session;
    return { scene: s.sceneName, hour: s.clock().hour, ...s.debugNeonForecourt(),
      cash: w.save.profile.cash, knownNeighbors: w.save.world?.life?.apartment?.met?.length || 0,
      draws: s.debugState.perf?.drawCalls };
  });
  await wait('delivery', true);
  console.log('Noon loaded trolley rendered');
  const day = await read();
  assert.equal(day.scene, 'district');
  assert.equal(day.queueCount, 0);
  assert.equal(day.delivery.loaded, true);

  const dayImage = await page.screenshot({path:join(out,'neon-day-delivery.png')});
  assert.ok(dayImage.byteLength > 75000, 'day capture must contain more than a blank frame');
  await wait('delivery', false);
  const unload = await read();
  assert.equal(unload.delivery.unloaded, true);
  await page.screenshot({path:join(out,'neon-day-delivered.png')});
  const cameraNight = await page.evaluate(pose => {
    const s = window.__TGG_WORLD__.session;
    s.debugSetHour(22);
    return s.debugObserve(pose);
  }, pose);
  assert.deepEqual(cameraNight, camera);
  await wait('queue');
  const night = await read();
  assert.equal(night.scene, day.scene);
  assert.equal(night.cash, day.cash);
  assert.equal(night.knownNeighbors, day.knownNeighbors);
  assert.ok(night.queueCount >= 3 && night.queueCount <= 4);
  assert.equal(night.delivery, null);

  const nightImage = await page.screenshot({path:join(out,'neon-night-queue.png')});
  assert.ok(nightImage.byteLength > 75000 && !dayImage.equals(nightImage), 'night capture must be nonblank and distinct');
  assert.deepEqual(errors,[]);
  const receipt = { camera, day, unload, night, setup:'disposable scene placement and clock staging; real running browser mesh snapshots'};
  await writeFile(join(out,'neon-forecourt.json'), JSON.stringify(receipt,null,2));
  console.log(JSON.stringify(receipt));
} finally {await browser.close();}
