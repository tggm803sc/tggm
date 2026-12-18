import { chromium } from 'playwright';

const base = 'http://127.0.0.1:5173/world.html?v=ui2027';
const out = '../screenshots';
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(45000);

async function createCareer(target) {
  await target.goto(base, { waitUntil: 'domcontentloaded' });
  await target.waitForTimeout(1800);
  await target.getByRole('button', { name: /^start a new life/i }).first().click();
  await target.getByLabel('Character name').first().waitFor();
  await target.getByLabel('Character name').first().fill('Interface QA');
  await target.getByRole('button', { name: /^continue$/i }).first().click();
  await target.locator('.w-card-choice').first().click();
  await target.getByRole('button', { name: /^continue$/i }).first().click();
  await target.getByRole('button', { name: /^continue$/i }).first().click();
  await target.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await target.getByRole('button', { name: /^continue$/i }).first().click();
  await target.getByRole('button', { name: /^start career$/i }).first().click();
  await target.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await target.waitForTimeout(1800);
  await target.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await target.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
  await target.waitForTimeout(3200);
  await dismissDialogue(target);
}

// The family home opens on a real conversation. Clear it before testing menus,
// exactly as a player would with Continue.
async function dismissDialogue(target) {
  for (let i = 0; i < 8; i += 1) {
    const open = await target.locator('.w-dialogue').isVisible().catch(() => false);
    if (!open) return;
    const next = target.locator('.w-dialogue-foot .w-btn').first();
    if (await next.isVisible().catch(() => false)) await next.click().catch(() => {});
    else {
      const choice = target.locator('.w-choice').first();
      if (await choice.isVisible().catch(() => false)) await choice.click().catch(() => {});
    }
    await target.waitForTimeout(450);
  }
}

async function pause(target) {
  await dismissDialogue(target);
  const visible = await target.locator('.w-pause').isVisible().catch(() => false);
  if (!visible) await target.keyboard.press('Escape');
  await target.waitForTimeout(700);
}

async function pauseItem(target, text) {
  const item = target.locator('.tgg-pause-item').filter({ hasText: text }).first();
  await item.click();
  await target.waitForTimeout(700);
}

await createCareer(page);
await page.screenshot({ path: `${out}/after-gameplay-2027.png` });
await pause(page);
await page.screenshot({ path: `${out}/after-pause-2027.png` });

await pauseItem(page, 'World map');
await page.locator('.tgg-map-root').waitFor();
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/after-world-map-2027.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await pause(page);
await pauseItem(page, 'Inventory');
await page.locator('.tgg-inv-root').waitFor();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/after-inventory-2027.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await pause(page);
await pauseItem(page, 'Career');
await page.locator('.tgg-career-root').waitFor();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/after-career-select-2027.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await pause(page);
await pauseItem(page, 'Settings');
await page.locator('.tgg-settings-root').waitFor();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/after-settings-2027.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await pause(page);
await page.locator('.tgg-pause-action').filter({ hasText: 'Life & World' }).first().click();
await page.locator('.w-life-root').waitFor();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/after-life-hub-2027.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(600);

// Phone: the pause card's Phone action opens the launcher.
await pause(page);
await page.locator('.tgg-pause-action').filter({ hasText: 'Phone' }).first().click();
await page.locator('.w-phone').waitFor({ state: 'visible' });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/after-phone-home-2027.png` });
await page.evaluate(() => window.__TGG_WORLD__?.hud?.togglePhone(false));
await page.waitForTimeout(500);

// Dialogue and mission results are the HUD's real components with real save data.
await page.evaluate(() => {
  window.__dlg = window.__TGG_WORLD__.hud.playDialogue({
    lines: [
      { speakerId: 'Imani Rowe', line: 'The room is yours at midnight. Do not give it back to them.' },
      { speakerId: 'You', line: 'I built this set in a bedroom in Chester. Watch what happens.' },
    ],
  });
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/after-dialogue-2027.png` });
await page.evaluate(() => window.__TGG_WORLD__.hud.cancelDialogue?.());
await page.waitForTimeout(400);

await page.evaluate(() => {
  window.__TGG_WORLD__.hud.showComplete({
    title: 'Deadline at Gate 9',
    subtitle: 'Crate 808 reached the stage with four minutes on the clock. Tariq will remember your name.',
    rewards: { cash: 1450, reputation: 12, xp: 80, parBonus: 250 },
    rows: ['Crate 808 delivered intact', 'Night shift cleared under par', 'Studio Row unlocked'],
    primaryLabel: 'Continue',
    onPrimary: () => {},
  });
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/after-mission-complete-2027.png` });
await page.evaluate(() => window.__TGG_WORLD__.hud.hideComplete());

// Mobile: map and phone at 390x844.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(800);
await pause(page);
await pauseItem(page, 'World map');
await page.locator('.tgg-map-root').waitFor();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/after-world-map-2027-mobile.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

await pause(page);
await page.locator('.tgg-pause-action').filter({ hasText: 'Phone' }).first().click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/after-phone-home-2027-mobile.png` });

// Loading: the document's own overlay, with the game module blocked so it stays.
const loadingContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const loading = await loadingContext.newPage();
await loading.route('**/src/world/main.js*', (route) => route.abort());
await loading.route('**/src/world/studio/launcher.js*', (route) => route.abort());
await loading.goto(base, { waitUntil: 'domcontentloaded' });
await loading.waitForTimeout(500);
await loading.evaluate(() => {
  const el = document.getElementById('world-loading');
  el.classList.add('is-active');
  el.classList.remove('is-ready');
});
await loading.waitForTimeout(700);
await loading.screenshot({ path: `${out}/after-loading-2027.png` });
await loadingContext.close();

await browser.close();
console.log('UI 2027 SHOTS DONE');
