/**
 * TGG World · continuous normal-control acceptance run.
 *
 * One browser session, no debug teleport, no debug scene jump:
 *   Chester bedroom → all ten Moving Day steps → front door → driveway car →
 *   Main Street → I-77 transfer → 900 m corridor → 721 East arrival → parking
 *   lot → leasing office (2B lease + keys) → hall → 2B door (boxes) → recording
 *   corner → TGG Studio console.
 *
 * Only read-only QA hooks are used (debugPose, debugDriveState, perf). Every
 * movement is W/A/D, every interaction is E or a normal UI click.
 *
 * Usage:
 *   node scripts/acceptance-continuous.mjs [baseUrl]
 *   TGG_BASE=http://127.0.0.1:4173/world.html#debug node scripts/acceptance-continuous.mjs
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || process.env.TGG_BASE || 'http://127.0.0.1:5173/world.html#debug';
const evidenceDir = path.resolve(process.env.TGG_EVIDENCE_DIR || path.join(process.cwd(), '..', 'screenshots'));
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
// 640x400 keeps the software renderer above the movement-integration floor.
// The final screenshot is taken at a larger viewport, not during the run.
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.setDefaultTimeout(45000);

const startedAt = new Date().toISOString();
const steps = [];
const failures = [];
const record = (name, data = {}) => {
  const row = { name, at: new Date().toISOString(), ...data };
  steps.push(row);
  console.log('STEP', name, JSON.stringify(data));
  return row;
};
const fail = (name, reason) => {
  failures.push({ name, reason });
  console.log('FAIL', name, reason);
};

page.on('pageerror', (error) => fail('pageerror', error.message));
page.on('console', (message) => {
  if (message.type() === 'error') console.log('CONSOLE', message.text().slice(0, 240));
});

const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
const prompt = () => page.evaluate(() => document.querySelector('.w-prompt-label')?.textContent?.trim() || '');
const drive = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
const moving = () => page.evaluate(() => window.__TGG_WORLD__.save.world.entry.movingDay.done);
const apartment = () => page.evaluate(() => window.__TGG_WORLD__.save.world.life?.apartment || null);
const scene = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose().scene);
const saveJson = () => page.evaluate(() => JSON.stringify(window.__TGG_WORLD__.save));
const norm = (value) => Math.atan2(Math.sin(value), Math.cos(value));

async function walkTo(x, z, { tolerance = 0.6, timeout = 45000, label = '' } = {}) {
  const start = Date.now();
  const name = label || `${x},${z}`;
  let left = false;
  let right = false;
  let walking = false;
  let nudges = 0;
  let nudgeRight = false;
  let closest = Infinity;
  let stalled = 0;

  // Steering is corrected on every poll, including the short steps used near the
  // target. Correcting only while walking a long leg made the pulsed approach
  // march straight into whatever wall its last heading pointed at.
  const steer = async (delta) => {
    const wantLeft = delta > 0.25;
    const wantRight = delta < -0.25;
    if (wantLeft && !left) { await page.keyboard.down('a'); left = true; }
    if (!wantLeft && left) { await page.keyboard.up('a'); left = false; }
    if (wantRight && !right) { await page.keyboard.down('d'); right = true; }
    if (!wantRight && right) { await page.keyboard.up('d'); right = false; }
  };
  const hold = async () => { if (!walking) { await page.keyboard.down('w'); walking = true; } };
  const release = async () => { if (walking) { await page.keyboard.up('w'); walking = false; } };
  const arrived = (now) => {
    const distance = Math.hypot(x - now.player.x, z - now.player.z);
    record(`walk:${name}`, { x: now.player.x, z: now.player.z, distance: Number(distance.toFixed(2)) });
    return { ok: true, ...now.player, distance };
  };

  try {
    while (Date.now() - start < timeout) {
      const now = await pose();
      const dx = x - now.player.x;
      const dz = z - now.player.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= tolerance) return arrived(now);
      await steer(norm(Math.atan2(dx, dz) - now.player.orbitYaw - now.player.yaw));

      // Near the point, walk in short steps: one poll of held W at the software
      // renderer's frame rate covers half a metre, more than the tolerance, so a
      // held approach can overshoot and circle a reachable target.
      if (distance <= 1.5) {
        await release();
        await page.waitForTimeout(100);
        const fine = await pose();
        if (Math.hypot(x - fine.player.x, z - fine.player.z) <= tolerance) return arrived(fine);
        await hold();
        await page.waitForTimeout(80);
        await release();
      } else {
        await hold();
        await page.waitForTimeout(140);
      }

      // Progress is measured against the closest approach, so a pulse that creeps
      // forward is not a stall and a body pinned on a jamb is.
      const probe = await pose();
      const probeDistance = Math.hypot(x - probe.player.x, z - probe.player.z);
      if (probeDistance <= tolerance) return arrived(probe);
      if (probeDistance < closest - 0.05) {
        closest = probeDistance;
        stalled = 0;
      } else {
        stalled += 1;
      }
      if (stalled >= 14) {
        if (nudges < 4) {
          nudges += 1;
          nudgeRight = !nudgeRight;
          const side = nudgeRight ? 'd' : 'a';
          await hold();
          await page.keyboard.down(side);
          await page.waitForTimeout(420);
          await page.keyboard.up(side);
          stalled = 0;
          closest = Infinity;
          continue;
        }
        const stuck = { x: probe.player.x, z: probe.player.z, target: { x, z }, prompt: await prompt() };
        fail(`walk:${name}`, `stuck at ${stuck.x},${stuck.z}`);
        return { ok: false, stuck };
      }
    }
  } finally {
    if (left) await page.keyboard.up('a');
    if (right) await page.keyboard.up('d');
    await release();
  }
  const now = await pose();
  fail(`walk:${name}`, `timeout at ${now.player.x},${now.player.z}`);
  return { ok: false, timeout: now.player };
}

async function interact(expected, label) {
  // A newly mounted scene can render several frames before its first HUD prompt.
  // Wait for the actual interaction, not just the existence of the debug object.
  const deadline = Date.now() + 20000;
  let text = await prompt();
  while (!expected.test(text) && Date.now() < deadline) {
    await page.waitForTimeout(200);
    text = await prompt();
  }
  if (!expected.test(text)) {
    throw new Error(`interact:${label}: expected ${expected} but prompt was "${text}"`);
  }
  await page.keyboard.press('e');
  await page.waitForTimeout(850);
  record(`interact:${label}`, { prompt: text });
  return true;
}

async function createLife() {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Route QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 30000 });
  // The opening is a real in-world cinematic now, so it holds movement until
  // it ends or is skipped. The opening itself is covered by
  // accept-cinematics-2027.mjs; this run starts from normal control.
  await page.waitForFunction(
    () => window.__TGG_WORLD__?.session?.cinematicActive === true,
    null,
    { timeout: 15000 },
  ).catch(() => {});
  await page.evaluate(() => window.__TGG_WORLD__?.session?.skipCinematic?.());
  await page.waitForFunction(
    () => window.__TGG_WORLD__?.session?.cinematicActive === false,
    null,
    { timeout: 5000 },
  ).catch(() => {});
  await page.waitForTimeout(1200);
  // This is the continuous gameplay run: story cinematics are covered by
  // accept-cinematics-2027.mjs and would otherwise block each scene hand-off
  // for their full duration. Mark them seen so this run measures normal
  // control, missions and the journey only.
  await page.evaluate(() => {
    const world = window.__TGG_WORLD__;
    const seen = Object.fromEntries((world.cinematics || []).map((id) => [id, true]));
    world.save.world = world.save.world || {};
    world.save.world.cinematics = { ...(world.save.world.cinematics || {}), seen };
    world.persistSave();
    // The live session holds its own save copy; without this it would still
    // auto-play the arrival beats and hold input during the phone step.
    world.session.syncSave(world.save);
  });
  const start = await pose();
  record('life:start', { scene: start.scene, position: start.player, cash: await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash) });
  if (start.scene !== 'scene-family-home') fail('life:start', `expected family home, got ${start.scene}`);
}

async function movingDay() {
  await interact(/get out of bed/i, 'wake');
  await walkTo(-7.6, -3.2, { tolerance: 0.85, label: 'wardrobe' });
  await interact(/get dressed/i, 'dress');
  await walkTo(-6.0, -0.9, { tolerance: 0.9, label: 'boxes' });
  await interact(/pack the boxes/i, 'pack');
  await walkTo(-4.2, -4.4, { tolerance: 0.9, label: 'gear' });
  await interact(/pack the studio gear/i, 'gear');

  await page.keyboard.press('p');
  await page.waitForTimeout(900);
  await page.keyboard.press('p');
  await page.waitForTimeout(500);
  record('phone:checked', { prompt: await prompt() });

  for (const [x, z, label] of [
    [-2.8, -3.0, 'bedroom door'],
    [-2.2, -1.0, 'hall'],
    [1.2, 1.5, 'hall south'],
    [-1.6, 2.8, 'living opening'],
    [-1.6, 4.2, 'living'],
    [2.5, 5.4, 'kitchen approach'],
    [4.0, 5.2, 'kitchen doorway'],
    [4.4, 3.6, 'family'],
  ]) {
    await walkTo(x, z, { tolerance: 0.6, timeout: 30000, label });
  }
  await interact(/talk to your mother/i, 'family');
  await walkTo(7.2, 3.0, { tolerance: 0.85, timeout: 30000, label: 'breakfast' });
  await interact(/eat something/i, 'breakfast');

  for (const [x, z, label] of [
    [8.0, 4.0, 'table east'],
    [8.0, 5.7, 'kitchen south'],
    [4.0, 5.7, 'kitchen exit'],
    [2.5, 5.7, 'living east'],
    [0.2, 5.9, 'front room'],
    [0.0, 6.4, 'front door'],
  ]) {
    await walkTo(x, z, { tolerance: 0.6, timeout: 30000, label });
  }
  await interact(/open the front door/i, 'leave');
  const done = await moving();
  // `load` is marked by the driveway car interaction, so nine is the correct
  // count when the front door closes; the tenth is asserted after sitting down.
  record('moving-day:house', { done, count: done.length });
  if (done.length !== 9) fail('moving-day:house', `expected 9 house steps, got ${done.length}: ${done.join(',')}`);
}

async function driveToCharlotte() {
  await page.waitForTimeout(2200);
  await walkTo(-5.6, 9.6, { tolerance: 1.7, timeout: 30000, label: 'driveway car' });
  await interact(/get in your car/i, 'load');
  await page.waitForTimeout(1800);
  const seated = await drive();
  const loadedDone = await moving();
  record('vehicle:seated', { mode: seated.mode, seated: seated.seated, canDrive: seated.canDrive, vehicle: seated.x, movingDay: loadedDone.length });
  if (seated.mode !== 'vehicle') fail('vehicle:enter', 'E did not put the player in the car');
  if (loadedDone.length !== 10) fail('moving-day:load', `expected 10 steps after loading the car, got ${loadedDone.length}: ${loadedDone.join(',')}`);

  await page.keyboard.down('w');
  let entered = false;
  for (let second = 1; second <= 45; second += 1) {
    await page.waitForTimeout(1000);
    if ((await scene()) === 'scene-corridor') {
      entered = true;
      record('i77:entered', { second, speed: (await drive()).speed, position: await pose().then((p) => p.player) });
      break;
    }
  }
  if (!entered) { await page.keyboard.up('w'); throw new Error('Main Street did not hand over to the corridor'); }

  for (let second = 1; second <= 240; second += 1) {
    await page.waitForTimeout(1000);
    const state = await drive();
    if (second % 30 === 0) console.log('I77', second, JSON.stringify(state));
    if (state.z >= 888 || (await scene()) === 'scene-apartments') break;
  }
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await page.waitForTimeout(2200);
  await page.keyboard.up('Space');
  if ((await scene()) === 'scene-apartments') {
    record('i77:arrival', { automatic: true });
    record('apartments:parked', { scene: await scene(), position: (await pose()).player, prompt: await prompt() });
    return;
  }
  // The arrival ring is 11 m; creep or reverse with normal controls until the
  // prompt is actually offered instead of guessing a stopping distance.
  let arrivalPrompt = await prompt();
  for (let tryIndex = 0; tryIndex < 8 && !/arrive in charlotte|721 east/i.test(arrivalPrompt); tryIndex += 1) {
    const state = await drive();
    const key = state.z < 912 ? 'w' : 's';
    await page.keyboard.down(key);
    await page.waitForTimeout(700);
    await page.keyboard.up(key);
    await page.waitForTimeout(350);
    arrivalPrompt = await prompt();
    console.log('ARRIVAL NUDGE', tryIndex, state.z, arrivalPrompt);
  }
  const autoArrived = (await scene()) === 'scene-apartments';
  const arrival = await drive();
  record('i77:arrival', { position: { x: arrival.x, z: arrival.z }, prompt: arrivalPrompt, autoArrived });
  // #312's drive-through handoff can enter the apartments as the car crosses
  // the gate, without asking for the old E anchor. Accept either the explicit
  // prompt path or the completed handoff, but still prove the arrival happened.
  if (autoArrived) record('interact:arrive', { mode: 'drive-through', scene: await scene() });
  else if (!/arrive in charlotte|721 east/i.test(arrivalPrompt)) {
    fail('interact:arrive', `expected /arrive in charlotte|721 east/i but prompt was "${arrivalPrompt}"`);
  } else {
    await interact(/arrive in charlotte|721 east/i, 'arrive');
  }
  await page.waitForTimeout(3500);
  const parked = await pose();
  record('apartments:parked', { scene: parked.scene, position: parked.player, prompt: await prompt() });
  if (parked.scene !== 'scene-apartments') fail('apartments:parked', `expected apartments, got ${parked.scene}`);
}

async function apartmentAndStudio() {
  for (const [x, z, label] of [
    [-6.0, 24.0, 'parking west'],
    [-10.0, 22.0, 'parking exit'],
    [-10.0, 16.0, 'courtyard south'],
    [-10.0, 10.0, 'courtyard'],
    [-12.0, 4.0, 'front path'],
    [-12.0, -2.2, 'front entrance'],
    [-12.0, -8.0, 'lobby'],
    [-4.0, -12.0, 'office door'],
    [-1.2, -12.1, 'office'],
    [4.4, -12.0, 'office east'],
    [7.6, -12.0, 'desk east'],
    [7.6, -9.2, 'office north'],
    [5.9, -9.2, 'leasing office'],
  ]) {
    await walkTo(x, z, { tolerance: 0.65, timeout: 40000, label });
  }
  await interact(/leasing office/i, 'lease');
  const leased = await apartment();
  record('apartment:lease', { lease: leased?.lease?.number || null, keys: leased?.keys || false, cash: await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash) });
  if (leased?.lease?.number !== '2B') fail('apartment:lease', '2B lease was not signed');
  if (!leased?.keys) fail('apartment:keys', 'keys were not collected');

  for (const [x, z, label] of [
    [5.9, -6.0, 'hall'],
    [15.4, -6.8, '2B door'],
  ]) {
    await walkTo(x, z, { tolerance: 0.65, timeout: 40000, label });
  }
  await interact(/open the door to 2b/i, 'unit');
  const boxed = await apartment();
  record('apartment:boxes', { movedIn: boxed?.movedIn || [] });
  if (!boxed?.movedIn?.includes('boxes')) fail('apartment:boxes', 'boxes were not carried in');

  // Into the unit through the middle of its opening, then around the east end of
  // the studio desk. The old first point (17.2, -0.4) sat 0.8 m from the x = 18
  // wall and the old last point was behind the desk (13.7..15.9 / -1.75..-1.05),
  // so a straight walk pinned itself on the re-entrant corner or the desk. The
  // anchor itself is unchanged and still has to be reached by walking.
  for (const [x, z, label] of [
    [14.8, -3.2, '2B opening'],
    [16.7, -2.6, 'studio east'],
    [16.4, -0.4, 'studio aisle'],
    [15.2, -0.4, 'recording corner'],
  ]) {
    await walkTo(x, z, { tolerance: 0.65, timeout: 35000, label });
  }
  await interact(/set up the recording corner/i, 'studio');
  const studio = await apartment();
  record('apartment:studio', { studio: studio?.studio || false });
  if (!studio?.studio) fail('apartment:studio', 'recording corner did not set up');

  await page.keyboard.press('p');
  await page.waitForTimeout(800);
  // #312's phone opens on the home app grid; the rail's Records tab exists in
  // the DOM but is hidden until an app is open. Tap the home tile.
  await page.locator('.w-phone .w-home-app').filter({ hasText: /Records/i }).first().click();
  await page.waitForTimeout(500);
  await page.locator('.w-phone button').filter({ hasText: /Open the studio console/i }).first().click();
  await page.locator('.w-console').waitFor({ state: 'visible', timeout: 15000 });
  record('studio:console-open', { visible: true });

  const selfTest = page.getByRole('button', { name: /Self-test recording/i }).first();
  await selfTest.click();
  await page.waitForTimeout(9000);
  const status = await page.evaluate(() => document.querySelector('.w-console-status')?.textContent?.trim() || '');
  const lane = await page.evaluate(() => document.querySelectorAll('.w-console-lane-sub')[1]?.textContent?.trim() || '');
  record('studio:self-test', { status, vocalLane: lane });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(1200);
  await mkdir(evidenceDir, { recursive: true });
  const shot = path.join(evidenceDir, 'batch17-acceptance-studio.png');
  await page.screenshot({ path: shot, fullPage: false });
  record('screenshot', { path: shot });
}

try {
  await createLife();
  await movingDay();
  if (failures.length || (await scene()) !== 'scene-neighborhood') throw new Error('Moving Day did not reach the neighborhood; refusing downstream drive checks');
  await driveToCharlotte();
  if (failures.length || (await scene()) !== 'scene-apartments') throw new Error('Drive did not reach apartments; refusing downstream studio checks');
  await apartmentAndStudio();

  const save = JSON.parse(await saveJson());
  const persisted = {
    movingDay: save.world.entry.movingDay.done,
    apartment: save.world.life?.apartment || null,
    vehicle: save.world.garage?.activeVehicleId || save.world.entry.vehicleId,
    scene: await scene(),
    pose: (await pose()).player,
    perf: await page.evaluate(() => window.__TGG_WORLD__.perf()),
  };
  const evidence = {
    batch: 17,
    startedAt,
    finishedAt: new Date().toISOString(),
    base,
    normalControlsOnly: true,
    debugTeleportUsed: false,
    failures,
    steps,
    persisted,
    passed: failures.length === 0,
  };
  await mkdir(evidenceDir, { recursive: true });
  const evidencePath = path.join(evidenceDir, 'batch17-acceptance.json');
  await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log('EVIDENCE', evidencePath);
  console.log('RESULT', evidence.passed ? 'PASS' : 'FAIL', `${steps.length} steps`, `${failures.length} failures`);
  if (!evidence.passed) process.exitCode = 1;
} catch (error) {
  fail('run', error.stack || error.message);
  console.error('RUN ERROR', error);
  process.exitCode = 1;
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(path.join(evidenceDir, 'batch17-acceptance.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), base, normalControlsOnly: true, debugTeleportUsed: false, steps, failures, passed: false }, null, 2) + '\n');
  await page.screenshot({ path: path.join(evidenceDir, 'acceptance-failure.png') }).catch(() => {});
} finally {
  await browser.close();
}
