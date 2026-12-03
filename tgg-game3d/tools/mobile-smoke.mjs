#!/usr/bin/env node
// Studio 808 · phone smoke check (Phase 2).
//
// A stylesheet can promise a 44px cell, but only a browser can prove the take
// console fits a 390px phone, that the sixteen steps scroll inside their own
// wrap instead of scrolling the page sideways, and that a take can be walked
// from MEET MAYA to RELEASE with a thumb. This drives the built routes from
// dist/ in headless Chromium at 390x844 with touch enabled, and fails on a
// console error, a sideways page scroll, or a control below its minimum size.
//
// All three routes are covered, each in the state a player actually meets it:
//   the-room.html        the gate, then MEET MAYA → RELEASE
//   index.html           the start card, then the coupe's drive surface
// All three routes run again at 320x568, the narrowest phone we hold, where the
// start card cannot fit its CTA and the docked button covers the scrollport.
//   cargo-mission.html   the story intro, the job card, then the van's HUD
// The 3D routes get there in software WebGL, so a route that fails to boot shows
// up as a missing canvas rather than a silently green layout.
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
const PROFILE_KEY = 'tgg.world.profile.v1';

// A local profile is what makes a career lane earn; without one the HUD says so.
const profileSeed = (career) => JSON.stringify({
  version: 1,
  id: 'local-player',
  alias: 'Local',
  career,
  background: 'independent',
  avatar: 'streetwear',
  createdAt: '2026-12-03T00:00:00.000Z',
  updatedAt: '2026-12-03T00:00:00.000Z',
});

// The controls a drive surface cannot do without. Each must be on screen and at
// least TOUCH_MIN in both directions once the overlay is dismissed.
// The career sync in src/cloud.js is optional and only answered by the TGG app at
// /game/. On Pages there is no handler, the route is designed to degrade to the
// local save, and the 404 that produces is not a defect — so it is excluded here
// and the fallback is asserted instead. Any other 4xx/5xx still fails the run.
const OPTIONAL_SERVER = /\/api\/world\/(save|runs)$/;

const DRIVE_CONTROLS = {
  world: {
    gas: '#btnGas',
    brake: '#btnBrake',
    handbrake: '#btnHandbrake',
    left: '#btnLeft',
    right: '#btnRight',
  },
  cargo: {
    gas: '[data-control="throttle"]',
    brake: '[data-control="brake"]',
    left: '[data-control="left"]',
    right: '[data-control="right"]',
  },
};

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

/** The career line and whether it stays inside its HUD panel and the viewport. */
async function readCareerHud(page) {
  return page.evaluate(() => {
    const line = document.getElementById('careerStatus');
    if (!line) return null;
    const rect = line.getBoundingClientRect();
    const panel = line.closest('.mission')?.getBoundingClientRect() ?? null;
    return {
      text: line.textContent.trim(),
      w: Math.round(rect.width),
      h: Math.round(rect.height),
      lines: Math.max(1, Math.round(rect.height / (parseFloat(getComputedStyle(line).lineHeight) || 14))),
      insidePanel: panel ? rect.left >= panel.left - 1 && rect.right <= panel.right + 1 : false,
      onScreen: rect.left >= -1 && rect.right <= window.innerWidth + 1 && rect.top >= -1,
    };
  });
}

/** Two boxes must not share pixels; a touching edge is not an overlap. */
async function assertNoOverlap(page, selectorA, selectorB, label) {
  const result = await page.evaluate(([a, b]) => {
    const box = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    };
    const A = box(a);
    const B = box(b);
    if (!A || !B) return { present: false, overlaps: false };
    const overlaps = A.left < B.right - 0.5
      && A.right > B.left + 0.5
      && A.top < B.bottom - 0.5
      && A.bottom > B.top + 0.5;
    const shape = (r) => `${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`;
    return { present: true, overlaps, a: shape(A), b: shape(B) };
  }, [selectorA, selectorB]);
  record(
    result.present && !result.overlaps,
    label,
    result.present ? `${selectorA} ${result.a} | ${selectorB} ${result.b}` : `missing ${selectorA} or ${selectorB}`,
  );
}

/** Force the real toast on screen and check what it lands on. */
async function assertToastClear(page, blockers, label) {
  const result = await page.evaluate((selectors) => {
    const toast = document.getElementById('toast');
    if (!toast) return { present: false };
    const previousText = toast.textContent;
    const wasShown = toast.classList.contains('show');
    toast.textContent = 'Checkpoint logged · career updated';
    toast.classList.add('show');
    const t = toast.getBoundingClientRect();
    const hits = [];
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (!element) continue;
      const r = element.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top) {
        hits.push(selector);
      }
    }
    toast.classList.toggle('show', wasShown);
    toast.textContent = previousText;
    return {
      present: true,
      hits,
      onScreen: t.left >= -1 && t.right <= window.innerWidth + 1 && t.top >= -1 && t.bottom <= window.innerHeight + 1,
      box: `${Math.round(t.left)}..${Math.round(t.right)} x ${Math.round(t.top)}..${Math.round(t.bottom)}`,
    };
  }, blockers);
  record(
    result.present && Boolean(result.onScreen) && result.hits.length === 0,
    label,
    result.present
      ? `${result.hits.length > 0 ? result.hits.join(', ') : 'nothing under it'} · toast ${result.box}`
      : 'no toast element',
  );
}

/**
 * Force the toast on at the settled end of a scrolling page.
 *
 * The Room is a long page whose console — the sequencer grid and the PLAY /
 * CLEAR / RECORD transport — is the last thing on it. A fixed toast at the
 * bottom therefore lands on the transport unless the page reserves a lane under
 * the console, so this measures the toast where a player actually ends up: the
 * bottom of the page, scrolled as far as it goes.
 */
