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
  // Pin the measured stock hood view using the existing QA observation hook.
  // Normal weather/suspension/renderer code stays active throughout.
  const hood = Object.freeze({ x:29.95, y:1.70, z:171.68, tx:29.95, ty:1.58, tz:145.68 });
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
      session.debugObserve();
      session.debugSetVehicleCamera('hood');
      session.debugSetTrafficTime(0);
    }, { day, fuel, fx });
    await page.waitForFunction(({ light, rain }) => {
      const s = window.__TGG_WORLD__.session.debugState;
      return (light ? s.van.headlight > 0 : s.van.headlight === 0)
        && (rain ? s.weather.drops > 0 && s.weather.visible : !s.weather.visible);
    }, { light, rain }, { timeout: 10000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const captureFrame = async suffix => {
      const { data, png } = await page.evaluate(({ pose, isRaining, lightOn }) => {
        const { session } = window.__TGG_WORLD__;
        // Reapply the same clock and fixed lens, then render and read back in
        // this very browser task, with no frame advancing between those steps.
        const exactHour = session.debugSetHour(21);
        const observed = session.debugObserve(pose);
        const s = session.debugState;
        if (s.weather.visible !== isRaining || (s.van.headlight > 0) !== lightOn)
          throw new Error('Weather or actual vehicle spotlight changed before capture.');
        return {
          data: { scene:s.sceneId, vehicle:s.vehicle, hour:s.hour, exactHour, day:s.day,
            headlight:s.van.headlight, camera:session.debugVehicleCameraFrame(), observed,
            weather:s.weather, graphics:session.graphics().profile },
          png:session.captureFrame(),
        };
      }, { pose:hood, isRaining:rain, lightOn:light });
      assert.equal(data.scene, 'scene-corridor');
      assert.equal(data.camera.mode, 'hood');
      assert.equal(data.camera.speed, 0);
      assert.equal(data.graphics, 'pc');
      assert.equal(data.exactHour, 21);
      assert.equal(data.hour, 21);
      assert.match(png ?? '', /^data:image\/png;base64,/u);
      const shot = { label:label + suffix, ...data };
      beforeShots.push(shot);
      console.log('Q013 frame', JSON.stringify(shot));
      await writeFile(join(out, shot.label + '.png'), Buffer.from(png.split(',')[1], 'base64'));
    };
    await captureFrame('');
    // Native frames at additional particle phases guard against mistaking a
    // single transient difference for rain. These are unmodified game frames.
    if (rain) for (let sample = 2; sample <= 3; sample += 1) {
      await page.evaluate(() => new Promise(resolve => {
        let frames = 0;
        const wait = () => ++frames === 6 ? resolve() : requestAnimationFrame(wait);
        requestAnimationFrame(wait);
      }));
      await captureFrame('-sample-' + sample);
    }
  };
  await capture({ label:'night-01-headlight-off', day:weather.clear, fuel:0, fx:true, light:false, rain:false });
  await capture({ label:'night-02-headlight-on', day:weather.clear, fuel:92, fx:true, light:true, rain:false });
  await capture({ label:'storm-01-weather-effects-off', day:weather.storm, fuel:92, fx:false, light:true, rain:false });
  await capture({ label:'storm-02-weather-effects-on', day:weather.storm, fuel:92, fx:true, light:true, rain:true });
  const { camera, observed } = beforeShots[0];
  for (const frame of beforeShots) {
    assert.deepEqual(frame.camera.van, camera.van, 'vehicle pose drifted');
    assert.deepEqual(frame.camera.camera, camera.camera, 'camera moved between exposures');
    assert.deepEqual(frame.observed, observed, 'exact camera aim or position changed');
    assert.equal(frame.camera.fov, camera.fov);
    assert.equal(frame.camera.near, camera.near);
  }
  assert.deepEqual(observed, { ...hood, camera:{ x:hood.x, y:hood.y, z:hood.z } });
  const [nightOff, nightOn, stormOff, ...stormOn] = beforeShots;
  assert.equal(nightOff.headlight, 0);
  assert.ok(nightOn.headlight > 0);
  assert.equal(nightOff.day, nightOn.day);
  assert.equal(nightOff.weather.rain, 0);
  assert.equal(nightOn.weather.rain, 0);
  assert.equal(stormOff.weather.drops, 0);
  for (const frame of stormOn) {
    assert.equal(frame.day, stormOff.day);
    assert.equal(frame.headlight, stormOff.headlight);
    assert.equal(frame.weather.rain, stormOff.weather.rain);
    assert.equal(frame.weather.wetness, stormOff.weather.wetness);
    assert.ok(frame.weather.rain >= 0.8 && frame.weather.drops > 0 && frame.weather.visible);
  }
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ browser:browser.version(), fixture:'final Exit 78 marker at z150; parked vehicle at z174; no actual route driven; disposable profile', frames:beforeShots, conclusion:'Matched camera, projection, and exact clock under the stock renderer. Telemetry confirms spotlight/overlay states only; inspect native pixels for legibility and streaks.' }, null, 2));
} finally { await browser.close(); }
