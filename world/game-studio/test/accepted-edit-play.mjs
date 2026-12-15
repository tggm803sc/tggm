// Run against a local Vite dev/preview server, not production.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
const base = new URL(process.env.TGG_STUDIO_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'Local test only');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const out = [];
try {
  for (const [width, height] of [[1366, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let navigations = 0;
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
    await page.goto(new URL('game-studio/index.html', base).href);
    const room = page.locator('#chester-edit-play');
    const status = room.getByRole('status');
    const storage = () => page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
    const original = await storage();
    await room.getByRole('button', { name: 'Open Chester test room' }).click();
    await status.filter({ hasText: 'Edit mode' }).waitFor();
    const viewport = room.locator('canvas');
    assert.ok(await viewport.isVisible());
    const before = await viewport.screenshot();
    const painted = async (selector, value) => {
      const field = room.locator(selector);
      return field.evaluate(async (input, v) => {
        const t = performance.now();
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return Math.round(performance.now() - t);
      }, value);
    };
    const chairMs = await painted('[data-edit=chairX]', '1');
    const afterChair = await viewport.screenshot();
    assert.ok(!before.equals(afterChair), 'moving the chair changes the visible pixels');
    const lampMs = await painted('[data-edit=lamp]', '75');
    const afterLamp = await viewport.screenshot();
    assert.ok(!afterChair.equals(afterLamp), 'increasing the light changes the visible pixels');
    const started = performance.now();
    await room.getByRole('button', { name: 'Play', exact: true }).click();
    await status.filter({ hasText: /Chair 1.00 m. Lamp 75%/ }).waitFor();
    const playMs = Math.round(performance.now() - started);
    assert.ok(await room.getByLabel('Chair position').isDisabled());
    const beforeWalking = await viewport.screenshot();
    await room.getByRole('button', { name: 'Forward', exact: true }).click();
    assert.ok(!beforeWalking.equals(await viewport.screenshot()), 'walk button moves inside the edited 3D room');
    await room.getByRole('button', { name: 'Stop and edit' }).click();
    assert.equal(await room.getByLabel('Chair position').inputValue(), '1');
    assert.equal(await room.getByLabel('Lamp brightness').inputValue(), '75');
    await room.getByRole('button', { name: 'Close room' }).click();
    assert.equal(await viewport.count(), 0);
    assert.equal(await storage(), original);
    assert.equal(navigations, 1);
    assert.deepEqual(errors, []);
    out.push({ width, height, chairMs, lampMs, playMs, navigations, saveUnchanged: true });
    await page.close();
  }
  console.log(JSON.stringify({ desktopAndSimulatedTouch: true, measures: 'Browser event to two animation frames; Play click to confirmation; not hardware benchmark', results: out }, null, 2));
} finally {
  await browser.close();
}
