import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const [base, output='private-coop.png']=process.argv.slice(2);
assert.ok(base, 'Provide the game entry URL, e.g. http://127.0.0.1:4299/world.html');
const browser=await chromium.launch({executablePath: process.env.TGG_CHROMIUM || undefined, args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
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
  await page.bringToFront();
  const choose = locator => tapOrClick(page, locator);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  record('setup:title', page === guest ? 'portrait touch' : 'desktop keyboard');
  await choose(page.getByRole('button', { name: /^start a new life/i }).first());
  await page.getByLabel('Character name').first().fill(name);
  await choose(page.getByRole('button', { name: /^continue$/i }).first());
  await choose(page.locator('.w-card-choice').first());
  await choose(page.getByRole('button', { name: /^continue$/i }).first());
  await choose(page.getByRole('button', { name: /^continue$/i }).first());
  await choose(page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }));
  await choose(page.getByRole('button', { name: /^continue$/i }).first());
  await choose(page.getByRole('button', { name: /^start career$/i }).first());
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  record('setup:career-created', page === guest ? 'portrait touch' : 'desktop keyboard');
  await choose(page.locator('.w-menu-entry:not(.is-disabled)').first());
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const start = await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  record('life:start', { scene: start.scene, position: start.player, cash: await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash) });
  if (start.scene !== 'scene-family-home') fail('life:start', `expected family home, got ${start.scene}`);
}
try {
  await createLife(guest, 'Coop Guest');
  // A software-rendered idle district can starve a second Chromium page during
  // UI startup. Pause the already-created browser tab before any room exists;
  // thaw it before waking either avatar so all room probes use normal clients.
  await touch.send('Page.setWebLifecycleState', { state: 'frozen' });
  try { await createLife(host, 'Coop Host'); }
  finally { await touch.send('Page.setWebLifecycleState', { state: 'active' }); }
  for (const page of [host, guest]) {
    await page.bringToFront();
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
  await host.getByRole('textbox', { name: 'Room nickname (optional)' }).fill('Night Shift');
  await host.getByLabel('Room outfit').selectOption('studio');
  await host.getByRole('button', { name: 'Create room' }).click();
  await host.waitForFunction(() => document.querySelector('[data-room-code]').value.length === 32);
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
  const checkProfile = async (page, alias, outfit, label) => {
    await page.waitForFunction(({alias, outfit}) => {
      const [other] = window.__TGG_WORLD__.session.debugCoopGuests();
      return other?.alias === alias && other.outfit === outfit && other.identity === 'casual-man-cc0';
    }, {alias,outfit}, {timeout:55000});
    await page.getByRole('list', {name:'Players here'}).getByText(alias+' · '+label, {exact:true}).waitFor();
  };
  await join();
  record('room:joined','both approved rigs visible');
  await Promise.all([
    checkProfile(host,'Guest','street','Street Layer'),
    checkProfile(guest,'Night Shift','studio','Studio Fit'),
  ]);
  assert.equal(await guest.getByRole('textbox',{name:'Room nickname (optional)'}).isDisabled(),true);

  await guest.bringToFront();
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
  record('room:portrait-motion','other client observed normal touch movement');
  const hostStart = (await guests(guest))[0].x;
  await host.bringToFront();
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
  record('room:reconnect','existing membership recovered');

  await guest.locator('.w-coop-panel summary').tap();
  await guest.getByRole('button', { name: 'Leave room' }).tap();
  await host.waitForFunction(() => window.__TGG_WORLD__.session.debugCoopGuests().length === 0);
  await guest.getByRole('textbox',{name:'Room nickname (optional)'}).fill('Road Crew');
  await guest.getByLabel('Room outfit').selectOption('workwear');
  await join();
  await host.locator('.w-coop-panel summary').click();
  await Promise.all([
    checkProfile(host,'Road Crew','workwear','Workwear'),
    checkProfile(guest,'Night Shift','studio','Studio Fit'),
  ]);
  await guest.screenshot({ path: output.replace(/\.png$/i, '') + '-room-profile.png', mask:[guest.locator('[data-room-code]')] });
  assert.ok(!(await host.getByRole('list', {name:'Players here'}).innerText()).includes(before[1].name));
  assert.ok(!(await guest.getByRole('list', {name:'Players here'}).innerText()).includes(before[0].name));
  assert.deepEqual(await Promise.all([host,guest].map(isolatedSave)), before);
  if (process.env.TGG_VERIFY_SLICE5 === '1') {
    // Reuse these real careers to exercise the second room kind, without
    // replaying the intro or sacrificing the keyboard/touch proof above.
    const reveal = async page => {
      const details = page.locator('.w-coop-panel');
      if (!(await details.evaluate(el => el.open))) await tapOrClick(page, details.locator('summary'));
    };
    for (const page of [guest, host]) {
      await reveal(page);
      await tapOrClick(page, page.getByRole('button', {name:'Leave room'}));
    }
    await host.getByLabel('Room type').selectOption('jam');
    await host.getByLabel('Room seats').selectOption('2');
    await host.getByRole('button', {name:'Create room'}).click();
    await host.waitForFunction(() => document.querySelector('[data-room-code]').value.length === 32 &&
      /In room/.test(document.querySelector('.w-coop-panel output').textContent));
    await guest.getByRole('textbox', {name:'Invite code'}).fill(
      await host.getByRole('textbox', {name:'Invite code'}).inputValue());
    await guest.getByRole('button', {name:'Join room'}).tap();
    await host.getByRole('button', {name:'Start show round'}).waitFor();
    await guest.getByRole('button', {name:'Ready', exact:true}).waitFor();
    await host.getByRole('button', {name:'Count-in', exact:true}).click();
    await guest.getByText('Night Shift: Count-in', {exact:true}).waitFor();
    await guest.getByRole('button', {name:'Mute Night Shift'}).tap();
    await guest.getByRole('button', {name:'Unmute Night Shift'}).waitFor();
    await guest.getByRole('button', {name:'Block Night Shift'}).tap();
    await guest.getByRole('button', {name:'Unblock Night Shift'}).waitFor();
    await guest.waitForFunction(() => window.__TGG_WORLD__.session.debugCoopGuests().length === 0);
    assert.deepEqual(await Promise.all([host,guest].map(isolatedSave)), before);
    record('SLICE 5 STUDIO JAM PASS', {stage:'2 seats', cue:true, mute:true, block:true, savesSeparate:true});
  }
  assert.deepEqual(errors, []);
  record('TWO CLIENTS PASS', {
    keyboardHost: true, emulatedTouchGuest: true, approvedRig: 'casual-man-cc0',
    start, end, leaveCleared: true, recovered: true, rejoined: true, savesSeparate: true, anonymousDefault: true, optInAlias: true, approvedWardrobePresets: true,
  });
} finally { await browser.close(); }
