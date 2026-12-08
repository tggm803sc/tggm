/**
 * Phase 7 sustained-driving gate: what the drive does over a held key, measured
 * independently of the car's own telemetry.
 *
 * The Phase 6 gate proves a car can be entered, moved and stopped at the kerb.
 * This one holds a key and measures from the sampled road speed and pose:
 *
 *   throttle   W from rest: the launch ramp (distance over time to reach the
 *              driving speed) and straight-line tracking with the wheel centred.
 *   braking    from that speed, Space until rest: stop time and distance, with
 *              acceleration derived from both, which must agree.
 *   steering   D held from a roll: heading change, lateral offset, the steering
 *              wheel following the input, and centring on release.
 *   reverse    S from rest: negative speed, ground covered, and the cluster
 *              reading R on the frames the car is backing.
 *   collision  driven at speed into a building face: the car must be stopped
 *              short of the face, and must never be past it while still moving.
 *
 * Acceleration is derived here from the sampled speed, deliberately:
 * `vehicleMotion().acceleration` is the body-sway channel in vehicle-motion.js
 * (`lateralAcceleration`, the number the nose dives on), and it is zero at a
 * constant speed, so it is not a speed derivative.
 *
 * Every leg repositions the car with the game's own `debugDrive` hook, so no leg
 * inherits the pose or speed of the one before it. Nothing shipped is changed.
 *
 *   node scripts/check-sustained-phase7.mjs                  # suv + pickup
 *   TGG_DRIVE_CLASSES=pickup node scripts/check-sustained-phase7.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCareerSave } from '../src/world/save.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { chromium } from 'playwright';

const ORIGIN = process.env.TGG_DRIVE_ORIGIN || 'http://127.0.0.1:5181';
const BASE = `${ORIGIN}/world.html#debug`;
const OUT = 'screenshots/2027-phase7-sustained';
const ARTIFACTS = 'artifacts/phase7';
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

const LAUNCH_MS = 4000;
const STEER_MS = 1200;
const BRAKE_MAX_MS = 6000;
const REVERSE_MS = 2000;
const COLLISION_MS = 6000;
const SAMPLE_MS = 100;

/** Floors, not tuned values, set well under the measured result. */
const FLOOR = {
  throttleSpeed: 3,
  throttleAcceleration: 0.5,
  headingStraight: 0.25,
  steerHeading: 0.15,
  steerOffset: 0.6,
  brakeStopDistance: 0.05,
  brakeDeceleration: 1.5,
  reverseSpeed: 0.5,
  reverseDistance: 0.4,
  collisionCleared: 0.2,
};

const round = (value, places = 2) => (Number.isFinite(Number(value)) ? Number(Number(value).toFixed(places)) : null);
const maxNumber = (values) => values.reduce((top, value) => (Number.isFinite(Number(value)) ? Math.max(top, Number(value)) : top), -Infinity);
const norm = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Candidate straight runs, in metres, tried in order. Each run clears its whole
 * length with `debugPointBlocked`, but "clear" only means no solid stands in
 * the centre line: the avenue crosses the arcade's lane-width span, which the
 * van's footprint meets even though a centre-line probe does not.
 */
const RUNS = [
  { x: -60, z: -113.5, heading: Math.PI / 2, length: 40, label: 'avenue west of the kerb' },
  { x: -20, z: -113.5, heading: Math.PI / 2, length: 40, label: 'avenue by the studio' },
  { x: 40, z: -113.5, heading: -Math.PI / 2, length: 40, label: 'avenue eastbound' },
  { x: -113.5, z: -40, heading: 0, length: 40, label: 'cross street northbound' },
  { x: -113.5, z: -100, heading: 0, length: 40, label: 'cross street by the corner' },
];

/**
 * Head-on walls with room to build up speed. A wall is used only when the whole
 * run to it is clear over the car's width, so the hit is the wall and not a
 * parked car or a planter beside the lane. `from` is where the car starts.
 */
