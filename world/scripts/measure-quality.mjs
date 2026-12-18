#!/usr/bin/env node
/**
 * Measure a running page and print one JSON object.
 *
 *   node scripts/measure-quality.mjs http://127.0.0.1:5199/body-preview.html?body=coupe
 *
 * Reports frame-time p50/p95 over a fixed number of animation frames, draw calls
 * and triangle counts where the page exposes its three.js renderer, JS heap where
 * Chrome exposes `performance.memory`, and navigation timing.
 *
 * Exits non-zero if the page never becomes ready, so a caller can tell "the page
 * is slow" from "the page never rendered".
 *
 * The GPU string is whatever the browser reports. A discrete-desktop sample is
 * not mobile evidence and this script does not pretend otherwise: it prints the
 * renderer it actually got so the caller can label the result correctly.
 */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const url = args.find((arg) => !arg.startsWith('--'));
const option = (name, fallback) => {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  return hit ? Number(hit.split('=')[1]) : fallback;
};

if (!url) {
  console.error('usage: node scripts/measure-quality.mjs <url> [--frames=180] [--ready-timeout=25000]');
  process.exit(2);
}

const frames = option('frames', 180);
const readyTimeout = option('ready-timeout', 25000);

const CHROME_PATHS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
];
const executablePath = CHROME_PATHS.find((candidate) => existsSync(candidate));

const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const consoleErrors = [];
page.on('pageerror', (error) => consoleErrors.push(String(error.message).slice(0, 200)));

const startedAt = Date.now();
let ready = false;
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: readyTimeout });
  await page.waitForFunction(
    () => {
      if (document.readyState !== 'complete') return false;
      const canvas = document.querySelector('canvas');
      if (!canvas) return false;
      const rect = canvas.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    },
    null,
    { timeout: readyTimeout },
  );
  ready = true;
} catch (error) {
  console.log(
    JSON.stringify(
      {
        url,
        ready: false,
        error: String(error.message).split('\n')[0],
        loadMs: Date.now() - startedAt,
        consoleErrors,
      },
      null,
      2,
    ),
  );
  await browser.close();
  process.exit(1);
}

const loadMs = Date.now() - startedAt;

const result = await page.evaluate(async ({ frames: frameCount }) => {
  const findRenderer = () => {
    const candidates = [
      window.__BODY_PREVIEW__,
      window.__CABIN_PREVIEW__,
      window.__TGG_WORLD__,
      window.__SHOWROOM__,
    ];
    for (const candidate of candidates) {
      if (!candidate) continue;
      if (candidate.renderer?.info) return candidate.renderer;
      if (candidate.scene?.renderer?.info) return candidate.scene.renderer;
    }
    return null;
  };

  const navigation = performance.getEntriesByType('navigation')[0] || null;
  const firstPaint = performance.getEntriesByType('paint').find((entry) => entry.name === 'first-contentful-paint');

  const deltas = [];
  let last = performance.now();
  await new Promise((resolve) => {
    let count = 0;
    const tick = (now) => {
      deltas.push(now - last);
      last = now;
      count += 1;
      if (count < frameCount) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });

  const measured = deltas.slice(Math.min(10, deltas.length - 1)).sort((a, b) => a - b);
  const at = (p) => measured[Math.min(measured.length - 1, Math.floor(measured.length * p))] ?? null;

  const canvas = document.querySelector('canvas');
  const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const renderer = findRenderer();

  return {
    gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown',
    vendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : 'unknown',
    frames: measured.length,
    frameMsP50: at(0.5),
    frameMsP95: at(0.95),
    frameMsMax: measured[measured.length - 1] ?? null,
    drawCalls: renderer ? renderer.info.render.calls : null,
    triangles: renderer ? renderer.info.render.triangles : null,
    geometries: renderer ? renderer.info.memory.geometries : null,
    textures: renderer ? renderer.info.memory.textures : null,
    rendererFound: Boolean(renderer),
    heapUsedMb: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : null,
    heapLimitMb: performance.memory ? Number((performance.memory.jsHeapSizeLimit / 1048576).toFixed(1)) : null,
    domContentLoadedMs: navigation ? Number(navigation.domContentLoadedEventEnd.toFixed(1)) : null,
    loadEventMs: navigation ? Number(navigation.loadEventEnd.toFixed(1)) : null,
    firstContentfulPaintMs: firstPaint ? Number(firstPaint.startTime.toFixed(1)) : null,
    devicePixelRatio: window.devicePixelRatio,
    viewport: { width: window.innerWidth, height: window.innerHeight },
  };
}, { frames });

console.log(JSON.stringify({ url, ready, loadMs, ...result, consoleErrors }, null, 2));
await browser.close();
process.exit(ready ? 0 : 1);
