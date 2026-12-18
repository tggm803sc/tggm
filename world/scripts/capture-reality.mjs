/**
 * Matched fixed-camera evidence captures for the Reality Engine.
 *
 * Usage:
 *   node scripts/capture-reality.mjs <baseUrl> <prefix> <outDir>
 *
 * Example:
 *   node scripts/capture-reality.mjs http://127.0.0.1:5175/world.html#debug before ../screenshots
 *
 * Every frame is pinned to an hour, entered through the game's own scene
 * loader, and posed with `debugObserve`. This is staging for a pixel comparison,
 * not a gameplay run: no game state is written and nothing is teleported except
 * the observation camera. Run the identical script against the baseline build
 * and the branch build to get a matched pair.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:5175/world.html#debug';
const prefix = process.argv[3] || 'after';
const outDir = path.resolve(process.argv[4] || path.join(process.cwd(), '..', 'screenshots'));
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(60000);
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));

await page.goto(base, { waitUntil: 'domcontentloaded' });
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
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 45000 });
await page.waitForTimeout(3000);
await page.evaluate(() => window.__TGG_WORLD__.enterScene('scene-district'));
await page.waitForTimeout(2500);

async function shot(name, { hour, player, camera }) {
  await page.evaluate((h) => window.__TGG_WORLD__.session.debugSetHour(h), hour);
  await page.waitForTimeout(700);
  if (player) {
    await page.evaluate((spot) => window.__TGG_WORLD__.session.debugTeleport(spot.x, spot.z, spot.heading || 0), player);
    await page.waitForTimeout(500);
  }
  const applied = await page.evaluate((pose) => window.__TGG_WORLD__.session.debugObserve(pose), camera);
  await page.waitForTimeout(900);
  const file = path.join(outDir, `${prefix}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('SAVED', file, JSON.stringify(applied));
}

// Warm-up: the first frames after a scene load can still be settling, so this
// pose is applied and discarded before the evidence frames start.
await shot('warmup', {
  hour: 12,
  player: { x: -40, z: -92, heading: 0 },
  camera: { x: -40, y: 2.4, z: -92, tx: -40, ty: 9, tz: -84 },
});
await page.waitForTimeout(1500);

// 1. The Current's north elevation from the cross street. The avenue arcade
//    does not reach this face, so the window surrounds, sills, lintels, mullions
//    and cornice brackets are all readable at once.
await shot('facade-day', {
  hour: 12,
  player: { x: -40, z: -92, heading: 0 },
  camera: { x: -40, y: 2.4, z: -92, tx: -40, ty: 9, tz: -84 },
});

// 2. The same view at hour 9, the wettest hour this save's weather seed
//    produces (0.27): damp asphalt and the first ripples on the road.
await shot('facade-rain', {
  hour: 9,
  player: { x: -40, z: -92, heading: 0 },
  camera: { x: -40, y: 2.4, z: -92, tx: -40, ty: 9, tz: -84 },
});

// 3. The carriageway in the storm, framed at road level: wet asphalt, standing
//    water and the rain ripples the Reality Engine adds.
await shot('avenue-wet', {
  hour: 9,
  player: { x: 0, z: -70, heading: 0 },
  camera: { x: 1.6, y: 1.5, z: -76, tx: 0, ty: 0.05, tz: -56 },
});

// 4. Down the avenue at dusk, for the full block and the skyline.
await shot('avenue-dusk', {
  hour: 18.5,
  player: { x: 0, z: -96, heading: 0 },
  camera: { x: 0, y: 2.2, z: -92, tx: 0, ty: 6, tz: 30 },
});

// 5. Night, looking at the same elevation as frame 1, with the windows lit.
await shot('facade-night', {
  hour: 22,
  player: { x: -40, z: -92, heading: 0 },
  camera: { x: -40, y: 2.4, z: -92, tx: -40, ty: 9, tz: -84 },
});

await browser.close();
