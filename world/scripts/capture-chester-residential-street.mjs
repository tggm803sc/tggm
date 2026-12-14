/** Matched staged Chester residential streetscape captures in the actual TGG World renderer. No playthrough claim. */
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
  await page.getByLabel('Character name').first().fill('Chester Residential QA');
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
  const footprint = await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    session.enterScene('scene-neighborhood', { spawn: { x: 12, z: 8, heading: 0 } });
    session.debugSetHour(11);
    const pose = session.debugPose();
    return { scene: pose.scene, colliders: pose.colliders, surfaces: pose.surfaces };
  });
  assert.equal(footprint.scene, 'scene-neighborhood');
  const shots = [
    { name: 'doyle-from-main', x: 25.45, y: 1.7, z: 10.5, tx: 27, ty: 1.65, tz: 19 },
    { name: 'okafor-from-main', x: -27.5, y: 1.66, z: 9.7, tx: -28, ty: 1.62, tz: 19 },
  ];
  const frames = [];
  for (const { name, ...pose } of shots) {
    const actual = await page.evaluate((pose) => window.__TGG_WORLD__.session.debugObserve(pose), pose);
    await page.evaluate(() => new Promise(resolve => {
      let count = 0; const step = () => ++count === 5 ? resolve() : requestAnimationFrame(step);
      requestAnimationFrame(step);
    }));
    const state = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
    assert.equal(state.sceneId, 'scene-neighborhood');
    assert.ok(state.perf.drawCalls > 10, 'capture has no rendered world');
    const path = join(out, prefix + '-' + name + '.png');
    await page.screenshot({ path, timeout: 60000, scale: 'css' });
    frames.push({ name, actual, draws: state.perf.drawCalls, triangles: state.perf.triangles ?? null });
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, input: 'emulated touch, Chromium SwiftShader', footprint, viewport: page.viewportSize(), frames }, null, 2));
  console.log(JSON.stringify(frames));
} finally { await browser.close(); }
