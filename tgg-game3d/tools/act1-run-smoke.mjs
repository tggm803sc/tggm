#!/usr/bin/env node
// TGG World · Act I run completion, end to end in a browser.
//
// PR #88 acceptance needs a pass that actually finishes a courier run instead of
// only loading the start card: both arrivals, the leg splits, the completion
// card and the verified save write, then a reload that restores the run from the
// save alone.
//
// The car is placed on each stop through the route's own `#debug` hook. The
// arrival radius, the stage advance, the completion card and the save write all
// run in the page, so this proves the run record and its persistence — not the
// driving feel across the city, which is not deterministic headless.
//
// When the build under test has the career lanes, a `--career` profile is seeded
// and the run's career award is asserted too; on a build without them (PR #88)
// that one line is reported as not applicable instead of passing silently.
//
// Run: npm run build && node tools/act1-run-smoke.mjs [--career artist]

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
const DEVICE = devices['iPhone 12']; // 390x844 CSS px, DPR 3, touch, mobile UA.
const SAVE_KEY = 'tgg.world.act1.v1';
const BACKUP_KEY = 'tgg.world.act1.v1.corrupt';
const PROFILE_KEY = 'tgg.world.profile.v1';
const OPTIONAL_SERVER = /\/api\/world\/(save|runs)$/;

const careerFlag = process.argv.indexOf('--career');
const CAREER = careerFlag >= 0 && process.argv[careerFlag + 1] ? process.argv[careerFlag + 1] : 'artist';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

const results = [];
function record(ok, label, detail = '') {
  results.push({ ok, label });
  console.log(`${ok ? '  pass' : '  FAIL'}  ${label}${detail ? ` · ${detail}` : ''}`);
}
function skip(label, detail = '') {
  console.log(`  n/a   ${label}${detail ? ` · ${detail}` : ''}`);
}
function heading(text) {
  console.log(`\n${text}`);
}

