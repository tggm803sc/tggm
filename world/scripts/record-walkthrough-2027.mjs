/**
 * TGG World · 2027 walkthrough evidence recorder.
 *
 * Records one real browser session — creator, vehicle choice, production ident,
 * bedroom awakening, pause panel, family goodbye, departure, mission brief,
 * interstate and the Charlotte arrival — to a WebM of the URL under
 * test. The assertions live in acceptance-continuous.mjs and
 * accept-cinematics-2027.mjs; this script only writes evidence.
 *
 * Usage:
 *   node scripts/record-walkthrough-2027.mjs [--check-options] [baseUrl]
 *
 * The optional TGG_EVIDENCE_DIR is an output parent. Every capture gets a
 * separate directory. TGG_CHROMIUM overrides legacy TGG_CHROME. The recorder
 * uses staged scene hooks; it is not normal-control or Android acceptance.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromiumArgs, chromiumExecutable, launchEnv } from '../tools/tgg-browser/src/runtime.mjs';

const args = process.argv.slice(2);
const checkOptions = args[0] === '--check-options';
if (checkOptions) args.shift();
if (args.length > 1 || args[0]?.startsWith('-')) {
  throw new Error('Usage: node scripts/record-walkthrough-2027.mjs [--check-options] [baseUrl]');
}
const base = new URL(args[0] || process.env.TGG_WORLD_URL || 'http://127.0.0.1:4175/world.html');
if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) {
  throw new Error('Walkthrough target must be an HTTP(S) URL without embedded credentials.');
}
const overrideName = process.env.TGG_CHROMIUM ? 'TGG_CHROMIUM' : process.env.TGG_CHROME ? 'TGG_CHROME' : null;
if (overrideName && !existsSync(process.env[overrideName])) throw new Error(overrideName + ' does not point to an existing browser.');
const executablePath = overrideName ? process.env[overrideName] : chromiumExecutable();
const outputParent = path.resolve(process.env.TGG_EVIDENCE_DIR || tmpdir());
const recorderRoot = fileURLToPath(new URL('..', import.meta.url));
let recorderCheckout = null;
try {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: recorderRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (/^[0-9a-f]{40}$/.test(head)) recorderCheckout = head;
} catch { /* Source archives have no git checkout metadata. */ }
const evidence = {
  schema: 'tgg.staged-walkthrough.v1', recorderCheckout, targetBuild: 'unverified',
  normalControlsOnly: false, physicalAndroid: false,
};
if (checkOptions) {
  console.log(JSON.stringify({ ...evidence, browserSource: overrideName || 'shared-resolver',
    browserAvailable: existsSync(executablePath), outputParent }, null, 2));
  process.exit(0);
}
await mkdir(outputParent, { recursive: true });
const outDir = await mkdtemp(path.join(outputParent, 'tgg-world-walkthrough-'));
const videoDir = path.join(outDir, '.recording');
await mkdir(videoDir);
const browser = await chromium.launch({
  executablePath,
  args: [...chromiumArgs(), '--autoplay-policy=no-user-gesture-required'],
  env: launchEnv(),
});
let clipEnd;
const started = Date.now();
const mark = (label) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${label}`);
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    // A hidden page only paints on screenshots, which would leave the recorded
    // video with duplicated frames. Keep the page visible for the recording.
    recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const shot = (name) => page.screenshot({ path: path.join(outDir, name) });
  const cinematic = () => page.locator('.w-cinema:not([hidden])');
  const preview = async (id) => {
    const started = await page.evaluate((name) => name === 'ident'
      ? window.__TGG_WORLD__.playOpening()
      : window.__TGG_WORLD__.playCinematic(name), id);
    if (!started?.ok) throw new Error('Staged cinematic did not start: ' + id);
    await cinematic().waitFor({ timeout: 15000 });
  };
  const skipPreview = () => page.evaluate(() => window.__TGG_WORLD__.skipCinematic());

  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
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

  // The current game starts with player control. Only the recorder explicitly previews these sequences.
  await preview('ident');
  await page.waitForTimeout(3200);
  await shot('02-opening-cinematic.png');
  mark('ident captured');

  await skipPreview();
  await preview('awakening');
  await page.waitForTimeout(1700);
  await shot('03-gameplay-family-home.png');
  await skipPreview();
  mark('awakening captured');

  // Live pause panel.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  await shot('04-pause.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);

  // Family goodbye, then the departure beat on the real street.
  await preview('family-goodbye');
  await page.waitForTimeout(2600);
  await page.waitForTimeout(400);
  await skipPreview();
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-neighborhood'));
  await preview('departure');
  await page.waitForTimeout(2600);
  await shot('13-departure-cinematic.png');
  mark('departure captured');
  await skipPreview();
  await page.waitForTimeout(700);

  // Mission briefing in the room, then interstate and the Charlotte arrival.
  await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-family-home'));
  await page.waitForTimeout(1400);
  await preview('intro-m1-01-deadline-gate-9');
  await page.waitForTimeout(1400);
  await skipPreview();
  await page.waitForTimeout(500);
  await preview('interstate');
  await page.waitForTimeout(2800);
  await skipPreview();
  await page.waitForTimeout(500);
  await preview('charlotte-arrival');
  await page.waitForTimeout(2200);
  await shot('12-charlotte-arrival-cinematic.png');
  mark('arrival captured');
  await skipPreview();
  await page.waitForTimeout(2200);
  await shot('17-after-opening.png');
  clipEnd = (Date.now() - started) / 1000;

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
} catch (error) {
  await browser.close().catch(() => {});
  throw error;
}
await browser.close();

const files = (await readdir(videoDir)).filter((name) => name.endsWith('.webm'));
if (!files.length) throw new Error('no recording produced');
const target = path.join(outDir, 'tgg-world-phase2-walkthrough.webm');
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
await writeFile(path.join(outDir, 'walkthrough-evidence.json'), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
mark(`recording written ${target}`);
process.exit(0);