const WALLS = [
  // Building faces, first: the two 0.44 m arcade walls are known to be driven
  // through and are tracked on their own, so they are not what this leg
  // measures. Building faces are wider than the car's nose and must stop it.
  { label: 'into the salt-flats face', heading: Math.PI, from: { x: -60, z: -95 }, face: { axis: 'z', value: -121.15, tag: 'salt-flats' } },
  { label: 'north avenue into the crown-heights face', heading: -Math.PI / 2, from: { x: -22, z: 113.5 }, face: { axis: 'x', value: -22.7, tag: 'crown-heights' } },
  { label: 'north avenue into the harborline face', heading: Math.PI / 2, from: { x: -22, z: 113.5 }, face: { axis: 'x', value: 22.7, tag: 'harborline' } },
  { label: 'avenue eastbound into the arcade', heading: Math.PI / 2, from: { x: -95, z: -113.5 }, face: { axis: 'x', value: -22.82, tag: 'arcade-wall' } },
  { label: 'avenue westbound into the arcade', heading: -Math.PI / 2, from: { x: 95, z: -113.5 }, face: { axis: 'x', value: 22.82, tag: 'arcade-wall' } },
];

/**
 * The walls still too thin for a car's radius, if any. Only long spans count:
 * a parked car or a plant, thinner than the radius in one direction, stops a
 * moving car where it meets it. The failure this covers is a wall a car can
 * cross end to end, which is a span much longer than the body's radius.
 */
function sliverWalls(solids, radius) {
  return solids.filter((box) => {
    const width = box.maxX - box.minX;
    const depth = box.maxZ - box.minZ;
    return (Math.min(width, depth) < radius && Math.max(width, depth) >= 2 * radius * 4);
  });
}

/** How far along the approach the car starts, in metres. */
function approachLength(wall) {
  return wall.face.axis === 'x' ? Math.abs(wall.from.x - wall.face.value) : Math.abs(wall.from.z - wall.face.value);
}

/** Signed clearance of the car's nose from the wall's face, along its approach. */
function noseClearance(state, wall) {
  const sin = Math.sin(wall.heading);
  const cos = Math.cos(wall.heading);
  const noseX = state.x + sin * wall.halfLength;
  const noseZ = state.z + cos * wall.halfLength;
  return wall.face.axis === 'x'
    ? (sin > 0 ? wall.face.value - noseX : noseX - wall.face.value)
    : (cos > 0 ? wall.face.value - noseZ : noseZ - wall.face.value);
}

/** Points across the car's width at a distance along the wall's approach. */
function approachPoint(wall, step, lateral) {
  return {
    x: wall.from.x + Math.sin(wall.heading) * step + Math.cos(wall.heading) * lateral,
    z: wall.from.z + Math.cos(wall.heading) * step - Math.sin(wall.heading) * lateral,
  };
}

/** The first thing standing on a wall's approach, over the car's width. */
function firstObstacle(wall, solids) {
  const length = approachLength(wall) - 2;
  const faceBand = wall.halfLength + 1;
  for (let step = 0; step <= length; step += 1) {
    for (const lateral of [-1.2, 0, 1.2]) {
      const point = approachPoint(wall, step, lateral);
      // Leaving the approach to the face alone: the car stops there.
      const distance = wall.face.axis === 'x' ? Math.abs(point.x - wall.face.value) : Math.abs(point.z - wall.face.value);
      if (distance < faceBand) continue;
      const box = solids.find((entry) => entry.tag !== wall.face.tag && point.x > entry.minX && point.x < entry.maxX && point.z > entry.minZ && point.z < entry.maxZ);
      if (box) return { x: round(point.x), z: round(point.z), tag: box.tag || null };
    }
  }
  return null;
}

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
page.on('console', (message) => {
  if (message.type() === 'error' && !/404/.test(message.text())) {
    pageErrors.push(message.text());
    console.log('CONSOLE', message.text().slice(0, 240));
  }
});
page.setDefaultTimeout(60000);
const WAIT = { timeout: 90000, polling: 200 };

