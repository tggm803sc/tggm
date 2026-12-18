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
import { CHESTER_COURT } from '../src/world/game/streetball-venues.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address = 'http://127.0.0.1:4173/world.html', out = 'artifacts/visible-exit65'] = process.argv.slice(2);
const url = new URL(address);
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Use an isolated loopback QA build');
await mkdir(out, { recursive: true });

const parking = { x: SC9_EXIT_X - 12, z: SC9_Z - 2.45, heading: Math.PI / 2 };
const save = createCareerSave({ profile: { id: 'exit65-qa', name: 'Jordan QA', cash: 1000, careerId: 'producer' } }).save;
const career = { ...save, settings:process.env.TGG_HIGHWAY_MOBILE==='1'?{...save.settings,displayProfile:'mobile',reducedMotion:true}:save.settings, world: { ...save.world,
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
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 720, height: 450 }, reducedMotion: 'reduce',
    storageState: { cookies: [], origins: [{ origin: url.origin, localStorage: [
      { name: 'tgg-world:qa:family-house:saves:v1', value: memory.get(SAVE_KEY) },
      { name: SAVE_KEY, value: sentinel },
    ] }] },
  });
  const errors = [];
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
    await page.screenshot({ path: join(out, label + '.png') });
    console.log(label, JSON.stringify(sample));
    return sample;
  }
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^Continue(?:\s|$)/i }).first().dispatchEvent('click');
  console.log("Clicked disposable Continue");
  await page.waitForFunction(() => {
    const s = window.__TGG_WORLD__?.session;
    return s?.debugPose().scene === 'scene-neighborhood' && s.debugDriveState().canDrive;
  }, null, { timeout: 65000 });
  if (await skip.isVisible()) await skip.dispatchEvent('click');
  assert.ok(Math.abs((await observe()).vehicle.x - parking.x) < .1, 'The isolated SC-9 Continue checkpoint must restore exactly');

  if(process.env.TGG_HIGHWAY_MOBILE==='1'){
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.graphics().profile),'mobile-low');
  }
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
  if (await skip.isVisible()) await skip.dispatchEvent('click');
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
  if(process.env.TGG_HIGHWAY_MOBILE==='1') await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
  await page.evaluate(hour=>window.__TGG_WORLD__.session.debugSetHour(hour),process.env.TGG_HIGHWAY_NIGHT==='1'?21:11.4);
  const interstate = await capture('02-driver-on-i77-north');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY), sentinel);
  assert.deepEqual(errors, [], 'No script or shader errors');
  await writeFile(join(out, 'receipt.json'), JSON.stringify({
    approach, entry, merged, interstate, maxLaneError, profile:await page.evaluate(()=>window.__TGG_WORLD__.session.graphics().profile), unchangedRegularSave: true, errors,
  }, null, 2));
  console.log('PASS: normal inputs crossed Exit 65 and joined the I-77 northbound lane');
  if (process.env.TGG_VERIFY_CHESTER_COURT === '1') {
    await page.context().close();
    const courtMemory = new Map();
    assert.ok(writeSave(withWorldPosition(career, {
      version:1, sceneId:'scene-neighborhood', mode:'foot',
      player:{x:CHESTER_COURT.x,y:.08,z:CHESTER_COURT.z,heading:0},
      vehicle:{...parking,id:'family-sedan'},seatId:null,
    }), {getItem:k=>courtMemory.get(k),setItem:(k,v)=>courtMemory.set(k,v)}).ok);
    const court=await browser.newPage({viewport:{width:920,height:560},reducedMotion:'reduce',
      storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
        {name:'tgg-world:qa:family-house:saves:v1',value:courtMemory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
      ]}]}});
    court.on('pageerror',e=>errors.push(e.message));
    await court.goto(url.href,{waitUntil:'domcontentloaded'});
    await court.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
    await court.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood',null,{timeout:65000});
    await court.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(13));
    const skipCourt= court.locator('.w-cinema:not([hidden]) .w-cinema-skip');
    if(await skipCourt.isVisible())await skipCourt.dispatchEvent('click');
    const setup=court.getByRole('button',{name:'Play 3v3',exact:true});
    for(let attempt=0;attempt<7&&!await setup.isVisible();attempt++){
      await court.keyboard.press('e');await court.waitForTimeout(700);
    }
    await setup.dispatchEvent('click',{},{timeout:15000});
    const live=court.locator('dialog.s4-live-3d[open]');
    await live.waitFor({timeout:15000});
    await live.getByRole('img',{name:'Overhead pickup court'}).focus();
    await court.keyboard.press('j');
    await court.keyboard.down('Space');
    await court.waitForTimeout(420);
    await court.keyboard.up('Space');
    await court.waitForFunction(()=>Number(document.querySelector('[data-streetball-board]')?.dataset.dribbleCooldown)>=0);
    const status=await live.locator('.s4-readout').innerText();
    assert.match(status,/Shot clock/);
    await court.screenshot({path:join(out,'03-chester-park-3v3.png')});
    await live.getByRole('button',{name:'Leave court',exact:true}).dispatchEvent('click');
    await live.waitFor({state:'hidden',timeout:12000});
    assert.equal(await court.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
    assert.deepEqual(errors,[]);
    await writeFile(join(out,'court-receipt.json'),JSON.stringify({match:'3v3',status,returnedToFreeRoam:true,unchangedRegularSave:true},null,2));
    console.log('PASS: Chester 3v3 opens in the live 3D court, accepts play inputs and returns to free roam');
  }
} finally { await browser.close(); }
