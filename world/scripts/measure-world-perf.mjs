#!/usr/bin/env node
/**
 * Measures the built TGG World page in Chromium at an Android phone size.
 *
 *   node scripts/measure-world-perf.mjs http://127.0.0.1:4173 artifacts/perf/world-perf.json
 *
 * It reports what the page actually did: navigation timings, paint marks,
transfer size, a frame count over three seconds and a screenshot. It never
 * claims a frame rate for a page that rendered no canvas; that is a failure.
 * Page errors are recorded, not fatal: this measurement runs beside the game
 * suite, which already decides whether gameplay passed.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const base = (process.argv[2] ?? 'http://127.0.0.1:4173').replace(/\/$/, '');
const out = process.argv[3] ?? 'artifacts/perf/world-perf.json';
const sampleMs = 3000;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error && error.message ? error.message : error)));

  const startedAt = Date.now();
  await page.goto(`${base}/world.html`, { waitUntil: 'load', timeout: 60000 });
  const wallMs = Date.now() - startedAt;

  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const paints = performance.getEntriesByType('paint').map((entry) => ({ name: entry.name, ms: Math.round(entry.startTime) }));
    const resources = performance.getEntriesByType('resource');
    const transferBytes = resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
    return {
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load: nav ? Math.round(nav.loadEventEnd) : null,
      paints,
      requests: resources.length,
      transferBytes,
      canvas: document.querySelectorAll('canvas').length,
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
    timing,
    frameSampleMs: sampleMs,
    frames,
    approxFps: Math.round((frames / sampleMs) * 1000),
    transferMegabytes: Number((timing.transferBytes / 1048576).toFixed(2)),
    screenshot: shot,
    pageErrors: pageErrors.slice(0, 20),
  };
  await writeFile(out, JSON.stringify(report, null, 2));
  console.log(`world perf: ${report.approxFps} fps over ${sampleMs} ms, load ${timing.load} ms, ${report.transferMegabytes} MB, ${timing.canvas} canvas`);
  console.log(`evidence: ${out} and ${shot}`);
  if (!timing.canvas) throw new Error('the world page rendered no canvas');
} finally {
  await browser.close();
}
