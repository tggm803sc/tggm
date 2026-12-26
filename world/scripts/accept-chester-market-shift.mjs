/** Disposable browser acceptance for Chester Market's existing ledger-based City shift. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = new URL(process.argv[2] || 'http://127.0.0.1:41933/world.html');
if (!['http:', 'https:'].includes(base.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
  throw new Error('Run against a World build served on loopback.');
}
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  ...(process.env.TGG_SHOW === '1' ? { headless: false } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 820, height: 560 }, serviceWorkers: 'block' });
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
page.setDefaultTimeout(45000);
const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
const continueButton = () => button(/^Continue(?:\s|$)/i).first();
const hub = page.getByRole('dialog', { name: 'Life and World' });
const card = heading => hub.locator('.w-life-card').filter({ has: page.getByRole('heading', { name: heading, exact: true }) });
const stock = () => card('Stock the shelves').getByRole('button', { name: 'Work shift', exact: true });
const desk = () => card('Pick up a shift').getByRole('button', { name: 'Work shift', exact: true });
const wallet = () => page.evaluate(() => window.__TGG_WORLD__?.save.profile.cash);
const snapshot = () => page.evaluate(() => {
  const save = window.__TGG_WORLD__.save;
  const a = save.world.life?.activities ?? {};
  return { cash: save.profile.cash, lastWorkDay: a.lastWorkDay ?? null, receipts: (a.history ?? []).filter(receipt => receipt.id === 'market-stock-shift') };
});
async function openCity() {
  await button('Pause').click();
  await button('Life & World').click();
  await hub.getByRole('tab', { name: 'City', exact: true }).click();
}
async function assertSameDayBlocked(receipt) {
  assert(await stock().isDisabled(), 'Replaying the same Market shift was not blocked by the normal UI.');
  assert(await desk().isDisabled(), 'Switching work opportunities bypassed the same-day limit.');
  assert.match(await card('Stock the shelves').innerText(), /already worked/i);
  assert.deepEqual(await snapshot(), receipt, 'Checking work eligibility changed the cash or receipt.');
}
try {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await button(/^Start a new life/i).first().click();
  await page.getByLabel('Character name').first().fill('Chester Shift QA');
  await continueButton().click();
  await page.locator('.w-card-choice').first().click();
  await continueButton().click();
  await continueButton().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await continueButton().click();
  await button(/^Start career$/i).click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  // Select in the menu; dispatch is scoped to the normal UI action.
  await page.locator('.w-menu-entry:not(.is-disabled)').first().dispatchEvent('click', { button: 0 });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  // Stage time and location only. UI owns all work, wallet and save operations.
  await page.evaluate(() => {
    const world = window.__TGG_WORLD__;
    const session = world.session;
    session.enterScene('scene-neighborhood', { spawn: { x: 18, z: 21.15, heading: 0 } });
    session.debugSetHour(9);
    session.debugSetDay(8);
    world.save.world.hour = 9;
    session.syncSave(world.save);
  });
  const before = await snapshot();
  assert.equal(before.receipts.length, 0);
  await openCity();
  console.log("CITY_OPEN");
  assert.equal(await stock().isEnabled(), true, await card('Stock the shelves').innerText());
  assert.match(await card('Stock the shelves').innerText(), /Chester Market/);
  assert.match(await card('Stock the shelves').innerText(), /180 min.*\$66 pay/);
  await stock().click();
  await hub.getByText(/Stock the shelves.*180 min.*\+\$66/i).last().waitFor();
  const paid = await snapshot();
  console.log("SHIFT_RECEIPT", JSON.stringify(paid));
  assert.equal(paid.cash, before.cash + 66);
  assert.equal(paid.lastWorkDay, 8);
  assert.equal(paid.receipts.length, 1);
  assert.equal(paid.receipts[0].cashGain, 66);
  assert.equal(paid.receipts[0].minutes, 180);
  await assertSameDayBlocked(paid);
  await hub.getByRole('button', { name: 'Close', exact: true }).click();
  await button('Pause').click();
  await button(/Save career/i).click();
  await page.getByText('Career saved.', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await continueButton().click();
  await page.waitForFunction(cash => window.__TGG_WORLD__?.save.profile.cash === cash, paid.cash);
  assert.equal(await wallet(), paid.cash);
  assert.deepEqual(await snapshot(), paid);
  await openCity();
  console.log("CITY_OPEN");
  await assertSameDayBlocked(paid);
  assert.deepEqual(pageErrors, []);
  console.log(JSON.stringify({ pass: true, chromium: browser.version(), before: before.cash, after: paid.cash, paid: 66, receipt: paid.receipts[0], continuePreserved: true, repeatsBlocked: true }));
} finally {
  await browser.close();
}
