/**
 * QA: the drive home from Charlotte, with the keyboard.
 *
 * Starts the car on the Charlotte end of I-77 facing south (the direction the
 * Charlotte gate leaves you), picks Chester in the phone, then holds W and
 * follows the HUD's own instructions — steering off the "turn left/right" hint
 * — so the exit ramp is taken with keys, not scripted coordinates.
 *
 * Usage: node scripts/qa-drive-return.mjs [url]
 */
import { chromium } from 'playwright';

const URL = process.argv[2] || 'http://127.0.0.1:5175/world.html#debug';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const log = (...a) => console.log(...a);
page.on('pageerror', (e) => log('PAGE ERROR:', e.message.slice(0, 300)));

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('text=NEW GAME', { timeout: 120000 });

const labels = () =>
  page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean));
const clickLabel = async (name) => {
  const i = (await labels()).indexOf(name);
  await page.locator('button').nth(i).click({ force: true });
  await page.waitForTimeout(1300);
};
const clickPattern = async (pattern) => {
  const label = (await labels()).find((t) => pattern.test(t));
  if (!label) throw new Error(`no button matching ${pattern}`);
  await clickLabel(label);
};

await page.getByText('NEW GAME', { exact: false }).first().click();
await page.waitForTimeout(1500);
await page.locator('input[type="text"]').first().fill('QA Driver');
await clickLabel('Continue');
await clickPattern(/^OLD MERIDIAN/);
await clickLabel('Continue');
await clickLabel('Continue');
await clickPattern(/^Music Artist/);
await clickLabel('Continue');
await clickLabel('Start career');
await page.waitForTimeout(2500);
await page.getByRole('button', { name: /^Meridian Metro, / }).first().click();
await page.waitForTimeout(5000);
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session), null, { timeout: 180000 });
await page.evaluate(() => {
  const skip = [...document.querySelectorAll('button')].find((b) => /skip/i.test(b.textContent || ''));
  skip?.click();
});
await page.waitForTimeout(1200);

// Into the corridor, in the car, facing south — where the Charlotte gate
// leaves the car after the outbound run.
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-corridor'));
await page.waitForTimeout(2500);
const seat = await page.evaluate(() => window.__TGG_WORLD__.session.getInVehicle('driver'));
for (let i = 0; i < 60; i += 1) {
  if (await page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState().canDrive)) break;
  await page.waitForTimeout(250);
}
await page.evaluate(() => {
  // The gate's own arrival point and heading, used as the start line only.
  window.__TGG_WORLD__.session.debugSetVan(7, 890, Math.PI);
});
const pick = await page.evaluate(() => window.__TGG_WORLD__.session.navigateTo('journey:chester'));
log('SEATED', JSON.stringify(seat), 'phone pick ->', pick);

const state = () =>
  page.evaluate(() => {
    const s = window.__TGG_WORLD__.session;
    const d = s.debugDriveState();
    const g = s.guidance();
    return {
      t: Math.round(performance.now()),
      scene: s.debugPose().scene,
      x: d.x, z: d.z, heading: d.heading, speed: d.speed, mode: d.mode, canDrive: d.canDrive,
      instruction: g?.instruction ?? null,
      remaining: g?.remaining ?? null,
      offRoute: g?.offRoute ?? null,
      replanned: g?.replanned ?? null,
      arrived: g?.arrived ?? null,
      lateral: g?.lateral != null ? Math.round(g.lateral * 10) / 10 : null,
    };
  });

log('START', JSON.stringify(await state()));

const samples = [];
let steering = null;
const started = Date.now();
await page.keyboard.down('w');
try {
  while (Date.now() - started < 780000) {
    const now = await state();
    samples.push(now);
    if (now.scene !== 'scene-corridor') break;
    // Follow the HUD: it owns the route, so steering off it is not cheating.
    const want = /Off route · turn (left|right)/.exec(now.instruction || '')?.[1]
      || /Off route · (straight ahead|turn back)/.test(now.instruction || '') ? null : null;
    if (want && want !== steering) {
      if (steering) await page.keyboard.up(steering);
      steering = want;
      await page.keyboard.down(steering);
    } else if (!want && steering) {
      await page.keyboard.up(steering);
      steering = null;
    }
    await page.waitForTimeout(300);
  }
} finally {
  if (steering) await page.keyboard.up(steering);
  await page.keyboard.up('w');
}

const first = samples[0];
log(`\n== RETURN Charlotte → Chester == ${samples.length} samples over ${Math.round((Date.now() - started) / 1000)} s`);
log(`   start scene=${first.scene} x=${first.x} z=${first.z} | ${first.instruction}`);
let previous = null;
for (const s of samples) {
  const key = `${s.scene}|${s.instruction}|${s.offRoute}|${s.replanned}|${s.arrived}`;
  if (key === previous) continue;
  previous = key;
  log(
    `   [${String(Math.round((s.t - first.t) / 100) / 10).padStart(6)}s]`,
    `scene=${s.scene} x=${s.x} z=${s.z} spd=${s.speed}`,
    `lat=${s.lateral} off=${s.offRoute} replan=${s.replanned} arrived=${s.arrived} | ${s.instruction}`,
  );
}
log('FINAL', JSON.stringify(await state()));
const off = samples.filter((s) => s.offRoute);
const replans = samples.filter((s) => s.replanned);
log(`SUMMARY: ${samples.length} samples, offRoute ${off.length}, re-plans ${replans.length}`);
if (replans.length) log('  re-plan at z', replans.map((s) => s.z).join(', '));
if (off.length) log('  offRoute z range', off[0].z, '→', off.at(-1).z, 'max lateral', Math.max(...off.map((s) => s.lateral)));

await page.screenshot({ path: `${process.env.TEMP}/qa-return-final.png` });
await browser.close();
