/**
 * TGG World · awakening evidence recorder.
 *
 * Plays the real `awakening` cinematic in the real Chester bedroom and captures
 * the body at each phase of getting out of bed: lying, sitting up, legs
 * swinging over the edge, standing, and the settled gameplay frame.
 *
 * The assertions live in `test/cinematics-2027.test.js`; this script only
 * writes evidence, so it makes no claims of its own.
 *
 * Usage:
 *   node scripts/capture-wake-2027.mjs [baseUrl]
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || process.env.TGG_WORLD_URL || 'http://127.0.0.1:4177/world.html';
const outDir = path.resolve(process.cwd(), 'screenshots', '2027-wake');
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

const shot = async (name) => {
  await page.screenshot({ path: path.join(outDir, name) });
  console.log('captured', name);
};

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);

  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().waitFor();
  await page.getByLabel('Character name').first().fill('Wake QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.waitForTimeout(1400);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });

  await page.waitForFunction(
    () => window.__TGG_WORLD__?.session?.cinematicActive === true,
    null,
    { timeout: 30000 },
  );
  await page.waitForTimeout(600);
  await shot('01-awakening-start.png');

  // The opening is the ident (15.8 s) chaining into the awakening. Seek past the
  // ident first, then play the awakening alone so its shot times are absolute.
  await page.evaluate(() => window.__TGG_WORLD__?.skipCinematic?.());
  await page.waitForTimeout(1200);
  const played = await page.evaluate(() => {
    const session = window.__TGG_WORLD__?.session;
    const result = session?.playCinematicById?.('awakening');
    return { result };
  });
  await page.waitForTimeout(500);
  console.log('awakening play:', JSON.stringify(played));
  const meta = await page.evaluate(() => {
    const session = window.__TGG_WORLD__?.session;
    return { active: session?.cinematicActive ?? null, total: session?.cinematicDuration?.() ?? null };
  });
  console.log('awakening meta:', JSON.stringify(meta));
  await shot('00-awakening-head.png');

  const phases = [
    { at: 0.02, name: '02-lying.png' },
    { at: 0.40, name: '03-sitting-up.png' },
    { at: 0.68, name: '04-swings-legs.png' },
    { at: 0.88, name: '05-standing.png' },
    { at: 1.00, name: '06-standing-settled.png' },
  ];
  for (const phase of phases) {
    const info = await page.evaluate((fraction) => {
      const session = window.__TGG_WORLD__?.session;
      if (!session?.seekCinematic) return { ok: false };
      const total = session.cinematicDuration?.() ?? 17.3;
      // The awakening is its own sequence now: 3.4 + 3.6 + 3.2 + 3.0 + 2.6 s.
      // The bed-exit shot is the fourth, starting at 10.2 s.
      const bedExit = 10.2;
      const span = 3.0;
      session.seekCinematic(bedExit + fraction * span);
      return { ok: true, total };
    }, phase.at);
    await page.waitForTimeout(900);
    await shot(phase.name);
    if (!info.ok) console.log('seek unavailable for', phase.name);
  }

  const boneReport = await page.evaluate(() => {
    const debug = window.__TGG_WORLD__?.pose?.() || null;
    return { pose: debug };
  });
  console.log('pose at end:', JSON.stringify(boneReport.pose));

  await page.evaluate(() => window.__TGG_WORLD__?.skipCinematic?.());
  await page.waitForTimeout(1600);
  await shot('07-after-wake.png');
} finally {
  console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
  await browser.close();
}
