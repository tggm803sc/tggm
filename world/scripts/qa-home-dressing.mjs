/**
 * Screenshot the family home's bedroom and hall after the dressing fix.
 *
 * SwiftShader only (no GPU on this host): one frame at roughly 1-2 fps, so the
 * waits are generous and the shots are taken after the scene settles.
 */
import { chromium } from 'playwright';

const URL = 'http://127.0.0.1:5175/world.html#debug';
const OUT = '../screenshots/reality-2027';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message.slice(0, 200)));

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('text=NEW GAME', { timeout: 180000 });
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
await page.locator('input[type="text"]').first().fill('QA Home');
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

// Get into the house the way the game does.
const ready = await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  s.enterScene('scene-family-home');
  return 'ok';
});
console.log('session:', ready);
await page.waitForTimeout(9000);

// 1. The bed, from the doorway, with the body where the cinematic puts it.
await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  // The report's first shot, from beside the bed. The camera is pinned with
  // debugObserve because debugTeleport writes the body transform directly and
  // would overwrite the staged pose.
  s.debugStagePlayer({ x: -6, z: -5.2, heading: 0, pose: 'lie' });
  // Looking down the bed from above the footboard: a side-on camera at seat
  // height has the duvet slab between it and the body.
  s.debugObserve({ x: -7.9, y: 1.7, z: -5.2, tx: -6.0, ty: 0.85, tz: -5.0 });
});
await page.waitForTimeout(5000);
await page.screenshot({ path: `${OUT}/fixed-bedroom-bed.png` });

// 1b. The wake: staged standing, caught part-way through the unfold.
await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  s.debugStagePlayer({ x: -5.6, z: -3.0, heading: Math.PI / 2, pose: 'stand' });
  s.debugObserve({ x: -7.9, y: 1.7, z: -2.6, tx: -5.8, ty: 0.9, tz: -3.4 });
});
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/fixed-bedroom-wake.png` });
await page.waitForTimeout(4000);

// 2. The hall, looking at the bedroom and bathroom doors.
await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  s.debugStagePlayer({ x: -5.6, z: -3.0, heading: Math.PI / 2, pose: 'stand' });
  s.debugTeleport(-1.0, -1.2, -Math.PI / 2);
});
await page.waitForTimeout(5000);
await page.screenshot({ path: `${OUT}/fixed-hall-doors.png` });

// 3. The bedroom's west wall: the posters and frames that were floating.
await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  s.debugTeleport(-6.5, -4.0, -Math.PI / 2);
});
await page.waitForTimeout(5000);
await page.screenshot({ path: `${OUT}/fixed-bedroom-west-wall.png` });

console.log('shots done');
await browser.close();
