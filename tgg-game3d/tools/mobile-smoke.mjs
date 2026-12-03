#!/usr/bin/env node
// Studio 808 · phone smoke check (Phase 2).
//
// A stylesheet can promise a 44px cell, but only a browser can prove the take
// console fits a 390px phone, that the sixteen steps scroll inside their own
// wrap instead of scrolling the page sideways, and that a take can be walked
// from MEET MAYA to RELEASE with a thumb. This drives the built route from
// dist/ in headless Chromium at 390x844 with touch enabled, and fails on a
// console error, a sideways page scroll, or a control below its minimum size.
//
// Run: npm run build && npm run test:mobile
//
// Nothing here writes to the save by hand: the unlocked pass seeds the
// campaign journal an airport cargo run would leave behind, then every beat is
// advanced by clicking the same button a phone player clicks.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
const DEVICE = devices['iPhone 12']; // 390x844 CSS px, DPR 3, touch, mobile UA.
const TOUCH_MIN = 44; // WCAG 2.5.5 / the repo's own --touch token.
const SAVE_KEY = 'tgg.world.act1.v1';

// The journal an airport cargo run leaves behind. Written by the route itself in
// play; seeded here so the phone pass can start at MEET MAYA.
const CARGO_UNLOCKED_JOURNAL = [
  'airport-cargo:van-collected',
  'airport-cargo:cargo-loaded',
  'airport-cargo:cargo-delivered',
  'airport-cargo:van-returned',
  'maya:story-unlocked',
];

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

function heading(text) {
  console.log(`\n${text}`);
}

/** Serve dist/ the way the Pages host does, so the route loads its real files. */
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

