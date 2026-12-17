/**
 * Real Chromium, no save or pose manipulation in acceptance mode. Camera-only
 * shots are separate from gameplay proof. Run against an isolated localhost build.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
const mode = process.argv[3] || 'play';
const out = process.env.TGG_EVIDENCE_DIR || 'artifacts/chapter-one-house';
assert(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a separate loopback server only');
assert(['play', 'captures'].includes(mode));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const canonical = 'tgg-world:saves:v1';
const sentinel = 'regular-career-must-not-change';
const play = mode === 'play';
const portrait = play && process.env.TGG_FAMILY_VIEWPORT === 'portrait';
const page = await browser.newPage({
  viewport: portrait ? { width: 390, height: 844 } : { width: 720, height: 440 },
  hasTouch: play, isMobile: play,
  storageState: { cookies: [], origins: [{ origin: base.origin,
    localStorage: [{ name: canonical, value: sentinel }] }] },
});
const cdp = await page.context().newCDPSession(page);
await page.emulateMedia({ reducedMotion: 'reduce' });
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const prompt = page.locator('.w-prompt-label');
const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
const entry = () => page.evaluate(() => window.__TGG_WORLD__.save.world.entry);
const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const checkScene = scene => page.waitForFunction(value => window.__TGG_WORLD__?.session.debugPose().scene === value, scene);
const skip = async () => {
  const skipButton = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skipButton.isVisible()) await skipButton.click();
};
const evidence = [];
async function record(name, value = {}) {
  evidence.push({ name, ...value });
  console.log(name, JSON.stringify(value));
}
async function walk(x, z, name, radius = .52) {
  let sent = false;
  const until = Date.now() + 75000;
  try {
    while (Date.now() < until) {
      await skip();
      const { player: p } = await pose();
      const dx = x - p.x, dz = z - p.z, gap = Math.hypot(dx, dz);
      if (gap <= radius) {
        await record('Walk ' + name, { x: p.x, z: p.z });
        return;
      }
      const a = p.yaw + p.orbitYaw;
      const strength = Math.max(.42, Math.min(1, gap * .75));
      const vx = (-dx * Math.cos(a) + dz * Math.sin(a)) * strength / gap;
      const vy = -(dx * Math.sin(a) + dz * Math.cos(a)) * strength / gap;
      const rect = await page.locator('.w-stick').boundingBox();
      if (!rect) throw new Error('No touch joystick in gameplay');
      await cdp.send('Input.dispatchTouchEvent', {
        type: sent ? 'touchMove' : 'touchStart',
        touchPoints: [{ id: 1, x: rect.x + rect.width * (.5 + .38 * vx), y: rect.y + rect.height * (.5 + .38 * vy) }],
      });
      sent = true;
      await paint();
    }
    throw new Error('Blocked at ' + name + ': ' + JSON.stringify(await pose()));
  } finally {
    if (sent) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}
async function interact(re, name) {
  await page.waitForFunction(source => new RegExp(source, 'i').test(document.querySelector('.w-prompt-label')?.textContent || ''), re.source, { timeout: 20000 });
  await record('Interact ' + name, { prompt: await prompt.textContent() });
  await page.locator('.w-touch-btn.interact').tap();
}
async function newLife() {
  console.log('Opening Game', base.href);
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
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
  console.log('Waiting for Chester rendering');
  await checkScene('scene-family-home');
  await skip();
}
async function resume(scene, { saveFirst = true } = {}) {
  if (saveFirst) {
    await page.getByRole('button', { name: /^pause/i }).first().click();
    await page.getByRole('button', { name: /save career/i }).click();
    await page.getByText('Career saved.', { exact: true }).waitFor();
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^continue(?:\s|$)/i }).first().click();
  await checkScene(scene);
  await paint();
}
async function capture(name, cam) {
  const [x,y,z,tx,ty,tz] = cam;
  await page.evaluate(p => window.__TGG_WORLD__.session.debugObserve(p), { x,y,z,tx,ty,tz });
  await paint();
  await paint();
  const info = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
  assert(info.perf.drawCalls > 10, 'No rendered scene');
  await page.screenshot({ path: join(out, name + '.png'), animations: 'disabled' });
  await record(name, { scene: info.sceneId, draws: info.perf.drawCalls, camera: cam, viewport: page.viewportSize() });
}
try {
  await newLife();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), canonical), sentinel, 'Build must use the separate QA save key');
  if (play) {
    await interact(/get out of bed/, 'wake up in bed');
    await page.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
    // Real capsule/doors; no scene or pose writes. Walk from the bed to the
    // kitchen by the bedroom door, living passage and the south kitchen aisle.
    await walk(-4.8,-3.03,'bedroom aisle',.45);
    await walk(-1.5,-3,'through bedroom door',.55);
    await page.waitForFunction(() => {
      const leaf = window.__TGG_WORLD__.session.debugDoorStates().find(door => door.id === 'chester-player-bedroom');
      return leaf?.solid && leaf.open >= .95 && Math.abs(leaf.z + 2.12) < .02;
    });
    const crossing = await pose();
    assert(crossing.camera.y <= 2.03, 'The follow camera must stay below the bedroom header when crossing');
    await page.screenshot({ path: join(out, 'bedroom-door-crossing.png') });
    await record('Bedroom leaf swung clear, and the follow camera stayed below the header', { camera: crossing.camera });
    for (const [x,z,name,radius] of [
      [-1.5,-1,'north hall',.55],
      [-1.6,1.5,'south hall',.55], [-1.6,2.8,'living opening',.48],
      [-1.6,4.2,'living room',.52], [2.5,5.7,'kitchen approach',.55],
      [4.0,5.7,'kitchen doorway',.52], [4.4,3.6,'family table',.50],
    ]) await walk(x,z,name,radius);
    await page.waitForFunction(() =>
      window.__TGG_WORLD__.session.debugDoorStates()
        .some(door => door.id === 'chester-player-bedroom' && door.open <= .05));
    await record('Bedroom leaf closed after Jordan cleared it');
    await interact(/talk to your mother/, 'family goodbye');
    await page.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('family'));
    for (const [x,z,name,radius] of [[4.1,5.6,'kitchen exit',.50],[2.5,5.65,'living return',.43],[1.8,5.92,'entry shelf',.38]]) {
      await walk(x,z,name,radius);
    }
    await interact(/pick up your studio notebook and car keys/, 'take notebook and keys');
    await page.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.chapterOneKit === true);
    await resume('scene-family-home');
    assert.equal((await entry()).chapterOneKit, true);
    assert.equal((await entry()).movingDay.done.filter(value => value === 'family').length, 1);
    await walk(.15,5.9,'front door approach',.56);
    await walk(0,6.35,'front door',.38);
    await interact(/open the front door/, 'step outside');
    await checkScene('scene-neighborhood');
    await resume('scene-neighborhood', { saveFirst: false });
    assert.equal((await pose()).mode, 'foot');
    await record('Automatic porch checkpoint survives immediate reload');
    const drive = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
    const parked = await drive();
    assert.equal(parked.x, -5.6);
    assert.equal(parked.z, 9.6);
    assert.equal(await page.evaluate(() => window.__TGG_WORLD__.session.debugVehicle().id), 'family-sedan');
    await walk(-3.75,10.7,'outside driveway',.45);
    await interact(/(?:get in your car|(?:load|drive).*(?:car|home))/, 'starter car');
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
    assert((await entry()).movingDay.done.includes('leave'));
    const before = await drive();
    await resume('scene-neighborhood');
    await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
    const after = await drive();
    assert(Math.hypot(before.x-after.x,before.z-after.z) < .3, 'Continue lost the driveway checkpoint');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), canonical), sentinel);
    await page.screenshot({ path: join(out, 'continue-in-starter-car.png') });
    await record('Body, doors, scene, selected car and all three Continue checkpoints passed', { after, regularSaveUnchanged: true });
  } else {
    // Camera-only reference captures. Hide overlays without hiding the actual
    // canvas or changing gameplay/lighting geometry.
    await page.addStyleTag({ content: '.w-hud,.w-overlay-host,.w-cinema,.w-touch,.w-radar,.w-map,.w-photo-overlay,.tgg-scene-card{visibility:hidden!important}' });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.evaluate(() => window.__TGG_WORLD__.session.debugSetHour(9.5));
    for (const [name, shot] of [
      ['01-bedroom',[-3.72,1.54,-1.12,-6.78,1.0,-5.25]],
      ['02-living-room',[1.85,1.59,5.70,-6.8,1.13,5.25]],
      ['03-kitchen',[3.95,1.60,6.14,7.23,1.10,2.41]],
      ['04-front-porch',[10.2,2.32,20.2,-1.14,1.61,7.62]],
    ]) await capture(name, shot);
    await page.evaluate(() => window.__TGG_WORLD__.session.debugSetDoor('chester-player-bedroom', 1));
    await capture('07-bedroom-door-fully-open', [-4.38,1.72,-.99,-4.05,1.12,-5.38]);
    await page.evaluate(() => {
      const w=window.__TGG_WORLD__, s=w.session;
      // Keep baseline and candidate street angles identical; this is not the playthrough.
      const staged = structuredClone(w.save);
      staged.world.entry.stage = 'chester';
      delete staged.world.entry.starterGaragePending;
      s.syncSave(staged);
      s.enterScene('scene-neighborhood');
      s.debugSetHour(9.5);
    });
    await capture('05-chester-street', [15.4,2.55,19.4,-8.0,1.65,13.7]);
    await capture('06-horizon-in-driveway', [-1.55,1.47,13.0,-5.37,.67,9.65]);
  }
  assert.deepEqual(errors, [], 'Uncaught browser errors');
} catch (error) {
  await page.screenshot({ path: join(out, 'failure.png') }).catch(() => {});
  await record('Blocked', { message: error.message, pose: await pose().catch(() => null),
    prompt: await prompt.textContent({ timeout: 2000 }).catch(() => null), errors });
  throw error;
} finally {
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ mode, evidence }, null, 2));
  await browser.close();
}
