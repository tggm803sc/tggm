/** Exit 65 regression: two real cockpit frames from a disposable career.
 * The only staged state is the initial SC-9 Continue; C and driving inputs
 * are sent as ordinary keyboard events. Debug hooks observe the live pose.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { SC9_EXIT_X, SC9_Z } from '../src/world/life/chester-sc9-route.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { capturePlaytestEvidence, SWIFTSHADER_ARGS } from './lib/playtest-execution.mjs';
import { withWorldPosition } from '../src/world/world-position.js';

const [address = 'http://127.0.0.1:4173/world.html', out = '.proof/star-exit65-runtime'] = process.argv.slice(2);
const url = new URL(address);
assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && !url.username && !url.password && url.pathname === '/world.html', 'Use an isolated loopback QA build');
await mkdir(out, { recursive: true });

const parking = { x: SC9_EXIT_X - 12, z: SC9_Z - 2.45, heading: Math.PI / 2 };
const save = skipMovingDay(createCareerSave({ stage:'chester', vehicleId:'family-sedan', profile: { id: 'exit65-qa', name: 'Jordan QA', cash: 1000, careerId: 'music-producer' } }).save).save;
save.settings = {...save.settings, sound:false, reducedMotion:true};
const career = { ...save, world: { ...save.world,
  entry: { ...save.world.entry, stage: 'chester', vehicleId: 'family-sedan', starterGaragePending: false },
} };
const memory = new Map();
assert.ok(writeSave(withWorldPosition(career, {
  version: 1, sceneId: 'scene-neighborhood', mode: 'vehicle',
  player: { ...parking, y: .06 }, vehicle: { ...parking, id: 'family-sedan' }, seatId: 'driver',
}), { getItem: key => memory.get(key), setItem: (key,value) => memory.set(key,value) }).ok);

const sentinel = 'fake-regular-career-do-not-change';
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: [...SWIFTSHADER_ARGS, '--mute-audio'],
});
try {
  const context = await browser.newContext({
    serviceWorkers:'block',
    viewport: { width: 720, height: 450 }, reducedMotion: 'reduce',
    storageState: { cookies: [], origins: [{ origin: url.origin, localStorage: [
      { name: 'tgg-world:qa:family-house:saves:v1', value: memory.get(SAVE_KEY) },
      { name: SAVE_KEY, value: sentinel },
    ] }] },
  });
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    return target.origin === url.origin || ['blob:','data:'].includes(target.protocol)
      ? route.continue() : route.abort('blockedbyclient');
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.addInitScript(()=>{ window.__TGG_GEO__=false; });
  const page=await context.newPage();
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('crash',()=>errors.push('Chromium page crashed'));
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(message.text())) errors.push(message.text());
  });
  const observe = () => page.evaluate(() => {
    const s = window.__TGG_WORLD__.session;
    return { scene: s.debugPose().scene, vehicle: s.debugDriveState(), camera: s.debugVehicleCameraFrame() };
  });
  const paint = () => page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  async function cockpit() {
    for (let cycles = 0; cycles < 8; cycles++) {
      if ((await observe()).camera.mode === 'cockpit') break;
      await page.keyboard.press('c');
      await paint();
    }
    await page.waitForFunction(() => {
      const { camera, van, mode, near } = window.__TGG_WORLD__.session.debugVehicleCameraFrame();
      return mode === 'cockpit' && near < .05 && Math.hypot(camera.x - van.x, camera.z - van.z) < 2;
    }, null, { timeout: 20000 });
  }
  async function capture(label) {
    await cockpit();
    const sample = await observe();
    assert.equal(sample.vehicle.seat, 'driver');
    await capturePlaytestEvidence(page, join(out, label + '.png'), 90000);
    console.log(label, JSON.stringify(sample));
    return sample;
  }
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^Continue(?:\s|$)/i }).first().click();
  console.log("Clicked disposable Continue");
  await page.waitForFunction(() => {
    const s = window.__TGG_WORLD__?.session;
    return s?.debugPose().scene === 'scene-neighborhood';
  }, null, { timeout: 65000 });
  if (await skip.isVisible()) await skip.click();
  await page.evaluate(()=>window.__TGG_WORLD__.skipCinematic?.());
  await page.waitForTimeout(700);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive, null, {timeout:45000});
  assert.ok(Math.abs((await observe()).vehicle.x - parking.x) < .1, 'The isolated SC-9 Continue checkpoint must restore exactly');

  // Midday is fixed only in this disposable QA career for legible evidence.
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(11.4));
  // Seat-eye screenshot before any portal. This would show the dead-end on the old build.
  const approach = await capture('01-driver-approaching-exit-65');
  assert.equal(approach.scene, 'scene-neighborhood');
  assert.ok(approach.vehicle.x < SC9_EXIT_X);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().scene === 'scene-corridor',
      null, { timeout: 45000 });
  } finally { await page.keyboard.up('w'); }
  if (await skip.isVisible()) await skip.click();
  await page.evaluate(()=>window.__TGG_WORLD__.skipCinematic?.());
  await page.waitForTimeout(700);
  const entry = await observe();
  assert.ok(entry.vehicle.canDrive, 'Transition must retain the active driver');

  // Follow the lane with normal input. Targets align with the corridor\'s
  // northbound asphalt and leave margin from the divider and outer guardrail.
  let maxLaneError = 0;
  let steering;
  let throttle = false;
  try {
    const deadline = Date.now() + 80000;
    while (Date.now() < deadline) {
      const { scene, vehicle: v } = await observe();
      assert.equal(scene, 'scene-corridor');
      assert.ok(v.canDrive, 'The same driver must remain seated');
      const laneError = Math.abs(v.x - 2.6);
      maxLaneError = Math.max(laneError, maxLaneError);
      assert.ok(laneError <= 1.9, 'Left the northbound entry lane: ' + JSON.stringify(v));
      if (v.z >= 120) break;
      const azimuth = Math.atan2(2.6 - v.x, 8);
      const delta = Math.atan2(Math.sin(azimuth - v.heading), Math.cos(azimuth - v.heading));
      const turn = Math.abs(delta) > .08 ? (delta > 0 ? 'a' : 'd') : undefined;
      const accelerate = v.speed < 10;
      if (turn !== steering) {
        if (steering) await page.keyboard.up(steering);
        if (turn) await page.keyboard.down(turn);
        steering = turn;
      }
      if (accelerate !== throttle) {
        if (accelerate) await page.keyboard.down('w'); else await page.keyboard.up('w');
        throttle = accelerate;
      }
      await paint();
    }
  } finally {
    if (steering) await page.keyboard.up(steering);
    if (throttle) await page.keyboard.up('w');
  }
  const merged = await observe();
  assert.ok(merged.vehicle.z >= 120, 'Did not reach the I-77 northbound mainline: ' + JSON.stringify(merged.vehicle));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(11.4));
  const interstate = await capture('02-driver-on-i77-north');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY), sentinel);
  assert.deepEqual(errors, [], 'No script or shader errors');
  await writeFile(join(out, 'receipt.json'), JSON.stringify({
    commit:process.env.GITHUB_SHA ?? null, approach, entry, merged, interstate, maxLaneError, unchangedRegularSave: true, errors,
  }, null, 2));
  console.log('PASS: normal inputs crossed Exit 65 and joined the I-77 northbound lane');
} finally { await browser.close(); }
