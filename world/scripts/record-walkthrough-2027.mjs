/**
 * TGG World · 2027 walkthrough evidence recorder.
 *
 * Records one real browser session — creator, vehicle choice, production ident,
 * bedroom awakening, pause panel, family goodbye, departure, mission brief,
 * interstate and the Charlotte arrival — to a WebM that matches the build under
 * test. The assertions live in acceptance-continuous.mjs and
 * accept-cinematics-2027.mjs; this script only writes evidence.
 *
 * Usage:
 *   node scripts/record-walkthrough-2027.mjs [baseUrl]
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { chromiumArgs, chromiumExecutable, launchEnv } from '../tools/tgg-browser/src/runtime.mjs';

const base = process.argv[2] || process.env.TGG_WORLD_URL || 'http://127.0.0.1:4175/world.html';
const outDir = path.resolve(process.env.TGG_EVIDENCE_DIR || path.join(process.cwd(), 'screenshots', '2027-phase2'));
await mkdir(outDir, { recursive: true });
const videoDir = await mkdtemp(path.join(outDir, '.recording-'));

const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || chromiumExecutable(),
  args: [...chromiumArgs(), '--autoplay-policy=no-user-gesture-required'],
  env: launchEnv(),
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  // A hidden page only paints on screenshots, which would leave the recorded
  // video with duplicated frames. Keep the page visible for the recording.
  recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();
page.setDefaultTimeout(60000);
const started = Date.now();
const mark = (label) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${label}`);
const shot = (name) => page.screenshot({ path: path.join(outDir, name) });
const cinematic = () => page.locator('.w-cinema:not([hidden])');

await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
mark('menu');
await shot('01-menu.png');

// Character creation, career and car handoff.
await page.getByRole('button', { name: /^start a new life/i }).first().click();
await page.getByLabel('Character name').first().waitFor();
await page.getByLabel('Character name').first().fill('Cinematic QA');
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.locator('.w-card-choice').first().click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
await page.getByRole('button', { name: /^continue$/i }).first().click();
await page.getByRole('button', { name: /^start career$/i }).first().click();
await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
await page.waitForTimeout(1600);
await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
mark('career started');

// Production ident (15.8 s) chaining into the awakening.
await cinematic().waitFor({ timeout: 30000 });
await page.waitForTimeout(3200);
await shot('02-opening-cinematic.png');
mark('ident captured');

await page.waitForTimeout(17000);
await shot('03-gameplay-family-home.png');
mark('awakening captured');

// Live pause panel.
await page.keyboard.press('Escape');
await page.waitForTimeout(700);
await shot('04-pause.png');
await page.keyboard.press('Escape');
await page.waitForTimeout(600);

// Family goodbye, then the departure beat on the real street.
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('family-goodbye'));
await page.waitForTimeout(2600);
await page.waitForTimeout(400);
await page.keyboard.press('Space');
await page.waitForTimeout(700);
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-neighborhood'));
await page.waitForTimeout(2600);
await shot('13-departure-cinematic.png');
mark('departure captured');
await page.locator('.w-cinema-skip').click();
await page.waitForTimeout(700);

// Mission briefing in the room, then interstate and the Charlotte arrival.
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-family-home'));
await page.waitForTimeout(1400);
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('intro-m1-01-deadline-gate-9'));
await page.waitForTimeout(1400);
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(500);
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('interstate'));
await page.waitForTimeout(2800);
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(500);
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('charlotte-arrival'));
await page.waitForTimeout(2200);
await shot('12-charlotte-arrival-cinematic.png');
mark('arrival captured');
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(2200);
await shot('17-after-opening.png');
const clipEnd = (Date.now() - started) / 1000;

// Photo mode on the live renderer.
await page.evaluate(() => Boolean(window.__TGG_WORLD__.photo()));
await page.locator('.w-photo').waitFor({ timeout: 10000 });
await page.waitForTimeout(700);
await shot('05-photo-mode.png');
const capture = await page.evaluate(() => window.__TGG_WORLD__.photo()?.capture?.() || null);
if (capture?.dataUrl?.startsWith('data:image/png')) {
  const data = capture.dataUrl.split(',')[1];
  await rm(path.join(outDir, '06-photo-captured.png'), { force: true });
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path.join(outDir, '06-photo-captured.png'), Buffer.from(data, 'base64'));
  console.log(`photo capture ${capture.width}x${capture.height}`);
}
await page.locator('.w-photo-btn[data-action="exit"]').click();
await page.waitForTimeout(500);
mark('photo captured');

// Charlotte district lit, for the visual evidence set.
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-apartments'));
await page.waitForTimeout(3000);
await shot('16-district-light.png');
mark('district captured');

// Let the recorder flush the last painted frames before the page closes.
await page.waitForTimeout(3000);
await page.close();
await context.close();
await browser.close();

const files = (await readdir(videoDir)).filter((name) => name.endsWith('.webm'));
if (!files.length) throw new Error('no recording produced');
const target = path.join(outDir, 'tgg-world-phase2-walkthrough.webm');
await rm(target, { force: true });
await rename(path.join(videoDir, files[0]), target);
await rm(videoDir, { recursive: true, force: true });
// Clip the tail recorded after the last story beat so the footage ends on the
// moment it documents instead of on a closing transition.
const trimmed = path.join(videoDir, 'trimmed.webm');
await mkdir(videoDir, { recursive: true });
try {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', target, '-t', `${Math.floor(clipEnd)}`, '-c', 'copy', trimmed], { stdio: 'inherit' });
  await rename(trimmed, target);
  mark(`timeline trimmed to ${Math.floor(clipEnd)}s`);
} catch (error) {
  console.warn(`trim skipped (${error.message})`);
}
await rm(videoDir, { recursive: true, force: true });
mark(`recording written ${target}`);
process.exit(0);