async function assertToastClearAtPageEnd(page, blockers, label) {
  const result = await page.evaluate(async (selectors) => {
    const toast = document.getElementById('toast');
    if (!toast) return { present: false };
    const previous = {
      text: toast.textContent,
      shown: toast.classList.contains('show'),
      x: window.scrollX,
      y: window.scrollY,
    };
    const settle = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    window.scrollTo(0, document.documentElement.scrollHeight);
    await settle();
    toast.textContent = 'Checkpoint logged · career updated';
    toast.classList.add('show');
    await settle();
    const t = toast.getBoundingClientRect();
    const hits = [];
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (!element) continue;
      const r = element.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top) {
        hits.push(selector);
      }
    }
    const atEnd = Math.abs(window.scrollY + window.innerHeight - document.documentElement.scrollHeight) <= 2;
    toast.classList.toggle('show', previous.shown);
    toast.textContent = previous.text;
    window.scrollTo(previous.x, previous.y);
    return {
      present: true,
      hits,
      atEnd,
      onScreen: t.left >= -1 && t.right <= window.innerWidth + 1 && t.top >= -1 && t.bottom <= window.innerHeight + 1,
      box: `${Math.round(t.left)}..${Math.round(t.right)} x ${Math.round(t.top)}..${Math.round(t.bottom)}`,
    };
  }, blockers);
  record(
    result.present && Boolean(result.atEnd) && Boolean(result.onScreen) && result.hits.length === 0,
    label,
    result.present
      ? `${result.hits.length > 0 ? result.hits.join(', ') : 'nothing under it'} · toast ${result.box}${result.atEnd ? '' : ' · page did not reach its end'}`
      : 'no toast element',
  );
}

/** A select has to show its whole selected label: measured text vs its content box. */
async function assertSelectFits(page, ids, scene) {
  const rows = await page.evaluate((list) => list.map((id) => {
    const element = document.getElementById(id);
    if (!element) return { id, missing: true };
    const style = getComputedStyle(element);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const label = element.options[element.selectedIndex]?.textContent?.trim() ?? '';
    const arrow = 18; // the native drop-down chevron
    const room = element.clientWidth
      - parseFloat(style.paddingLeft)
      - parseFloat(style.paddingRight)
      - arrow;
    return { id, label, text: Math.round(context.measureText(label).width), room: Math.round(room) };
  }), ids);
  for (const row of rows) {
    record(
      !row.missing && row.text <= row.room + 1,
      `${scene}: ${row.id} shows its whole selected label`,
      row.missing ? 'no such select' : `"${row.label}" ${row.text}px in ${row.room}px`,
    );
  }
}

/** The HUD readouts both 3D routes share, as text. */
function readHud(page) {
  return page.evaluate(() => {
    const text = (id) => document.getElementById(id)?.textContent?.trim() ?? '';
    return {
      objective: text('objective'),
      stage: text('stage'),
      status: text('status'),
      distance: text('distance'),
      speed: text('speed'),
    };
  });
}

/** A route is only measurable if its scene actually painted. */
async function assertScene(page, route) {
  const canvas = await page.evaluate(() => {
    const node = document.querySelector('#scene canvas');
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return { w: Math.round(rect.width), h: Math.round(rect.height) };
  });
  record(
    Boolean(canvas) && canvas.w > 0 && canvas.h > 0,
    `${route}: the 3D scene paints on the phone`,
    canvas ? `canvas ${canvas.w}x${canvas.h}` : 'no canvas in #scene',
  );
  return canvas;
}

/** Every named control exists, is visible, and clears the touch floor. */
async function assertDriveSurface(page, route, selectors) {
  const found = await page.evaluate((map) => {
    const out = {};
    for (const [name, selector] of Object.entries(map)) {
      const element = document.querySelector(selector);
      if (!element) {
        out[name] = null;
        continue;
      }
      const rect = element.getBoundingClientRect();
      out[name] = {
        visible: element.getClientRects().length > 0,
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      };
    }
    return out;
  }, selectors);
  const missing = Object.entries(found).filter(([, box]) => !box || !box.visible).map(([name]) => name);
  const present = Object.entries(found).filter(([, box]) => box && box.visible);
  record(
    missing.length === 0,
    `${route}: the drive surface has every control on screen`,
    missing.length > 0 ? `missing ${missing.join(', ')}` : present.map(([name]) => name).join(', '),
  );
  const small = present.filter(([, box]) => box.w < TOUCH_MIN || box.h < TOUCH_MIN);
  record(
    missing.length === 0 && small.length === 0,
    `${route}: every drive control is at least ${TOUCH_MIN}x${TOUCH_MIN}`,
    small.length > 0
      ? small.map(([name, box]) => `${name} ${box.w}x${box.h}`).join(', ')
      : present.map(([name, box]) => `${name} ${box.w}x${box.h}`).join(', '),
  );
  return found;
}

/**
 * Beat 2's assignment through beat 4, driven entirely by taps: a tempo change, a
 * real three-track arrangement, a lead track, the checklist that judges it, and
 * the three beat advances after it. Both phone passes drive the session through
 * here, so the 390 and 320 walks cannot drift apart.
 */
async function playArrangement(page) {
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

  // Beat 4 — RECORD TAKE has to be armed by the arrangement, not by the advance.
  record(!(await page.isDisabled('#btnRecord')), 'beat 4: RECORD TAKE is enabled by the arrangement');
  await page.click('#beatAction');
  await beatStage(page, '4 / 6');
}

async function beatStage(page, expected) {
  await page.waitForFunction(
    (want) => document.getElementById('stage')?.textContent?.includes(want),
    expected,
    { timeout: 10000 },
  );
}

/**
 * Start an Act I courier run on a page already sitting on the start card.
 *
 * The page is not navigated: the caller has booted it on purpose, so its own
 * in-memory save is whatever it read at that moment.
 */
async function startAct1Run(page) {
  await page.waitForFunction(() => Boolean(window.__tgg?.stops?.length), null, { timeout: 15000 });
  const stops = await page.evaluate(() => window.__tgg.stops.length);
  await page.bringToFront();
  await page.click('#btnStart', { noWaitAfter: true });
  await page.waitForSelector('#start.hidden', { state: 'attached' });
  return stops;
}

