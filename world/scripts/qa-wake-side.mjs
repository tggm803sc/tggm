/**
 * Capture the awakening as it plays, from a QA camera that frames the bed.
 *
 * The rise is 0.9 s and this host renders slower than that, so the run is not
 * stepped by hand: the session's own clock drives it and the script samples the
 * body every animation frame. Each shot is a real render of a real frame.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const OUT = 'D:/tgg-wake-side';
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=760,480'],
});
const page = await browser.newPage({ viewport: { width: 760, height: 480 } });
await page.goto('http://127.0.0.1:5175/world.html#debug', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('text=NEW GAME', { timeout: 180000 });
await page.getByText('NEW GAME', { exact: false }).first().click();
await page.waitForTimeout(1500);
await page.locator('input[type="text"]').first().fill('QA Side');
const labels = () => page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()));
const click = async (n) => { const l = await labels(); await page.locator('button').nth(l.indexOf(n)).click({ force: true }); await page.waitForTimeout(1300); };
const clickRe = async (re) => { const l = await labels(); await click(l.find((t) => re.test(t))); };
await click('Continue'); await clickRe(/^OLD MERIDIAN/); await click('Continue'); await click('Continue');
await clickRe(/^Music Artist/); await click('Continue'); await click('Start career');
await page.waitForTimeout(2500);
await page.getByRole('button', { name: /^Meridian Metro, / }).first().click();
await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session), null, { timeout: 180000 });
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-family-home'));
await page.waitForTimeout(8000);

// Lying on the bed, seen from the side the body has to get out on (east).
await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  s.debugStagePlayer({ x: -6, z: -5.2, heading: 0, pose: 'lie' });
  s.debugObserve({ x: -3.0, y: 1.7, z: -5.4, tx: -6.0, ty: 0.8, tz: -5.6 });
});
await page.waitForTimeout(3000);
console.log('LYING', JSON.stringify(await page.evaluate(() => window.__TGG_WORLD__.session.debugBody())));
console.log('BOUNDS', JSON.stringify(await page.evaluate(() => window.__TGG_WORLD__.session.debugBodyBounds())));
await page.screenshot({ path: `${OUT}/0-lying.png` });

// Start the wake and sample it as it plays, without seeking it.
await page.evaluate(() => {
  const s = window.__TGG_WORLD__.session;
  s.debugStagePlayer({ x: -5.6, z: -3.0, heading: Math.PI / 2, pose: 'stand' });
});
const seen = [];
for (let i = 0; i < 14; i += 1) {
  const state = await page.evaluate(() => {
    const s = window.__TGG_WORLD__.session;
    return { wake: s.debugWakeState(), body: s.debugBody(), bounds: s.debugBodyBounds() };
  });
  seen.push(state);
  await page.screenshot({ path: `${OUT}/1-live-${String(i).padStart(2, '0')}.png` });
  if (!state.wake) break;
}
console.log('SAMPLES');
seen.forEach((s) => console.log(
  't', s.wake ? s.wake.t.toFixed(2) : 'done',
  'pos', s.body.x, s.body.y, s.body.z, 'rx', s.body.rx,
  'min', JSON.stringify(s.bounds?.min), 'max', JSON.stringify(s.bounds?.max),
));
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/2-after.png` });
await browser.close();
