/** Matched family bedroom and doorway captures in the actual TGG World renderer. No playthrough claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Bedroom Finishes QA');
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
  const footprint = await page.evaluate(() => { const { colliders, surfaces } = window.__TGG_WORLD__.session.debugPose(); return { colliders, surfaces }; });
  const shots = [
    { name: 'bed-and-floor', x: -4.05, y: 1.55, z: -3.3, tx: -6.05, ty: 0.72, tz: -5.45 },
    { name: 'bedroom-doorway', x: -1.7, y: 1.57, z: -2.95, tx: -7.0, ty: 0.62, tz: -3.0 },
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
    await page.screenshot({ path, scale: 'css', timeout: 60000 });
    frames.push({ name, actual, draws: state.perf.drawCalls, triangles: state.perf.triangles ?? null });
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, input: 'emulated touch, Chromium SwiftShader', footprint, viewport: page.viewportSize(), frames }, null, 2));
  console.log(JSON.stringify(frames));
} finally { await browser.close(); }
