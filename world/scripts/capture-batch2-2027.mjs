/**
 * TGG World 2027 — team 1 visual inspection, batch 2.
 *
 * Captures, against the running Vite dev server (real game, real save, no
 * mocks): menu, character studio, showroom, gameplay HUD and pause on desktop
 * and mobile; then the three surfaces finished in this batch — the opening
 * cinematic, the Studio 808 control room and the Atlas/universe selector.
 *
 * It also drives Continue story from the redesigned pause menu and prints what
 * actually changed, so the answer to "does it work" is evidence, not a claim.
 *
 * Usage: node scripts/capture-batch2-2027.mjs [--desktop|--mobile|--all]
 */
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:5173/world.html?v=batch2';
const out = 'screenshots/2027-interface';
const report = [];
const mode = process.argv.includes('--desktop') ? 'desktop' : process.argv.includes('--mobile') ? 'mobile' : 'all';

const log = (message) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`);

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function dismissDialogue(page) {
  for (let i = 0; i < 8; i += 1) {
    const open = await page.locator('.w-dialogue').isVisible().catch(() => false);
    if (!open) return;
    const next = page.locator('.w-dialogue-foot .w-btn').first();
    if (await next.isVisible().catch(() => false)) await next.click({ force: true }).catch(() => {});
    else {
      const choice = page.locator('.w-choice').first();
      if (await choice.isVisible().catch(() => false)) await choice.click({ force: true }).catch(() => {});
    }
    await page.waitForTimeout(350);
  }
}

async function clearOpening(page) {
  // The first entry into a new life plays the opening. Clear it as a player
  // would, so everything after it is a normal gameplay surface.
  if (await page.locator('.tgg-opening').count()) {
    await page.locator('.tgg-opening-skip').click({ force: true }).catch(() => {});
    await page.waitForTimeout(800);
  }
}

async function startCareer(page, tag) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}/b2-menu-${tag}.png` });
  log(`${tag}: menu`);
  await page.getByRole('button', { name: /^start a new life/i }).first().click({ force: true });
  await page.getByLabel('Character name').first().waitFor();
  await page.getByLabel('Character name').first().fill('Interface QA');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/b2-creator-${tag}.png` });
  log(`${tag}: creator`);
  await page.getByRole('button', { name: /^continue$/i }).first().click({ force: true });
  await page.locator('.w-card-choice').first().click({ force: true });
  await page.getByRole('button', { name: /^continue$/i }).first().click({ force: true });
  await page.getByRole('button', { name: /^continue$/i }).first().click({ force: true });
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click({ force: true });
  await page.getByRole('button', { name: /^continue$/i }).first().click({ force: true });
  await page.getByRole('button', { name: /^start career$/i }).first().click({ force: true });
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/b2-showroom-${tag}.png` });
  log(`${tag}: showroom`);
  // The showroom's entry plate animates continuously, so Playwright never calls
  // it "stable"; the click is still a real click on the real button.
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ force: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
  await page.waitForTimeout(2400);
  await clearOpening(page);
  log(`${tag}: world entered`);
}

async function pause(page) {
  await dismissDialogue(page);
  const open = await page.locator('.w-pause').isVisible().catch(() => false);
  if (!open) await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
}

async function readHud(page) {
  return page.evaluate(() => ({
    mission: document.querySelector('.w-objective-title')?.textContent?.trim() || null,
    objective: document.querySelector('.w-objective-list .active span:last-child')?.textContent?.trim() || null,
    toast: document.querySelector('.w-toast:not(.hidden)')?.textContent?.trim() || null,
    paused: !document.querySelector('.w-pause')?.hidden,
  }));
}

async function surfaces(page, tag, { continueStory = false } = {}) {
  await dismissDialogue(page);
  // Let the HUD's entry animation finish; a frame mid-scale reads as clipping.
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/b2-hud-${tag}.png` });
  log(`${tag}: hud`);

  // Opening cinematic: replay on demand so the shot is the real component.
  await page.evaluate(() => window.__TGG_WORLD__.playOpening());
  await page.locator('.tgg-opening').waitFor({ state: 'visible' });
  await page.waitForTimeout(3100);
  await page.screenshot({ path: `${out}/b2-opening-${tag}.png` });
  const beats = await page.locator('.tgg-opening-progress i').count();
  await page.locator('.tgg-opening-skip').click({ force: true });
  await page.waitForTimeout(900);
  report.push({ step: `opening-${tag}`, beats, removed: (await page.locator('.tgg-opening').count()) === 0 });
  log(`${tag}: opening`);

  await pause(page);
  await page.screenshot({ path: `${out}/b2-pause-${tag}.png` });
  log(`${tag}: pause`);

  if (continueStory) {
    const before = await readHud(page);
    await page.locator('.tgg-pause-item').filter({ hasText: 'Continue story' }).click({ force: true });
    await page.waitForTimeout(1800);
    report.push({ step: 'continue-story', before, after: await readHud(page) });
    log(`${tag}: continue story`);
  }

  // Studio 808 through the pause menu's own action.
  if (!(await page.locator('.w-pause').isVisible().catch(() => false))) await pause(page);
  await page.locator('.tgg-pause-action').filter({ hasText: 'Studio 808' }).first().click({ force: true });
  await page.locator('.w-console-modal').waitFor();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/b2-studio-${tag}.png` });
  report.push({
    step: `studio-${tag}`,
    title: await page.locator('.w-console-title-input').first().inputValue().catch(() => null),
    presets: await page.locator('.w-console-preset').count(),
    faders: await page.locator('.w-console-slider input[type=range]').count(),
  });
  log(`${tag}: studio`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);

  // Atlas: universe selector, then the realm shelf.
  await page.evaluate(() => window.__TGG_WORLD__.hud.setPaused(false));
  await page.waitForTimeout(400);
  await pause(page);
  await page.locator('.tgg-pause-action').filter({ hasText: 'Atlas of Echoes' }).first().click({ force: true });
  await page.locator('.w-mystic-universes').waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/b2-atlas-universes-${tag}.png` });
  const universes = await page.locator('.w-mystic-door').count();
  await page.locator('.w-mystic-door[data-tone="atlas"]').click({ force: true });
  await page.locator('.w-mystic-grid').waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/b2-atlas-realms-${tag}.png` });
  report.push({
    step: `atlas-${tag}`,
    universes,
    realms: await page.locator('.w-mystic-card').count(),
    seals: await page.locator('.w-mystic-seal').count(),
  });
  log(`${tag}: atlas`);
  await page.evaluate(() => document.querySelectorAll('.w-mystic-close')[0]?.click());
  await page.waitForTimeout(500);
}

try {
  if (mode !== 'mobile') {
    const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await desktop.newPage();
    page.setDefaultTimeout(45000);
    await startCareer(page, 'desktop');
    await surfaces(page, 'desktop', { continueStory: true });
    await desktop.close();
  }

  if (mode !== 'desktop') {
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const phone = await mobile.newPage();
    phone.setDefaultTimeout(45000);
    await startCareer(phone, 'mobile');
    await surfaces(phone, 'mobile');
    await mobile.close();
  }
} catch (error) {
  report.push({ step: 'ERROR', message: String(error?.message || error).split('\n')[0] });
  console.error('CAPTURE FAILED:', String(error?.message || error).split('\n').slice(0, 3).join(' | '));
} finally {
  await browser.close();
  console.log('BATCH2 REPORT');
  console.log(JSON.stringify(report, null, 2));
}
