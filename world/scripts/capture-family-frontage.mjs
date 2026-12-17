/** Matched staged frontage captures in the actual TGG World renderer. No playthrough claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Frontage QA');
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
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugState.sceneId === 'scene-family-home');
  await page.evaluate(() => window.__TGG_WORLD__.session.debugSetHour(11));
  const shots = [
    { name: 'front-porch', x: -1.45, y: 1.65, z: 12.65, tx: 0, ty: 1.46, tz: 7.83 },
    { name: 'elevation', x: 8.9, y: 2.42, z: 17.4, tx: 0.2, ty: 1.49, tz: 7.75 },
  ];
  const frames = [];
  for (const { name, ...pose } of shots) {
    const actual = await page.evaluate((pose) => window.__TGG_WORLD__.session.debugObserve(pose), pose);
    await page.evaluate(() => new Promise(resolve => {
      let count = 0; const step = () => ++count === 5 ? resolve() : requestAnimationFrame(step);
      requestAnimationFrame(step);
    }));
    const state = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
    assert.equal(state.sceneId, 'scene-family-home');
    assert.ok(state.perf.drawCalls > 10, 'capture has no rendered world');
    const path = join(out, prefix + '-' + name + '.png');
    await page.screenshot({ path });
    frames.push({ name, actual, draws: state.perf.drawCalls });
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, frames }, null, 2));
  console.log(JSON.stringify(frames));
} finally { await browser.close(); }
