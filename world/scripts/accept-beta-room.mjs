import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const address = process.argv[2] || 'http://127.0.0.1:4187/game-studio/index.html';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 820 } });
page.setDefaultTimeout(45000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'beta-room-must-not-touch'));
  await page.getByRole('button', { name: 'Open disposable game' }).click();
  const game = page.frameLocator('iframe[title="TGG World beta gameplay"]');
  await game.getByRole('button', { name: /^start a new life/i }).evaluate(x => x.click());
  const click = name => game.getByRole('button', { name }).first().evaluate(x => x.click());
  await game.getByLabel('Character name').fill('Beta Room QA');
  await click(/^continue$/i);
  await game.locator('.w-card-choice').first().evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^start career$/i);
  await game.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x => x.click());
  const grant = page.getByRole('button', { name: 'Hand over game controls' });
  const stop = page.getByRole('button', { name: 'Take back controls' });
  await page.waitForFunction(() => !document.querySelector('[data-beta-grant]').disabled);
  await grant.click();
  await page.getByRole('status').filter({ hasText: 'Handoff active' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Forward', exact: true }).isEnabled(), true);
  await stop.click();
  assert.equal(await page.getByRole('button', { name: 'Forward', exact: true }).isEnabled(), false);
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'beta-room-must-not-touch');
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:qa:digital-mindset:saves:v1')), null);
  assert.ok(await page.evaluate(() => Boolean(localStorage.getItem('tgg-world:qa:beta-room:saves:v1'))));
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT });
  await page.getByRole('button', { name: 'End test session' }).click();
  assert.equal(await page.locator('.beta-game').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('PASS: actual embedded World; separate career; grant, revoke and end; canonical career untouched');
} finally { await browser.close(); }
