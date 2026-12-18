/** Diagnostic: open the Atlas, then the console, and hit-test the tuning button. */
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(30000);

try {
  await page.goto('http://127.0.0.1:5173/world.html?v=probe-stack', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const click = async (sel, text) => {
    const t = page.locator(sel, { hasText: text }).first();
    await t.scrollIntoViewIfNeeded().catch(() => {});
    await t.click({ force: true });
    await page.waitForTimeout(600);
  };
  await click('button:visible', /^Start (a new life|your life)/i);
  await page.getByLabel('Character name').first().fill('Stack QA');
  for (let step = 0; step < 8; step += 1) {
    if (await page.locator('.w-menu-entry').first().isVisible().catch(() => false)) break;
    const card = page.locator('.w-card-choice:visible, .w-choice-card:visible').first();
    if (await card.isVisible().catch(() => false)) await card.click({ force: true }).catch(() => {});
    const foot = page.locator('.w-create-foot button.primary:visible').first();
    if (await foot.isVisible().catch(() => false)) await foot.click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1500);
  const entry = page.locator('.w-menu-entry').first();
  await entry.scrollIntoViewIfNeeded().catch(() => {});
  await entry.click({ force: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
  await page.waitForTimeout(2600);
  for (let i = 0; i < 5; i += 1) {
    if (await page.locator('.tgg-cine-skip').isVisible().catch(() => false)) await page.locator('.tgg-cine-skip').click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // Leave the Atlas open, then open the console on top of it.
  await page.evaluate(() => { window.__TGG_WORLD__.hud.setPaused(true); });
  await page.waitForTimeout(400);
  await page.locator('.tgg-pause-action').filter({ hasText: 'Atlas of Echoes' }).first().click({ force: true });
  await page.locator('.w-mystic-universes').waitFor();
  await page.evaluate(() => { window.__TGG_WORLD__.studio(); });
  await page.locator('.w-console').waitFor({ state: 'visible' });
  await page.waitForTimeout(900);

  const hit = await page.evaluate(() => {
    const tune = [...document.querySelectorAll('.w-console-tune')].find((b) => /432/.test(b.textContent || ''));
    const r = tune.getBoundingClientRect();
    const top = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2));
    return {
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      top: top ? `${top.tagName}.${top.className}`.slice(0, 60) : null,
      mystic: document.querySelectorAll('.w-mystic-root').length,
    };
  });
  // A real pointer click, not a dispatched event.
  await page.mouse.click(hit.rect[0] + hit.rect[2] / 2, hit.rect[1] + hit.rect[3] / 2);
  await page.waitForTimeout(500);
  const selected = await page.locator('.w-console-tune.on').first().textContent();
  console.log('HIT', JSON.stringify(hit));
  console.log('SELECTED_AFTER_REAL_CLICK', selected);
  await page.screenshot({ path: '/tmp/probe-studio-stack.png' });
} catch (error) {
  console.log('PROBE STOPPED:', String(error?.message || error).split('\n')[0]);
} finally {
  await browser.close();
}
