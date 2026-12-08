/**
 * Arcade wall gate: driven live, in the running game, a car on the avenue must
 * be stopped by the arcade's back wall instead of passing through it.
 *
 * The wall is the real one in the loaded scene: its extent is read from the
 * session's own `debugColliders`, and the car is driven into it by holding W on
 * the keyboard, with the pose and road speed sampled each frame-or-so. Each leg
 * is a lane parallel to the wall, on the landing strip beside the block, so the
 * car crosses the wall's span rather than meeting it end-first.
 *
 * The approach is checked first, over the car's width, so that anything the car
 * meets before the wall is reported instead of misread as a wall stop.
 *
 * Known, open: in this build a car driven at speed into the wall's span is not
 * stopped by it, and the run records that plainly (`ARCADE GATE FAIL`, frames
 * past the face in the JSON). The gate is committed so the defect has a live
 * measurement; it is not evidence that the wall holds.
 *
 *   node scripts/check-arcade-wall.mjs                  # suv + pickup
 *   TGG_DRIVE_CLASSES=pickup node scripts/check-arcade-wall.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCareerSave } from '../src/world/save.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { chromium } from 'playwright';

const ORIGIN = process.env.TGG_DRIVE_ORIGIN || 'http://127.0.0.1:5181';
const BASE = `${ORIGIN}/world.html#debug`;
const OUT = 'screenshots/2027-arcade-wall';
const ARTIFACTS = 'artifacts/arcade-wall';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SAVE_KEY = 'tgg-world:saves:v1';

const ALL_CLASSES = [
  { id: 'suv', name: 'Crown Summit' },
  { id: 'pickup', name: 'Ironcrest Ranger' },
];
const ONLY = (process.env.TGG_DRIVE_CLASSES || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const CLASSES = ONLY.length ? ALL_CLASSES.filter((entry) => ONLY.includes(entry.id)) : ALL_CLASSES;

/** Floors, set under what the drive already reaches. */
const FLOOR = {
  impactSpeed: 3,
  restSpeed: 0.6,
  pastFace: 0.2,
};

/**
 * Avenue legs. The arcade run at z -84..-38 fronts the cross street, which
 * passes its frontage at x = -113.5, so the car drives along z inside the run
 * (LANE_Z) and meets the back wall broadside from either side. `side` names the
 * wall's own side of the street: -1 the west buildings, +1 the east. That
 * crossing is the leg that used to pass through it.
 */
const LEGS = [
  { label: 'cross street eastbound into the west arcade back wall', heading: Math.PI / 2, side: -1 },
  { label: 'cross street westbound into the east arcade back wall', heading: -Math.PI / 2, side: 1 },
];

const HOLD_MS = 7000;
const ENTRY_SPEED = 17;
const APPROACH = 24;
const LANE_Z = Number(process.env.TGG_LANE_Z || -90);
const round = (value, places = 2) => (Number.isFinite(Number(value)) ? Number(Number(value).toFixed(places)) : null);
const maxNumber = (values) => values.reduce((top, value) => (Number.isFinite(Number(value)) ? Math.max(top, Number(value)) : top), -Infinity);

mkdirSync(OUT, { recursive: true });
mkdirSync(ARTIFACTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (error) => {
  pageErrors.push(String(error));
  console.log('PAGEERROR', String(error).slice(0, 300));
});
page.on('console', (message) => { if (/TRACE/.test(message.text())) console.log(message.text().slice(0, 300));
  if (message.type() === 'error' && !/404/.test(message.text())) {
    pageErrors.push(message.text());
    console.log('CONSOLE', message.text().slice(0, 240));
  }
});
page.setDefaultTimeout(60000);
const WAIT = { timeout: 90000, polling: 200 };

const driveState = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
const promptText = () => page.evaluate(() => document.querySelector('.w-prompt-label')?.textContent?.trim() || '');

async function placeCar(x, z, heading) {
  return page.evaluate(({ x, z, heading }) => window.__TGG_WORLD__.session.debugDrive({ x, z, speed: 0, heading }), { x, z, heading });
}

