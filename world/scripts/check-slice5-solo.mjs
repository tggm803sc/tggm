import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const [entry] = process.argv.slice(2);
assert.ok(entry);
const origin = new URL(entry).origin;
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROMIUM || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const context = await browser.newContext();
  const external = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(70_000);
  await page.goto(entry, { waitUntil: 'domcontentloaded' });
  const verifyDisabled = await page.evaluate(async () => {
    const r = await fetch('/__tgg/coop/create', {
      method: 'POST', body: '{}', headers: { 'content-type': 'application/json' },
    });
    return r.status;
  });
  assert.equal(verifyDisabled, 404, 'solo launcher leaves multiplayer disabled');
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Slice Five Solo');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.profile?.name === 'Slice Five Solo');
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.session.debugPose().scene), 'scene-family-home');
  await page.reload({waitUntil: 'domcontentloaded'});
  await page.getByRole('button', { name: /^continue\b/i }).first().click();
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.profile?.name === 'Slice Five Solo');
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.session.debugPose().scene), 'scene-family-home');
  assert.deepEqual(external, []);
  console.log('Slice 5 solo: normal New Life and Continue, same disposable career, co-op 404, no external requests.');
} finally {
  await browser.close();
}
