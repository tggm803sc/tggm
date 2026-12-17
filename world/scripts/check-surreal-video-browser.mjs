/** Focused Chromium timing proof for the two Studio 808 video sets. No game
 * save is created; the gameplay acceptance script covers the full career. */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const host = '127.0.0.1';
const root = fileURLToPath(new URL('../', import.meta.url));
const vite = await createServer({ root, server: { host, port: 0, hmr: false, middlewareMode: true }, appType: 'custom' });
const { createServer: toHttpServer } = await import('node:http');
const originPage = '/act2-video-fixture';
const server = toHttpServer(async (req, res) => {
  if (req.url !== originPage) return vite.middlewares(req, res);
  const doc = await vite.transformIndexHtml(originPage, `<!doctype html><html lang="en"><head>
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio 808 video verification</title>
    </head><body><main id="stage" style="pointer-events:none"></main><script type="module">
    import '/src/world/game/surreal-video.css';
    import { mountSurrealVideo } from '/src/world/game/surreal-video-ui.js';
    window.openCut = options => {
      window.cutDone = false;
      void mountSurrealVideo({ root: document.querySelector('#stage'), track: { title: 'Jordan — test cut' }, ...options })
        .then(result => { window.cutResult = result; window.cutDone = true; });
    };
    </script></body></html>`);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(doc);
});
await new Promise((done) => server.listen(0, host, done));
let browser;
const url = `http://${host}:${server.address().port}${originPage}`;
const keys = { left: 'ArrowLeft', beat: 'Space', right: 'ArrowRight' };

try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox'],
  });
  async function scenario({ stage, mobile, reduced, expectedMotion }) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1000, height: 725 },
      hasTouch: mobile, isMobile: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    try {
      const errors = [];
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(url);
      await page.waitForFunction(() => typeof window.openCut === 'function');
      await page.evaluate(options => window.openCut(options), { mobileLow: mobile, ultraRealistic: true });
      const dialog = page.getByRole('dialog', { name: 'Studio 808 surreal music video' });
      assert.equal(await dialog.getAttribute('data-motion'), expectedMotion);
      await dialog.getByRole('button', { name: 'Return to Studio 808' }).click();
      await page.waitForFunction(() => window.cutDone);
      assert.equal(await page.evaluate(() => window.cutResult), null);

      await page.evaluate(options => window.openCut(options), { mobileLow: mobile, ultraRealistic: true });
      const openStage = dialog.locator(`button[data-video-stage="${stage}"]`);
      mobile ? await openStage.tap() : await openStage.click();
      const actual = await dialog.locator('section.mv-cut__scene .mv-cut__art').evaluate(el => getComputedStyle(el).animationName);
      assert.equal(actual, expectedMotion === 'cinematic' ? 'mv-cut-drift' : 'none');
      const cue = dialog.locator('[data-next-cue]');
      const mark = [];
      for (let n = 0; n < 8; n++) {
        const timing = await cue.evaluate(node => {
          const id = node.dataset.nextCue;
          const button = document.querySelector(`[data-video-action="${id}"]`);
          const { x, y, width, height } = button.getBoundingClientRect();
          return {
            id, until: Number(node.dataset.targetAt) - performance.now(),
            x: x + width / 2, y: y + height / 2, width, height,
          };
        });
        assert.ok(timing.width >= 44 && timing.height >= 44);
        // Both paths send real browser input rather than modifying the model.
        await sleep(Math.max(0, timing.until - 20));
        mobile ? await page.touchscreen.tap(timing.x, timing.y) : await page.keyboard.press(keys[timing.id]);
        mark.push(timing.id);
      }
      const keep = dialog.getByRole('button', { name: 'Keep this music video' });
      mobile ? await keep.tap() : await keep.click();
      await page.waitForFunction(() => window.cutDone);
      const result = await page.evaluate(() => window.cutResult);
      assert.equal(result.stageId, stage);
      assert.ok(result.hits.reduce((total, hit) => total + hit, 0) >= 12, JSON.stringify(result));
      assert.deepEqual(errors, []);
      return { stage, controls: mobile ? 'touch' : 'keyboard', motion: expectedMotion, marks: mark, result };
    } finally {
      await context.close();
    }
  }

  const highway = await scenario({ stage: 'neon-highway', mobile: false, reduced: false, expectedMotion: 'cinematic' });
  const turntable = await scenario({ stage: 'zero-gravity-turntable', mobile: true, reduced: true, expectedMotion: 'still' });
  console.log('STUDIO_808_VIDEO_CHROMIUM', JSON.stringify({ highway, turntable }));
} finally {
  await browser?.close();
  await vite.close();
  await new Promise((done) => server.close(done));
}
