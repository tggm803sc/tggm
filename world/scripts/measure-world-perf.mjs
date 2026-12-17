#!/usr/bin/env node
/**
 * Measures the built TGG World page in Chromium at an Android phone size.
 *
 *   node scripts/measure-world-perf.mjs http://127.0.0.1:4173 artifacts/perf/world-perf.json
 *
 * It reports what the page actually did: navigation timings, paint marks,
 * transfer size, a frame count over three seconds and a screenshot.
 *
 * The world draws its canvas after the loading screen clears, so the script
 * waits for a canvas to appear (up to 25 seconds) before it samples frames.
 * It fails only if the page never drew one. Page errors are recorded, not
 * fatal: this measurement runs beside the game suite, which already decides
 * whether gameplay passed.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const base = (process.argv[2] ?? 'http://127.0.0.1:4173').replace(/\/$/, '');
const out = process.argv[3] ?? 'artifacts/perf/world-perf.json';
const sampleMs = 3000;
const canvasWaitMs = 25000;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error && error.message ? error.message : error)));

  const startedAt = Date.now();
  await page.goto(`${base}/world.html`, { waitUntil: 'load', timeout: 60000 });
  const wallMs = Date.now() - startedAt;

  // The loading overlay clears when the world is ready; the canvas is added
  // then. Wait for either, then keep checking the canvas itself.
  await page
    .waitForSelector('#world-loading.is-ready, #world-root canvas, canvas', { timeout: canvasWaitMs })
    .catch(() => {});

  let canvas = 0;
  const canvasStartedAt = Date.now();
  for (let attempt = 0; attempt < 50; attempt += 1) {
    canvas = await page.evaluate(() => document.querySelectorAll('canvas').length);
    if (canvas > 0) break;
    await page.waitForTimeout(500);
  }
  const canvasWait = Date.now() - canvasStartedAt;

  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const paints = performance.getEntriesByType('paint').map((entry) => ({ name: entry.name, ms: Math.round(entry.startTime) }));
    const resources = performance.getEntriesByType('resource');
    const transferBytes = resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
    const loading = document.querySelector('#world-loading');
    return {
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load: nav ? Math.round(nav.loadEventEnd) : null,
      paints,
      requests: resources.length,
      transferBytes,
      canvas: document.querySelectorAll('canvas').length,
      loadingReady: Boolean(loading && loading.classList.contains('is-ready')),
      loadTick: loading ? loading.getAttribute('data-load-tick') : null,
      loadError: loading ? loading.getAttribute('data-load-error') : null,
    };
  });

  const frames = await page.evaluate((ms) => new Promise((resolve) => {
    let seen = 0;
    const start = performance.now();
    function step() {
      seen += 1;
      if (performance.now() - start >= ms) resolve(seen);
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }), sampleMs);

  await mkdir(dirname(out), { recursive: true });
  const shot = join(dirname(out), 'world-android.png');
  await page.screenshot({ path: shot });

  const report = {
    base,
    viewport: '412x915 @2x',
    wallMs,
    canvasWait,
    timing,
    frameSampleMs: sampleMs,
    frames,
    approxFps: Math.round((frames / sampleMs) * 1000),
    transferMegabytes: Number((timing.transferBytes / 1048576).toFixed(2)),
    screenshot: shot,
    pageErrors: pageErrors.slice(0, 20),
  };
  await writeFile(out, JSON.stringify(report, null, 2));
  console.log(
    `world perf: ${report.approxFps} fps over ${sampleMs} ms, load ${timing.load} ms, ${report.transferMegabytes} MB, ${timing.canvas} canvas after ${canvasWait} ms`,
  );
  console.log(`evidence: ${out} and ${shot}`);
  if (!timing.canvas) {
    throw new Error(
      `the world page rendered no canvas within ${canvasWaitMs} ms (loadingReady=${timing.loadingReady}, loadError=${timing.loadError})`,
    );
  }
} finally {
  await browser.close();
}
