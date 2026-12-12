/**
 * Evidence captures for the real-geography scenes.
 *
 * Usage:
 *   node scripts/capture-real-cities.mjs <baseUrl> <prefix> <outDir> [geo|nogeo]
 *
 * With `nogeo` it sets `window.__TGG_GEO__ = false` before any scene loads, so
 * the same build renders without the real-city fabric. That gives an honest
 * matched pair: identical code, identical camera, one flag apart.
 *
 * It also prints real scene statistics (draw calls, triangles, geometries) from
 * the live renderer, so the numbers in the report are measured, not estimated.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:5175/world.html#debug';
const prefix = process.argv[3] || 'after';
const outDir = path.resolve(process.argv[4] || path.join(process.cwd(), '..', 'screenshots'));
const mode = process.argv[5] || 'geo';
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(90000);
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
page.on('console', (message) => {
  if (message.type() === 'error') console.log('CONSOLE', message.text().slice(0, 160));
});

await page.goto(base, { waitUntil: 'domcontentloaded' });
if (mode === 'nogeo') await page.evaluate(() => { window.__TGG_GEO__ = false; });

await page.getByRole('button', { name: /^start a new life/i }).first().click();
await page.getByLabel('Character name').first().fill('Reality QA');
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.locator('.w-card-choice').first().click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.getByRole('button', { name: /^start career$/i }).first().click();
await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
await page.waitForTimeout(2500);

async function stats() {
  return page.evaluate(() => {
    const scene = window.__TGG_WORLD__?.session?.scene
      || window.__TGG_WORLD__?.session?.renderer?.scene
      || null;
    const graphics = window.__TGG_WORLD__?.graphics?.();
    return { graphics, hasScene: Boolean(scene) };
  });
}

async function enter(sceneId) {
  await page.evaluate((id) => window.__TGG_WORLD__.enterScene(id), sceneId);
  await page.waitForTimeout(6000); // load + real-data fetch + fabric build
}

async function shot(name, { hour, player, camera }) {
  await page.evaluate((h) => window.__TGG_WORLD__.session.debugSetHour(h), hour);
  await page.waitForTimeout(600);
  if (player) {
    await page.evaluate((spot) => window.__TGG_WORLD__.session.debugTeleport(spot.x, spot.z, spot.heading || 0), player);
    await page.waitForTimeout(500);
  }
  await page.evaluate((pose) => window.__TGG_WORLD__.session.debugObserve(pose), camera);
  await page.waitForTimeout(1000);
  const file = path.join(outDir, `${prefix}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('SAVED', file);
}

// Chester: the neighbourhood street with the real town behind it, and a high
// shot over the block so the fabric is visible in one frame.
await enter('scene-neighborhood');
await shot('chester-street', {
  hour: 15,
  player: { x: -1.4, z: 10.4, heading: 0 },
  camera: { x: -1.4, y: 2.2, z: 36, tx: -2, ty: 6, tz: -70 },
});
await shot('chester-aerial', {
  hour: 12,
  camera: { x: 0, y: 44, z: 8, tx: 0, ty: 0, tz: -96 },
});

// 721 East: the courtyard, then the rooftop looking out over real Charlotte.
await enter('scene-apartments');
await shot('apartments-courtyard', {
  hour: 16,
  player: { x: -6, z: 9, heading: 0 },
  camera: { x: -7, y: 1.75, z: 13, tx: 6, ty: 4, tz: -14 },
});
await shot('apartments-rooftop', {
  hour: 18,
  player: { x: 2, z: -10, heading: 0 },
  camera: { x: 2, y: 10.5, z: -6, tx: 0, ty: 3, tz: 95 },
});

// I-77: driver's eye at the Rock Hill end, and the corridor from the verge.
await enter('scene-corridor');
await shot('interstate-drive', {
  hour: 14,
  player: { x: 6.6, z: 120, heading: 0 },
  camera: { x: 6.6, y: 2.3, z: 120, tx: 6.6, ty: 3.4, tz: 330 },
});
await shot('interstate-verge', {
  hour: 14,
  camera: { x: -70, y: 42, z: 210, tx: 16, ty: 0, tz: 520 },
});
await shot('interstate-verge-low', {
  hour: 14,
  camera: { x: -34, y: 6.5, z: 300, tx: 16, ty: 1.5, tz: 470 },
});

const measured = await stats();
console.log('GRAPHICS', JSON.stringify(measured));
await browser.close();