function serveDist() {
  const server = createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (pathname === '/favicon.ico') {
      res.writeHead(204).end();
      return;
    }
    const file = normalize(join(DIST, pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(DIST + sep) && file !== DIST) {
      res.writeHead(403).end('outside dist');
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => done({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

const readSave = (page) => page.evaluate((key) => {
  try { return JSON.parse(window.localStorage.getItem(key) ?? 'null'); } catch { return null; }
}, SAVE_KEY);

const profileSeed = JSON.stringify({
  version: 1,
  id: 'local-player',
  alias: 'Local',
  career: CAREER,
  background: 'independent',
  avatar: 'streetwear',
  createdAt: '2026-12-03T00:00:00.000Z',
  updatedAt: '2026-12-03T00:00:00.000Z',
});

async function main() {
  const { server, origin } = await serveDist();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [];
  const context = await browser.newContext({ ...DEVICE });
  await context.addInitScript(
    (entries) => {
      try {
        for (const [key, value] of entries) {
          if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
        }
      } catch { /* storage blocked */ }
    },
    [[PROFILE_KEY, profileSeed]],
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (OPTIONAL_SERVER.test(message.location?.()?.url ?? '')) return;
    errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('response', (response) => {
    if (response.status() < 400) return;
    if (OPTIONAL_SERVER.test(response.url())) return;
    errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });

  console.log(`TGG World · Act I run completion · ${DEVICE.viewport.width}x${DEVICE.viewport.height} @${DEVICE.deviceScaleFactor}x · chromium ${browser.version()}`);
  console.log(`${origin}/index.html#debug · career lane ${CAREER}`);

  heading('a full Act I courier run');
  await page.goto(`${origin}/index.html#debug`);
  await page.waitForSelector('#start');
  await page.waitForFunction(() => Boolean(window.__tgg?.stops?.length), null, { timeout: 15000 });
  const canvas = await page.evaluate(() => {
    const node = document.querySelector('#scene canvas');
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return { w: Math.round(rect.width), h: Math.round(rect.height) };
  });
  record(Boolean(canvas) && canvas.w > 0 && canvas.h > 0, 'scene: the 3D route paints', canvas ? `canvas ${canvas.w}x${canvas.h}` : 'no canvas in #scene');

  const stops = await page.evaluate(() => window.__tgg.stops.map((stop) => ({ name: stop.name, objective: stop.objective })));
  const objective = (await page.textContent('#objective')).trim();
  record(
    stops.length === 2 && objective === stops[0].objective,
    'start: the card names the first stop',
    `${stops.length} stops · "${objective}"`,
  );
  record(
    (await page.textContent('#stageProgress')).trim() === `Stop 1 of ${stops.length}`,
    'start: the HUD opens on the first leg',
    (await page.textContent('#stageProgress')).trim(),
  );

  await page.click('#btnStart', { noWaitAfter: true });
  await page.waitForSelector('#start.hidden', { state: 'attached' });
  record(
    !(await page.isVisible('#start')) && Number((await page.textContent('#speed')).trim()) >= 0,
    'run: Start leaves the card and the HUD is live',
    `speed ${(await page.textContent('#speed')).trim()}`,
  );

  const seen = [];
  for (let index = 0; index < stops.length; index += 1) {
    await page.waitForFunction(
      (want) => window.__tgg.state.stage === want && !window.__tgg.state.complete,
      index,
    );
    await page.evaluate((want) => {
      const tgg = window.__tgg;
      const stop = tgg.stops[want].pos;
      tgg.car.pos.set(stop.x, 0, stop.z);
      tgg.car.speed = 0;
    }, index);
    await page.waitForFunction(
      (want) => window.__tgg.state.complete || window.__tgg.state.stage > want,
      index,
      { timeout: 10000 },
    );
    seen.push({
      stage: (await page.textContent('#stageProgress')).trim(),
      objective: (await page.textContent('#objective')).trim(),
      distance: (await page.textContent('#distance')).trim(),
    });
  }
  record(
    stops.length === 2
      && seen[0].stage === `Stop 2 of ${stops.length} · final · 1 checkpoint logged`
      && seen[0].objective === `${stops[1].objective} · final stop`,
    `run: reaching ${stops[0].name} advances to ${stops[1].name}`,
    `${seen[0].stage} · ${seen[0].objective} · ${seen[0].distance}`,
  );

  await page.waitForSelector('#complete:not(.hidden)');
  const completeStage = (await page.textContent('#stageProgress')).trim();
  const summary = (await page.textContent('#runSummary')).trim();
  record(
    completeStage === `Act I complete · ${stops.length} stops · ${stops.length} checkpoints`
      && (await page.textContent('#distance')).trim() === 'delivered',
    `run: reaching ${stops[1].name} completes Act I`,
    `${completeStage} · ${(await page.textContent('#distance')).trim()}`,
  );
  record(
    /^Run \d+:\d{2}\.\d \(1: \d+:\d{2}\.\d · 2: \d+:\d{2}\.\d\) · best \d+:\d{2}\.\d · saved on this device/.test(summary),
    'run: the completion card shows the run, both leg splits and the save',
    summary,
  );

  const saved = await readSave(page);
  const keys = await page.evaluate(() => Object.keys(window.localStorage));
  record(
    saved?.runs === 1 && Number.isFinite(saved?.best) && saved.best > 0 && saved.lastRun === saved.best,
    'save: the finished run is one document with best, last and count',
    `runs ${saved?.runs} · best ${saved?.best} · last ${saved?.lastRun}`,
  );
  // Only the documented save, the profile and the optional queued-run handoff may
  // hold data; a recovery copy left behind would mean the write had to roll back.
  const allowedKeys = new Set([SAVE_KEY, PROFILE_KEY, 'tgg-world-pending-run']);
  record(
    keys.every((key) => allowedKeys.has(key)) && !keys.includes(BACKUP_KEY),
    'save: the run uses only the documented key, with no recovery copy',
    keys.join(', '),
  );

  const hasCareerHud = await page.evaluate(() => Boolean(document.getElementById('careerStatus')));
  if (hasCareerHud) {
    const lane = saved?.career?.[CAREER] ?? null;
    const careerText = (await page.textContent('#careerStatus')).trim();
    record(
      lane?.xp === 60
        && lane?.reputation === 4
        && lane?.completedMilestones?.includes(`${CAREER}:act1:run-complete`),
      'career: the finished run pays the selected lane exactly once',
      `${careerText} · milestones ${lane?.completedMilestones?.join(', ') ?? 'none'}`,
    );
  } else {
    skip('career: this build has no career lane, so the run pays no career', 'PR #88 has no career progression');
  }

  heading('a reload can only restore the run from the save');
  await page.goto(`${origin}/index.html`);
  await page.waitForSelector('#start');
  const bestLine = (await page.textContent('#startBest')).trim();
  record(
    /Best run \d+:\d{2}\.\d · 1 completed$/.test(bestLine),
    'reload: the start card restores the completed run',
    bestLine,
  );
  const reloaded = await readSave(page);
  record(
    reloaded?.runs === saved?.runs
      && reloaded?.best === saved?.best
      && reloaded?.lastRun === saved?.lastRun,
    'reload: reading the save leaves the run record untouched',
    `runs ${reloaded?.runs} · best ${reloaded?.best}`,
  );

  heading('console');
  record(errors.length === 0, 'the route logs no console or page errors', errors.slice(0, 3).join(' | ') || 'clean');

  await context.close();
  await browser.close();
  server.close();

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  if (failed.length > 0) {
    for (const item of failed) console.log(`  failed: ${item.label}`);
    process.exitCode = 1;
  }
}

await main();