/** Everything the checks need to know about the rendered phone layout. */
function measure(page) {
  // The 44px floor is passed in from TOUCH_MIN; the page script only compares, so
  // the threshold has a single definition for the assertions and the measurement.
  return page.evaluate((touchMin) => {
    const doc = document.documentElement;
    const describe = (el) => {
      const rect = el.getBoundingClientRect();
      const label = el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/)[0] || 'x'}`;
      return { label, tag: el.tagName, w: Math.round(rect.width), h: Math.round(rect.height) };
    };
    const visible = (el) => el.getClientRects().length > 0;
    const inventory = [...document.querySelectorAll('button, a[href], input')].filter(visible).map(describe);
    const wrap = document.querySelector('.grid-wrap');
    const steps = [...document.querySelectorAll('.grid .step')];
    const first = steps[0]?.getBoundingClientRect();
    const panel = document.querySelector('.overlay:not(.hidden) .panel')?.getBoundingClientRect();
    return {
      pageWidth: doc.scrollWidth,
      viewport: doc.clientWidth,
      windowWidth: window.innerWidth,
      inventory,
      underTouch: inventory.filter((item) => item.w < touchMin || item.h < touchMin),
      wrap: wrap ? { client: wrap.clientWidth, scroll: wrap.scrollWidth } : null,
      stepCount: steps.length,
      stepSize: first ? { w: Math.round(first.width), h: Math.round(first.height) } : null,
      panel: panel ? { w: Math.round(panel.width), h: Math.round(panel.height) } : null,
    };
  }, TOUCH_MIN);
}

async function assertPhoneLayout(page, scene) {
  const layout = await measure(page);
  record(
    layout.pageWidth <= layout.viewport + 1,
    `${scene}: the page does not scroll sideways`,
    `page ${layout.pageWidth}px in a ${layout.viewport}px viewport`,
  );
  // Every visible control, including links and text fields, is a tap target.
  const small = layout.underTouch;
  const min = smallestOf(layout.inventory);
  record(
    small.length === 0,
    `${scene}: every control is at least ${TOUCH_MIN}x${TOUCH_MIN}`,
    small.length > 0
      ? small.map((item) => `${item.label} ${item.w}x${item.h}`).join(', ')
      : `${layout.inventory.length} controls, smallest ${min?.label} ${min?.w}x${min?.h}`,
  );
  return layout;
}

function smallestOf(list) {
  return list.reduce((min, item) => (!min || item.w * item.h < min.w * min.h ? item : min), null);
}

function assertSequencer(layout, scene) {
  record(layout.stepCount === 64, `${scene}: the console renders four tracks of sixteen steps`, `${layout.stepCount} steps`);
  record(
    layout.stepSize?.w === TOUCH_MIN && layout.stepSize?.h === TOUCH_MIN,
    `${scene}: a step cell is ${TOUCH_MIN}x${TOUCH_MIN}`,
    `${layout.stepSize?.w}x${layout.stepSize?.h}`,
  );
  record(
    Boolean(layout.wrap) && layout.wrap.scroll > layout.wrap.client,
    `${scene}: the sixteen steps scroll inside their own wrap`,
    `wrap ${layout.wrap?.scroll}px inside ${layout.wrap?.client}px`,
  );
}

async function beatStage(page, expected) {
  await page.waitForFunction(
    (want) => document.getElementById('stage')?.textContent?.includes(want),
    expected,
    { timeout: 10000 },
  );
}

async function main() {
  const { server, origin } = await serveDist();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [];

  const openPage = async (seed) => {
    const context = await browser.newContext({ ...DEVICE });
    if (seed) {
      await context.addInitScript(
        ([key, value]) => {
          // Seed the first load only: a reload has to read whatever the run saved.
          try {
            if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
          } catch { /* storage blocked */ }
        },
        [SAVE_KEY, JSON.stringify(seed)],
      );
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(String(error)));
    return { context, page };
  };

  console.log(`Studio 808 · phone smoke · ${DEVICE.viewport.width}x${DEVICE.viewport.height} @${DEVICE.deviceScaleFactor}x · chromium ${browser.version()}`);
  console.log(`route ${origin}/the-room.html`);

  // --- a save that has not cleared the airport cargo gate --------------------
  heading('a fresh save (the story gate holds)');
  {
    const { context, page } = await openPage(null);
    await page.goto(`${origin}/the-room.html`);
    await page.waitForSelector('#gate:not(.hidden)');
    const layout = await assertPhoneLayout(page, 'locked');
    record(Boolean(layout.panel), 'locked: the gate panel is on screen', `panel ${layout.panel?.w}x${layout.panel?.h}`);
    record(
      Boolean(layout.panel) && layout.panel.w <= layout.viewport && layout.panel.h <= DEVICE.viewport.height,
      'locked: the gate panel fits the phone',
      `panel ${layout.panel?.w}x${layout.panel?.h} in ${layout.viewport}x${DEVICE.viewport.height}`,
    );
    const lockedChecks = await page.evaluate(() => [...document.querySelectorAll('.step')].every((step) => step.disabled));
    record(lockedChecks, 'locked: the sequencer refuses input before the gate clears');
    const gateAction = await page.textContent('#beatAction');
    record(gateAction.trim() === 'STORY GATE CLOSED', 'locked: the beat panel explains the gate', gateAction.trim());
    await context.close();
  }

  // --- a save that has cleared the gate: play The Room with a thumb ---------
  heading('a cleared save (MEET MAYA → RELEASE at 390px)');
  {
    const seed = {
      version: 2,
      best: null,
      runs: 1,
      lastRun: 61.2,
      ui: { lastScreen: 1 },
      journal: { completed: CARGO_UNLOCKED_JOURNAL },
    };
    const { context, page } = await openPage(seed);
    await page.goto(`${origin}/the-room.html`);
    await page.waitForSelector('#gate.hidden', { state: 'attached' });
    await beatStage(page, '0 / 6');
    const unlockedLayout = await assertPhoneLayout(page, 'unlocked');
    assertSequencer(unlockedLayout, 'unlocked');
    record(
      await page.getAttribute('#interior', 'data-lighting') === 'session',
      'unlocked: the live room lights the desk',
      await page.getAttribute('#interior', 'data-lighting'),
    );

    // Beat 1 — Maya.
    await page.click('#beatAction');
    await beatStage(page, '1 / 6');
    record(await page.isVisible('#figMaya'), 'beat 1: Maya stands in the live room');

    // Beat 2 — the assignment needs a tempo, a real three-track arrangement and
    // a lead track; each one is a real operation on the session.
    await page.click('#tempoUp');
    for (const [track, steps] of [['drums', [0, 2, 4, 6, 8, 10]], ['bass', [0, 3, 6, 9, 12]], ['keys', [1, 5, 9, 13]]]) {
      for (const step of steps) {
        await page.click(`.track[data-track="${track}"] .step[data-step="${step}"]`);
      }
    }
    await page.click('.track[data-track="drums"] .lead');
    const checklist = await page.evaluate(() => [...document.querySelectorAll('#checklist li')].map((item) => ({ done: item.classList.contains('done'), label: item.textContent.trim() })));
    record(checklist.length === 3 && checklist.every((item) => item.done), 'beat 2: all three assignment checks clear', checklist.map((item) => `${item.done ? 'ok' : 'no'} ${item.label}`).join(' | '));
    await page.click('#beatAction');
    await beatStage(page, '2 / 6');

    // Beat 3 — Dante.
    await page.click('#beatAction');
    await beatStage(page, '3 / 6');
    record(await page.isVisible('#figDante'), 'beat 3: Dante joins the room');

    // Beat 4 — record the take through the story button.
    record(!(await page.isDisabled('#btnRecord')), 'beat 4: RECORD TAKE is enabled by the arrangement');
    await page.click('#beatAction');
    await beatStage(page, '4 / 6');

    // Beat 5 — review, then release.
    await page.click('#beatAction');
    await page.waitForSelector('#reviewPanel:not(.hidden)');
    const reviewScore = Number(await page.textContent('#reviewScore'));
    record(reviewScore >= 60, 'beat 5: the take passes the mix review', `score ${reviewScore}/100`);
    const reviewLayout = await assertPhoneLayout(page, 'review');
    record(
      Boolean(reviewLayout.panel) && reviewLayout.panel.w <= reviewLayout.viewport,
      'review: the mix review panel fits the phone',
      `panel ${reviewLayout.panel?.w}px in ${reviewLayout.viewport}px`,
    );
    // A toast must never sit on the panel it is announcing. The panel is centred,
    // so this is a real risk: force a toast on and measure the two boxes.
    const toastVsPanel = await page.evaluate(() => {
      const toast = document.getElementById('toast');
      const panel = document.querySelector('.overlay:not(.hidden) .panel');
      toast.textContent = 'Take captured · 75/100';
      toast.classList.add('show');
      const toastBox = toast.getBoundingClientRect();
      const panelBox = panel.getBoundingClientRect();
      const overlap = !(
        toastBox.bottom <= panelBox.top + 0.5
        || toastBox.top >= panelBox.bottom - 0.5
        || toastBox.right <= panelBox.left + 0.5
        || toastBox.left >= panelBox.right - 0.5
      );
      const result = {
        overlap,
        toast: `${Math.round(toastBox.width)}x${Math.round(toastBox.height)} at y${Math.round(toastBox.top)}`,
        panelTop: Math.round(panelBox.top),
      };
      toast.classList.remove('show');
      toast.textContent = '';
      return result;
    });
    record(
      !toastVsPanel.overlap,
      'review: a toast does not cover the open panel',
      `toast ${toastVsPanel.toast}, panel starts y${toastVsPanel.panelTop}`,
    );
    await page.click('#btnApprove');
    await page.waitForSelector('#releasePanel:not(.hidden)');
    const releaseLayout = await assertPhoneLayout(page, 'release');
    record(
      Boolean(releaseLayout.panel) && releaseLayout.panel.w <= releaseLayout.viewport,
      'release: the release panel fits the phone',
      `panel ${releaseLayout.panel?.w}px in ${releaseLayout.viewport}px`,
    );
    await page.click('#btnRelease');
    await page.waitForSelector('#completePanel:not(.hidden)');
    await beatStage(page, '6 / 6');
    const summary = (await page.textContent('#releaseSummary')).trim();
    record(/score \d+\/100/.test(summary), 'release: the completion panel names the released record', summary.slice(0, 96));
    const stored = await page.evaluate((key) => {
      try { return JSON.parse(window.localStorage.getItem(key) ?? 'null'); } catch { return null; }
    }, SAVE_KEY);
    record(Boolean(stored?.studio?.title), 'release: the record is in the save-v2 document', stored?.studio?.title ?? 'no studio record');

    // A phone reload must not lose the record.
    await page.reload();
    await page.waitForSelector('#completePanel:not(.hidden)');
    record(true, 'reload: the released record survives a phone reload');
    await context.close();
  }

  heading('console');
  record(errors.length === 0, 'the route logs no console or page errors', errors.slice(0, 3).join(' | ') || 'clean');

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