async function getIn() {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 60000) {
    const state = await driveState();
    last = state;
    if (state.mode === 'vehicle' && state.canDrive) return { ok: true, state };
    if (state.mode !== 'vehicle') {
      const label = await promptText();
      if (/^Press E to drive the /i.test(label)) await page.keyboard.press('e');
    }
    await page.waitForTimeout(200);
  }
  return { ok: false, state: last, prompt: await promptText() };
}

async function waitSpeedBelow(limit, { maxMs = 15000 } = {}) {
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    const state = await driveState();
    if (Math.abs(state.speed) <= limit) return state;
    await page.waitForTimeout(80);
  }
  return driveState();
}

async function settle() {
  await page.keyboard.down(' ');
  await page.waitForTimeout(600);
  await page.keyboard.up(' ');
  return waitSpeedBelow(0.05);
}

/** Nose clearance from the wall's avenue-side face, along the car's heading. */
function noseClearance(state, wall, halfLength) {
  const sin = Math.sin(state.heading);
  const cos = Math.cos(state.heading);
  const noseX = state.x + sin * halfLength;
  const noseZ = state.z + cos * halfLength;
  // The face nearest the avenue: the wall's maxX west of the street, minX east.
  const faceX = wall.minX > 0 ? wall.minX : wall.maxX;
  return sin > 0 ? faceX - noseX : noseX - faceX;
}

const started = new Date().toISOString();
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__TGG_GATE__?.seedCareer, null, WAIT);

let seeded = null;
let exit = 0;
const summary = { startedAt: started, origin: ORIGIN, floors: FLOOR, legs: LEGS.map((leg) => leg.label), classes: [], errors: pageErrors };

