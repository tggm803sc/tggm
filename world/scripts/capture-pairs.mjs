/**
 * Fixed-camera evidence captures.
 *
 * Usage: node scripts/capture-pairs.mjs <baseUrl> <prefix>
 * Example: node scripts/capture-pairs.mjs http://127.0.0.1:5173/world.html#debug after
 *
 * The hour is pinned to 10:00 before every frame, and every scene is entered
 * through the game's own scene loader. debugTeleport/debugObserve are used only
 * to stage a camera; this script does not claim to be a gameplay run.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:5173/world.html#debug';
const prefix = process.argv[3] || 'capture';
const outDir = path.resolve(process.cwd(), '..', 'screenshots');
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(45000);

await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /^start a new life/i }).first().click();
await page.getByLabel('Character name').first().fill('Evidence QA');
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.locator('.w-card-choice').first().click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.getByRole('button', { name: /^start career$/i }).first().click();
await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 30000 });
await page.waitForTimeout(2500);

async function shot(name, { sceneId, player, camera }) {
  await page.evaluate((id) => {
    if (window.__TGG_WORLD__.session.debugPose().scene !== id) {
      window.__TGG_WORLD__.session.enterScene(id);
    }
  }, sceneId);
  await page.waitForTimeout(1400);
  await page.evaluate((hour) => window.__TGG_WORLD__.session.debugSetHour(hour), 10);
  await page.waitForTimeout(500);
  await page.evaluate((spot) => {
    window.__TGG_WORLD__.session.debugTeleport(spot.x, spot.z, spot.heading || 0);
  }, player);
  await page.waitForTimeout(600);
  const applied = await page.evaluate((pose) => window.__TGG_WORLD__.session.debugObserve(pose), camera);
  console.log(name, JSON.stringify(applied));
  await page.waitForTimeout(900);
  const file = path.join(outDir, `${prefix}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('SAVED', file);
}

await shot('kitchen', {
  sceneId: 'scene-family-home',
  player: { x: 0, z: 0, heading: 0 },
  camera: { x: 9.0, y: 1.75, z: 6.35, tx: 3.2, ty: 0.9, tz: 5.05 },
});

await shot('2b-living', {
  sceneId: 'scene-apartments',
  player: { x: 12, z: -0.4, heading: 0 },
  camera: { x: 17.2, y: 1.6, z: 6.9, tx: 8.2, ty: 0.9, tz: 3.6 },
});

await shot('2b-studio', {
  sceneId: 'scene-apartments',
  player: { x: 14.8, z: -0.4, heading: 0 },
  camera: { x: 17.4, y: 1.55, z: 0.2, tx: 13.6, ty: 0.95, tz: -1.4 },
});

await browser.close();