const driveState = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
const motionState = () => page.evaluate(() => window.__TGG_WORLD__.vehicleMotion?.() || null);
const promptText = () => page.evaluate(() => document.querySelector('.w-prompt-label')?.textContent?.trim() || '');

/** Put the car at a pose, from rest, through the game's own hook. */
async function placeCar(x, z, heading) {
  return page.evaluate(({ x, z, heading }) => window.__TGG_WORLD__.session.debugDrive({ x, z, speed: 0, heading }), { x, z, heading });
}

/** The first candidate run with clear road for its whole length. */
async function chooseRun() {
  return page.evaluate((runs) => {
    const session = window.__TGG_WORLD__.session;
    for (const run of runs) {
      let blocked = null;
      for (let step = 0; step <= run.length && !blocked; step += 1.5) {
        const hit = session.debugPointBlocked(run.x + Math.sin(run.heading) * step, run.z + Math.cos(run.heading) * step);
        if (hit) blocked = { at: step, tag: hit.tag || 'solid' };
      }
      if (!blocked) return { ...run, blocked: null };
    }
    return null;
  }, RUNS);
}

/**
 * Hold `key` for `ms`, sampling state, motion and (with `withCluster`) the
 * cluster every SAMPLE_MS. `within` ends the hold once the sampler says so.
 */
async function holdFor(key, ms, { sample = true, within = null, withCluster = false } = {}) {
  const seen = [];
  const started = Date.now();
  await page.keyboard.down(key);
  try {
    while (Date.now() - started < ms) {
      if (sample) {
        const [state, motion, cluster] = await Promise.all([
          driveState(),
          motionState(),
          withCluster ? page.evaluate(() => window.__TGG_WORLD__.session.debugInstruments?.() || null) : Promise.resolve(null),
        ]);
        seen.push({ at: Date.now() - started, state, motion, cluster });
        if (within && seen.length > 2 && within(seen)) break;
      }
      await page.waitForTimeout(SAMPLE_MS);
    }
  } finally {
    await page.keyboard.up(key);
  }
  if (sample) {
    seen.push({ at: Date.now() - started, state: await driveState(), motion: await motionState(), cluster: null });
  }
  return { ms: Date.now() - started, seen };
}

function meanSpeedGain(seen) {
  if (seen.length < 2) return { acceleration: 0, seconds: 0, gain: 0, samples: seen.length };
  const first = seen[0];
  const last = seen[seen.length - 1];
  const seconds = Math.max(0.05, (last.at - first.at) / 1000);
  const gain = Math.abs(last.state.speed - first.state.speed);
  return { acceleration: gain / seconds, seconds: round(seconds), gain: round(gain), samples: seen.length };
}

function integratedDistance(seen) {
  return seen.reduce((total, sample, index) => {
    if (index === 0) return total;
    const dt = (sample.at - seen[index - 1].at) / 1000;
    return total + ((sample.state.speed + seen[index - 1].state.speed) / 2) * dt;
  }, 0);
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
  await holdFor(' ', 600, { sample: false });
  return waitSpeedBelow(0.05);
}

const started = new Date().toISOString();
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__TGG_GATE__?.seedCareer, null, WAIT);

let seeded = null;
let exit = 0;
const summary = { startedAt: started, origin: ORIGIN, floors: FLOOR, classes: [], errors: pageErrors };

