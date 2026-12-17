import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
// Staged placement and clock isolate a real washer/dryer interaction with normal controls.
const base = new URL(process.argv[2] || 'http://127.0.0.1:4195/world.html');
if (!base.pathname.endsWith('/world.html')) {
  base.pathname = base.pathname.replace(/\/?$/, '/world.html');
}
const evidence = process.env.TGG_EVIDENCE_DIR || 'artifacts/apartment-laundry-review';
await mkdir(evidence, {recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const touch = process.env.TGG_LAUNDRY_INPUT !== 'keyboard';
const viewport = touch ? {width:390,height:844} : {width:1280,height:720};
const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch});
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
const press = (locator, options) => touch ? locator.tap(options) : locator.click(options);
try {
  const response = await page.goto(base.href,{waitUntil:'domcontentloaded'});
  assert.ok(response?.ok(), `Game entry ${base.pathname} returned ${response?.status() ?? 'no response'}`);
  assert.ok(new URL(page.url()).pathname.endsWith('/world.html'), 'Expected the playable World document');
  await press(page.getByRole('button',{name:/^start a new life/i}).first());
  await page.getByLabel('Character name').first().fill('Laundry QA');
  await press(page.getByRole('button',{name:/^continue$/i}).first());
  await press(page.locator('.w-card-choice').first());
  await press(page.getByRole('button',{name:/^continue$/i}).first());
  await press(page.getByRole('button',{name:/^continue$/i}).first());
  await press(page.locator('.w-card-choice').filter({hasText:'Music Producer'}));
  await press(page.getByRole('button',{name:/^continue$/i}).first());
  await press(page.getByRole('button',{name:/^start career$/i}).first());

  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await press(page.locator('.w-menu-entry:not(.is-disabled)').first(), {noWaitAfter:true});
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugPose().scene === 'scene-family-home', null, { timeout:90000 });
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
  const click = name => press(page.getByRole('button', { name }));
  const showPlan = async () => {
    await stage(5.2, -9.9);
    await interact(/speak to the leasing office/);
    const hub = page.getByRole('dialog',{name:'Life and World'});
    const plan = hub.getByRole('region',{name:'Daily Life Scheduler'});
    await plan.waitFor();
    return {hub,plan};
  };
  const planPhase = async plan => await plan.locator('[data-routine="laundry"]').getAttribute('data-phase');
  const cash = await stage(5.2,-9.9);
  await advance(12);
  await interact(/speak to the leasing office/);
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.life?.apartment?.keys === true);
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash);
  await stage(4,10.6);
  await interact(/use the laundry room/);
  await page.getByRole('button', { name: /start washer.*5/i }).waitFor();
  await page.screenshot({ path: join(evidence, touch ? 'washer-touch.png' : 'washer-keyboard.png') });
  await click(/start washer.*5/i);
  await page.waitForFunction(c => window.__TGG_WORLD__.save.profile.cash === c - 5, cash);
  const first = await showPlan();
  const washerPhase = await planPhase(first.plan);
  assert.ok(['washing','washed'].includes(washerPhase),'scheduler must show the actual washer');
  const recording = first.plan.locator('[data-routine="2b-recording"]');
  assert.equal(await recording.getAttribute('data-phase'),'setup');
  assert.match(await recording.textContent(),/Bring the boxes/);
  await press(first.plan.getByRole('button',{name:'Refresh plan',exact:true}));
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash - 5);
  assert.equal(await first.plan.locator('[data-routine="laundry"]').count(),1);
  await page.screenshot({path:join(evidence,'daily-plan-active.png')});
  await press(first.hub.getByRole('button',{name:'Close',exact:true}));
  await stage(4,10.6);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await press(page.getByRole('button', { name: /^continue(?:\s|$)/i }).first());
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.life?.apartment?.laundry?.load?.phase === 'washing', null, { timeout:45000 });
  const resumed = await showPlan();
  assert.ok(['washing','washed'].includes(await planPhase(resumed.plan)));
  assert.equal(await resumed.plan.locator('[data-routine="laundry"]').count(),1);
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash - 5);
  await press(resumed.hub.getByRole('button',{name:'Close',exact:true}));
  await stage(4,10.6);
  await advance(13);
  await interact(/use the laundry room/);
  await click(/transfer to dryer/i);
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.life.apartment.laundry.load?.phase === 'drying');
  await advance(14);
  await interact(/use the laundry room/);
  await click(/collect clean laundry/i);
  await page.waitForFunction(() => window.__TGG_WORLD__.save.world.life.apartment.laundry.loads === 1);
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash - 5);
  const collected = await showPlan();
  assert.equal(await planPhase(collected.plan),'idle');
  assert.match(await collected.plan.locator('[data-routine="laundry"]').textContent(), /1 load collected so far/);
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash), cash - 5);
  console.log(JSON.stringify({ scheduler: { openedInRealApartmentHub:true, oneActiveRow:true, continued:true, collected:true, chargedOnce:5 }, evidence:'QA placement and advanced sim clock; real office keys, ACT at laundry, HUD selection and normal Continue on reload', input:touch ? 'emulated touch' : 'keyboard', charged:5, loads:1, persisted:true }));
} catch (error) {
  await page.screenshot({path:join(evidence,'daily-plan-failure.png'),timeout:5000}).catch(() => {});
  console.error('Daily Life Scheduler browser failure', JSON.stringify({ url: page.url(), pageErrors: pageErrors.slice(0,5) }));
  throw error;
} finally { await browser.close(); }
