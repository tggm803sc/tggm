import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
// Staged placement and clock isolate a real washer/dryer interaction with normal controls.
const base = process.argv[2] || 'http://127.0.0.1:4195/world.html';
const evidence = process.env.TGG_EVIDENCE_DIR || 'artifacts/apartment-laundry-review';
await mkdir(evidence, {recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const touch = process.env.TGG_LAUNDRY_INPUT !== 'keyboard';
const viewport = touch ? {width:390,height:844} : {width:1280,height:720};
const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch});
try {
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Laundry QA');
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^start career$/i}).first().click();

  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(() => !!window.__TGG_WORLD__, null, { timeout: 90000 });
  const stage = async (x, z) => page.evaluate(([x,z]) => {
    const w = window.__TGG_WORLD__;
    w.session.enterScene('scene-apartments', { spawn: { x, z, heading: 0 } });
    return w.save.profile.cash;
  }, [x,z]);
  const advance = hour => page.evaluate(hour => window.__TGG_WORLD__.session.debugSetHour(hour), hour);
  const interact = async regex => {
    await page.waitForFunction(pattern => new RegExp(pattern, 'i').test(document.querySelector('.w-prompt-label')?.textContent), regex.source, { timeout:45000 });
    if (touch) await page.locator('.w-touch-btn.interact').tap();
    else await page.keyboard.press('KeyE');
  };
  const click = async name => page.getByRole('button', { name }).click();
  const cash = await stage(5.2,-9.9);
  await advance(12);
  await interact(/speak to the leasing office/);
  const sign = page.getByRole('button', { name: /^sign 2b lease/i });
  if (touch) await sign.tap();
  else await sign.click();
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.life?.apartment?.keys === true);
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash);
  await stage(4,10.6);
  await interact(/use the laundry room/);
  await page.getByRole('button', { name: /start washer.*5/i }).waitFor();
  await page.screenshot({ path: join(evidence, touch ? 'washer-touch.png' : 'washer-keyboard.png') });
  await click(/start washer.*5/i);
  await page.waitForFunction(c => window.__TGG_WORLD__.save.profile.cash === c - 5, cash);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^continue(?:\s|$)/i }).first().click();
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.life?.apartment?.laundry?.load?.phase === 'washing', null, { timeout:45000 });
  await advance(13);
  await interact(/use the laundry room/);
  await click(/transfer to dryer/i);
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.life.apartment.laundry.load?.phase === 'drying');
  await advance(14);
  await interact(/use the laundry room/);
  await click(/collect clean laundry/i);
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.life.apartment.laundry.loads === 1);
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash - 5);
  console.log(JSON.stringify({ evidence:'QA placement and advanced sim clock; real office keys, ACT at laundry, HUD selection and normal Continue on reload', input:touch ? 'emulated touch' : 'keyboard', charged:5, loads:1, persisted:true }));
} finally { await browser.close(); }
