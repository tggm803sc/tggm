/**
 * Fixed-camera render diagnostic. Uses a disposable career and a saved checkpoint
 * to make render profiles comparable. This is separate from story acceptance.
 *
 * node scripts/profile-world-render.mjs [worldUrl] [scene] [profiles]
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { worldStorageState } from './lib/world-browser-fixture.mjs';
import { chromiumArgs, chromiumExecutable } from '../tools/tgg-browser/src/runtime.mjs';

const [base = 'http://127.0.0.1:5173/world.html', scene = 'apartments', profiles = 'auto,mobile-low'] = process.argv.slice(2);
const checkpoints = {
  apartments: { stage: 'first-apartment', player: { x: 0, y: 0, z: 24, heading: Math.PI } },
  'family-home': { stage: 'family-home', player: { x: -5.6, y: 0, z: -3, heading: Math.PI / 2 } },
};
const selectedProfiles = profiles.split(',');
const checkpoint = checkpoints[scene];
assert.ok(checkpoint, 'Specify apartments or family-home.');
assert.ok(selectedProfiles.every(id => ['auto', 'mobile-low', 'mobile-balanced', 'pc-high', 'pc-ultra'].includes(id)),
  'Specify comma-separated engine profile IDs.');

const viewport = { width: 640, height: 400 };
const browser = await chromium.launch({ executablePath: chromiumExecutable(), args: chromiumArgs() });
try {
  const results = [];
  for (const requested of selectedProfiles) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, storageState: worldStorageState(base, { ...checkpoint, scene }) });
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Performance.enable');
      const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]));
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      const start = Date.now();
      await page.getByRole('button', { name: /^continue\b/i }).first().click();
      await page.waitForFunction(expected => window.__TGG_WORLD__?.pose()?.scene === expected, `scene-${scene}`);
      const loadedMs = Date.now() - start;
      if (requested !== 'auto') await page.evaluate(id => { window.__TGG_WORLD__.session.applyProfile(id); }, requested);
      await page.waitForTimeout(5000);
      const graphicsBefore = await page.evaluate(() => window.__TGG_WORLD__.graphics());
      const before = await metrics();
      await page.evaluate(() => window.__TGG_WORLD__.session.debugResetFrames());
      const sampleStart = Date.now();
      await page.waitForFunction(() => window.__TGG_WORLD__?.perf()?.frames >= 30, null, { timeout: 45000 });
      const elapsedMs = Date.now() - sampleStart;
      const render = await page.evaluate(() => {
        const world = window.__TGG_WORLD__;
        return { position: world.pose()?.player, graphics: world.graphics(), timing: world.perf(), geometry: world.session.debugRenderAudit() };
      });
      const after = await metrics();
      assert.equal(render.timing.scene, `scene-${scene}`);
      assert.ok(Math.hypot(render.position.x - checkpoint.player.x, render.position.z - checkpoint.player.z) < 0.25,
        'The measured view must start from the requested checkpoint.');
      results.push({
        requested, loadedMs, elapsedMs,
        profileAtStartOfSample: graphicsBefore,
        ...render,
        rendererMainThread: {
          taskMs: Math.round((after.TaskDuration - before.TaskDuration) * 1000),
          scriptMs: Math.round((after.ScriptDuration - before.ScriptDuration) * 1000),
          jsHeapUsedBytes: after.JSHeapUsedSize,
        },
      });
      console.error(`${requested}: ${render.timing.fps} median-derived FPS; ${render.geometry.calls} draws`);
    } finally {
      await context.close();
    }
  }
  console.log(JSON.stringify({ base, viewport, scene, mode: 'fixed checkpoint, Chromium SwiftShader', gpuTiming: 'unmeasured', results }, null, 2));
} finally {
  await browser.close();
}
