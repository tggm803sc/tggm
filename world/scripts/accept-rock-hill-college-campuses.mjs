import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address, out] = process.argv.slice(2);
const url = new URL(address);
assert.equal(url.protocol, 'http:');
assert.equal(url.hostname, '127.0.0.1');
await mkdir(out, { recursive: true });
const { save } = createCareerSave({ profile: { id: 'rock-hill-qa', name: 'Jordan QA', careerId: 'producer' } });
const base = { ...save, settings: { ...save.settings, displayProfile: 'mobile', sound: false }, world: {
  ...save.world, entry: { ...save.world.entry, stage: 'chester', vehicleId: 'family-sedan', starterGaragePending: false },
} };
const fixture = new Map(), regular = 'rock-hill-campus-normal-career-sentinel';
const touch = process.env.TGG_INPUT === 'touch';
const start = touch
  ? { x: -73, z: 558.95, heading: Math.PI / 2 }
  : { x: -37, z: 561.05, heading: -Math.PI / 2 };
const reachedApron = touch ? -43 : -65;
assert.ok(writeSave(withWorldPosition(base, { version: 1, sceneId: 'scene-corridor', mode: 'vehicle',
  player: { ...start, y: .08 }, vehicle: { id: 'family-sedan', ...start }, seatId: 'driver',
}), { getItem: key => fixture.get(key), setItem: (key, value) => fixture.set(key, value) }).ok);
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROME, args: [
  '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
] });
const page = await browser.newPage({ viewport: { width: 850, height: 480 }, hasTouch: touch, isMobile: touch,
  storageState: { cookies: [], origins: [{ origin: url.origin, localStorage: [
    { name: 'tgg-world:qa:family-house:saves:v1', value: fixture.get(SAVE_KEY) },
    { name: SAVE_KEY, value: regular },
  ] }] },
});
const messages = [];
page.on('pageerror', error => messages.push(error.message));
async function shot(name) {
  const frame = await page.evaluate(() => window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,'));
  await writeFile(out + '/' + name + '.png', Buffer.from(frame.split(',')[1], 'base64'));
}
const timeout = { timeout: 90000, polling: 100 };
try {
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const resume = page.getByRole('button', { name: /^Continue(?:\s|$)/i }).first();
  await resume.waitFor({ state: 'attached', timeout: 70000 });
  await page.bringToFront();
  await resume.click({ force: true });
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive, null, timeout);
  await page.locator('.w-loadscreen').waitFor({ state: 'hidden', timeout: 60000 });
  const initial = await page.evaluate(() => {
    const s = window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low'); s.skipCinematic?.(); s.debugSetHour(14);
    return s.debugDriveState();
  });
  assert.ok(Math.abs(initial.x - start.x) < 1 && Math.abs(initial.z - start.z) < .3, JSON.stringify(initial));
  await page.locator('canvas').first().waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const stick = touch ? await page.locator('.w-stick').boundingBox() : null;
  if (touch) {
    assert.ok(stick, 'touch drive stick visible');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart',
      touchPoints: [{ id: 1, x: stick.x + stick.width * .5, y: stick.y + stick.height * .08 }] });
  } else {
    await page.keyboard.down('w');
  }
  let arrival;
  try {
    arrival = await page.evaluate(({ touch, reachedApron }) => {
      const s = window.__TGG_WORLD__.session;
      for (let i = 0; i < 330; i++) {
        s.debugTick(1 / 60);
        const { x } = s.debugDriveState();
        if (touch ? x > reachedApron : x < reachedApron) break;
      }
      return s.debugDriveState();
    }, { touch, reachedApron });
  } finally {
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.keyboard.up('w');
  }
  assert.ok((touch ? arrival.x > -43 && arrival.x < -36 : arrival.x < -65 && arrival.x > -72)
    && Math.abs(arrival.z - start.z) < .40, JSON.stringify(arrival));
  await shot('campus-connector-drive');
  const lobbies = await page.evaluate(() => {
    const s=window.__TGG_WORLD__.session;
    return {
      winthrop:s.debugWalkProbe({x:-73,z:555.8,heading:Math.PI,speed:2.4,seconds:2.8}),
      yorkTech:s.debugWalkProbe({x:-55,z:564.4,heading:0,speed:2.4,seconds:3.0}),
      crosswalk:s.debugWalkProbe({x:-62,z:555.8,heading:0,speed:2.4,seconds:3.5})
    };
  });
  assert.ok(!lobbies.winthrop.blocked && lobbies.winthrop.z < 550 && Math.abs(lobbies.winthrop.y-.115)<.023,JSON.stringify(lobbies));
  assert.ok(!lobbies.yorkTech.blocked && lobbies.yorkTech.z > 571 && Math.abs(lobbies.yorkTech.y-.115)<.023,JSON.stringify(lobbies));
  assert.ok(!lobbies.crosswalk.blocked&&lobbies.crosswalk.z>564,JSON.stringify(lobbies));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:-61,y:6,z:558.7,tx:-73,ty:3.0,tz:548.7}));
  await shot('winthrop-tillman-courtyard');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:-68,y:5,z:560,tx:-55,ty:1.9,tz:572}));
  await shot('york-tech-learning-commons');
  assert.equal(await page.evaluate(k => localStorage.getItem(k), SAVE_KEY), regular);
  assert.deepEqual(messages, []);
  await writeFile(out + '/receipt.json', JSON.stringify({ input: touch ? 'touch return' : 'keyboard outbound', initial, arrival, lobbies, regularSaveUntouched: true, errors: messages }, null, 2));
} finally {
  await browser.close();
}
