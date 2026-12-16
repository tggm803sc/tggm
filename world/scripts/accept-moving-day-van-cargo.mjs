import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
// Staged placement and clock isolate the existing neighbor dialogue and city schedule.
const base = process.argv[2];
assert(base, 'Provide the local complete game preview URL.');
const evidence = process.env.TGG_EVIDENCE_DIR || 'artifacts/moving-day-van-cargo';
await mkdir(evidence, {recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const touch = process.env.TGG_VAN_CARGO_INPUT === 'touch';
const viewport = touch ? {width:390,height:844} : {width:1280,height:720};
const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch});
page.setDefaultTimeout(90000);
try {
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Cargo Van QA');
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^start career$/i}).first().click();

  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Cargo Van'}).first().click({noWaitAfter:true});
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session, null, { timeout: 90000 });


  const stage = ([x, z]) => page.evaluate(([x,z]) => window.__TGG_WORLD__.session.debugTeleport(x,z), [x,z]);
  const snapshot = () => page.evaluate(() => {
    const w = window.__TGG_WORLD__;
    return { rig: w.session.debugMovingDayVanCargo(), save: w.save.world.entry?.movingDay?.done || [],
      vehicle: w.save.world.garage?.activeVehicleId };
  });
  const interact = async regex => {
    await page.getByText(regex).first().waitFor({state:'visible',timeout:45000});
    if (touch) await page.locator('.w-touch-btn.interact').tap();
    else await page.keyboard.press('KeyE');
  };
  const waitDone = step => page.waitForFunction(step => window.__TGG_WORLD__.save.world.entry?.movingDay?.done?.includes(step), step);
  const waitOpen = open => page.waitForFunction(open => window.__TGG_WORLD__.session.debugMovingDayVanCargo()?.open === open, open);
  await interact(/press E to get out of bed/i);
  await waitDone('wake');
  await page.waitForFunction(() => !window.__TGG_WORLD__.session.cinematicActive);
  await stage([-6.0, -0.9]);
  await interact(/press E to pack the boxes/i);
  await waitDone('pack');
  await stage([-3.9, -4.6]);
  await interact(/press E to unplug and pack/i);
  await waitDone('gear');
  await stage([10.15, 2.3]);
  await waitOpen(false);
  const beforeLoad = await snapshot();
  assert.equal(beforeLoad.vehicle, 'cargo-van');
  assert.equal(beforeLoad.save.includes('load'), false);
  await interact(/press E to load the boxes and music gear/i);
  await waitDone('load');
  await waitOpen(true);
  const loaded = await snapshot();
  const view = { x:11.5, y:1.52, z:-2.16, tx:11.9, ty:1.47, tz:0.15 };
  await page.evaluate(pose => window.__TGG_WORLD__.session.debugObserve(pose), view);
  await page.screenshot({path:join(evidence,'parked-van-cargo.png')});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click({noWaitAfter:true});
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugMovingDayVanCargo());
  await stage([10.15, 2.3]);
  await waitOpen(true);
  const continued = await snapshot();
  assert.deepEqual(continued, loaded);
  await interact(/press E to get in your car.*pull out onto Main Street/i);
  await waitOpen(false);
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const seated = await snapshot();
  assert.deepEqual(seated.save, loaded.save);
  assert.equal(seated.vehicle, loaded.vehicle);
  console.log(JSON.stringify({evidence:'Disposable staged positions, real wake/pack/gear/load/Continue/enter actions',input:touch?'emulated touch':'keyboard',beforeLoad,loaded,continued,seated}));
} finally {await browser.close();}
