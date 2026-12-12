/**
 * Phase 6 body acceptance captures: three angles per class shell, on the real
 * GPU, through the same builders the game uses (`body-preview.html`).
 *
 * Each image is written to `screenshots/2027-phase6-bodies/<body>-<view>.png`.
 * The page reports the measured size, so a capture also records the footprint.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:5181/body-preview.html';
const OUT = 'screenshots/2027-phase6-bodies';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const bodies = ['suv', 'pickup', 'coupe', 'muscle'];
const views = ['front', 'side', 'rear'];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

for (const body of bodies) {
  for (const view of views) {
    await page.goto(`${BASE}?body=${body}&view=${view}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__BODY_PREVIEW__, null, { timeout: 60000 });
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => ({
      spec: document.getElementById('spec-label')?.textContent,
      stationQuads: window.__BODY_PREVIEW__?.stats?.stats?.quads ?? null,
      gpu: (() => {
        const gl = window.__BODY_PREVIEW__.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
      })(),
    }));
    const file = `${OUT}/${body}-${view}.png`;
    await page.screenshot({ path: file });
    console.log(`${file} ${info.spec} quads=${info.stationQuads} gpu=${info.gpu}`);
  }
}
console.log(`ERRORS ${JSON.stringify(errors)}`);
await browser.close();
