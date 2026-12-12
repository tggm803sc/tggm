/**
 * TGG World · awakening continuity trace.
 *
 * Plays the `awakening` cinematic straight through without seeking and records
 * per-frame body state from inside the page. No screenshots are taken during
 * playback, so the render loop is not stalled and the trace is dense enough to
 * tell a smooth exit from a teleport.
 *
 * Usage:
 *   node scripts/trace-awakening.mjs [baseUrl]
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || process.env.TGG_WORLD_URL || 'http://127.0.0.1:4177/world.html';
const outDir = path.resolve(process.cwd(), 'screenshots', '2027-wake-continuous');
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);

  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Evidence');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.waitForTimeout(1200);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 120000 });
  await page.evaluate(() => window.__TGG_WORLD__?.skipCinematic?.());
  await page.waitForTimeout(1200);

  const started = await page.evaluate(() => {
    const world = window.__TGG_WORLD__;
    window.__T = [];
    window.__DONE = false;
    const t0 = performance.now();
    const tick = () => {
      const c = world?.session?.cinematicState ?? null;
      if (c) {
        const p = world?.pose?.()?.player ?? null;
        window.__T.push({
          wall: Math.round(performance.now() - t0),
          at: c.elapsedSeconds,
          id: c.id,
          active: c.active,
          shot: c.shotIndex,
          prog: Math.round(c.shotProgress * 1000) / 1000,
          motion: c.motion,
          pose: c.pose,
          x: p?.x ?? null, y: p?.y ?? null, z: p?.z ?? null,
        });
      }
      if (c && !c.active && window.__T.length > 1) { window.__DONE = true; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return world?.session?.playCinematicById?.('awakening') ?? { ok: false };
  });
  if (!started?.ok) throw new Error('awakening did not start');

  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (await page.evaluate(() => window.__DONE === true)) break;
    await page.waitForTimeout(200);
  }

  const trace = await page.evaluate(() => window.__T || []);
  const rows = trace.filter((r) => r.id === 'awakening');
  const exit = rows.filter((r) => r.motion === 'bed-exit');

  let maxJump = 0, maxJumpAt = null;
  for (let i = 1; i < exit.length; i++) {
    const a = exit[i - 1], b = exit[i];
    if (a.x == null || b.x == null) continue;
    const run = Math.hypot(b.x - a.x, (b.y ?? 0) - (a.y ?? 0), b.z - a.z);
    const dt = Math.max(0.001, (b.wall - a.wall) / 1000);
    // Normalise to metres per second so a slow frame is not mistaken for a jump.
    const speed = run / dt;
    if (speed > maxJump) { maxJump = speed; maxJumpAt = { from: a.at, to: b.at, run: Math.round(run * 1000) / 1000, dt: Math.round(dt * 1000) / 1000 }; }
  }

  const phases = [];
  for (const r of rows) {
    const label = r.motion === 'bed-exit' ? 'bed-exit ' + Math.round(r.prog * 10) * 10 + '%' : 'shot ' + r.shot;
    if (phases.length && phases[phases.length - 1].label === label) { phases[phases.length - 1].to = r.at; continue; }
    phases.push({ label, from: r.at, to: r.at });
  }

  const report = {
    seeked: false,
    traceRows: rows.length,
    exitFrames: exit.length,
    maxSpeedMetresPerSecond: Math.round(maxJump * 100) / 100,
    maxSpeedAt: maxJumpAt,
    exitY: exit.map((r) => +(r.y ?? 0).toFixed(2)),
    exitZ: exit.map((r) => +(r.z ?? 0).toFixed(2)),
    exitAt: exit.map((r) => r.at),
    phases,
    errors,
  };
  await writeFile(path.join(outDir, 'trace.json'), JSON.stringify({ ...report, trace: rows }, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
