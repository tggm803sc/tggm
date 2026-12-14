/** Matched staged Chester commercial frontage and roadway captures in the actual TGG World renderer. No playthrough claim. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out] = process.argv.slice(2);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Chester Street QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugState.sceneId === 'scene-family-home');
  const footprint = await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    session.applyDisplayProfile('mobile-low', { silent: true });
    session.enterScene('scene-neighborhood', { spawn: { x: 12, z: 8, heading: 0 } });
    session.debugSetHour(11);
    const pose = session.debugPose();
    return { scene: pose.scene, colliders: pose.colliders, surfaces: pose.surfaces };
  });
  assert.equal(footprint.scene, 'scene-neighborhood');
  const shots = [
    { name: 'market-across-street', x: 9.4, y: 1.7, z: 8.1, tx: 15.3, ty: 1.45, tz: 17.5 },
    { name: 'main-street-crosswalk', x: 2.8, y: 1.55, z: 10.2, tx: 16, ty: 1.2, tz: 15.3 },
  ];
  const frames = [];
  for (const { name, ...pose } of shots) {
    const trials = [];
    let actual;
    for (let repeat = 0; repeat < 2; repeat++) {
      const trial = await page.evaluate((pose) => {
        const { session, graphics } = window.__TGG_WORLD__;
        // Rebuild the same disposable scene so both passes start with the
        // same traffic, culling and adaptive-budget history.
        session.applyDisplayProfile('mobile-low', { silent: true });
        session.enterScene('scene-neighborhood', { spawn: { x: 12, z: 8, heading: 0 } });
        session.debugSetHour(11);
        const actual = session.debugObserve(pose);
        return new Promise((resolve, reject) => {
          let previous = session.debugFrameStats().frames;
          let warmup = 2, callbacks = 0;
          const samples = [];
          const step = () => {
            if (++callbacks > 180) return reject(new Error('No new rendered frames at this pose'));
            const rendered = session.debugFrameStats().frames;
            if (rendered > previous) {
              previous = rendered;
              if (warmup) warmup--;
              else {
                const g = graphics();
                const { profile, renderer, webgl, pixelRatio, shadows, shadowMapSize, drawDistance,
                  post, ambientOcclusion, qualityStep, qualityLever } = g;
                samples.push({
                  rendered, scene: session.debugPose().scene, draws:g.render.calls, triangles:g.render.triangles,
                  config:{profile,renderer,webgl,pixelRatio,shadows,shadowMapSize,drawDistance,post,ambientOcclusion,qualityStep,qualityLever},
                });
                if (samples.length === 4) return resolve({ actual, samples });
              }
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }, pose);
      actual ??= trial.actual;
      assert.deepEqual(trial.actual, actual);
      for (const sample of trial.samples) {
        assert.equal(sample.scene, 'scene-neighborhood');
        assert.equal(sample.config.profile, 'mobile-low');
        assert.ok(sample.draws > 10, 'capture has no rendered world');
      }
      trials.push(trial.samples);
    }
    const path = join(out, prefix + '-' + name + '.png');
    await page.screenshot({ path, timeout: 60000, scale: 'css' });
    frames.push({ name, actual, trials });
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, prefix + '.json'), JSON.stringify({ staged: true, input: 'emulated touch, Chromium SwiftShader', footprint, viewport: page.viewportSize(), frames }, null, 2));
  console.log(JSON.stringify(frames));
} finally { await browser.close(); }
