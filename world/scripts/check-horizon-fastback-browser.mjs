/** Verify the shared Horizon in Vehicle Studio and in an isolated staged street drive. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname), 'use an isolated local preview');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  let page = await browser.newPage({ viewport: { width: 1366, height: 860 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', error => {
    errors.push(error.message);
    console.error(error.message);
  });
  await page.addInitScript(() => { window.__TGG_GEO__ = false; });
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
  const horizon = page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first();
  await horizon.focus();
  await page.locator('.sr-spec-name').filter({ hasText: 'Meridian Horizon' }).waitFor();
  const studio = page.locator('.sr-canvas-host canvas');
  await studio.waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, prefix + '-studio-front.png') });
  await page.mouse.move(760, 429); await page.mouse.down();
  await page.mouse.move(1000, 437, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(out, prefix + '-studio-rear.png') });
  console.log('HORIZON_STUDIO_CAPTURED');
  // Start street proof from a disposable road checkpoint. This keeps the
  // visual comparison independent of the authored Moving Day sequence.
  await page.close();
  const create = createCareerSave({ profile: { id: 'horizon-qa', name: 'Horizon QA',
    careerId: 'music-producer', cash: 1000, reputation: 10 }, stage: 'chester', vehicleId: 'family-sedan' }).save;
  create.settings = { ...create.settings, profile: 'mobile-low', displayProfile: 'performance' };
  create.world.entry.starterGaragePending = false;
  const pose = { x: 9.8, z: 192, heading: 0 };
  const save = withWorldPosition(create, { version: 1, sceneId: 'scene-corridor', mode: 'vehicle',
    player: { ...pose, y: 0 }, vehicle: { ...pose, id: 'family-sedan' }, seatId: 'driver' });
  const store = new Map();
  assert.ok(writeSave(save, { getItem: key => store.get(key) ?? null, setItem: (key, data) => store.set(key, data) }).ok);
  page = await browser.newPage({ viewport: { width: 1120, height: 740 }, serviceWorkers: 'block' });
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  await page.addInitScript(({ data }) => {
    window.__TGG_GEO__ = false;
    localStorage.setItem('tgg-world:qa:family-house:saves:v1', data);
    localStorage.setItem('tgg-world:saves:v1', 'ordinary save left alone');
  }, { data: store.get(SAVE_KEY) });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^continue(?:\s|$)/i }).first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive), undefined, { timeout: 70000, polling: 200 });
  console.log('HORIZON_WORLD_READY');
  await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    session.debugSetHour(15);
    session.debugDrive({ x: 9.8, z: 192, heading: 0, speed: 0 });
  });
  const shots = [
    { name: 'front-quarter', x: 12.38, y: 1.43, z: 197.35, tx: 9.8, ty: 0.74, tz: 194.02 },
    { name: 'front-on', x: 9.8, y: 1.16, z: 197.31, tx: 9.8, ty: 0.73, tz: 194.02 },
    { name: 'rear-quarter', x: 12.25, y: 1.52, z: 186.4, tx: 9.8, ty: 0.85, tz: 190.37 },
    { name: 'profile', x: 4.1, y: 1.20, z: 192, tx: 9.8, ty: 0.76, tz: 192 },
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
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => Math.abs(window.__TGG_WORLD__.session.debugState.van.z - 192) > 0.35, undefined, { timeout: 16000 });
  await page.keyboard.up('ArrowUp');
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'ordinary save left alone');
  assert.deepEqual(errors, []);
  console.log('HORIZON_LIVE_DRIVEN');
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, vehicle: 'family-sedan', frames }, null, 2));
  console.log(JSON.stringify(frames));
} finally { await browser.close(); }
