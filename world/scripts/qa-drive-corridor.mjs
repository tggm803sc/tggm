/**
 * QA: drive Chester → I-77 → Charlotte and back with the keyboard.
 *
 * Menu steps are clicks (that is how a player creates a life); every metre of
 * driving after that is real key presses. Nothing teleports the car across a
 * gate or onto a ramp.
 *
 * Usage: node scripts/qa-drive-corridor.mjs [url]
 */
import { chromium } from 'playwright';

const URL = process.argv[2] || 'http://127.0.0.1:5175/world.html#debug';
const SAMPLE_MS = 300;

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const log = (...parts) => console.log(...parts);
page.on('pageerror', (error) => log('PAGE ERROR:', error.message.slice(0, 300)));

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('text=NEW GAME', { timeout: 120000 });

// --- create a career through the menus, as a player would -------------------
const labels = () =>
  page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean));
const clickLabel = async (name) => {
  const list = await labels();
  const index = list.indexOf(name);
  if (index < 0) throw new Error(`no button "${name}" in ${JSON.stringify(list)}`);
  await page.locator('button').nth(index).click({ force: true });
  await page.waitForTimeout(1300);
};
const clickPattern = async (pattern) => {
  const label = (await labels()).find((text) => pattern.test(text));
  if (!label) throw new Error(`no button matching ${pattern}`);
  await clickLabel(label);
  return label;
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
const metro = page.getByRole('button', { name: /^Meridian Metro, / });
await metro.first().click();
await page.waitForTimeout(5000);
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session), null, { timeout: 180000 });
// Dismiss the MOVING DAY card so keys and E reach the session.
await page.evaluate(() => {
  const skip = [...document.querySelectorAll('button')].find((b) => /skip/i.test(b.textContent || ''));
  skip?.click();
});
await page.waitForTimeout(1200);
log('ONBOARD ready:', JSON.stringify(await page.evaluate(() => window.__TGG_WORLD__.session.debugPose().scene)));

const state = () =>
  page.evaluate(() => {
    const session = window.__TGG_WORLD__.session;
    const drive = session.debugDriveState();
    const guide = session.guidance();
    const pose = session.debugPose();
    const prompt = document.querySelector('.w-prompt, .w-hud-prompt')?.textContent?.trim() ?? null;
    return {
      t: Math.round(performance.now()),
      scene: pose.scene,
      mode: drive.mode,
      canDrive: drive.canDrive,
      x: drive.x,
      z: drive.z,
      heading: drive.heading,
      speed: drive.speed,
      instruction: guide?.instruction ?? null,
      remaining: guide?.remaining ?? null,
      offRoute: guide?.offRoute ?? null,
      replanned: guide?.replanned ?? null,
      arrived: guide?.arrived ?? null,
      lateral: guide?.lateral != null ? Math.round(guide.lateral * 10) / 10 : null,
      phoneRemaining: window.__TGG_WORLD__.hud?.state?.phone?.map?.journey?.remaining ?? null,
      prompt: prompt ? prompt.slice(0, 90) : null,
    };
  });

/** Drive on W until `done`, sampling; keeps the key held through scene loads. */
async function driveUntil(label, done, { budgetMs = 260000 } = {}) {
  const started = Date.now();
  const samples = [];
  await page.keyboard.down('w');
  try {
    while (Date.now() - started < budgetMs) {
      const now = await state();
      samples.push(now);
      if (done(now)) break;
      await page.waitForTimeout(SAMPLE_MS);
    }
  } finally {
    await page.keyboard.up('w');
  }
  const first = samples[0];
  const last = samples.at(-1);
  log(`\n== ${label} == ${samples.length} samples over ${Math.round((Date.now() - started) / 1000)} s`);
  log(`   start scene=${first.scene} x=${first.x} z=${first.z} speed=${first.speed}`);
  log(`   end   scene=${last.scene} x=${last.x} z=${last.z} speed=${last.speed}`);
  let previous = null;
  for (const s of samples) {
    const key = `${s.scene}|${s.instruction}|${s.offRoute}|${s.replanned}|${s.arrived}|${s.mode}`;
    if (key === previous) continue;
    previous = key;
    log(
      `   [${String(Math.round((s.t - first.t) / 100) / 10).padStart(6)}s]`,
      `scene=${s.scene}`,
      `x=${s.x} z=${s.z} spd=${s.speed}`,
      `lat=${s.lateral} off=${s.offRoute} replan=${s.replanned} arrived=${s.arrived}`,
      `| ${s.instruction}`,
    );
  }
  return samples;
}

