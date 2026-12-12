/** Mobile HUD and dialogue layout check using the actual gameplay entry.
 * The conversation is staged only to isolate the overlay; no movement evidence.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:4173/world.html';
const output = process.env.TGG_EVIDENCE_DIR || 'artifacts/compact-interface';
const compare = process.env.TGG_INTERFACE_COMPARISON === '1';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const button = (name) => page.getByRole('button', { name }).first();
  await button(/^start a new life/i).click();
  await page.getByLabel('Character name').first().fill('Interface QA');
  await button(/^continue$/i).click();
  await page.locator('.w-card-choice').first().click();
  await button(/^continue$/i).click();
  await button(/^continue$/i).click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await button(/^continue$/i).click();
  await button(/^start career$/i).click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.locator('.w-prompt-label').filter({ hasText: /get out of bed/i }).waitFor();
  await page.screenshot({ path: join(output, 'touch-hud.png') });
  const roundControls = await page.locator('.w-hud-buttons button:visible').evaluateAll(buttons => buttons.map(el => {
    const { width, height } = el.getBoundingClientRect();
    return { label: el.getAttribute('aria-label'), width, height };
  }));
  if (!compare) {
    assert.ok(roundControls.length >= 2 && roundControls.every(({ width, height }) => width >= 44 && height >= 44));
    assert.equal(await page.locator('.w-objective-timer').isVisible(), false);
  }
  await page.evaluate(() => {
    void window.__TGG_WORLD__.hud.playDialogue({
      lines: [{ speakerId: 'Mom', line: 'Eat something before you head out. The boxes by the window are yours.' }],
    });
  });
  const card = page.locator('.w-dialogue:not([hidden]) .w-dialogue-stage');
  await card.waitFor();
  await page.waitForTimeout(650);
  const bounds = await card.boundingBox();
  const next = card.locator('.w-dialogue-foot button');
  if (!compare) {
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390);
    assert.ok(bounds.height <= 260 && bounds.y + bounds.height <= 844);
    assert.ok((await next.boundingBox()).height >= 44);
    const boxFrame = await card.locator('..').evaluate((el) => {
      const css = getComputedStyle(el);
      return { border: css.borderLeftWidth, shadow: css.boxShadow, padding: css.paddingLeft };
    });
    assert.deepEqual(boxFrame, { border: '0px', shadow: 'none', padding: '0px' });
  }
  await page.screenshot({ path: join(output, 'touch-conversation.png') });
  await next.tap();
  await card.waitFor({ state: 'hidden' });
  console.log(JSON.stringify({ compare, bounds, roundControls, input: 'emulated touch', dialogueDismissed: true }));
} finally { await browser.close(); }
