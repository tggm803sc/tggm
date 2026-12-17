/** Matched staged captures in the actual TGG World renderer. No playthrough claim. */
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
  await page.getByLabel('Character name').first().fill('Horizon QA');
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
  await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    session.enterScene('scene-corridor');
    session.debugSetHour(15);
    session.debugEnterVehicle('driver');
    session.debugDrive({ x: 9.8, z: 192, heading: 0, speed: 0 });
  });
  await page.waitForFunction(() => {
    const s = window.__TGG_WORLD__.session;
    return s.sceneName === 'corridor' && s.debugDriveState().canDrive;
  });
  const shots = [
    { name: 'front-quarter', x: 12.38, y: 1.43, z: 197.35, tx: 9.8, ty: 0.74, tz: 194.02 },
    { name: 'front-on', x: 9.8, y: 1.16, z: 197.31, tx: 9.8, ty: 0.73, tz: 194.02 },
    { name: 'rear-quarter', x: 12.25, y: 1.52, z: 186.4, tx: 9.8, ty: 0.85, tz: 190.37 },
    { name: 'rear-on', x: 9.8, y: 1.32, z: 186.5, tx: 9.8, ty: 0.8, tz: 190.37 },
  ];
  const frames = [];
  for (const { name, ...pose } of shots) {
    const actual = await page.evaluate((pose) => window.__TGG_WORLD__.session.debugObserve(pose), pose);
    await page.evaluate(() => new Promise(resolve => {
      let count = 0; const step = () => ++count === 5 ? resolve() : requestAnimationFrame(step);
      requestAnimationFrame(step);
    }));
    const state = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
    assert.equal(state.sceneId, 'scene-corridor');
    assert.equal(state.vehicle, 'family-sedan');
    assert.ok(state.perf.drawCalls > 10, 'capture has no rendered world');
    assert.ok(Math.abs(state.van.x - 9.8) < 0.01 && Math.abs(state.van.z - 192) < 0.01);
    const path = join(out, prefix + '-' + name + '.png');
    await page.screenshot({ path });
    frames.push({ name, actual, pose: state.van, draws: state.perf.drawCalls });
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, vehicle: 'family-sedan', frames }, null, 2));
  console.log(JSON.stringify(frames));
} finally { await browser.close(); }