for (const entry of CLASSES) {
  const checks = [];
  const check = (name, pass, detail = null) => checks.push({ name, pass: !!pass, detail });
  const abort = (name, detail) => {
    check(name, false, detail);
    summary.classes.push({ class: entry.id, name: entry.name, checks, passed: false });
    exit = 1;
  };

  if (seeded !== entry.id) {
    // The career is written by the game's own save module and installed on a
    // real navigation before the page's first frame, so a class can never
    // inherit the previous run's store or the game's own writes.
    const created = createCareerSave({
      profile: { id: `phase7-sustained-${entry.id}`, name: `Phase 7 Sustained ${entry.id}`, careerId: 'music', districtId: 'runway', vehicleId: entry.id },
      vehicleId: entry.id,
    });
    if (!created.ok) {
      abort('career created', created);
      continue;
    }
    const slot = { ...created.save, revision: 1, modified: Date.now() };
    await page.addInitScript((args) => {
      window.localStorage.removeItem(args.key);
      window.localStorage.setItem(args.key, args.raw);
    }, { key: SAVE_KEY, raw: JSON.stringify({ format: 'tgg-world-save', version: 1, slots: [slot] }) });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__TGG_GATE__?.ready, null, WAIT);
    // The seeded career boots to the menu; Continue is the same start the
    // player uses, and the car does not exist until it has run.
    const running = () => page.evaluate(() => window.__TGG_WORLD__?.session?.debugDriveState?.().mode === 'foot');
    if (!(await running())) {
      await page.getByRole('button', { name: /continue/i }).first().click({ timeout: 15000 }).catch(() => null);
      await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugDriveState?.().mode === 'foot', null, WAIT).catch(() => null);
    }
    // Settle the scene: a couple of seconds of real frames before any key.
    await page.evaluate(async () => {
      const began = performance.now();
      while (performance.now() - began < 2500) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    seeded = entry.id;
  }

  const session = await page
    .waitForFunction(() => window.__TGG_WORLD__?.session?.debugDriveState?.() ?? null, null, WAIT)
    .then((handle) => handle.jsonValue())
    .catch(() => null);
  check('a live session is running', !!session, session);
  if (!session) {
    abort('a live session is running', session);
    continue;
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
    abort(`E seats the driver in the ${entry.name}`, entered.state);
    continue;
  }

  // Hold W until the car's own speed says it is moving: keyboard input lands on
  // whichever frame the browser has queued it for, and a first frame while the
  // scene is still settling can be lost.
  const launchCheck = await page.evaluate(async () => {
    const car = () => window.__TGG_WORLD__.session.debugDriveState();
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { key: 'w', code: 'KeyW', keyCode: 87, which: 87, bubbles: true }));
    key('keydown');
    const began = performance.now();
    let state = car();
    while (performance.now() - began < 3000 && Math.abs(state.speed) < 0.3) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      state = car();
    }
    key('keyup');
    return { speed: Number(state.speed.toFixed(2)), waitedMs: Math.round(performance.now() - began) };
  });
  await settle();
  check('the car answers W', launchCheck.speed >= 0.3, launchCheck);

  // The scene's own solid surface: the colliders the player and traffic collide
  // with, not a list invented for QA. Published with the evidence.
  const solids = await page.evaluate(() => (window.__TGG_WORLD__.session.debugColliders || []).map((box) => ({ ...box })));
  writeFileSync(`${ARTIFACTS}/colliders-${entry.id}.json`, `${JSON.stringify({ scene: 'scene-district', count: solids.length, colliders: solids }, null, 2)}\n`);
  // The car's own collision spec, from the table the session resolves against.
  const bodySpec = vehicleConfig(entry.id)?.collision || {};
  const halfLength = Number(bodySpec.halfLength) || 1.3;
  const radius = Number(bodySpec.radius) || Number(bodySpec.halfWidth) || 1.15;
  // A car must not be able to cross a wall: the known cause is a solid thinner
  // than the body's radius, which the solver pushes the car out of on the far
  // side. This fails if any such sliver is in the scene the run drove in.
  const slivers = sliverWalls(solids, radius);
  check('no wall in the scene is thinner than a car', slivers.length === 0, {
    slivers: slivers.slice(0, 6).map((box) => ({ tag: box.tag, width: round(box.maxX - box.minX), depth: round(box.maxZ - box.minZ) })),
    count: slivers.length,
  });

  const run = await chooseRun();
  check('a clear straight run was found', !!run, run);
  if (!run) {
    abort('a clear straight run was found', null);
    continue;
  }

  // --- throttle: from rest, held until the car passes its launch speed ------
  await placeCar(run.x, run.z, run.heading);
  await page.waitForTimeout(300);
  let atRest = await driveState();
  if (atRest.speed > 0.35) atRest = await settle();
  const throttle = await holdFor('w', LAUNCH_MS, { within: (samples) => samples[samples.length - 1].state.speed >= FLOOR.throttleSpeed });
  const reachIndex = throttle.seen.findIndex((sample) => sample.state.speed >= FLOOR.throttleSpeed);
  const ramp = reachIndex > 0 ? throttle.seen.slice(0, reachIndex + 1) : throttle.seen;
  const launch = meanSpeedGain(ramp);
  const tStart = throttle.seen[0].state;
  const tEnd = throttle.seen[throttle.seen.length - 1].state;
  const distance = Math.hypot(tEnd.x - tStart.x, tEnd.z - tStart.z);
  const peakSpeed = maxNumber(throttle.seen.map((sample) => sample.state.speed));
  const headingDrift = maxNumber(throttle.seen.map((sample) => Math.abs(norm(sample.state.heading - run.heading))));
  const integrated = integratedDistance(throttle.seen);
  check('throttle: the car is near rest before the run', tStart.speed <= 0.35, { speed: tStart.speed });
  check('throttle: W moves the car', distance > 0.1, { heldMs: throttle.ms, distance: round(distance), samples: throttle.seen.length });
  // The hold was aimed at the driving-speed floor; a car that only crept to a
  // walking pace is what this catches now that the leg is short.
  const reachFloor = FLOOR.throttleSpeed * 0.5;
  check('throttle: the car reaches speed under its own power', peakSpeed >= reachFloor, {
    peakSpeed: round(peakSpeed),
    floor: round(reachFloor, 2),
    reachMs: reachIndex >= 0 ? throttle.seen[reachIndex].at : null,
  });
  check('throttle: the road speed ramps up from rest', launch.acceleration >= FLOOR.throttleAcceleration, {
    measuredAcceleration: round(launch.acceleration, 3),
    floor: FLOOR.throttleAcceleration,
    rampSeconds: launch.seconds,
    samples: launch.samples,
  });
  check('throttle: the distance matches the sampled speed', Math.abs(integrated - distance) <= Math.max(1, distance * 0.25), {
    integrated: round(integrated),
    distance: round(distance),
  });
  check('throttle: the car tracks straight with the wheel centred', headingDrift <= FLOOR.headingStraight, { headingDrift: round(headingDrift, 3) });
  const throttlePath = throttle.seen.map((sample) => ({ at: sample.at, speed: round(sample.state.speed), x: round(sample.state.x), z: round(sample.state.z) }));
  await page.screenshot({ path: `${OUT}/${entry.id}-throttle.png` });

  // --- braking: from the speed the throttle leg reached ----------------------
  // A crawl is not a brake test: if the launch ended at walking pace, put the
  // car at a real road speed first and brake from there.
  let brakeEntry = (await driveState()).speed;
  if (brakeEntry < FLOOR.throttleSpeed) {
    await placeCar(run.x, run.z, run.heading);
    await page.waitForTimeout(200);
    await holdFor('w', 3000, { sample: false });
    brakeEntry = (await driveState()).speed;
    if (brakeEntry < FLOOR.throttleSpeed) {
      await holdFor('w', 2000, { sample: false });
      brakeEntry = (await driveState()).speed;
    }
  }
  const braking = await (async () => {
    const seen = [];
    const began = Date.now();
    await page.keyboard.down(' ');
    try {
      while (Date.now() - began < BRAKE_MAX_MS) {
        const [state, motion] = await Promise.all([driveState(), motionState()]);
        seen.push({ at: Date.now() - began, state, motion });
        if (Math.abs(state.speed) <= 0.05 && seen.length > 2) break;
        await page.waitForTimeout(SAMPLE_MS);
      }
    } finally {
      await page.keyboard.up(' ');
    }
    return seen;
  })();
  const firstStop = braking.find((sample) => Math.abs(sample.state.speed) <= 0.05) || braking[braking.length - 1];
  const stopDistance = Math.hypot(firstStop.state.x - braking[0].state.x, firstStop.state.z - braking[0].state.z);
  const stopSeconds = Math.max(0.05, firstStop.at / 1000);
  const decelFromTime = brakeEntry / stopSeconds;
  const decelFromDistance = stopDistance > 0 ? (brakeEntry * brakeEntry) / (2 * stopDistance) : Infinity;
  const lastBrake = braking[braking.length - 1].state;
  check('brake: the car was at road speed when the brake went down', brakeEntry >= FLOOR.throttleSpeed, { entrySpeed: round(brakeEntry) });
  check('brake: Space brings it to rest', Math.abs(lastBrake.speed) <= 0.05, { speed: round(lastBrake.speed) });
  check('brake: it takes distance to stop, not a teleport', stopDistance >= FLOOR.brakeStopDistance, { stopDistance: round(stopDistance), stopMs: firstStop.at });
  check('brake: the speed ramps down', decelFromTime >= FLOOR.brakeDeceleration, {
    measuredDeceleration: round(decelFromTime, 3),
    floor: FLOOR.brakeDeceleration,
    stopSeconds: round(stopSeconds),
  });
  check('brake: the stop distance fits the entry speed', decelFromDistance >= FLOOR.brakeDeceleration * 0.5, { decelerationFromDistance: round(decelFromDistance, 3) });
  await page.screenshot({ path: `${OUT}/${entry.id}-braked.png` });

  // --- steering: from a roll, heading must change and the car move aside ----
  await placeCar(run.x, run.z, run.heading);
  await holdFor('w', 1200, { sample: false });
  const steerStart = await driveState();
  const steered = await holdFor('d', STEER_MS);
  const steerEnd = steered.seen[steered.seen.length - 1].state;
  const headingChange = Math.abs(norm(steerEnd.heading - steerStart.heading));
  const wheelLock = maxNumber(steered.seen.map((sample) => Math.abs(sample.motion?.steeringWheel ?? 0)));
  // Across its original heading: how far the car left its own lane.
  const lateral = Math.abs(Math.cos(run.heading) * (steerEnd.x - steerStart.x) - Math.sin(run.heading) * (steerEnd.z - steerStart.z));
  check('steer: D turns the car', headingChange >= FLOOR.steerHeading, { headingChange: round(headingChange, 3), floor: FLOOR.steerHeading });
  check('steer: the car moves across the road', lateral >= FLOOR.steerOffset, { lateral: round(lateral), floor: FLOOR.steerOffset });
  check('steer: the steering wheel turns with the input', wheelLock > 0.01, { steeringWheel: round(wheelLock, 3) });
  // Released, the wheel must return: a wheel that stayed turned is a stuck input.
  const released = await page.evaluate(async () => {
    const read = () => window.__TGG_WORLD__.vehicleMotion?.()?.steeringWheel ?? 0;
    const began = performance.now();
    while (performance.now() - began < 4000 && Math.abs(read()) > 0.02) await new Promise((resolve) => requestAnimationFrame(resolve));
    return { steeringWheel: Number(read().toFixed(3)), waitedMs: Math.round(performance.now() - began) };
  });
  check('steer: releasing the key centres the wheel', Math.abs(released.steeringWheel) <= 0.02, released);
  await settle();
  await page.screenshot({ path: `${OUT}/${entry.id}-steered.png` });

  // --- reverse: from rest, the cluster reads R while backing ----------------
  await placeCar(run.x, run.z, run.heading);
  await page.waitForTimeout(300);
  // The cluster is sampled on the frames the key is down: once released the car
  // has already rolled back to N by the time it is read.
  const reverse = await holdFor('s', REVERSE_MS, { withCluster: true });
  const reverseStart = reverse.seen[0].state;
  const reverseEnd = reverse.seen[reverse.seen.length - 1].state;
  const reverseSpeed = Math.min(...reverse.seen.map((sample) => sample.state.speed));
  const reverseDistance = Math.hypot(reverseEnd.x - reverseStart.x, reverseEnd.z - reverseStart.z);
  const clusterFrames = reverse.seen.filter((sample) => sample.cluster && sample.state.speed < -0.2);
  const cluster = clusterFrames.length ? clusterFrames[clusterFrames.length - 1].cluster : null;
  const clusterSpeed = clusterFrames.length ? clusterFrames[clusterFrames.length - 1].state.speed : null;
  const clusterR = clusterFrames.filter((sample) => sample.cluster.direction === 'R' && sample.cluster.reversing).length;
  check('reverse: S backs the car up', reverseSpeed <= -FLOOR.reverseSpeed, { speed: round(reverseSpeed), floor: -FLOOR.reverseSpeed });
  check('reverse: it covers ground backwards', reverseDistance >= FLOOR.reverseDistance, { distance: round(reverseDistance), floor: FLOOR.reverseDistance });
  check('reverse: the cluster reads R while backing', clusterFrames.length > 0 && clusterR === clusterFrames.length, {
    cluster,
    clusterSpeed: round(clusterSpeed),
    backingSamples: clusterFrames.length,
    readR: clusterR,
  });
  await settle();
  await page.screenshot({ path: `${OUT}/${entry.id}-reversed.png` });

  // --- collision: a solid must stop the car, not let it through -------------
  // The approach is checked over the car's whole width before a wall is used,
  // so the stop is the face being measured and not a parked car beside it.
  const wallChecks = WALLS.map((candidate) => ({ wall: { ...candidate, halfLength }, obstacle: firstObstacle(candidate, solids) }));
  // A wall with nothing on the approach is the measurement. If none is clear
  // (traffic on every road), the first is still a head-on face and the record
  // says what stood in the way.
  const chosen = wallChecks.find((entry) => !entry.obstacle) || wallChecks[0];
  const wall = chosen.wall;
  let collision = null;
  await placeCar(wall.from.x, wall.from.z, wall.heading);
  await page.waitForTimeout(200);
  const intoWall = await holdFor('w', COLLISION_MS, {
    // Stop once the car has been stopped against the face for a sample; a car
    // still driving towards it has not reached it yet.
    within: (samples) => {
      const sample = samples[samples.length - 1];
      const clearance = noseClearance(sample.state, wall);
      return Math.abs(sample.state.speed) <= 0.6 && clearance < 3 && clearance > -FLOOR.collisionCleared;
    },
  });
  const last = intoWall.seen[intoWall.seen.length - 1].state;
  const impactSpeed = maxNumber(intoWall.seen.map((sample) => sample.state.speed));
  const clearance = noseClearance(last, wall);
  // Did it ever get past the face while still moving? A car passing through a
  // wall is the failure this leg exists for.
  const passed = intoWall.seen.filter((sample) => noseClearance(sample.state, wall) < -FLOOR.collisionCleared && Math.abs(sample.state.speed) > 0.6);
  const hitIndex = intoWall.seen.findIndex((sample) => noseClearance(sample.state, wall) < -FLOOR.collisionCleared);
  const hitFrames = hitIndex >= 0
    ? intoWall.seen.slice(Math.max(0, hitIndex - 2), hitIndex + 3).map((sample, offset) => ({
      at: sample.at,
      x: round(sample.state.x),
      z: round(sample.state.z),
      speed: round(sample.state.speed),
      noseClearance: round(noseClearance(sample.state, wall)),
    }))
    : [];
  collision = {
    wall: wall.label,
    face: wall.face,
    tag: wall.face.tag,
    from: wall.from,
    halfLength,
    approachObstacle: chosen.obstacle,
    wallsChecked: wallChecks.map((entry) => ({ wall: entry.wall.label, obstacle: entry.obstacle })),
    peakSpeed: round(impactSpeed),
    noseClearance: round(clearance),
    finalSpeed: round(last.speed),
    at: { x: round(last.x), z: round(last.z) },
    heldMs: intoWall.ms,
    framesPastFace: passed.length,
    hitFrames,
    trace: intoWall.seen.filter((_, index) => index % 3 === 0).map((sample) => ({ x: round(sample.state.x), z: round(sample.state.z), speed: round(sample.state.speed), clearance: round(noseClearance(sample.state, wall)) })),
  };
  check('collision: a wall was found with a clear approach', !!chosen.obstacle === false, collision.approachObstacle);
  check('collision: the car reached road speed before the wall', impactSpeed >= FLOOR.throttleSpeed, { peakSpeed: round(impactSpeed), from: wall.from, face: wall.face });
  check('collision: the face stops the car short of it', clearance >= 0 && !passed.length, {
    noseClearance: round(clearance),
    face: wall.face,
    at: collision.at,
    hitFrames,
  });
  check('collision: it never passes through the solid', passed.length === 0, { framesPastFace: passed.length, tolerance: FLOOR.collisionCleared, hitFrames });
  await page.screenshot({ path: `${OUT}/${entry.id}-collision.png` });
  await settle();

  const passedCount = checks.filter((row) => row.pass).length;
  console.log(`SUSTAINED ${entry.id} ${passedCount === checks.length ? 'PASS' : 'FAIL'} ${passedCount}/${checks.length}`);
  const record = {
    class: entry.id,
    name: entry.name,
    run,
    throttle: { heldMs: throttle.ms, distance: round(distance), peakSpeed: round(peakSpeed), measuredAcceleration: round(launch.acceleration, 3), rampSeconds: launch.seconds, samples: launch.samples, integrated: round(integrated), headingDrift: round(headingDrift, 3), path: throttlePath },
    steering: { headingChange: round(headingChange, 3), lateral: round(lateral), steeringWheel: round(wheelLock, 3), released },
    braking: { entrySpeed: round(brakeEntry), stopMs: firstStop.at, stopDistance: round(stopDistance), decelerationFromTime: round(decelFromTime, 3), decelerationFromDistance: round(decelFromDistance, 3) },
    reverse: { speed: round(reverseSpeed), distance: round(reverseDistance), cluster, clusterSpeed: round(clusterSpeed), backingSamples: clusterFrames.length, readR: clusterR },
    collision,
    colliders: solids.length,
    checks,
    passed: passedCount === checks.length,
  };
  writeFileSync(`${ARTIFACTS}/sustained-${entry.id}.json`, `${JSON.stringify(record, null, 2)}\n`);
  writeFileSync(`${OUT}/sustained-${entry.id}.json`, `${JSON.stringify(record, null, 2)}\n`);
  if (!record.passed) exit = 1;
  summary.classes.push(record);
}

summary.finishedAt = new Date().toISOString();
summary.errors = pageErrors;
summary.passed = exit === 0 && pageErrors.length === 0;
writeFileSync(`${ARTIFACTS}/sustained-gate.json`, `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(`${OUT}/sustained-gate.json`, `${JSON.stringify(summary, null, 2)}\n`);
console.log('ERRORS', JSON.stringify(pageErrors.slice(0, 5)));
console.log(summary.passed ? 'SUSTAINED GATE PASS' : 'SUSTAINED GATE FAIL');
await browser.close();
process.exit(exit || (pageErrors.length ? 1 : 0));
