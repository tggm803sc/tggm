import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
// Staged placement and clock isolate the existing neighbor dialogue and city schedule.
const base = process.argv[2];
assert(base, 'Provide the local complete game preview URL.');
const evidence = process.env.TGG_EVIDENCE_DIR || 'artifacts/apartment-neighbor-review';
await mkdir(evidence, {recursive:true});
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const touch = process.env.TGG_NEIGHBOR_INPUT === 'touch';
const viewport = touch ? {width:390,height:844} : {width:1280,height:720};
const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch});
page.setDefaultTimeout(90000);
try {
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Neighbor QA');
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await page.getByRole('button',{name:/^continue$/i}).first().click();
  await page.getByRole('button',{name:/^start career$/i}).first().click();

  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session, null, { timeout: 90000 });

  const actorId = 'tasha-monroe';
  const query = () => page.evaluate(id => {
    const w = window.__TGG_WORLD__;
    const cast = w.session.debugNpcs();
    return { scene: w.session.sceneName, hour: w.session.clock().hour,
      tasha: cast.find(npc => npc.id === id), castIds: cast.map(npc => npc.id),
      met: w.save.world.life?.apartment?.met || [], cash: w.save.profile.cash };
  }, actorId);
  const scene = (name, x, z, hour = null) => page.evaluate(({name,x,z,hour}) => {
    const session = window.__TGG_WORLD__.session;
    if (hour != null) session.debugSetHour(hour);
    session.enterScene(name, { spawn: { x,z,heading:0 } });
  }, {name,x,z,hour});
  const talk = async () => {
    await page.getByText(/press E to talk to Tasha Monroe/i).first().waitFor({state:'visible',timeout:45000});
    if (touch) await page.locator('.w-touch-btn.interact').tap();
    else await page.keyboard.press('KeyE');
  };
  await scene('scene-apartments', -11.4, 6.45, 12);
  const day = await query();
  assert.equal(day.tasha.z, 6.4);
  assert.equal(day.tasha.name, 'Tasha Monroe');
  assert.equal(day.castIds.filter(id => id === actorId).length, 1);
  await talk();
  await page.waitForFunction(id => window.__TGG_WORLD__.save.world.life?.apartment?.met?.includes(id), actorId);
  const greeted = await query();
  assert.deepEqual(greeted.met, [actorId]);
  assert.equal(greeted.cash, day.cash);
  await scene('scene-neighborhood', 0, 0);
  const away = await query();
  assert.equal(away.scene, 'neighborhood');
  assert.ok(!away.tasha);
  await scene('scene-apartments', -11.4, 6.45);
  const samePhase = await query();
  assert.deepEqual([samePhase.tasha.id, samePhase.tasha.x, samePhase.tasha.z], [day.tasha.id, day.tasha.x, day.tasha.z]);
  assert.deepEqual(samePhase.met, greeted.met);
  await scene('scene-neighborhood', 0, 0);
  await scene('scene-apartments', -11.4, 9.3, 19);
  const evening = await query();
  assert.equal(evening.tasha.z, 9.35);
  assert.equal(evening.castIds.filter(id => id === actorId).length, 1);
  assert.equal(evening.tasha.name, day.tasha.name);
  assert.deepEqual(evening.castIds, day.castIds);
  await talk();
  await page.waitForFunction(() => document.querySelector('.w-sub-line')?.textContent ===
    'The courtyard at night is the best room in this building.');
  const repeated = await query();
  assert.deepEqual(repeated.met, [actorId]);
  assert.equal(repeated.cash, day.cash);
  await page.screenshot({path:join(evidence,'tasha-courtyard-return.png')});
  console.log(JSON.stringify({device:'Chromium with '+(touch?'emulated touch':'keyboard'), stage:'QA scene spawns and city clock; real in-game Talk interaction',day,greeted,away,samePhase,evening,repeated}));
} finally {await browser.close();}
