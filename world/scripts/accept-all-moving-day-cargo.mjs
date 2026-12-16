/** Browser acceptance; only disposable fixture saves on localhost are permitted. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { FAMILY_GARAGE_START } from '../src/world/game/family-driveway-link.js';

const [base, dir] = process.argv.slice(2);
assert(base && dir, 'Provide the local preview and an evidence directory.');
assert.equal(new URL(base).hostname, '127.0.0.1', 'Use a disposable loopback preview.');
const vehicles = (process.env.TGG_CARGO_STARTERS || 'family-sedan,compact-sedan,cargo-van').split(',');
assert.ok(vehicles.every(id => ['family-sedan','compact-sedan','cargo-van'].includes(id)));
await mkdir(dir, { recursive: true });
const storage = {
  setItem: (_key, value) => { storage.bytes = value; },
  getItem: () => null,
  bytes: null,
};
function fixture(vehicleId) {
  let stage = createCareerSave({
    profile: createPlayerProfile({
      avatar: defaultAvatarConfig({ name: 'Starter Cargo QA' }),
      backgroundId: 'graft', careerId: 'producer', now: 10,
    }).profile,
    now: 20, vehicleId,
  }).save;
  for (const action of ['wake','pack','gear']) stage = completeMovingDay(stage, action).save;
  stage.settings.sound = false;
  stage.settings.weatherFx = false;
  stage.world.hour = 12;
  const garage = withWorldPosition(stage, {
    version: 1, sceneId: 'scene-family-home', mode: 'foot',
    player: { x: 10.45, y: 0, z: 3.25, heading: Math.PI / 2 },
    vehicle: { id: vehicleId, ...FAMILY_GARAGE_START },
  });
  assert.ok(writeSave(garage, storage).ok);
  return storage.bytes;
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const results = [];
try {
  for (const vehicleId of vehicles) {
    const page = await browser.newPage({ viewport: { width: 900, height: 530 } });
    page.setDefaultTimeout(120000);
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: SAVE_KEY, value: fixture(vehicleId) });
      async function continueGarage() {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByRole('button', { name: /^continue(?:\s|$)/i }).first().click({ noWaitAfter: true });
        await page.waitForFunction(() => !!window.__TGG_WORLD__?.session?.debugMovingDayCargo());
      }
      const state = () => page.evaluate(() => {
        const w = window.__TGG_WORLD__;
        return { rig: w.session.debugMovingDayCargo(), done: w.save.world.entry.movingDay.done,
          active: w.save.world.garage.activeVehicleId, canDrive: w.session.debugDriveState().canDrive };
      });
      const waitOpen = open => page.waitForFunction(open => window.__TGG_WORLD__.session.debugMovingDayCargo()?.open === open, open);
      const act = async text => {
        await page.getByText(text).first().waitFor({ state: 'visible', timeout: 60000 });
        await page.keyboard.press('KeyE');
      };
      const stageVan = z => page.evaluate(({ start, z }) =>
        window.__TGG_WORLD__.session.debugSetVan(start.x, z, start.heading), { start: FAMILY_GARAGE_START, z });

      await continueGarage();
      const empty = await state();
      assert.equal(empty.active, vehicleId);
      assert.equal(empty.rig.cargoVisible, false);
      assert.equal(empty.done.includes('load'), false);
      await act(/press E to load the boxes and music gear/i);
      await waitOpen(true);
      const loaded = await state();
      assert.equal(loaded.rig.cargoVisible, true);
      assert.ok(loaded.done.includes('load'));
      await stageVan(4.6);
      await waitOpen(false);
      await stageVan(6);
      await waitOpen(false);
      await stageVan(FAMILY_GARAGE_START.z);
      await waitOpen(true);
      await page.evaluate(x =>
        window.__TGG_WORLD__.session.debugObserve({ x: x - 0.4, y: 1.56, z: -2.16, tx: x, ty: 1.08, tz: 0.25 }),
        FAMILY_GARAGE_START.x);
      await page.screenshot({ path: join(dir, vehicleId + '-loaded.png') });

      await continueGarage();
      await waitOpen(true);
      const continued = await state();
      assert.deepEqual(continued, loaded);
      await act(/press E to get in your car.*pull out onto Main Street/i);
      await waitOpen(false);
      await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
      const seated = await state();
      assert.equal(seated.rig.cargoVisible, false);
      assert.deepEqual(seated.done, loaded.done);
      assert.equal(seated.active, vehicleId);
      results.push({ vehicleId, empty, loaded, continued, seated, partlyOutsideClosed: true, outsideClosed: true });
      await writeFile(join(dir, 'starter-cargo.json'), JSON.stringify({ input:'keyboard', staged:'disposable fixture via existing save API', results }, null, 2));
      console.log('PASS', vehicleId);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