// --- outbound: family home → out of the house → Main Street → I-77 ----------
log('\nINITIAL', JSON.stringify(await state()));
await page.keyboard.press('e'); // get out of bed
await page.waitForTimeout(2000);
log('AFTER E (bed):', JSON.stringify(await state()));

await page.evaluate(async () => {
  // Walking through the house with keys is not what this run measures; the
  // drive starts on the street outside, where `leaveHome` puts the player.
  window.__TGG_WORLD__.session.enterScene('scene-neighborhood');
});
await page.waitForTimeout(2500);
// Seat entry is a 0.9 s slide, and a second getInVehicle while one is running
// resets it. Wait until the seat is done and driving input is accepted.
async function seatAndWait() {
  await page.evaluate(() => window.__TGG_WORLD__.session.getInVehicle('driver'));
  for (let i = 0; i < 80; i += 1) {
    const drive = await page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
    if (drive.canDrive) return drive;
    await page.waitForTimeout(250);
  }
  return page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
}
log('SEATED:', JSON.stringify(await seatAndWait()));
log('AT START', JSON.stringify(await state()));

const outbound = await driveUntil(
  'OUTBOUND Main Street → on-ramp → I-77 → Charlotte gate',
  (s) => s.scene === 'scene-apartments',
  { budgetMs: 900000 },
);
log('AFTER OUTBOUND', JSON.stringify(await state()));

// --- the drive home --------------------------------------------------------
// Back into the corridor in the car, then pick Chester in the phone's Map app.
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-corridor'));
await page.waitForTimeout(2500);
log('SEATED FOR RETURN:', JSON.stringify(await seatAndWait()));
const pick = await page.evaluate(() => window.__TGG_WORLD__.session.navigateTo('journey:chester'));
log('\nPHONE: Drive to Chester ->', JSON.stringify(pick));
log('AFTER PICK', JSON.stringify(await state()));

// The corridor spawns the car at the Chevron end facing north. The way home is
// the southbound carriageway; from the on-ramp that is a right turn onto
// SC-9 then a left onto the southbound lane, done with A/D and W.
log('BEFORE TURNAROUND', JSON.stringify(await state()));
await page.keyboard.down('w');
await page.keyboard.down('d');
await page.waitForTimeout(3500);
await page.keyboard.up('d');
await page.waitForTimeout(1200);
await page.keyboard.down('a');
await page.keyboard.up('a');
await page.keyboard.up('w');
await page.waitForTimeout(800);
log('AFTER TURNAROUND', JSON.stringify(await state()));

const returning = await driveUntil(
  'RETURN I-77 southbound → Exit 78/84 ramp → Chester gate',
  (s) => s.scene === 'scene-neighborhood',
  { budgetMs: 300000 },
);
log('AFTER RETURN', JSON.stringify(await state()));

const off = returning.filter((s) => s.offRoute);
const replans = returning.filter((s) => s.replanned);
log(`\nRETURN: offRoute samples ${off.length}, re-plans ${replans.length}`);
if (off.length) log('  offRoute range z', off[0].z, '→', off.at(-1).z, 'max lateral', Math.max(...off.map((s) => s.lateral)));

await page.screenshot({ path: `${process.env.TEMP}/qa-drive-final.png` });
await browser.close();
