import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [base, out] = process.argv.slice(2);
const url = new URL(base);
assert.ok(url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.pathname === '/world.html'
  && !url.search && !url.hash && !url.username && !url.password && out, 'Expected a disposable local World build and evidence directory.');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, serviceWorkers: 'block' });
  await page.context().route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  page.setDefaultTimeout(60000);
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const click = name => page.getByRole('button', { name, exact: typeof name === 'string' }).first().click();
  const next = () => click(/^continue$/i);
  await click(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Exit 78 Marker QA');
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await click(/^start career$/i);
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Cargo Van'}).first().click();
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skip.isVisible()) await skip.click();
  await page.evaluate(() => {
    const { save, session } = window.__TGG_WORLD__;
    delete save.world.entry.starterGaragePending;
    session.syncSave(save);
    session.applyProfile('pc');
    session.setJourney('chester');
    session.enterScene('scene-corridor');
    session.debugEnterVehicle('driver');
    // Stage in the same frame as scene entry; the default approach is next to the auto-handoff gate.
    session.debugDrive({ x:29.4, z:174, speed:0, heading:Math.PI });
  });
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState()?.canDrive && window.__TGG_WORLD__.session.debugState.sceneId === 'scene-corridor');
  const weather = await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    const clear = [], storms = [];
    // Same clock and night light for both A/B states; sample deterministic fixture days.
    for (let day = 1; day <= 28 && (!clear.length || !storms.length); day++) {
      session.debugSetDay(day);
      session.debugSetHour(21);
      const w = session.debugState.weather;
      if (w.rain === 0 && w.wetness < 0.16) clear.push(day);
      if (w.rain >= 0.8) storms.push(day);
    }
    return { clear: clear[0], storm: storms[0] };
  });
  assert.ok(weather.clear && weather.storm, 'No deterministic clear and storm fixture at the same clock.');
  const beforeShots = [];
  const capture = async ({ label, day, fuel, fx, light, rain }) => {
    await page.evaluate(({ day, fuel, fx }) => {
      const { save, session } = window.__TGG_WORLD__;
      const garage = save.world.garage;
      const active = garage.vehicles.find(v => v.id === garage.activeVehicleId);
      if (!active || active.id !== 'cargo-van') throw new Error('Expected the actual optically measurable starter cargo van.');
      active.fuel = fuel; // Fixture-only way to stop/start the installed SpotLight; no replacement light.
      session.syncSave(save);
      session.debugSetDay(day);
      session.debugSetHour(21);
      session.setWeatherFx(fx);
      session.debugDrive({ x:29.4, z:174, speed:0, heading:Math.PI });
      session.debugSetVehicleCamera('hood');
      session.debugSetTrafficTime(0);
    }, { day, fuel, fx });
    await page.waitForFunction(({ light, rain }) => {
      const s = window.__TGG_WORLD__.session.debugState;
      return (light ? s.van.headlight > 0 : s.van.headlight === 0)
        && (rain ? s.weather.drops > 0 && s.weather.visible : !s.weather.visible);
    }, { light, rain }, { timeout: 10000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const data = await page.evaluate(() => {
      const { session } = window.__TGG_WORLD__;
      const s = session.debugState;
      return { scene:s.sceneId, vehicle:s.vehicle, hour:s.hour, day:s.day, headlight:s.van.headlight,
        camera:session.debugVehicleCameraFrame(), weather:s.weather, graphics:session.graphics().profile };
    });
    assert.equal(data.scene, 'scene-corridor');
    assert.equal(data.camera.mode, 'hood');
    assert.equal(data.graphics, 'pc');
    beforeShots.push({ label, ...data });
    console.log('Q013 frame', JSON.stringify({ label, ...data }));
    await page.screenshot({ path: join(out, label + '.png') });
  };
  await capture({ label:'night-01-headlight-off', day:weather.clear, fuel:0, fx:true, light:false, rain:false });
  await capture({ label:'night-02-headlight-on', day:weather.clear, fuel:92, fx:true, light:true, rain:false });
  await capture({ label:'storm-01-weather-effects-off', day:weather.storm, fuel:92, fx:false, light:true, rain:false });
  await capture({ label:'storm-02-weather-effects-on', day:weather.storm, fuel:92, fx:true, light:true, rain:true });
  const camera = beforeShots[0].camera;
  for (const frame of beforeShots) {
    assert.deepEqual(frame.camera.van, camera.van, 'vehicle pose drifted');
    assert.deepEqual(frame.camera.camera, camera.camera, 'camera moved between exposures');
    assert.deepEqual(frame.camera.target, camera.target, 'aim changed between exposures');
    assert.equal(frame.camera.fov, camera.fov);
  }
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ browser:browser.version(), fixture:'final Exit 78 marker at z150; parked vehicle at z174; no actual route driven; disposable profile', frames:beforeShots, conclusion:'Rendered matched frames with measured spotlight and rain states; visual legibility requires inspection.' }, null, 2));
} finally { await browser.close(); }
