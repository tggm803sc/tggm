import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:43673/world.html');
if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') throw new Error('Use a new loopback-only preview');
const browser = await chromium.launch({
  chromiumSandbox: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const receipt = [];
try {
  const context = await browser.newContext({ viewport: { width: 1024, height: 680 }, serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    return target.origin === url.origin || ['data:', 'blob:'].includes(target.protocol)
      ? route.continue() : route.abort();
  });
  // Separate service workers are blocked too. Never connect this fresh browser
  // profile to production or use an existing career.
  const page = await context.newPage();
  page.setDefaultTimeout(35000);
  page.on('pageerror', error => console.error('Browser page error:', error.message));
  const click = name => page.getByRole('button', { name }).first().click();
  async function waitSave() {
    await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.save?.profile), null, { timeout: 90000 });
    // Hardware is software-rendered in CI; test the real game without high-end
    // shadow passes. This preference is scoped to the disposable browser.
    await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low', { silent: true }));
  }
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'fake-regular-sentinel'));
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Slice 3 Disposable');
  await click(/^continue$/i);
  await page.locator('.w-card-choice').first().click();
  await click(/^continue$/i); await click(/^continue$/i);
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await click(/^continue$/i); await click(/^start career$/i);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await waitSave();
  const name = await page.evaluate(() => window.__TGG_WORLD__.save.profile.name);
  assert.ok(name);
  async function resume() {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await click(/^continue(?:\s|$)/i);
    await waitSave();
    assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.name), name);
  }
  await resume();
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'fake-regular-sentinel');
  receipt.push('New Life → Continue; regular save sentinel unchanged');
  console.log(receipt.at(-1));
  if (process.env.TGG_SLICE3_NEW_LIFE_ONLY === '1') {
    console.log(JSON.stringify({ result: 'PASS_SCOPED_ONLY', checks: receipt }));
  } else {
    const { exerciseBuildBuy } = await import('./accept-build-buy-pro.mjs');
    await exerciseBuildBuy({ page, resume });
    receipt.push('Apartment 2B and Studio 808 Build/Buy persistence and doorway guard');
    console.log(receipt.at(-1));

    await page.evaluate(() => window.__TGG_WORLD__.life('city'));
    const tidy = page.locator('.w-life-card').filter({ has: page.getByRole('heading', { name: 'Tidy Apartment 2B' }) });
    await tidy.getByRole('button', { name: 'Do it' }).click();
    await page.getByRole('group', { name: 'Active moodlets' }).getByText(/Inspired/).waitFor();
    await page.locator('.w-life-close').click();
    receipt.push('Apartment cleanup grants an optional Inspired moodlet');
    console.log(receipt.at(-1));

    const { exerciseEmpire } = await import('./accept-slice3-empire.mjs');
    await exerciseEmpire({ page, resume });
    receipt.push('Label roster safeguards and single settlement through Continue');
    assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'fake-regular-sentinel');
    console.log(JSON.stringify({ result: 'PASS', checks: receipt }));
  }
} finally {
  await browser.close();
}
