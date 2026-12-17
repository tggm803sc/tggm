// Compare actual showroom WebGL draws in local Chromium. No personal saves.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [baseline, candidate] = process.argv.slice(2).map(s => new URL(s));
assert(baseline && candidate, 'Supply the baseline and candidate loopback World URLs');
for (const url of [baseline, candidate]) assert.equal(url.origin.match(/^http:\/\/127\.0\.0\.1:\d+$/)?.[0], url.origin);
const save = await readFile(new URL('../test/fixtures/garage-before-load.json', import.meta.url), 'utf8');
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function opt(url, reducedMotion, testControls = false) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion,
    storageState: { cookies: [], origins: [{ origin: url.origin, localStorage: [
      { name: 'tgg-world:saves:v1', value: save },
    ] }] },
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__showroomDraws = 0;
      for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
        for (const key of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          if (!Object.hasOwn(proto, key)) continue;
          const draw = proto[key];
          proto[key] = function (...args) {
            if (this.canvas.classList?.contains('sr-canvas')) window.__showroomDraws++;
            return draw.apply(this, args);
          };
        }
      }
    });
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^Game Modes\b/ }).tap({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Vehicles', exact: true }).tap({ timeout: 50_000 });
    const canvas = page.locator('canvas.sr-canvas');
    await canvas.waitFor();
    const count = () => page.evaluate(() => window.__showroomDraws);
    const nextDraw = before => page.waitForFunction(n => window.__showroomDraws > n, before, { timeout: 20_000 });
    await nextDraw(0);
    const frames = n => page.evaluate(n => new Promise(resolve => {
      const next = () => --n > 0 ? requestAnimationFrame(next) : resolve();
      requestAnimationFrame(next);
    }), n);
    await frames(4); // Ignore initial shader compile and layout/paint.
    const before = await count();
    await frames(8);
    const idleDraws = await count() - before;
    const controlDraws = {};
    if (testControls) {
      const taps = [
        ['light', page.getByRole('button', { name: 'Toggle inspection lighting' })],
        ['browse', page.getByRole('button', { name: 'Preview next vehicle' })],
      ];
      for (const [action, button] of taps) {
        const start = await count();
        await button.tap();
        await nextDraw(start);
        controlDraws[action] = await count() - start;
      }
      const start = await count();
      const bounds = await canvas.boundingBox();
      // Exercise a genuine touch drag, not an invocation of the renderer.
      const cdp = await context.newCDPSession(page);
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 70, y: y + 15 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await nextDraw(start);
      controlDraws.orbit = await count() - start;
      const startResize = await count();
      await page.setViewportSize({ width: 940, height: 844 });
      await nextDraw(startResize);
      controlDraws.resize = await count() - startResize;
      // The paint controls are hidden on the portrait layout.
      const startPaint = await count();
      await page.getByRole('button', { name: 'Paint: Electric Blue' }).tap();
      await nextDraw(startPaint);
      controlDraws.widePaint = await count() - startPaint;
      await page.getByRole('button', { name: 'Back', exact: true }).tap();
      await canvas.waitFor({ state: 'detached' });
    }
    return { idleDraws, controlDraws };
  } finally {
    await context.close();
  }
}

try {
  const base = await opt(baseline, 'reduce');
  const fixed = await opt(candidate, 'reduce', true);
  const normal = await opt(candidate, 'no-preference');
  console.log(JSON.stringify({ viewport: [390, 844], animationFrames: 8, baseline: base, candidate: fixed, normal }));
  assert(base.idleDraws > 0, 'The baseline should demonstrate redundant idle drawing');
  assert.equal(fixed.idleDraws, 0, 'Settled reduced-motion preview should not issue WebGL draws');
  assert(normal.idleDraws > 0, 'Normal-motion auto-spin should remain running');
} finally {
  await browser.close();
}