for (const entry of CLASSES) {
  const checks = [];
  const check = (name, pass, detail = null) => checks.push({ name, pass: !!pass, detail });
  const records = [];
  const body = vehicleConfig(entry.id)?.collision || {};
  const halfLength = Number(body.halfLength) || 1.3;
  const radius = Number(body.radius) || Number(body.halfWidth) || 1.15;

  if (seeded !== entry.id) {
    const created = createCareerSave({
      profile: { id: `arcade-wall-${entry.id}`, name: `Arcade Wall ${entry.id}`, careerId: 'music', districtId: 'runway', vehicleId: entry.id },
      vehicleId: entry.id,
    });
    if (!created.ok) {
      check('career created', false, created);
      summary.classes.push({ class: entry.id, name: entry.name, checks, legRecords: records, passed: false });
      exit = 1;
      continue;
    }
    const slot = { ...created.save, revision: 1, modified: Date.now() };
    await page.addInitScript((args) => {
      window.localStorage.removeItem(args.key);
      window.localStorage.setItem(args.key, args.raw);
    }, { key: SAVE_KEY, raw: JSON.stringify({ format: 'tgg-world-save', version: 1, slots: [slot] }) });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__TGG_GATE__?.ready, null, WAIT);
    const running = () => page.evaluate(() => window.__TGG_WORLD__?.session?.debugDriveState?.().mode === 'foot');
    if (!(await running())) {
      await page.getByRole('button', { name: /continue/i }).first().click({ timeout: 15000 }).catch(() => null);
      await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugDriveState?.().mode === 'foot', null, WAIT).catch(() => null);
    }
    await page.evaluate(async () => {
      const began = performance.now();
      while (performance.now() - began < 2500) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    seeded = entry.id;
  }

  await page.evaluate(() => window.__TGG_WORLD__.session.enterFreeRoam?.() ?? window.__TGG_WORLD__.session.enterScene?.('scene-district'));
  await page
    .waitForFunction(
      (id) => window.__TGG_WORLD__.session.debugPose?.()?.scene === 'scene-district' && window.__TGG_WORLD__.session.debugVehicle?.()?.id === id,
      entry.id,
      WAIT,
    )
    .catch(() => null);
  const entered = await getIn();
  check(`E seats the driver in the ${entry.name}`, entered.ok, { state: entered.state });
  if (!entered.ok) {
    summary.classes.push({ class: entry.id, name: entry.name, checks, legRecords: records, passed: false });
    exit = 1;
    continue;
  }

  // The walls the live scene actually holds, not a list made for the gate.
  const solids = await page.evaluate(() => (window.__TGG_WORLD__.session.debugColliders || []).map((box) => ({ ...box })));
  const walls = solids.filter((box) => box.tag === 'arcade-wall');
  writeFileSync(`${ARTIFACTS}/colliders-${entry.id}.json`, `${JSON.stringify({ scene: 'scene-district', arcadeWalls: walls, count: solids.length }, null, 2)}\n`);
  check('the live scene holds the arcade back walls', walls.length >= 2, {
    walls: walls.map((box) => ({ minX: round(box.minX), maxX: round(box.maxX), minZ: round(box.minZ), maxZ: round(box.maxZ), thickness: round(box.maxX - box.minX) })),
    radius,
  });
  // A wall thinner than the car's radius is the defect this gate exists for:
  // the resolver cannot push a circle out of it on the side it came from.
  const thin = walls.filter((box) => Math.min(box.maxX - box.minX, box.maxZ - box.minZ) < radius);
  check('every arcade back wall is thicker than the car is wide', thin.length === 0, {
    radius,
    thin: thin.map((box) => ({ thickness: round(box.maxX - box.minX), depth: round(box.maxZ - box.minZ) })),
  });

  for (const leg of LEGS) {
    const wall = walls.filter((box) => (leg.side < 0 ? box.maxX < 0 : box.minX > 0)).sort((a, b) => b.maxZ - b.minZ)[0] || null;
    const legRecord = { leg: leg.label, heading: round(leg.heading, 3), z: leg.z, side: leg.side, wall: wall ? { minX: round(wall.minX), maxX: round(wall.maxX), minZ: round(wall.minZ), maxZ: round(wall.maxZ) } : null };
    if (!wall) {
      check(`${leg.label}: wall found`, false, legRecord);
      records.push(legRecord);
      continue;
    }
    // The car drives into the wall's long face, the way it meets it on the
    // avenue: from the landing strip beside the block, across the wall's span.
    // North of the strip, the solid the car meets first is the building in front
    // of the wall, which is a different stop.
    const faceX = wall.minX > 0 ? wall.minX : wall.maxX;
    const span = Number(process.env.TGG_LANE_Z_SPAN) || LANE_Z;
    const from = { x: faceX - Math.sign(Math.sin(leg.heading)) * (Number(process.env.TGG_APPROACH) || 14), z: span };
    // Approach checked over the car's width against the live scene's solids.
    const obstacles = await page.evaluate(({ from, heading, radius, halfLength }) => {
      const solids = window.__TGG_WORLD__.session.debugColliders || [];
      const hits = [];
      const sin = Math.sin(heading);
      const cos = Math.cos(heading);
      for (let step = 0; step <= 30; step += 0.5) {
        for (const lateral of [-radius, 0, radius]) {
          for (const fore of [-halfLength, halfLength]) {
            const x = from.x + sin * step + cos * lateral + sin * fore;
            const z = from.z + cos * step - sin * lateral + cos * fore;
            const box = solids.find((solid) => solid.tag !== 'arcade-wall' && x > solid.minX && x < solid.maxX && z > solid.minZ && z < solid.maxZ);
            if (box) hits.push({ at: step, tag: box.tag || 'solid', x: Number(x.toFixed(1)), z: Number(z.toFixed(1)) });
          }
        }
      }
      return hits.slice(0, 4);
    }, { from, heading: leg.heading, radius, halfLength });
    legRecord.from = { x: round(from.x), z: round(from.z) };
    legRecord.approachObstacles = obstacles;
    check(`${leg.label}: the approach is clear over the car's width`, obstacles.length === 0, obstacles);

    // Onto the clear approach at a road speed, then W held all the way in: the
    // approach was checked above, so the wall is what the car meets.
    const started = await page.evaluate(({ x, z, heading, speed }) => {
      const s = window.__TGG_WORLD__.session;
      s.debugDrive({ x, z, speed, heading });
      return s.debugDriveState().speed;
    }, { x: from.x, z: from.z, heading: leg.heading, speed: ENTRY_SPEED });
    legRecord.entrySpeed = round(started);
    check(`${leg.label}: the car enters the approach at road speed`, Math.abs(started) >= FLOOR.impactSpeed, { speed: round(started) });
    // Hold W and sample the live pose and speed until it has come to rest at
    // the wall, or the hold runs out.
    const seen = [];
    const began = Date.now();
    await page.keyboard.down('w');
    try {
      while (Date.now() - began < HOLD_MS) {
        const state = await driveState();
        const sample = { at: Date.now() - began, ...state, clearance: noseClearance(state, wall, halfLength) };
        seen.push(sample);
        if (seen.length > 3 && Math.abs(state.speed) <= FLOOR.restSpeed && sample.clearance < 6) break;
        await page.waitForTimeout(80);
      }
    } finally {
      await page.keyboard.up('w');
    }
    const rest = await waitSpeedBelow(0.2, { maxMs: 4000 });
    const last = { ...rest, clearance: noseClearance(rest, wall, halfLength) };
    const peak = maxNumber(seen.map((sample) => sample.speed));
    // Past the avenue-side face while still moving: the car was inside the wall.
    const passed = seen.filter((sample) => sample.clearance < -FLOOR.pastFace && Math.abs(sample.speed) > FLOOR.restSpeed);
    const deepest = seen.reduce((low, sample) => Math.min(low, sample.clearance), Infinity);
    check(`${leg.label}: the car reaches road speed before the wall`, peak >= FLOOR.impactSpeed, { peakSpeed: round(peak) });
    check(`${leg.label}: it is stopped short of the wall`, last.clearance >= 0, { noseClearance: round(last.clearance), at: { x: round(last.x), z: round(last.z) }, finalSpeed: round(last.speed) });
    check(`${leg.label}: it never passes through the wall`, passed.length === 0 && (legRecord.crossedWallSpan ? last.x > 0 === leg.side > 0 || Math.abs(last.x) > Math.abs(faceX) : true), {
      framesPastFace: passed.length,
      deepestClearance: round(deepest),
      firstPast: passed.slice(0, 3).map((sample) => ({ at: sample.at, x: round(sample.x), z: round(sample.z), speed: round(sample.speed), clearance: round(sample.clearance) })),
    });
    // What the scene puts between the car and the wall, if anything. A stop that
    // is not the wall is recorded, not passed off as one.
    const crossed = seen.filter((sample) => sample.z < wall.maxZ && sample.z > wall.minZ);
    legRecord.crossedWallSpan = crossed.length > 0;
    legRecord.peakSpeed = round(peak);
    legRecord.rest = { x: round(last.x), z: round(last.z), speed: round(last.speed), noseClearance: round(last.clearance) };
    legRecord.framesPastFace = passed.length;
    legRecord.deepestClearance = round(deepest);
    legRecord.samples = seen.length;
    legRecord.approachTrace = seen.filter((_, index) => index % 4 === 0).map((sample) => ({ x: round(sample.x), z: round(sample.z), speed: round(sample.speed), clearance: round(sample.clearance) }));
    records.push(legRecord);
    const slug = leg.label.replace(/[^a-z]+/gi, '-').toLowerCase();
    await page.screenshot({ path: `${OUT}/${entry.id}-${slug}.png` });
    await settle();
  }

  const passedCount = checks.filter((row) => row.pass).length;
  const record = { class: entry.id, name: entry.name, radius, halfLength, walls, checks, legs: records, passed: passedCount === checks.length };
  writeFileSync(`${ARTIFACTS}/arcade-wall-${entry.id}.json`, `${JSON.stringify(record, null, 2)}\n`);
  writeFileSync(`${OUT}/arcade-wall-${entry.id}.json`, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`ARCADE ${entry.id} ${record.passed ? 'PASS' : 'FAIL'} ${passedCount}/${checks.length}`);
  if (!record.passed) exit = 1;
  summary.classes.push(record);
}

summary.finishedAt = new Date().toISOString();
summary.errors = pageErrors;
summary.passed = exit === 0 && pageErrors.length === 0;
writeFileSync(`${ARTIFACTS}/arcade-wall-gate.json`, `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(`${OUT}/arcade-wall-gate.json`, `${JSON.stringify(summary, null, 2)}\n`);
console.log('ERRORS', JSON.stringify(pageErrors.slice(0, 5)));
console.log(summary.passed ? 'ARCADE GATE PASS' : 'ARCADE GATE FAIL');
await browser.close();
process.exit(exit || (pageErrors.length ? 1 : 0));
