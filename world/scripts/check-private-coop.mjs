import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const [base, output='private-coop.png']=process.argv.slice(2);
assert.ok(base, 'Provide the game entry URL, e.g. http://127.0.0.1:4299/world.html');
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const opt={viewport:{width:460,height:320}};
const host = await browser.newPage(opt);
const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const touch = await guest.context().newCDPSession(guest);
const errors = [];
for (const page of [host, guest]) page.on('pageerror', error => errors.push(error.message));
const tapOrClick = (page, locator) => page === guest ? locator.tap() : locator.click();
for(const page of [host,guest])page.setDefaultTimeout(80000);
const record=(name,value)=>console.log(name,JSON.stringify(value));
const fail=(name,value)=>{throw Error(name+' '+value);};
async function createLife(page, name) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill(name);
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const start = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  record('life:start', { scene: start.scene, position: start.player, cash: await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash) });
  if (start.scene !== 'scene-family-home') fail('life:start', `expected family home, got ${start.scene}`);
}
try {
  await createLife(host, 'Coop Host');
  await createLife(guest, 'Coop Guest');
  for (const page of [host, guest]) {
    const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
    if (await skip.isVisible()) { await tapOrClick(page, skip); await skip.waitFor({ state: 'hidden' }); }
    await page.waitForFunction(() => /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent ?? ''));
    if (page === guest) await page.locator('.w-touch-btn.interact').tap();
    else await page.keyboard.press('e');
    await page.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
    await tapOrClick(page, page.locator('.w-coop-panel summary'));
  }

  const isolatedSave = page => page.evaluate(() => {
    const { profile, world } = window.__TGG_WORLD__.save;
    return { name: profile.name, cash: profile.cash, moving: world.entry.movingDay.done };
  });
  const before = await Promise.all([host,guest].map(isolatedSave));
  assert.notEqual(before[0].name, before[1].name, 'both clients time-share a room, not a save');
  await host.getByRole('button', { name: 'Create room' }).click();
  await host.waitForFunction(() => document.querySelector('.w-coop-panel input').value.length === 32);
  const code = await host.getByRole('textbox', { name: 'Invite code' }).inputValue();
  const guests = page => page.evaluate(() => window.__TGG_WORLD__.session.debugCoopGuests());
  const waitForRig = page => page.waitForFunction(() => {
    const [other] = window.__TGG_WORLD__.session.debugCoopGuests();
    return other?.identity === 'casual-man-cc0' && other.skinnedMeshes > 0;
  }, null, { timeout: 55000 });
  const join = async () => {
    await guest.getByRole('textbox', { name: 'Invite code' }).fill(code);
    await guest.getByRole('button', { name: 'Join room' }).tap();
    await Promise.all([host,guest].map(waitForRig));
  };
  await join();

  await guest.locator('.w-coop-panel summary').tap();
  const start = (await guests(host))[0].x;
  const stick = await guest.locator('.w-stick').boundingBox();
  assert.ok(stick, 'portrait browser exposes the real touch stick');
  const point = { x: stick.x + stick.width / 2, y: stick.y + stick.height * 0.15, id: 1 };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  try {
    await host.waitForFunction(x => window.__TGG_WORLD__.session.debugCoopGuests()[0]?.x > x + 0.55,
      start, { timeout: 45000 });
  } finally {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const end = (await guests(host))[0].x;
  const hostStart = (await guests(guest))[0].x;
  await host.locator('.w-coop-panel summary').click();
  await host.locator('.w-game canvas').first().focus();
  await host.keyboard.down('w');
  try {
    await guest.waitForFunction(x => window.__TGG_WORLD__.session.debugCoopGuests()[0]?.x > x + 0.45,
      hostStart, { timeout: 45000 });
  } finally { await host.keyboard.up('w'); }
  await host.screenshot({ path: output });
  await guest.screenshot({ path: output.replace(/\.png$/i, '') + '-portrait.png' });

  // Interrupt a single real pulse and verify the existing membership recovers.
  await guest.evaluate(() => {
    window.coopStates = [];
    const el = document.querySelector('.w-coop-panel output');
    new MutationObserver(() => window.coopStates.push(el.textContent)).observe(el, { childList: true, subtree: true });
  });
  const ping = '**/__tgg/coop/pulse';
  await guest.route(ping, route => route.abort('internetdisconnected'), { times: 1 });
  await guest.waitForFunction(() => {
    const statuses = window.coopStates || [];
    const retry = statuses.findIndex(state => /Reconnecting/.test(state));
    return retry >= 0 && statuses.slice(retry + 1).some(state => /In room/.test(state));
  }, null, { timeout: 24000 });
  await waitForRig(guest);

  await guest.locator('.w-coop-panel summary').tap();
  await guest.getByRole('button', { name: 'Leave room' }).tap();
  await host.waitForFunction(() => window.__TGG_WORLD__.session.debugCoopGuests().length === 0);
  await join();
  assert.deepEqual(await Promise.all([host,guest].map(isolatedSave)), before);
  assert.deepEqual(errors, []);
  record('TWO CLIENTS PASS', {
    keyboardHost: true, emulatedTouchGuest: true, approvedRig: 'casual-man-cc0',
    start, end, leaveCleared: true, recovered: true, rejoined: true, savesSeparate: true,
  });
} finally { await browser.close(); }
