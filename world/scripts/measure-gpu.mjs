/**
 * Real GPU frame-time and memory measurement for TGG World.
 *
 * This harness starts nothing: point it at a running dev server.
 *
 *   node scripts/measure-gpu.mjs [url] [sceneId] [seconds]
 *
 * It tries hardware WebGL first (D3D11 ANGLE, GPU enabled) and only falls back
 * to SwiftShader when the browser refuses a real adapter. The report always
 * says which one it got, and a software run is never labelled as hardware
 * performance.
 */
import { chromium } from 'playwright';

const url = process.argv[2] || 'http://127.0.0.1:5175/world.html#debug';
const sceneId = process.argv[3] || 'scene-district';
const seconds = Number(process.argv[4] || 5);

const HARDWARE_ARGS = [
  '--no-sandbox',
  '--ignore-gpu-blocklist',
  '--enable-gpu',
  '--use-angle=d3d11',
  '--enable-features=Vulkan',
  '--disable-frame-rate-limit',
];
const SOFTWARE_ARGS = [
  '--no-sandbox',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find(Boolean);
}

const SOFTWARE_MATCH = /swiftshader|software|llvmpipe|basic render|mesa offscreen/i;

async function boot(executablePath, args) {
  const browser = await chromium.launch({ executablePath, args, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return { browser, page, errors };
}

const RENDERER_PROBE = () => {
  const canvas = document.querySelector('canvas');
  if (!canvas) return { renderer: 'no canvas', software: true, vendor: null };
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) return { renderer: 'no webgl', software: true, vendor: null };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const vendor = info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
  return { renderer: String(renderer), vendor: String(vendor), webgl2: Boolean(gl instanceof WebGL2RenderingContext) };
};

async function enterScene(page) {
  const start = page.getByRole('button', { name: /^start a new life/i }).first();
  if (await start.count()) {
    await start.click();
    await page.getByLabel('Character name').first().fill('GPU QA');
    await page.getByRole('button', { name: /^continue$/i }).first().click();
    await page.locator('.w-card-choice').first().click();
    await page.getByRole('button', { name: /^continue$/i }).first().click();
    await page.getByRole('button', { name: /^continue$/i }).first().click();
    await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
    await page.getByRole('button', { name: /^continue$/i }).first().click();
    await page.getByRole('button', { name: /^start career$/i }).first().click();
    await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
    await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  }
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 45000 });
  await page.waitForTimeout(2500);
  await page.evaluate(id => window.__TGG_WORLD__.enterScene(id), sceneId);
  await page.waitForTimeout(3000);
}

const SAMPLE = ms => new Promise(resolve => {
  const times = [];
  let last = performance.now();
  const start = last;
  const tick = now => {
    times.push(now - last);
    last = now;
    if (now - start < ms) requestAnimationFrame(tick);
    else resolve(times);
  };
  requestAnimationFrame(tick);
});

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function statsOf(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const mean = sorted.reduce((sum, value) => sum + value, 0) / (sorted.length || 1);
  const p50 = percentile(sorted, 0.5);
  return {
    frames: sorted.length,
    meanMs: Number(mean.toFixed(2)),
    p50Ms: Number(p50.toFixed(2)),
    p95Ms: Number(percentile(sorted, 0.95).toFixed(2)),
    p99Ms: Number(percentile(sorted, 0.99).toFixed(2)),
    minMs: Number((sorted[0] || 0).toFixed(2)),
    maxMs: Number((sorted[sorted.length - 1] || 0).toFixed(2)),
    fps: p50 ? Number((1000 / p50).toFixed(1)) : 0,
    over33ms: sorted.filter(value => value > 33.4).length,
  };
}

async function measure(page) {
  const adapter = await page.evaluate(RENDERER_PROBE);
  const times = await page.evaluate(SAMPLE, Math.round(seconds * 1000));
  const detail = await page.evaluate(() => {
    const api = window.__TGG_WORLD__;
    const memory = performance.memory
      ? {
        usedJSHeapMB: Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)),
        totalJSHeapMB: Number((performance.memory.totalJSHeapSize / 1048576).toFixed(1)),
        limitMB: Number((performance.memory.jsHeapSizeLimit / 1048576).toFixed(1)),
      }
      : null;
    let graphics = null;
    try { graphics = api.graphics?.() || null; } catch { graphics = null; }
    let session = null;
    try { session = api.perf?.() || null; } catch { session = null; }
    const canvas = document.querySelector('canvas');
    return {
      memory,
      graphics,
      session,
      canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
      pixelRatio: window.devicePixelRatio,
      scene: api?.session?.currentSceneId || null,
    };
  });
  return { adapter, ...detail, frame: statsOf(times), raw: times };
}

let executablePath = chromePath();
let run = await boot(executablePath, HARDWARE_ARGS);
await enterScene(run.page);
let result = await measure(run.page);
let software = SOFTWARE_MATCH.test(result.adapter.renderer || '') || !result.adapter.webgl2;

if (software) {
  // Hardware was not available: re-run under SwiftShader so the numbers at least
  // describe a consistent software baseline, and say so in the report.
  await run.browser.close();
  run = await boot(executablePath, SOFTWARE_ARGS);
  await enterScene(run.page);
  result = await measure(run.page);
  software = true;
}

const report = {
  timestamp: new Date().toISOString(),
  url,
  scene: sceneId,
  software,
  hardware: !software,
  /**
   * A frame rate from a software rasteriser is not a GPU frame rate. The caller
   * must not quote this number as device performance when this flag is true.
   */
  claimableAsDevicePerformance: !software,
  adapter: result.adapter,
  viewport: { canvas: result.canvas, devicePixelRatio: result.pixelRatio },
  frame: result.frame,
  renderer: result.graphics?.render || result.graphics || null,
  sessionPerf: result.session,
  memory: result.memory,
  errors: run.errors.slice(0, 5),
};

console.log(JSON.stringify(report, null, 2));
await run.browser.close();
