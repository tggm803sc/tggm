/**
 * TGG World · awakening continuous-playback recorder.
 *
 * Plays the `awakening` cinematic from its first frame to its last in real time
 * and records every phase in order. It NEVER calls seekCinematic: it only reads
 * the live playback state, so what it captures is what a player sees.
 *
 * Sampling happens inside the page every animation frame, because one round trip
 * per sample is far too slow to prove continuity: a teleport then shows up as a
 * single large delta between adjacent frames instead of being averaged away.
 *
 * Usage:
 *   node scripts/record-awakening.mjs [baseUrl]
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || process.env.TGG_WORLD_URL || 'http://127.0.0.1:4177/world.html';
const outDir = path.resolve(process.cwd(), 'screenshots', '2027-wake-continuous');

await mkdir(outDir, { recursive: true });

const labelFor = (row) => (row.motion === 'bed-exit'
  ? 'bed-exit-' + String(Math.floor(row.shotProgress * 10) * 10).padStart(2, '0') + 'pct'
  : 'shot-' + row.shotIndex);

const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(120000);

const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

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
    window.__AWAKE_TRACE__ = [];
    window.__AWAKE_DONE__ = false;
    const t0 = performance.now();
    const tick = () => {
      const cinematic = world?.session?.cinematicState ?? null;
      if (cinematic) {
        const body = world?.pose?.()?.player ?? null;
        window.__AWAKE_TRACE__.push({
          wallMs: Math.round(performance.now() - t0),
          id: cinematic.id,
          active: cinematic.active,
          shotIndex: cinematic.shotIndex,
          shotProgress: cinematic.shotProgress,
          motion: cinematic.motion,
          pose: cinematic.pose,
          elapsedSeconds: cinematic.elapsedSeconds,
          x: body?.x ?? null,
          y: body?.y ?? null,
          z: body?.z ?? null,
          heading: body?.heading ?? null,
        });
      }
      if (cinematic && !cinematic.active && window.__AWAKE_TRACE__.length > 1) {
        window.__AWAKE_DONE__ = true;
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return world?.session?.playCinematicById?.('awakening') ?? { ok: false };
  });
  if (!started?.ok) throw new Error('awakening did not start: ' + JSON.stringify(started));

  const captured = [];
  const seen = new Set();
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const probe = await page.evaluate(() => {
      const trace = window.__AWAKE_TRACE__ || [];
      return { latest: trace[trace.length - 1] || null, done: window.__AWAKE_DONE__ === true };
    });
    if (probe.latest?.id === 'awakening') {
      const label = labelFor(probe.latest);
      if (!seen.has(label)) {
        seen.add(label);
        const name = String(captured.length + 1).padStart(2, '0') + '-' + label + '.png';
        await page.screenshot({ path: path.join(outDir, name) });
        captured.push({ name, label, elapsedSeconds: probe.latest.elapsedSeconds });
        console.log('captured ' + name + ' @ ' + probe.latest.elapsedSeconds + 's');
      }
    }
    if (probe.done) break;
    await page.waitForTimeout(150);
  }

  const trace = await page.evaluate(() => window.__AWAKE_TRACE__ || []);
  const rows = trace.filter((row) => row.id === 'awakening');
  const exitRows = rows.filter((row) => row.motion === 'bed-exit');

  let maxJump = 0;
  let maxJumpAt = null;
  for (let i = 1; i < exitRows.length; i++) {
    const a = exitRows[i - 1];
    const b = exitRows[i];
    if (a.x == null || b.x == null) continue;
    const d = Math.hypot(b.x - a.x, (b.y ?? 0) - (a.y ?? 0), b.z - a.z);
    if (d > maxJump) {
      maxJump = d;
      maxJumpAt = { from: a.elapsedSeconds, to: b.elapsedSeconds };
    }
  }

  const phases = [];
  for (const row of rows) {
    const label = labelFor(row);
    if (phases.length && phases[phases.length - 1].label === label) {
      phases[phases.length - 1].lastSeconds = row.elapsedSeconds;
      continue;
    }
    phases.push({ label, firstSeconds: row.elapsedSeconds, lastSeconds: row.elapsedSeconds });
  }

  const final = await page.evaluate(() => ({
    cinematic: window.__TGG_WORLD__?.session?.cinematicState ?? null,
    player: window.__TGG_WORLD__?.pose?.()?.player ?? null,
  }));

  const report = {
    sequence: 'awakening',
    seeked: false,
    finished: final.cinematic ? !final.cinematic.active : false,
    traceRows: rows.length,
    phases,
    captured,
    bedExit: {
      frames: exitRows.length,
      maxJumpMetres: Math.round(maxJump * 1000) / 1000,
      maxJumpAt,
      yPath: exitRows.map((row) => Math.round((row.y ?? 0) * 100) / 100),
      zPath: exitRows.map((row) => Math.round((row.z ?? 0) * 100) / 100),
    },
    finalPlayer: final.player,
    errors,
  };
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify({ ...report, trace: rows }, null, 2));
  console.log(JSON.stringify({ ...report, bedExit: { ...report.bedExit, yPath: report.bedExit.yPath.filter((_, i, a) => i % Math.ceil(a.length / 20 || 1) === 0), zPath: report.bedExit.zPath.filter((_, i, a) => i % Math.ceil(a.length / 20 || 1) === 0) } }, null, 2));
} finally {
  await browser.close();
}
