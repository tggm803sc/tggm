/**
 * TGG World 2027 — batch 3 evidence.
 *
 * Real game, real save, running Vite dev server. Covers the cinematic engine
 * (production card, opening, timeline editor), the First Key leasing path and
 * keyboard travel through the universe selector, and prints what the keyboard
 * actually focused so the claim is measured rather than assumed.
 */
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:5173/world.html?v=batch3';
const out = 'screenshots/2027-interface';
const report = [];
const log = (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function enterWorld(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  log('menu');
  // Only visible controls: the desktop shell keeps hidden copies of the same
  // labels, and a hidden match is not a click target on a phone.
  const click = async (prefix, text) => {
    const target = page.locator(prefix, { hasText: text }).first();
    await target.scrollIntoViewIfNeeded().catch(() => {});
    await target.click({ force: true });
  };
  await click('button:visible', /^Start (a new life|your life)/i);
  await page.getByLabel('Character name').first().waitFor();
  await page.getByLabel('Character name').first().fill('Batch Three');
  await click('button:visible', /^Continue$/);
  await click('.w-card-choice:visible', /./);
  await click('button:visible', /^Continue$/);
  await click('button:visible', /^Continue$/);
  await click('.w-card-choice:visible', /Music Producer/);
  await click('button:visible', /^Continue$/);
  await click('button:visible', /career/i);
  log('career started');
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  log('showroom');
  await page.waitForTimeout(1800);
  // The collection strip scrolls horizontally; bring the plate into view first.
  const entry = page.locator('.w-menu-entry:not(.is-disabled)').first();
  await entry.scrollIntoViewIfNeeded().catch(() => {});
  await entry.click({ force: true });
  log('entry clicked');
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
  log('world booted');
  await page.waitForTimeout(2400);
  await page.locator('.tgg-cine-skip').click({ force: true }).catch(() => {});
  await page.waitForTimeout(900);
  for (let i = 0; i < 8; i += 1) {
    if (!(await page.locator('.w-dialogue').isVisible().catch(() => false))) break;
    const b = page.locator('.w-dialogue-foot .w-btn').first();
    if (await b.isVisible().catch(() => false)) await b.click({ force: true }).catch(() => {});
    await page.waitForTimeout(350);
  }
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
page.setDefaultTimeout(45000);

try {
  await enterWorld(page);
  log('world entered');

  // 1. Production card / credits, played through the engine.
  await page.evaluate(() => window.__TGG_WORLD__.playCredits());
  await page.locator('.tgg-cine').waitFor({ state: 'visible' });
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${out}/b3-credits-desktop.png` });
  report.push({
    step: 'credits',
    shots: await page.locator('.tgg-cine-progress i').count(),
    title: await page.locator('.tgg-cine-title').textContent({ timeout: 1500 }).catch(() => null),
  });
  await page.locator('.tgg-cine-skip').click({ force: true });
  await page.waitForTimeout(800);
  log('credits');

  // 2. The opening, now a preset on the same engine.
  await page.evaluate(() => window.__TGG_WORLD__.playOpening({ force: true }));
  await page.locator('.tgg-cine').waitFor({ state: 'visible' });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/b3-opening-engine-desktop.png` });
  report.push({
    step: 'opening',
    shots: await page.locator('.tgg-cine-progress i').count(),
    title: await page.locator('.tgg-cine-title').textContent({ timeout: 1500 }).catch(() => null),
  });
  await page.locator('.tgg-cine-skip').click({ force: true });
  await page.waitForTimeout(800);

  // 3. The timeline editor over the opening data.
  await page.evaluate(() => window.__TGG_WORLD__.openCinematicEditor());
  await page.locator('.tgg-timeline').waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/b3-timeline-editor-desktop.png` });
  report.push({
    step: 'editor',
    rows: await page.locator('.tgg-timeline-shot').count(),
    status: await page.locator('.tgg-timeline-status').textContent({ timeout: 1500 }).catch(() => null),
  });
  await page.locator('.tgg-timeline .tgg-cine-skip').filter({ hasText: 'Close' }).click({ force: true });
  await page.waitForTimeout(500);
  log('editor');

  // 4. First Key where the player leases.
  await page.evaluate(() => window.__TGG_WORLD__.hud.setPaused(true));
  await page.waitForTimeout(500);
  await page.locator('.tgg-pause-action').filter({ hasText: 'Life & World' }).first().click({ force: true });
  await page.locator('.w-life-root').waitFor();
  await page.waitForTimeout(900);
  const firstKey = page.locator('.w-life-firstkey');
  const keyVisible = await firstKey.isVisible().catch(() => false);
  if (keyVisible) {
    await firstKey.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/b3-first-key-desktop.png` });
  }
  report.push({
    step: 'first-key',
    visible: keyVisible,
    cta: keyVisible ? await page.locator('.w-life-firstkey .w-life-btn').first().textContent({ timeout: 1500 }).catch(() => null) : null,
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  log('first key');

  // 5. Keyboard travel through the universe selector.
  await page.evaluate(() => window.__TGG_WORLD__.hud.setPaused(true));
  await page.waitForTimeout(500);
  await page.locator('.tgg-pause-action').filter({ hasText: 'Atlas of Echoes' }).first().click({ force: true });
  await page.locator('.w-mystic-universes').waitFor();
  await page.waitForTimeout(600);
  await page.locator('.w-mystic-door').first().focus();
  const before = await page.evaluate(() => document.activeElement?.textContent?.slice(0, 24));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => document.activeElement?.textContent?.slice(0, 24));
  await page.screenshot({ path: `${out}/b3-universe-keyboard-desktop.png` });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/b3-universe-enter-desktop.png` });
  report.push({
    step: 'universe-keyboard',
    first: before,
    afterArrow: after,
    grids: await page.locator('.w-mystic-grid').count(),
    doors: await page.locator('.w-mystic-door').count(),
    shell: await page.evaluate(() => document.querySelector('.w-mystic-shell')?.textContent?.trim().slice(0, 90) || null),
    activeTag: await page.evaluate(() => document.activeElement?.tagName || null),
  });
  log('universe keyboard');

  // 6. The same player and editor in a phone-sized portrait viewport. The
  // phone career hand-off still needs its own pass, so a failure here is
  // recorded instead of discarding the desktop evidence above.
  try {
    // 6. The same player and editor in a phone-sized portrait viewport.
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const phone = await mobile.newPage();
    phone.setDefaultTimeout(45000);
    await enterWorld(phone);
    await phone.evaluate(() => window.__TGG_WORLD__.playCredits());
    await phone.locator('.tgg-cine').waitFor({ state: 'visible' });
    await phone.waitForTimeout(650);
    await phone.screenshot({ path: `${out}/b3-credits-mobile.png` });
    await phone.locator('.tgg-cine-skip').click({ force: true });
    await phone.waitForTimeout(600);
    await phone.evaluate(() => window.__TGG_WORLD__.openCinematicEditor());
    await phone.locator('.tgg-timeline').waitFor({ state: 'visible' });
    await phone.waitForTimeout(600);
    await phone.screenshot({ path: `${out}/b3-timeline-editor-mobile.png` });
    report.push({
      step: 'mobile',
      width: await phone.evaluate(() => window.innerWidth),
      editorRows: await phone.locator('.tgg-timeline-shot').count(),
    });
    await mobile.close();
    log('mobile');
  } catch (error) {
    report.push({ step: 'mobile', captured: false, reason: String(error?.message || error).slice(0, 90) });
  }

} catch (error) {
  report.push({ step: 'ERROR', message: String(error?.message || error).split('\n')[0] });
  console.error('BATCH3 CAPTURE FAILED:', String(error?.message || error).split('\n').slice(0, 3).join(' | '));
} finally {
  await browser.close();
  console.log('BATCH3 REPORT');
  console.log(JSON.stringify(report, null, 2));
}
