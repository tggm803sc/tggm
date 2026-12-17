/**
 * Mobile viewport Chromium smoke; measures context allocation, not hardware FPS.
 * Run with a served World URL, or point --local at a checkout's world directory.
 * TGG_EXPECT_CONTEXTS=3 can benchmark the unpatched baseline.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const localRoot = process.argv[2] === '--local' ? resolve(process.argv[3]) : null;
const server = localRoot ? await createServer({
  root: localRoot,
  configFile: resolve(localRoot, 'vite.config.js'),
  cacheDir: resolve(localRoot, '.vite-startup-qa'),
  server: { host: '127.0.0.1', port: 4198, strictPort: true },
}) : null;
let browser;
try {
  await server?.listen();
  const base = server ? 'http://127.0.0.1:4198/world.html' : (process.argv[2] || 'http://127.0.0.1:4198/world.html');
  browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const seen = new WeakSet();
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.startupContexts = [];
    window.recordStartup = false;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const result = getContext.apply(this, args);
      if (result && window.recordStartup && /^webgl/.test(args[0]) && !seen.has(result)) {
        seen.add(result);
        const record = { api: args[0], at: performance.now(), lost: false, gameplay: false };
        this.addEventListener('webglcontextlost', () => { record.lost = true; }, { once: true });
        window.startupContexts.push(record);
        window.addEventListener('tgg-startup-done', () => { record.gameplay = this.getAttribute('aria-label') === 'TGG World play area'; }, { once: true });
      }
      return result;
    };
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  const finish = name => page.getByRole('button', { name }).first().tap();
  await finish(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Android Startup QA');
  await finish(/^continue$/i);
  await page.locator('.w-card-choice').first().tap();
  await finish(/^continue$/i);
  await finish(/^continue$/i);
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).tap();
  await finish(/^continue$/i);
  // Start recording only for entry into the gameplay renderer, not title load or avatar preview.
  await finish(/^start career$/i);
  await page.evaluate(() => { window.recordStartup = true; window.startupAt = performance.now(); });
  await page.locator('.w-menu-entry:not(.is-disabled)').first().tap();
  await page.waitForFunction(() => !!window.__TGG_WORLD__?.graphics?.()?.stats?.fps, null, { timeout: 90000 });
  const result = await page.evaluate(() => {
    window.dispatchEvent(new Event('tgg-startup-done'));
    const { profile, renderer, pixelRatio, nativePixelRatio, shadows } = window.__TGG_WORLD__.graphics();
    const contexts = window.startupContexts.map(({ at, ...record }) =>
      ({ ...record, msAfterInput: Math.round(at - window.startupAt) }));
    return { profile, renderer, pixelRatio, nativePixelRatio, shadows, contexts };
  });
  const expected = Number(process.env.TGG_EXPECT_CONTEXTS || 1);
  console.log(JSON.stringify(result));
  assert.equal(result.contexts.length, expected, 'menu-to-game startup allocated extra GPU contexts');
  assert.equal(result.contexts.filter(row => row.gameplay && !row.lost).length, 1);
  assert.equal(result.contexts.filter(row => row.lost).length, expected === 3 ? 1 : 0);
  assert.equal(result.nativePixelRatio, 3);
  assert.ok(result.profile.startsWith('mobile'), 'actual game loaded a mobile profile');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
}
