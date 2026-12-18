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
const { save } = createCareerSave({ profile: { id: 'unc-charlotte-qa', name: 'Jordan QA', careerId: 'producer' } });
const base = { ...save, settings: { ...save.settings, displayProfile: 'mobile', sound: false }, world: {
  ...save.world, entry: { ...save.world.entry, stage: 'chester', vehicleId: 'family-sedan', starterGaragePending: false },
} };
const fixture = new Map();
const regular = 'unc-charlotte-normal-career-sentinel';
assert.ok(writeSave(withWorldPosition(base, { version: 1, sceneId: 'scene-district', mode: 'foot',
  player: { x: 81.25, z: 101.1, y: .22, heading: -Math.PI/2 }, vehicle: null, seatId: null,
}), { getItem: key => fixture.get(key), setItem: (key, value) => fixture.set(key, value) }).ok);

const browser = await chromium.launch({ executablePath: process.env.TGG_CHROME, args: [
  '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
] });
const page = await browser.newPage({ viewport: { width: 884, height: 498 }, storageState: {
  cookies: [], origins: [{ origin: url.origin, localStorage: [
    { name: 'tgg-world:qa:family-house:saves:v1', value: fixture.get(SAVE_KEY) },
    { name: SAVE_KEY, value: regular },
  ] }],
} });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
async function shot(file) {
  const rendered = await page.evaluate(() => window.__TGG_WORLD__.session.captureFrame());
  assert.ok(rendered?.startsWith('data:image/png;base64,'));
  await writeFile(out + '/' + file + '.png', Buffer.from(rendered.split(',')[1], 'base64'));
}
try {
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const resume = page.getByRole('button', { name: /^Continue(?:\s|$)/i }).first();
  await resume.waitFor({ state: 'attached', timeout: 70000 });
  await resume.dispatchEvent('click');
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.sceneName === 'district', null, { timeout: 90000, polling: 100 });
  await page.locator('.w-loadscreen').waitFor({ state: 'hidden', timeout: 60000 });
  const initial = await page.evaluate(() => {
    const s = window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low'); s.skipCinematic?.(); s.debugSetHour(14); s.setTimeOfDay('day');
    return s.debugState.player;
  });
  assert.ok(Math.hypot(initial.x-81.25,initial.z-101.1)<.25,JSON.stringify(initial));
  const captured = await page.evaluate(({x,z}) => {
    const session=window.__TGG_WORLD__.session;
    return {
      plaza:session.debugWalkProbe({x,z,heading:-Math.PI/2,speed:2.4,seconds:3.4}),
      lobby:session.debugWalkProbe({x:69.9,z:96,heading:Math.PI,speed:2.4,seconds:2.6}),
      field:session.debugWalkProbe({x:75.54,z:102.5,heading:0,speed:2.4,seconds:4.65}),
    };
  }, initial);
  assert.ok(!captured.plaza.blocked && captured.plaza.x<74,JSON.stringify(captured));
  assert.ok(!captured.lobby.blocked && captured.lobby.z<91 && Math.abs(captured.lobby.y-.244)<.025,JSON.stringify(captured));
  assert.ok(!captured.field.blocked && captured.field.z>112 && Math.abs(captured.field.y-.155)<.025,JSON.stringify(captured));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:77.8,y:5.98,z:104.3,tx:69.9,ty:1.4,tz:92.6}));
  await shot('unc-charlotte-belk-plaza-and-arts');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:78.8,y:7.9,z:108.1,tx:70.1,ty:1.5,tz:117.9}));
  await shot('unc-charlotte-practice-field');
  assert.equal(await page.evaluate(k => localStorage.getItem(k), SAVE_KEY), regular);
  assert.deepEqual(errors, []);
  await writeFile(out + '/receipt.json', JSON.stringify({ initial, captured, regularSaveUntouched: true, errors }, null, 2));
} finally {
  await browser.close();
}
