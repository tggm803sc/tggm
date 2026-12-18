/** Prove both public export entry points on a disposable localhost build. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { changeRoom, FAMILY_BUILD_UNIT, PRO_ROOM_FORMAT } from '../src/world/life/furniture-room.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { describeGLB } from '../src/world/studio/glb.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = new URL(process.argv[2]);
const out = process.argv[3];
assert.ok(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname));
await mkdir(out, { recursive: true });
const view = { width: 960, height: 640 };
const base = createCareerSave({
  profile: createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'GLB QA' }), backgroundId: 'graft', careerId: 'producer' }).profile,
}).save;
const placed = changeRoom(base, {
  format: PRO_ROOM_FORMAT, unit: FAMILY_BUILD_UNIT,
  items: [{ id: 'saved-tv', catalogId: 'flat-screen-tv', x: -2.25, z: 6.25, rotation: 180 }],
}, { unit: FAMILY_BUILD_UNIT });
assert.ok(placed.ok, placed.reason);
const snapshot = save => {
  const data = new Map();
  assert.ok(writeSave(save, { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) }).ok);
  return data.get(SAVE_KEY);
};
const qaKey = 'tgg-world:qa:family-house:saves:v1';
const storageState = save => ({ cookies: [], origins: [{ origin: url.origin, localStorage: [
  { name: qaKey, value: snapshot(save) }, { name: SAVE_KEY, value: 'real-career-sentinel' },
] }] });
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const browserErrors = [];
const inspect = bytes => {
  const summary = describeGLB(bytes);
  assert.ok(summary.ok, summary.errors?.join(', '));
  const len = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len)));
  return { names: doc.nodes.map(node => node.name), summary };
};
const readBlob = async (page, handle) => page.evaluate(async handle => {
  const file = typeof handle === 'string'
    ? await (await fetch(handle)).blob()
    : await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('unreal'))
      .getFileHandle(handle.filename)).getFile();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}, handle);
const receive = async (page, label, filename, evidenceName) => {
  await page.getByRole('button', { name: label, exact: true }).press('Enter');
  const link = page.getByRole('link', { name: 'Download ' + filename, exact: true });
  await link.waitFor({ timeout: 90000 });
  assert.equal(await link.getAttribute('download'), filename);
  const bytes = Buffer.from(await readBlob(page, await link.getAttribute('href')), 'base64');
  await writeFile(join(out, evidenceName || filename), bytes);
  return inspect(bytes);
};
const errorCheck = page => page.on('pageerror', e => browserErrors.push(e.message));

try {
  const native = await browser.newContext({ acceptDownloads: true, viewport: view, storageState: storageState(placed.save) });
  // A real Chromium filesystem handle in private origin storage replaces only
  // the native OS chooser. No arbitrary checkout writes in a browser test.
  await native.addInitScript(() => {
    window.showDirectoryPicker = async ({ mode }) => {
      if (mode !== 'readwrite') throw new Error('The export picker must request an explicit write grant.');
      const storage = await navigator.storage.getDirectory();
      return storage.getDirectoryHandle('unreal', { create: true });
    };
  });
  const launcher = await native.newPage();
  errorCheck(launcher);
  const launcherUrl = new URL(url);
  launcherUrl.searchParams.set('unrealExport', '1');
  await launcher.goto(launcherUrl.href);
  await launcher.getByRole('heading', { name: 'Export Scene / Car to Unreal (.glb)' }).waitFor();
  const before = await launcher.evaluate(key => localStorage.getItem(key), qaKey);
  const house = await receive(launcher, 'Export Chester Family House', 'chester-family-house.glb');
  assert.ok(house.names.includes('bought:saved-tv'));
  assert.ok(!house.names.includes('chester-connected-world'));
  await launcher.getByRole('button', { name: 'Choose Unreal export folder' }).press('Enter');
  await launcher.getByText('Unreal folder selected. Choose a model to save there.').waitFor();
  await launcher.getByRole('button', { name: 'Export Meridian Horizon' }).press('Enter');
  await launcher.getByText('Saved meridian-horizon.glb in the selected Unreal folder.').waitFor({ timeout: 90000 });
  const carBytes = Buffer.from(await readBlob(launcher, { filename: 'meridian-horizon.glb' }), 'base64');
  await writeFile(join(out, 'meridian-horizon.glb'), carBytes);
  const car = inspect(carBytes);
  for (const corner of ['lf', 'rf', 'lr', 'rr']) assert.ok(car.names.includes('performance-sedan-wheel-' + corner + '-spin'));
  assert.ok(car.names.includes('horizon-status-screen'));
  assert.ok(!car.names.includes('vehicle-contact-shadow'));
  assert.ok(!car.names.includes('brake-spill'));
  assert.equal(await launcher.evaluate(key => localStorage.getItem(key), qaKey), before);
  await native.close();

  const stage = withWorldPosition(base, { version: 1, sceneId: 'scene-family-home', mode: 'foot',
    player: { x: -1, y: 0, z: 4.55, heading: 0 }, vehicle: null, seatId: null });
  const gameplay = await browser.newContext({ acceptDownloads: true, viewport: view, storageState: storageState(stage) });
  const page = await gameplay.newPage();
  errorCheck(page);
  await page.goto(url.href);
  await page.getByRole('button', { name: /^Continue(?:\s|$)/i }).first().press('Enter');
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.sceneName === 'family-home', null, { timeout: 75000, polling: 100 });
  await page.evaluate(([x, z]) => {
    const session = window.__TGG_WORLD__.session;
    session.applyProfile('mobile-low');
    session.skipCinematic?.();
    session.debugTeleport(x, z, 0);
  }, [-1, 4.55]);
  await page.keyboard.press('b');
  const build = page.getByRole('dialog', { name: /Chester Family House .* Build and Buy/ });
  await build.getByLabel('Furniture catalog', { exact: true }).selectOption('flat-screen-tv');
  await build.getByRole('button', { name: '2D Floor Plan', exact: true }).click();
  await build.getByRole('button', { name: 'Grid -2.25, 6.25', exact: true }).press('Enter');
  await build.getByRole('button', { name: 'Place / move', exact: true }).press('Enter');
  const snapshotBefore = await page.evaluate(key => localStorage.getItem(key), qaKey);
  await build.getByRole('button', { name: 'Export Scene / Car to Unreal (.glb)', exact: true }).press('Enter');
  const draft = await receive(page, 'Export Chester Family House', 'chester-family-house.glb', 'chester-build-buy-draft.glb');
  assert.ok(draft.names.some(name => name?.startsWith('bought:')), 'export includes the staged TV');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), qaKey), snapshotBefore);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY), 'real-career-sentinel');
  await page.getByRole('button', { name: 'Close export' }).press('Enter');
  assert.ok(await build.isVisible(), 'export returns to the open Build / Buy draft');
  assert.deepEqual(browserErrors, []);
  console.log('PASS launcher export, GLB download and directory writes, saved Chester scene, Meridian Horizon, and live Build / Buy draft');
} finally {
  await browser.close();
}
