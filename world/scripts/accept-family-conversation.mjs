/** Disposable browser QA: stage Jordan after a real wake, then use the real Talk action. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, out] = process.argv.slice(2);
assert(url && out, 'Provide the local built game URL and an evidence directory.');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, hasTouch: true });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Family Conversation QA');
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
  const ids = ['denise-stackhouse', 'ray-stackhouse', 'nia-stackhouse'];
  const snapshot = () => page.evaluate(() => window.__TGG_WORLD__.session.debugNpcs());
  const headingGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const nia = ids[2];
  const restingHeadings = [-0.4, 1.2, 2.6];
  await page.waitForFunction(headings => window.__TGG_WORLD__.session.debugNpcs().every((npc, index) =>
    Math.abs(Math.atan2(Math.sin(npc.heading - headings[index]), Math.cos(npc.heading - headings[index]))) < 0.025
  ), restingHeadings, {timeout: 18000});
  const baseline = await snapshot();
  assert.deepEqual(baseline.map(npc => npc.id), ids);
  await page.evaluate(() => window.__TGG_WORLD__.session.debugTeleport(0.4, 1.6));
  await page.getByText(/press E to talk to Nia/i).first().waitFor({state: 'visible', timeout: 15000});
  const before = await snapshot();
  assert.ok(before.every(npc => !npc.talking));
  const start = Date.now();
  await page.locator('.w-touch-btn.interact').tap();
  console.log('Talk prompt used in the actual game');
  await page.waitForFunction(id => window.__TGG_WORLD__.session.debugNpcs().some(npc => npc.id === id && npc.talking), nia);
  await page.waitForFunction(id => {
    const npc = window.__TGG_WORLD__.session.debugNpcs().find(npc => npc.id === id);
    return npc.talking && Math.abs(npc.heading) < 0.32;
  }, nia, {timeout: 12000});
  const active = await snapshot();
  console.log('Active:', JSON.stringify(active));
  assert.deepEqual(active.filter(npc => npc.talking).map(npc => npc.id), [nia]);
  for (const npc of active.filter(npc => npc.id !== nia)) {
    assert.ok(headingGap(npc.heading, before.find(item => item.id === npc.id).heading) < 0.035);
  }
  const activeScreenshot = join(out, 'family-conversation-active.png');
  await page.screenshot({path: activeScreenshot});
  await page.waitForFunction(({id, resting}) => {
    const npc = window.__TGG_WORLD__.session.debugNpcs().find(npc => npc.id === id);
    return !npc.talking && Math.abs(Math.atan2(Math.sin(npc.heading - resting), Math.cos(npc.heading - resting))) < 0.06;
  }, {id: nia, resting: before.find(npc => npc.id === nia).heading}, {timeout: 18000});
  const after = await snapshot();
  assert.ok(after.every(npc => !npc.talking));
  assert.equal(after.find(npc => npc.id === nia).bodyStatus, 'authored');
  assert.deepEqual(errors, []);
  await page.screenshot({path:join(out, 'family-conversation-rest.png')});
  const receipt = {scene:'scene-family-home', actor:nia, setup:'staged Jordan near Nia after real wake', input:'real game Talk action with emulated touch', before, active, after, ms:Date.now() - start};
  await writeFile(join(out, 'family-conversation.json'), JSON.stringify(receipt,null,2));
  console.log(JSON.stringify(receipt));
} finally {await browser.close();}
