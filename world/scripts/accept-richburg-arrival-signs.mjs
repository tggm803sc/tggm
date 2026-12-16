/** QA evidence only: matched stock cockpit frames before both Richburg signs. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
const base = process.argv[2] || 'http://127.0.0.1:41935/world.html';
const url = new URL(base);
assert.equal(url.origin, 'http://127.0.0.1:41935', 'Requires an isolated loopback build');
const dir = process.argv[3] || 'artifacts/richburg-arrival-signs';
const viewport = { width: 1280, height: 720 };
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const receipt = [];
const approaches = [
  { label: 'north', x: 2.6, start: 189, sign: 216, heading: 0, goal: 'charlotte', signText: 'RICHBURG / REST AREA →' },
  { label: 'south', x: 29.4, start: 499, sign: 472, heading: Math.PI, goal: 'chester', signText: 'RICHBURG SOUTH / REST AREA →' },
];
try {
  for (const route of approaches) {
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
    async function createLife() {
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /^start a new life/i }).first().click();
      await page.getByLabel('Character name').first().fill('Route QA');
      await page.getByRole('button', { name: /^continue$/i }).first().click();
      await page.locator('.w-card-choice').first().click();
      await page.getByRole('button', { name: /^continue$/i }).first().click();
      await page.getByRole('button', { name: /^continue$/i }).first().click();
      await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
      await page.getByRole('button', { name: /^continue$/i }).first().click();
      await page.getByRole('button', { name: /^start career$/i }).first().click();
      await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
      await page.locator('.w-menu-entry:not(.is-disabled)').first().dispatchEvent('click',{button:0});
      await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
      await page.waitForTimeout(2000);
      if ((await pose()).scene !== "scene-family-home") throw new Error("New Life did not reach family home");
    }
    
    
    await createLife();
    await page.evaluate(({ x, start: z, heading, goal }) => {
      const world = window.__TGG_WORLD__, s = world.session;
      delete world.save.world.entry.starterGaragePending;
      s.syncSave(world.save);
      s.setJourney(goal);
      s.enterScene('scene-corridor');
      s.debugSetHour(14);
      s.debugEnterVehicle('driver');
      s.debugDrive({ x, z, heading, speed: 0 });
      s.debugSetVehicleCamera('cockpit');
    }, route);
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
    const samples = [];
    try {
      await page.keyboard.down('w');
      for (const meters of [21, 15]) {
        await page.waitForFunction(({sign,meters,label}) => {
          const v = window.__TGG_WORLD__.session.debugDriveState();
          const ahead = (sign - v.z) * (label === 'south' ? -1 : 1);
          return v.canDrive && ahead <= meters;
        }, { ...route, meters }, { timeout: 20000 });
        const view = await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicleCameraFrame());
        const ahead = (route.sign - view.van.z) * (route.label === 'south' ? -1 : 1);
        assert.equal(view.mode, 'cockpit');
        assert.ok(ahead > 3 && ahead <= meters, 'Capture must be before the sign');
        assert.ok(view.speed > 0 && Math.abs(view.van.x - route.x) < 1, 'Normal input must move the car in its lane');
        const file = route.label + '-' + meters + 'm.png';
        await page.screenshot({ path: path.join(dir, file) });
        samples.push({ file, ahead, view });
      }
    } finally { await page.keyboard.up('w'); }
    assert.deepEqual(errors, []);
    receipt.push({ direction: route.label, expectedSign: route.signText, samples });
    await writeFile(path.join(dir,'receipt.json'), JSON.stringify({ viewport, captureOnly: true, manualReadabilityStillRequired: true, receipt }, null, 2));
    await page.close();
  }
  console.log('Both approach frames captured; inspect actual lettering and arrow direction before declaring a readability pass.');
} finally { await browser.close(); }