/**
 * Drive both legs and land on the completion card.
 *
 * The arrivals, the leg splits, the completion card and the verified save write
 * all run in the page. Only the placement between stops goes through the route's
 * own `#debug` hook: steering a physics car across a living city is not
 * deterministic headless, and this check is about the run record and its write,
 * not about driving feel.
 */
async function finishAct1Run(page, stops) {
  for (let index = 0; index < stops; index += 1) {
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
  }
  await page.waitForSelector('#complete:not(.hidden)');
}

async function main() {
  const { server, origin } = await serveDist();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const roomErrors = [];
  const worldErrors = [];
  const cargoErrors = [];

  const openPage = async (seed, bucket = roomErrors, viewport = null, profile = null) => {
    const context = await browser.newContext({ ...DEVICE, ...(viewport ? { viewport } : {}) });
    const seeded = [];
    if (seed) seeded.push([SAVE_KEY, JSON.stringify(seed)]);
    if (profile) seeded.push([PROFILE_KEY, profile]);
    if (seeded.length > 0) {
      await context.addInitScript(
        (entries) => {
          // Seed the first load only: a reload has to read whatever the run saved.
          try {
            for (const [key, value] of entries) {
              if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
            }
          } catch { /* storage blocked */ }
        },
        seeded,
      );
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      if (OPTIONAL_SERVER.test(message.location?.()?.url ?? '')) return;
      bucket.push(message.text());
    });
    page.on('pageerror', (error) => bucket.push(String(error)));
    // A missing file is a page error too, but the console only says "404": keep
    // the path so the failure line names the resource.
    page.on('response', (response) => {
      if (response.status() < 400) return;
      if (OPTIONAL_SERVER.test(response.url())) return;
      bucket.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
    return { context, page };
  };

  console.log(`Studio 808 · phone smoke · ${DEVICE.viewport.width}x${DEVICE.viewport.height} @${DEVICE.deviceScaleFactor}x · chromium ${browser.version()}`);
  console.log(`routes ${origin}/index.html · /cargo-mission.html · /the-room.html`);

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
    const { context, page } = await openPage(seed, roomErrors, null, profileSeed('producer'));
    await page.goto(`${origin}/the-room.html`);
    await page.waitForSelector('#gate.hidden', { state: 'attached' });
    await beatStage(page, '0 / 6');
    // A second tab on the same phone, opened *before* the release. Its in-memory
    // save therefore predates the record — the state a player really holds when
    // the game sat in another tab while the take was released. This tab finishes
    // the Act I run later, and its write merges the save it read at boot.
    const runTab = await context.newPage();
    runTab.setDefaultTimeout(15000);
    runTab.on('console', (message) => {
      if (message.type() !== 'error') return;
      if (OPTIONAL_SERVER.test(message.location?.()?.url ?? '')) return;
      worldErrors.push(message.text());
    });
    runTab.on('pageerror', (error) => worldErrors.push(String(error)));
    await runTab.goto(`${origin}/index.html#debug`);
    await runTab.waitForSelector('#start');
    const unlockedLayout = await assertPhoneLayout(page, 'unlocked');
    await assertNoOverlap(page, '.hud .back', '.hud .mission', 'room 390: the brand link clears the mission panel');
    await assertNoOverlap(page, '.hud .mission', '.hud .status', 'room 390: the mission and BPM cards do not collide');
    await assertToastClear(page, ['.hud .status', '.hud .mission'], 'room 390: a notification does not cover the HUD cards');
    await assertToastClearAtPageEnd(page, ['.console', '.grid-wrap', '.console-foot'], 'room 390: a notification does not cover the console at the end of the page');
    assertSequencer(unlockedLayout, 'unlocked');
    record(
      await page.getAttribute('#interior', 'data-lighting') === 'session',
      'unlocked: the live room lights the desk',
      await page.getAttribute('#interior', 'data-lighting'),
    );
    const careerStart = await readCareerHud(page);
    record(
      Boolean(careerStart)
        && careerStart.insidePanel
        && careerStart.text === 'MUSIC PRODUCER · LVL 1 · 0 XP · 0 REP',
      'unlocked: the HUD starts the selected career at level 1',
      careerStart ? careerStart.text : 'no career line',
    );

    // Beat 1 — Maya.
    await page.click('#beatAction');
    await beatStage(page, '1 / 6');
    record(await page.isVisible('#figMaya'), 'beat 1: Maya stands in the live room');

    // Beats 2-4 — the assignment, then the advances it unlocks.
    await playArrangement(page);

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

    // A phone reload must not lose the record. The reloaded page has no memory of
    // the session, so the panel can only come back from the save: it has to name
    // the same take, and the save must still hold that exact release.
    const savedBeforeReload = stored?.studio ?? null;
    await page.reload();
    await page.waitForSelector('#completePanel:not(.hidden)');
    await beatStage(page, '6 / 6');
    const reloadedVisible = await page.isVisible('#completePanel');
    const reloadedSummary = (await page.textContent('#releaseSummary')).trim();
    const reloaded = await page.evaluate((key) => {
      try { return JSON.parse(window.localStorage.getItem(key) ?? 'null'); } catch { return null; }
    }, SAVE_KEY);
    const reloadedRelease = reloaded?.studio ?? null;
    const namesRecord = Boolean(savedBeforeReload)
      && reloadedSummary.includes(savedBeforeReload.title)
      && reloadedSummary.includes(`score ${savedBeforeReload.score}/100`);
    record(
      reloadedVisible
        && Boolean(savedBeforeReload?.title)
        && namesRecord
        && reloadedRelease?.title === savedBeforeReload.title
        && reloadedRelease?.score === savedBeforeReload.score
        && reloadedRelease?.releasedAt === savedBeforeReload.releasedAt,
      'reload: the released record survives a phone reload',
      reloadedRelease
        ? `“${reloadedRelease.title}” · score ${reloadedRelease.score}/100 · summary ${namesRecord ? 'names it' : 'lost it'}`
        : 'no studio release in the reloaded save',
    );
    const careerReloaded = await readCareerHud(page);
    record(
      Boolean(careerReloaded)
        && careerReloaded.text === 'MUSIC PRODUCER · LVL 4 · 700 XP · 52 REP',
      'career: the Room awards XP in play and the level survives the reload',
      careerReloaded ? careerReloaded.text : 'no career line',
    );

    // The cargo route is the other writer that merges this same save. A save
    // whose freight run is already complete has to open on the finished shift,
    // keep the released take, and still show the earned career lane.
    await page.goto(`${origin}/cargo-mission.html`);
    await page.waitForSelector('#complete:not(.hidden)');
    const cargoStatus = (await page.textContent('#status')).trim();
    const cargoCareer = await readCareerHud(page);
    const cargoSave = await page.evaluate((key) => {
      try { return JSON.parse(window.localStorage.getItem(key) ?? 'null'); } catch { return null; }
    }, SAVE_KEY);
    record(
      cargoStatus.includes('MAYA STORY UNLOCKED')
        && Boolean(savedBeforeReload)
        && cargoSave?.studio?.releasedAt === savedBeforeReload.releasedAt
        && cargoSave?.studio?.title === savedBeforeReload.title,
      'cargo on the released save: the finished shift keeps the released take',
      `${cargoStatus} · ${cargoSave?.studio?.title ?? 'the release is gone'}`,
    );
    record(
      Boolean(cargoCareer) && cargoCareer.text === 'MUSIC PRODUCER · LVL 4 · 700 XP · 52 REP',
      'cargo on the released save: the career lane and its XP are intact',
      cargoCareer ? cargoCareer.text : 'no career line',
    );
    record(
      cargoSave?.career?.producer?.xp === 700 && cargoSave?.career?.producer?.reputation === 52,
      'cargo on the released save: the career lane is in the document the route reads',
      cargoSave?.career?.producer
        ? `${cargoSave.career.producer.xp} XP · ${cargoSave.career.producer.reputation} REP`
        : 'no career lane in the save',
    );

    // Back to the Room: a fresh document can only restore the completion panel
    // and the career line from the save both routes have now read.
    await page.goto(`${origin}/the-room.html`);
    await page.waitForSelector('#completePanel:not(.hidden)');
    const cargoReloadSummary = (await page.textContent('#releaseSummary')).trim();
    const cargoReloadCareer = await readCareerHud(page);
    record(
      Boolean(savedBeforeReload)
        && cargoReloadSummary.includes(savedBeforeReload.title)
        && cargoReloadSummary.includes(`score ${savedBeforeReload.score}/100`),
      'cargo on the released save: a reload still shows the released take',
      cargoReloadSummary.slice(0, 96),
    );
    record(
      Boolean(cargoReloadCareer)
        && cargoReloadCareer.text === 'MUSIC PRODUCER · LVL 4 · 700 XP · 52 REP',
      'cargo on the released save: a reload still shows the career lane',
      cargoReloadCareer ? cargoReloadCareer.text : 'no career line',
    );

    // The literal ordering — release a take and then let the cargo route write —
    // cannot be produced from this UI. The Room's gate opens only on a finished
    // cargo chain, and `begin()` on the cargo route returns immediately once that
    // shift is complete, so no cargo write can ever follow a release. What a
    // player can do after a release is drive Act I, and that route settles through
    // the same `mergeProgress` path the cargo save uses. So this is the reachable
    // post-release write: finish a full run on the released save, then reload both
    // routes and require the take and the career lane to still be there.
    heading('a save written from a tab that opened before the release (390px)');
    const runStops = await startAct1Run(runTab);
    await finishAct1Run(runTab, runStops);
    const runHud = await readHud(runTab);
    const runStage = (await runTab.textContent('#stageProgress')).trim();
    const runSummary = (await runTab.textContent('#runSummary')).trim();
    record(
      runStops === 2 && /^Act I complete · 2 stops · 2 checkpoints$/.test(runStage)
        && /^Run \d+:\d{2}\.\d \(1: /.test(runSummary),
      'act 1: both arrivals reach the completion card',
      `${runStage} · ${runSummary.slice(0, 72)}`,
    );
    const afterRun = await runTab.evaluate((key) => {
      try { return JSON.parse(window.localStorage.getItem(key) ?? 'null'); } catch { return null; }
    }, SAVE_KEY);
    record(
      afterRun?.runs === 2
        && Number.isFinite(afterRun?.best) && afterRun.best > 0
        && afterRun?.lastRun === afterRun.best,
      'act 1: the finished run is one save write with the run record',
      `runs ${afterRun?.runs} · best ${afterRun?.best} · last ${afterRun?.lastRun} · ${runHud.status}`,
    );
    record(
      Boolean(savedBeforeReload)
        && afterRun?.studio?.title === savedBeforeReload.title
        && afterRun?.studio?.releasedAt === savedBeforeReload.releasedAt
        && afterRun?.career?.producer?.xp === 700
        && afterRun?.career?.producer?.reputation === 52,
      'act 1 write on the released save: the take and the career lane survive',
      `${afterRun?.studio?.title ?? 'release gone'} · ${afterRun?.career?.producer?.xp ?? 'career gone'} XP`,
    );

    // A fresh document can only restore the run from the save this write left.
    await runTab.goto(`${origin}/index.html`);
    await runTab.waitForSelector('#start');
    const bestLine = (await runTab.textContent('#startBest')).trim();
    record(
      /Best run /.test(bestLine) && /2 completed/.test(bestLine),
      'act 1: a reload restores the completed run from the save',
      bestLine,
    );
    await page.goto(`${origin}/the-room.html`);
    await page.waitForSelector('#completePanel:not(.hidden)');
    const runReloadSummary = (await page.textContent('#releaseSummary')).trim();
    const runReloadCareer = await readCareerHud(page);
    record(
      Boolean(savedBeforeReload)
        && runReloadSummary.includes(savedBeforeReload.title)
        && runReloadSummary.includes(`score ${savedBeforeReload.score}/100`)
        && runReloadCareer?.text === 'MUSIC PRODUCER · LVL 4 · 700 XP · 52 REP',
      'act 1 write on the released save: a reload still shows the take and the career',
      `${runReloadSummary.slice(0, 64)} · ${runReloadCareer?.text ?? 'no career line'}`,
    );
    await context.close();
  }

  // --- the-room.html at 320x568: Studio 808 on the narrowest phone ----------
  heading('the-room.html · Studio 808 (320x568)');
  {
    const seed = {
      version: 2,
      best: null,
      runs: 1,
      lastRun: 61.2,
      ui: { lastScreen: 1 },
      journal: { completed: CARGO_UNLOCKED_JOURNAL },
    };
    const { context, page } = await openPage(seed, roomErrors, { width: 320, height: 568 }, profileSeed('producer'));
    await page.goto(`${origin}/the-room.html`);
    await page.waitForSelector('#gate.hidden', { state: 'attached' });
    await beatStage(page, '0 / 6');
    const roomNarrow = await assertPhoneLayout(page, 'room 320');
    assertSequencer(roomNarrow, 'room 320');
    await assertNoOverlap(page, '.hud .back', '.hud .mission', 'room 320: the brand link clears the mission panel');
    await assertNoOverlap(page, '.hud .mission', '.hud .status', 'room 320: the mission and BPM cards do not collide');
    await assertToastClear(page, ['.hud .status', '.hud .mission'], 'room 320: a notification does not cover the HUD cards');
    await assertToastClearAtPageEnd(page, ['.console', '.grid-wrap', '.console-foot'], 'room 320: a notification does not cover the console at the end of the page');
    await page.click('#beatAction');
    await beatStage(page, '1 / 6');
    record(
      await page.isVisible('#figMaya'),
      'room 320: MEET MAYA opens the beat and Maya is on screen',
    );

    // Beats 2-4 — the same arrangement walk the 390 pass drives, on a 320px console.
    await playArrangement(page);

    // Beat 5 — the mix review panel has to fit a 320px phone.
    await page.click('#beatAction');
    await page.waitForSelector('#reviewPanel:not(.hidden)');
    const reviewNarrow = await assertPhoneLayout(page, 'room 320 review');
    const narrowScore = (await page.textContent('#reviewScore')).trim();
    record(
      Boolean(reviewNarrow.panel) && reviewNarrow.panel.w <= reviewNarrow.viewport,
      'room 320 review: the mix review panel fits the phone',
      `panel ${reviewNarrow.panel?.w}px in ${reviewNarrow.viewport}px · score ${narrowScore}/100`,
    );

    // The release panel, then the completion panel that names the record.
    await page.click('#btnApprove');
    await page.waitForSelector('#releasePanel:not(.hidden)');
    const releaseNarrow = await assertPhoneLayout(page, 'room 320 release');
    record(
      Boolean(releaseNarrow.panel) && releaseNarrow.panel.w <= releaseNarrow.viewport,
      'room 320 release: the release panel fits the phone',
      `panel ${releaseNarrow.panel?.w}px in ${releaseNarrow.viewport}px`,
    );
    await page.click('#btnRelease');
    await page.waitForSelector('#completePanel:not(.hidden)');
    await beatStage(page, '6 / 6');
    // The last of the four panels: it has to fit 320px like the others, and its
    // RETURN link is a tap target on the narrowest phone.
    const completeNarrow = await assertPhoneLayout(page, 'room 320 completion');
    record(
      Boolean(completeNarrow.panel) && completeNarrow.panel.w <= completeNarrow.viewport,
      'room 320 completion: the completion panel fits the phone',
      `panel ${completeNarrow.panel?.w}px in ${completeNarrow.viewport}px`,
    );
    const narrowSummary = (await page.textContent('#releaseSummary')).trim();
    record(
      /score \d+\/100/.test(narrowSummary),
      'room 320 release: the completion panel names the released record',
      narrowSummary.slice(0, 96),
    );
    const narrowCareer = await readCareerHud(page);
    record(
      Boolean(narrowCareer)
        && narrowCareer.onScreen
        && /MUSIC PRODUCER · LVL 4 · 700 XP/.test(narrowCareer.text),
      'room 320: the career HUD fits the phone and shows the earned level',
      narrowCareer
        ? `${narrowCareer.text} · ${narrowCareer.lines} line${narrowCareer.lines === 1 ? '' : 's'} in ${narrowCareer.w}px`
        : 'no career line',
    );
    await context.close();
  }

  // --- index.html: the coupe's drive surface at 390px -----------------------
  heading('index.html · the coupe (390px)');
  {
    const { context, page } = await openPage(null, worldErrors);
    // #debug only exposes the live scene on window.__tgg; it changes nothing in
    // the game, and the night-detail checks read the scene it exposes.
    await page.goto(`${origin}/index.html#debug`);
    await page.waitForSelector('#start');
    await assertScene(page, 'world');
    await assertPhoneLayout(page, 'world start');
    await assertSelectFits(page, ['playerCareer', 'playerBackground', 'playerAvatar'], 'world start');
    // The card scrolls, so a control can sit below its edge and still measure 44:
    // the primary action has to be inside the visible box, not below the fold.
    const startFit = await page.evaluate(() => {
      const card = document.querySelector('#start .card');
      const button = document.getElementById('btnStart').getBoundingClientRect();
      const box = card.getBoundingClientRect();
      return {
        gap: Math.round(button.bottom - box.bottom),
        button: `y${Math.round(button.top)}..${Math.round(button.bottom)}`,
        card: `y${Math.round(box.top)}..${Math.round(box.bottom)}`,
        scrolls: Math.round(card.scrollHeight - card.clientHeight),
      };
    });
    record(
      startFit.gap <= 0,
      'world start: the start button sits inside the card, not below its edge',
      `button ${startFit.button} vs card ${startFit.card} · ${startFit.scrolls}px still scrolls`,
    );
    const parked = await readHud(page);
    const localSave = (await page.textContent('#startBest')).trim();
    record(
      /no completed run|best/i.test(localSave),
      'world: the device save loads with no career API behind it',
      localSave,
    );
    record(
      parked.objective.includes('Studio 808') && /^\d+$/.test(parked.speed),
      'world: the HUD starts parked with the first stop named',
      `objective "${parked.objective}" · speed ${parked.speed}`,
    );

    await page.click('#btnStart');
    await page.waitForSelector('#start.hidden', { state: 'attached' });
    await assertDriveSurface(page, 'world', DRIVE_CONTROLS.world);
    await assertPhoneLayout(page, 'world driving');
    await assertNoOverlap(page, '.hud-top .mission', '.map-wrap', 'world 390: the mission panel clears the minimap');
    await assertToastClear(page, ['#careerStatus'], 'world 390: a notification does not cover the career line');
    const running = await readHud(page);
    record(
      !(await page.isVisible('#start')) && Number(running.speed) >= 0,
      'world: Start the engine dismisses the card and leaves the HUD live',
      `card hidden · speed ${running.speed} · ${running.distance} to ${running.objective}`,
    );
    const worldCareer = await readCareerHud(page);
    record(
      Boolean(worldCareer)
        && worldCareer.insidePanel
        && worldCareer.text === 'RECORDING ARTIST · LVL 1 · 0 XP · 0 REP',
      'world: the HUD shows the career the profile saved',
      worldCareer ? worldCareer.text : 'no career line',
    );
    // The night batch, as the scene actually built it: the coupe is grounded and
    // lit, the fleet has contact shadows, and every landmark has an entrance.
    const nightDetail = await page.evaluate(() => {
      const tgg = window.__tgg;
      const landmarks = [];
      tgg?.scene?.traverse?.((node) => {
        if (node.name?.startsWith('landmark:')) landmarks.push(node.name);
      });
      return {
        shadow: Boolean(tgg?.car?.contactShadow?.userData?.contactShadow),
        signals: Boolean(tgg?.car?.signals?.brakeLamps?.length === 2),
        trafficShadow: Boolean(tgg?.traffic?.carShadow),
        trafficGlow: Boolean(tgg?.traffic?.carHeadGlow && tgg?.traffic?.carTailGlow),
        landmarks,
      };
    });
    record(
      nightDetail.shadow && nightDetail.signals,
      'world: the coupe is grounded by a contact shadow and has rear signal lamps',
      `contact shadow ${nightDetail.shadow ? 'on' : 'MISSING'} · brake/reverse lamps ${nightDetail.signals ? 'on' : 'MISSING'}`,
    );
    record(
      nightDetail.trafficShadow && nightDetail.trafficGlow,
      'world: the traffic fleet carries contact shadows and lamp glow',
      `shadow ${nightDetail.trafficShadow ? 'on' : 'MISSING'} · head/tail glow ${nightDetail.trafficGlow ? 'on' : 'MISSING'}`,
    );
    const wanted = ['landmark:Studio 808', 'landmark:The Vault', 'landmark:TGG HQ'];
    record(
      wanted.every((name) => nightDetail.landmarks.includes(name)),
      'world: all three landmarks have a street-level lit entrance',
      nightDetail.landmarks.join(', ') || 'no landmark groups in the scene',
    );
    await context.close();
  }

  // --- index.html at 390x844: the docked CTA on a tall phone ----------------
  heading('index.html · the coupe (390x844)');
  {
    const { context, page } = await openPage(null, worldErrors, { width: 390, height: 844 });
    await page.goto(`${origin}/index.html`);
    await page.waitForSelector('#start');
    await assertSelectFits(page, ['playerCareer', 'playerBackground', 'playerAvatar'], 'world start (390x844)');
    // The profile block is taller than the card at this size too, so the CTA has
    // to be docked to the card's bottom edge rather than waiting below the fold.
    const dock = await page.evaluate(() => {
      const card = document.querySelector('#start .card');
      const dockElement = document.querySelector('.cta-dock');
      const button = document.getElementById('btnStart');
      const cardBox = card.getBoundingClientRect();
      const dockBox = dockElement.getBoundingClientRect();
      const buttonBox = button.getBoundingClientRect();
      const hit = document.elementFromPoint(
        buttonBox.left + buttonBox.width / 2,
        buttonBox.top + buttonBox.height / 2,
      );
      return {
        position: getComputedStyle(dockElement).position,
        card: `y${Math.round(cardBox.top)}..${Math.round(cardBox.bottom)}`,
        dock: `y${Math.round(dockBox.top)}..${Math.round(dockBox.bottom)}`,
        button: `y${Math.round(buttonBox.top)}..${Math.round(buttonBox.bottom)}`,
        width: Math.round(buttonBox.width),
        height: Math.round(buttonBox.height),
        insideDock: buttonBox.top >= dockBox.top - 1 && buttonBox.bottom <= dockBox.bottom + 1,
        insideCard: buttonBox.top >= cardBox.top - 1 && buttonBox.bottom <= cardBox.bottom + 1,
        onScreen: buttonBox.top >= 0 && buttonBox.bottom <= window.innerHeight,
        unobstructed: hit === button || button.contains(hit),
        scrollTop: Math.round(card.scrollTop),
      };
    });
    record(
      dock.position === 'sticky',
      'world start (390x844): the start button is docked to the card, not scrolled with it',
      `${dock.position} dock ${dock.dock}`,
    );
    record(
      dock.insideDock && dock.insideCard && dock.onScreen && dock.scrollTop === 0,
      'world start (390x844): the start button is visible on the first paint, without scrolling',
      `button ${dock.button} in dock ${dock.dock}, card ${dock.card} · scrolled ${dock.scrollTop}px`,
    );
    record(
      dock.unobstructed && dock.width >= TOUCH_MIN && dock.height >= TOUCH_MIN,
      'world start (390x844): nothing covers the docked start button',
      `${dock.width}x${dock.height} · ${dock.unobstructed ? 'topmost at its centre' : 'covered at its centre'}`,
    );
    await page.click('#btnStart', { noWaitAfter: true });
    await page.waitForFunction(
      () => document.getElementById('start')?.classList.contains('hidden'),
      null,
      { timeout: 20000 },
    );
    const tall = await readHud(page);
    record(
      !(await page.isVisible('#start')) && Number(tall.speed) >= 0,
      'world start (390x844): the docked button starts the drive',
      `card hidden · speed ${tall.speed} · ${tall.distance} to ${tall.objective}`,
    );
    await context.close();
  }

  // --- index.html at 320x568: the narrowest phone the CTA has to survive ----
  heading('index.html · the coupe (320x568)');
  {
    const { context, page } = await openPage(null, worldErrors, { width: 320, height: 568 });
    await page.goto(`${origin}/index.html`);
    await page.waitForSelector('#start');
    await assertPhoneLayout(page, 'world start 320');
    await assertSelectFits(page, ['playerCareer', 'playerBackground', 'playerAvatar'], 'world start 320');
    // The stack above the button is ~160px taller than this card, so the CTA has
    // to be docked to the card's bottom edge to be reachable at all.
    const docked = await page.evaluate(() => {
      const card = document.querySelector('#start .card');
      const box = card.getBoundingClientRect();
      const button = document.getElementById('btnStart').getBoundingClientRect();
      return {
        card: `y${Math.round(box.top)}..${Math.round(box.bottom)}`,
        button: `y${Math.round(button.top)}..${Math.round(button.bottom)}`,
        width: Math.round(button.width),
        height: Math.round(button.height),
        inside: button.top >= box.top - 1 && button.bottom <= box.bottom + 1,
        onScreen: button.top >= 0 && button.bottom <= window.innerHeight,
        scrolls: Math.round(card.scrollHeight - card.clientHeight),
      };
    });
    record(
      docked.inside && docked.onScreen && docked.height >= TOUCH_MIN && docked.width >= TOUCH_MIN,
      'world start (320x568): the start button is docked on screen without scrolling',
      `button ${docked.button} ${docked.width}x${docked.height} vs card ${docked.card} · ${docked.scrolls}px still scrolls`,
    );
    // The dock height lives in one custom property. This fails if the dock's own
    // box and the card's scroll padding ever stop agreeing.
    const dockTokens = await page.evaluate(() => {
      const card = document.querySelector('#start .card');
      const dock = document.querySelector('.cta-dock');
      const cardStyle = getComputedStyle(card);
      return {
        dockHeight: Math.round(dock.getBoundingClientRect().height),
        scrollPadding: parseFloat(cardStyle.scrollPaddingBottom),
        clear: parseFloat(cardStyle.getPropertyValue('--dock-clear')),
      };
    });
    record(
      Number.isFinite(dockTokens.clear)
        && dockTokens.scrollPadding === dockTokens.dockHeight + dockTokens.clear,
      'world start (320x568): the card scrolls clear of the dock it actually renders',
      `dock ${dockTokens.dockHeight}px + clear ${dockTokens.clear}px = scroll padding ${dockTokens.scrollPadding}px`,
    );
    // The dock covers the bottom of the scrollport, so every field has to be able
    // to reach a focused state that is not underneath it.
    const focusFits = await page.evaluate(async () => {
      const card = document.querySelector('#start .card');
      const dock = document.querySelector('.cta-dock');
      const rows = [];
      for (const selector of ['#playerAlias', '#playerCareer', '#playerBackground', '#playerAvatar']) {
        const field = document.querySelector(selector);
        if (!field) continue;
        card.scrollTop = 0;
        await new Promise((done) => requestAnimationFrame(done));
        // Park the field under the button, the way a scroll would leave it.
        card.scrollTop += field.getBoundingClientRect().top - (dock.getBoundingClientRect().top + 6);
        await new Promise((done) => requestAnimationFrame(done));
        field.focus();
        await new Promise((done) => setTimeout(done, 80));
        const box = field.getBoundingClientRect();
        const dockBox = dock.getBoundingClientRect();
        rows.push({
          selector,
          clear: box.bottom <= dockBox.top + 1 && box.top >= card.getBoundingClientRect().top - 1,
        });
      }
      document.activeElement?.blur();
      card.scrollTop = 0;
      return rows;
    });
    record(
      focusFits.length === 4 && focusFits.every((row) => row.clear),
      'world start (320x568): a focused profile field is not left behind the dock',
      focusFits.map((row) => `${row.selector} ${row.clear ? 'clear' : 'HIDDEN'}`).join(', '),
    );
    await page.click('#btnStart');
    await page.waitForSelector('#start.hidden', { state: 'attached' });
    const narrow = await readHud(page);
    record(
      !(await page.isVisible('#start')) && Number(narrow.speed) >= 0,
      'world start (320x568): the docked button starts the drive',
      `card hidden · speed ${narrow.speed} · ${narrow.distance} to ${narrow.objective}`,
    );
    await assertNoOverlap(page, '.hud-top .mission', '.map-wrap', 'world 320: the mission panel clears the minimap');
    await assertToastClear(page, ['#careerStatus'], 'world 320: a notification does not cover the career line');
    const narrowCareer = await readCareerHud(page);
    record(
      Boolean(narrowCareer)
        && narrowCareer.onScreen
        && narrowCareer.insidePanel
        && narrowCareer.lines <= 2
        && /RECORDING ARTIST · LVL 1/.test(narrowCareer.text),
      'world start (320x568): the career line wraps inside the HUD, not off the phone',
      narrowCareer
        ? `${narrowCareer.text} · ${narrowCareer.lines} line${narrowCareer.lines === 1 ? '' : 's'} in ${narrowCareer.w}px`
        : 'no career line',
    );
    await context.close();
  }

  // --- cargo-mission.html: the van and its HUD at 390px ---------------------
  heading('cargo-mission.html · the cargo HUD (390px)');
  {
    const { context, page } = await openPage(null, cargoErrors, null, profileSeed('event-promoter'));
    await page.goto(`${origin}/cargo-mission.html`);
    await page.waitForSelector('#storyIntro:not(.hidden)');
    await assertScene(page, 'cargo');
    const before = await readHud(page);
    record(
      before.objective.length > 0 && /SALT FLATS/.test(before.status),
      'cargo: the HUD names the stop and the freight route',
      `"${before.objective}" · "${before.status}" · ${before.distance}`,
    );
    await assertPhoneLayout(page, 'cargo intro');
    record(
      (await page.textContent('#storyStep')).includes('RETURN TO CITY · 1 /'),
      'cargo: the story intro opens on its first beat',
      (await page.textContent('#storyStep')).trim(),
    );

    await page.click('#storySkip');
    await page.waitForSelector('#start:not(.hidden)');
    await assertPhoneLayout(page, 'cargo start');

    await page.click('#begin');
    await page.waitForSelector('#start.hidden', { state: 'attached' });
    await assertDriveSurface(page, 'cargo', DRIVE_CONTROLS.cargo);
    await assertPhoneLayout(page, 'cargo driving');
    await assertNoOverlap(page, '.hud .back', '.hud .mission', 'cargo 390: the brand link clears the mission panel');
    await assertNoOverlap(page, '.hud .mission', '.hud .status', 'cargo 390: the objective and speed cards do not collide');
    await assertToastClear(page, ['#careerStatus', '.hud .status'], 'cargo 390: a notification does not cover the career line');
    const after = await readHud(page);
    record(
      after.objective !== before.objective && /\d/.test(after.speed),
      'cargo: collecting the van advances the HUD',
      `"${before.objective}" → "${after.objective}" · ${after.speed}`,
    );
    const cargoCareer = await readCareerHud(page);
    record(
      Boolean(cargoCareer)
        && cargoCareer.insidePanel
        && cargoCareer.text === 'EVENT PROMOTER · LVL 1 · 0 XP · 0 REP',
      'cargo: the HUD shows the selected career lane',
      cargoCareer ? cargoCareer.text : 'no career line',
    );
    await context.close();
  }

  // --- cargo-mission.html at 320x568: the van on the narrowest phone --------
  heading('cargo-mission.html · the cargo HUD (320x568)');
  {
    const { context, page } =     await openPage(null, cargoErrors, { width: 320, height: 568 }, profileSeed('event-promoter'));
    await page.goto(`${origin}/cargo-mission.html`);
    await page.waitForSelector('#storyIntro:not(.hidden)');
    await assertPhoneLayout(page, 'cargo 320 intro');
    await page.click('#storySkip');
    await page.waitForSelector('#start:not(.hidden)');
    const beforeDrive = await readHud(page);
    await assertPhoneLayout(page, 'cargo 320 start');
    await page.click('#begin');
    await page.waitForSelector('#start.hidden', { state: 'attached' });
    await assertDriveSurface(page, 'cargo', DRIVE_CONTROLS.cargo);
    await assertPhoneLayout(page, 'cargo 320 driving');
    await assertNoOverlap(page, '.hud .back', '.hud .mission', 'cargo 320: the brand link clears the mission panel');
    await assertNoOverlap(page, '.hud .mission', '.hud .status', 'cargo 320: the objective and speed cards do not collide');
    await assertToastClear(page, ['#careerStatus', '.hud .status'], 'cargo 320: a notification does not cover the career line');
    const drivingNarrow = await readHud(page);
    record(
      drivingNarrow.distance !== beforeDrive.distance && /\d/.test(drivingNarrow.speed),
      'cargo 320: START CARGO SHIFT reaches the van and its HUD',
      `${beforeDrive.distance} → ${drivingNarrow.distance} · speed ${drivingNarrow.speed}`,
    );
    await context.close();
  }

  // --- index.html at 1280x900: the same HUD on a desktop viewport -----------
  heading('index.html · the career HUD (1280x900 desktop)');
  {
    const { context, page } = await openPage(null, worldErrors, { width: 1280, height: 900 }, profileSeed('artist'));
    await page.goto(`${origin}/index.html`);
    await page.waitForSelector('#start');
    await assertSelectFits(page, ['playerCareer', 'playerBackground', 'playerAvatar'], 'world desktop');
    // The start button does not navigate; the phone passes already prove the
    // real tap, so the desktop layout check is not held up by Playwright's
    // post-click navigation wait.
    await page.click('#btnStart', { noWaitAfter: true });
    // Software WebGL renders this 1280x900 city at a few frames a second, and the
    // page's protocol round-trip queues behind them; the class lands long before
    // the check can see it. Give that wait real headroom instead of a tight one.
    await page.waitForFunction(
      () => document.getElementById('start')?.classList.contains('hidden'),
      null,
      { timeout: 30000 },
    );
    const desktopCareer = await readCareerHud(page);
    record(
      Boolean(desktopCareer)
        && desktopCareer.onScreen
        && desktopCareer.insidePanel
        && desktopCareer.lines === 1,
      'world desktop: the career line sits on one line inside the HUD',
      desktopCareer
        ? `${desktopCareer.text} · ${desktopCareer.w}x${desktopCareer.h}`
        : 'no career line',
    );
    const desktopLayout = await page.evaluate(() => ({
      pageWidth: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    record(
      desktopLayout.pageWidth <= desktopLayout.viewport + 1,
      'world desktop: the HUD and career line do not scroll the page sideways',
      `page ${desktopLayout.pageWidth}px in ${desktopLayout.viewport}px`,
    );
    await context.close();
  }

  heading('console');
  for (const [route, bucket] of [['the-room', roomErrors], ['index', worldErrors], ['cargo-mission', cargoErrors]]) {
    record(bucket.length === 0, `${route}: the route logs no console or page errors`, bucket.slice(0, 3).join(' | ') || 'clean');
  }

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
