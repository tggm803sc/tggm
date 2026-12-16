import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:41976/world.html');
assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.pathname === '/world.html'
  && !url.username && !url.password && !url.search && !url.hash, 'Use a disposable local World server.');
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 750 }, serviceWorkers: 'block' });
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const cont = () => button(/^continue(?: career)?$/i).first();
  page.setDefaultTimeout(45000);
  await page.context().route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await button(/^start a new life/i).first().click();
  await page.getByLabel('Character name').first().fill('Vault Shift QA');
  await cont().click();
  await page.locator('.w-card-choice').first().click();
  await cont().click();
  await cont().click();
  await page.locator('.w-card-choice').filter({ hasText: /entrepreneur/i }).click();
  await cont().click();
  await button(/^start career$/i).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.profile?.careerId === 'entrepreneur');
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skip.isVisible()) await skip.click();

  const stageVault = async hour => {
    await page.evaluate(hour => {
      const { session } = window.__TGG_WORLD__;
      session.enterScene('scene-venue-the-vault', { spawn: { x: -6.8, z: 5, heading: 0 } });
      session.debugSetHour(hour);
    }, hour);
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().scene === 'scene-venue-the-vault');
  };
  const snapshot = () => page.evaluate(() => {
    const save = window.__TGG_WORLD__.save;
    return { cash: save.profile.cash, day: save.world.day, career: save.world.career };
  });
  const prompt = page.locator('.w-prompt-label');
  const interact = async () => {
    await page.keyboard.press('e');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };

  // Only location and clock are staged. No debug mutations of wallet, gigs or settlement.
  await stageVault(12);
  const before = await snapshot();
  const day = before.day;
  await prompt.filter({ hasText: /Vault is closed/ }).waitFor();
  await interact();
  assert.deepEqual(await snapshot(), before, 'closed venue cannot pay');

  await stageVault(21);
  await prompt.filter({ hasText: /close the room deal · Earn \$320 · No shift fee · Hustler/i }).waitFor();
  assert.deepEqual(await snapshot(), before, 'reading the disclosed fee is free');
  console.log('Q076 before', JSON.stringify({ cash: before.cash, prompt: await prompt.textContent() }));
  await interact();
  await page.waitForFunction(amount => window.__TGG_WORLD__.save.profile.cash === amount, before.cash + 320);
  await prompt.filter({ hasText: /Shift done today/ }).waitFor();
  const paid = await snapshot();
  assert.equal(paid.day, day);
  assert.equal(paid.career.careerId, 'entrepreneur');
  assert.equal(paid.career.gigs, (before.career?.gigs || 0) + 1);
  assert.equal(paid.career.history.length, (before.career?.history?.length || 0) + 1);
  assert.equal(paid.career.history.at(-1).venueId, 'the-vault');
  assert.equal(paid.career.history.at(-1).pay, 320);
  await interact();
  assert.deepEqual(await snapshot(), paid, 'repeat on same day must not pay');
  console.log('Q076 settled before Continue', JSON.stringify(paid));

  await button('Pause').click();
  await button(/save career/i).click();
  await page.getByText('Career saved.', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  const mainMenu = page.getByRole('navigation', { name: 'Main menu', exact: true });
  const resume = mainMenu.locator('button.tgg-nav-item').filter({
    has: page.locator('.tgg-nav-label').getByText('Continue', { exact: true }),
  });
  await resume.waitFor();
  assert.equal(await resume.isEnabled(), true, 'normal Continue was not enabled for the saved career');
  await resume.click();
  await page.waitForFunction(amount => window.__TGG_WORLD__?.save?.profile?.cash === amount, paid.cash);
  assert.deepEqual(await snapshot(), paid, 'Continue restores the exact post-shift balance and career receipt');
  if (await skip.isVisible()) await skip.click();
  await stageVault(21);
  await prompt.filter({ hasText: /Shift done today/ }).waitFor();
  await interact();
  assert.deepEqual(await snapshot(), paid, 'repeat after Continue must not pay');
  assert.deepEqual(errors, []);
  console.log('Q076 PASS', JSON.stringify({ input: 'Chromium keyboard + real Save/Continue UI', staged: 'venue/time only', before: before.cash, after: paid.cash, fee: 0, settlements: 1 }));
} finally { await browser.close(); }
