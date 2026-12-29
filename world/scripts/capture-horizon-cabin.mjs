/** Staged entry and matched actual cockpit captures with normal controls on I-77. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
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
  const camera = await page.evaluate(() => window.__TGG_WORLD__.session.debugSetVehicleCamera('cockpit'));
  assert.equal(camera.mode, 'cockpit');
  await page.waitForFunction(() => {
    const s = window.__TGG_WORLD__.session.debugState;
    return s.instruments?.engine === 'running' && s.perf.drawCalls > 10;
  });
  const record = async (name) => {
    const state = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
    assert.equal(state.sceneId, 'scene-corridor');
    assert.equal(state.vehicle, 'family-sedan');
    assert.ok(state.perf.drawCalls > 10, 'capture has no rendered world');
    await page.screenshot({ path: join(out, prefix + '-' + name + '.png') });
    return { name, position: state.van, instruments: state.instruments, camera: state.camera, perf: state.perf };
  };
  const stopped = await record('cockpit-idle');
  assert.ok(Math.abs(stopped.position.x - 9.8) < 0.02 && Math.abs(stopped.position.z - 192) < 0.02);
  const lookFrames = [];
  if (prefix === 'after') {
    assert.equal(await page.evaluate(() => typeof window.__TGG_WORLD__.session.centerCabinLook), 'function');
    // Actual mouse drag from the staged driver seat; no camera QA pose setters.
    const drag = async (from, to) => {
      await page.mouse.move(from, 300);
      await page.mouse.down();
      await page.mouse.move(to, 300, { steps: 12 });
      await page.mouse.up();
    };
    const frame = () => page.evaluate(() => window.__TGG_WORLD__.session.debugVehicleCameraFrame());
    const initial = await frame();
    for (const [label, from, to, sign] of [['left', 550, 875, -1], ['right', 875, 550, 1], ['rear', 1000, 390, 1]]) {
      await page.keyboard.press('Home');
      await page.waitForFunction(() => {
        const f = window.__TGG_WORLD__.session.debugVehicleCameraFrame();
        return f.target.z - f.camera.z > 3.8;
      });
      await drag(from,to);
      await page.waitForFunction(({sign,label}) => {
        const f = window.__TGG_WORLD__.session.debugVehicleCameraFrame();
        return sign * (f.target.x - f.camera.x) > 1 &&
          (label !== 'rear' || f.target.z - f.camera.z < -2.5);
      }, {sign,label});
      const actual = await frame();
      assert.ok(Math.abs(actual.camera.x-initial.camera.x)<.12 && Math.abs(actual.camera.z-initial.camera.z)<.12);
      assert.equal(actual.mode,'cockpit');
      assert.equal(actual.speed,0);
      assert.deepEqual(actual.van,initial.van);
      lookFrames.push({ ...(await record('look-'+label)), actual });
    }
    await page.keyboard.press('Home');
    await page.waitForFunction(() => {
      const f = window.__TGG_WORLD__.session.debugVehicleCameraFrame();
      return Math.abs(f.target.x-f.camera.x)<.15 && f.target.z-f.camera.z>3.8;
    });
    lookFrames.push({...(await record('look-centered')),actual:await frame()});
  }
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => {
      const s = window.__TGG_WORLD__.session.debugState;
      return s.instruments?.direction === 'D' && s.instruments.speedKmh >= 8 && s.van.z > 192.1;
    });
  } finally { await page.keyboard.up('w'); }
  const drive = await record('drive');
  await page.keyboard.down('s');
  try {
    await page.waitForFunction(() => {
      const s = window.__TGG_WORLD__.session.debugState;
      return s.instruments?.direction === 'R' && s.instruments.speedKmh >= 2 && s.van.speed < -0.55;
    });
  } finally { await page.keyboard.up('s'); }
  const reverse = await record('reverse');
  assert.deepEqual(errors, []);
  const frames = [stopped, ...lookFrames, drive, reverse];
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, vehicle: 'family-sedan', frames }, null, 2));
  console.log(JSON.stringify(frames.map(({ name, position, instruments }) => ({ name, position, instruments }))));
} finally { await browser.close(); }
