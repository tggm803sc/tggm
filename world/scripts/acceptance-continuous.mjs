/**
 * TGG World · continuous normal-control acceptance run.
 *
 * One browser session, no debug teleport, no debug scene jump:
 *   Chester bedroom → pack → garage car → load belongings → drive out →
 *   Main Street → I-77 transfer → 900 m corridor → 721 East arrival → parking
 *   lot → Meridian main city → back to 721 East → leasing office (2B lease +
 *   keys) → hall → 2B door (boxes) → recording corner → TGG Studio console.
 *
 * Only read-only QA hooks are used (debugPose, debugDriveState, perf). Every
 * movement is W/A/D, every interaction is E or a normal UI click.
 *
 * Usage:
 *   node scripts/acceptance-continuous.mjs [baseUrl]
 *   TGG_GARAGE_SAVE=test/fixtures/garage-before-load.json node scripts/acceptance-continuous.mjs [baseUrl]
 * The garage fixture is loaded once in an isolated context. All reloads use Continue.
 *   TGG_BASE=http://127.0.0.1:4173/world.html node scripts/acceptance-continuous.mjs
 *   TGG_RETURN_RICHBURG=1 TGG_INPUT=touch node scripts/acceptance-continuous.mjs [baseUrl]
 * The optional return trip replaces the Unit 2B/studio epilogue in that run.
 */
import { verifyGarage } from './garage-continue.mjs';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.argv[2] || process.env.TGG_BASE || 'http://127.0.0.1:5173/world.html';
const evidenceDir = path.resolve(process.env.TGG_EVIDENCE_DIR || path.join(process.cwd(), '..', 'screenshots'));
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
// 640x400 keeps the software renderer above the movement-integration floor.
// The final screenshot is taken at a larger viewport, not during the run.
const touch = process.env.TGG_INPUT === 'touch';
const richburgReturn = process.env.TGG_RETURN_RICHBURG === '1';
// TGG_GARAGE_SAVE points to a private copy of tgg-world:saves:v1 at the load prompt.
const garageSave = process.env.TGG_GARAGE_SAVE;
const garageStartOnly = Boolean(garageSave) || process.env.TGG_GARAGE_START_ONLY === '1';
const streetRevealCheck = process.env.TGG_STREET_REVEAL || '';
const chapterOne = process.env.TGG_OPENING_CHAPTER === '1';
const firstCareer = process.env.TGG_FIRST_CAREER === '1';
const returnAfterNight = process.env.TGG_FIRST_NIGHT_RETURN === '1';
const resumeFamilyDoor = process.env.TGG_FAMILY_DOOR_CONTINUE === '1';
if (resumeFamilyDoor && (!chapterOne || !touch || garageSave || firstCareer || returnAfterNight)) throw new Error('The family door replay needs isolated normal opening touch.');
if (returnAfterNight && (!chapterOne || firstCareer)) throw new Error('The first-night return needs the normal opening chapter route.');
if (firstCareer && !chapterOne) throw new Error('TGG_FIRST_CAREER requires TGG_OPENING_CHAPTER.');
if (chapterOne && (richburgReturn || garageStartOnly || streetRevealCheck)) {
  throw new Error('TGG_OPENING_CHAPTER cannot be combined with alternative route modes.');
}
if (streetRevealCheck && (!garageStartOnly || !['play','skip','reduced'].includes(streetRevealCheck))) {
  throw new Error('TGG_STREET_REVEAL requires garage-start mode and play, skip or reduced.');
}
const width = Number(process.env.TGG_VIEWPORT_WIDTH || (chapterOne && touch ? 390 : 640));
const height = Number(process.env.TGG_VIEWPORT_HEIGHT || (chapterOne && touch ? 844 : 400));
const storageState = garageSave ? { cookies: [], origins: [{
  origin: new URL(base).origin,
  localStorage: [{name:'tgg-world:saves:v1', value:await readFile(garageSave,'utf8')}],
}] } : undefined;
const page = await browser.newPage({ storageState, viewport: { width, height }, hasTouch: touch, isMobile: touch });
if (streetRevealCheck === 'reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
let cdp = await page.context().newCDPSession(page);
const held = new Set();
let previousPoints = [];
let walkStick = null;
async function updateTouch() {
  const points = [];
  const x = walkStick?.x ?? (Number(held.has('d')) - Number(held.has('a')));
  const y = walkStick?.y ?? (Number(held.has('s')) - Number(held.has('w')));
  if (x || y) {
    const rect = await page.locator('.w-stick').boundingBox();
    const reach = walkStick ? rect.width * 0.38 : rect.width * 0.42 / Math.hypot(x, y);
    points.push({ id: 1, x: rect.x + rect.width / 2 + x * reach, y: rect.y + rect.height / 2 + y * reach });
  }
  if (held.has('Space')) {
    const rect = await page.locator('.w-touch-btn.brake').boundingBox();
    points.push({ id: 2, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
  }
  if (!points.length && !previousPoints.length) return;
  // touchMove updates existing fingers; it cannot replace a held brake
  // finger with a new joystick finger. Restart the gesture on set changes.
  if (points.length && previousPoints.length &&
      (points.length !== previousPoints.length ||
       points.some(point => !previousPoints.some(previous => previous.id === point.id)))) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    previousPoints = [];
  }
  const type = !points.length ? 'touchEnd' : !previousPoints.length ? 'touchStart' : 'touchMove';
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  previousPoints = points;
}
const controls = touch ? {
  async down(key) { held.add(key); await updateTouch(); },
  async up(key) { held.delete(key); await updateTouch(); },
  async press(key) {
    if (key === 'e') { await page.locator('.w-touch-btn.interact').tap(); return; }
    if (key === 'c') { await page.locator('.w-touch-btn.camera').tap(); return; }
    if (key === 'p') {
      const close = page.getByRole('button', { name: 'Close phone' });
      await (await close.isVisible() ? close : page.getByRole('button', { name: /^Phone(?:,|$)/ })).tap();
    }
  },
} : page.keyboard;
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

page.on('pageerror', (error) => fail('pageerror', error.stack || error.message));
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
const nextPaint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function walkToTouch(x, z, { tolerance, timeout, name, seamSpeed }) {
  const deadline = Date.now() + timeout;
  // Send a real analog gesture and recompute its world direction each frame.
  // Near a doorway use a gentle deflection, not racing pulses and blind turns.
  try {
    while (Date.now() < deadline) {
      await skipCinematic(name);
      const now = await pose();
      const dx = x - now.player.x, dz = z - now.player.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= tolerance) {
        record(`walk:${name}`, { x: now.player.x, z: now.player.z, distance: Number(distance.toFixed(2)) });
        return { ok: true, ...now.player, distance };
      }
      const heading = now.player.yaw + now.player.orbitYaw;
      // Under a slow hosted rAF, leave a normal analog margin around the
      // narrow receipt window without weakening any seam assertion.
      const cap = seamSpeed && Math.abs(now.player.z-10.85)<0.85 ? 0.68 : 0.95;
      const strength = Math.min(cap, Math.max(0.37, distance * 0.52));
      walkStick = {
        x: (-dx * Math.cos(heading) + dz * Math.sin(heading)) * strength / distance,
        y: -(dx * Math.sin(heading) + dz * Math.cos(heading)) * strength / distance,
      };
      await updateTouch();
      await nextPaint();
    }
  } finally {
    walkStick = null;
    await updateTouch();
  }
  const now = await pose();
  const foot = await page.evaluate(() => window.__TGG_WORLD__.session.debugFoot?.());
  record('walk:stalled-diagnostic', { waypoint: name, foot, pose: now.player, prompt: await prompt() });
  throw new Error(`touch walk:${name}: timed out at ${now.player.x},${now.player.z}`);
}


async function captureCheckpoint(name) {
  const sample = await page.evaluate(() => ({
    ...window.__TGG_WORLD__.perf(),
    graphics: window.__TGG_WORLD__.graphics(),
    jsHeapBytes: performance.memory?.usedJSHeapSize ?? null,
    framePacing: window.__TGG_WORLD__.session.debugFrameStats?.() ?? null,
    audioProfile: window.__TGG_WORLD__.session.debugState?.weather?.ambience ?? null,
  }));
  const viewport = page.viewportSize();
  const screenshot = path.join(evidenceDir, `${name}.png`);
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: screenshot, fullPage: false });
  record(`evidence:${name}`, { sample, viewport, screenshot });
}

async function skipCinematic(checkpoint) {
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (!await skip.isVisible()) return;
  await skip.click();
  await skip.waitFor({ state: 'hidden' });
  record('cinematic:skip', { checkpoint });
}

async function walkTo(x, z, { tolerance = 0.6, timeout = 45000, label = '', seamSpeed = false } = {}) {
  const start = Date.now();
  const name = label || `${x},${z}`;
  if (touch) return walkToTouch(x, z, { tolerance, timeout, name, seamSpeed });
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
    if (wantLeft && !left) { await controls.down('a'); left = true; }
    if (!wantLeft && left) { await controls.up('a'); left = false; }
    if (wantRight && !right) { await controls.down('d'); right = true; }
    if (!wantRight && right) { await controls.up('d'); right = false; }
  };
  const hold = async () => { if (!walking) { await controls.down('w'); walking = true; } };
  const release = async () => { if (walking) { await controls.up('w'); walking = false; } };
  const arrived = (now) => {
    const distance = Math.hypot(x - now.player.x, z - now.player.z);
    record(`walk:${name}`, { x: now.player.x, z: now.player.z, distance: Number(distance.toFixed(2)) });
    return { ok: true, ...now.player, distance };
  };

  try {
    while (Date.now() - start < timeout) {
      await skipCinematic(name);
      const now = await pose();
      const dx = x - now.player.x;
      const dz = z - now.player.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= tolerance) return arrived(now);
      const headingError = norm(Math.atan2(dx, dz) - now.player.orbitYaw - now.player.yaw);
      // Align in place before walking through a narrow opening.
      if (Math.abs(headingError) > 0.45) {
        await release();
        await steer(headingError);
        await page.waitForTimeout(100);
        continue;
      }
      await steer(headingError);

      // Near the point, walk in short steps: one poll of held W at the software
      // renderer's frame rate covers half a metre, more than the tolerance, so a
      // held approach can overshoot and circle a reachable target.
      if (distance <= 1.5) {
        await release();
        await page.waitForTimeout(100);
        const fine = await pose();
        if (Math.hypot(x - fine.player.x, z - fine.player.z) <= tolerance) return arrived(fine);
        await hold();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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
          await release();
          await steer(0);
          await controls.down(side);
          await page.waitForTimeout(240);
          await controls.up(side);
          stalled = 0;
          closest = Infinity;
          continue;
        }
        const stuck = { x: probe.player.x, z: probe.player.z, target: { x, z }, prompt: await prompt() };
        throw new Error(`walk:${name}: stalled ${JSON.stringify(stuck)}`);
      }
    }
  } finally {
    if (left) await controls.up('a');
    if (right) await controls.up('d');
    await release();
  }
  const now = await pose();
  const diagnostic = await page.evaluate(() => ({
    controlsFocused: document.activeElement?.tagName,
    foot: window.__TGG_WORLD__?.session.debugFoot?.(),
    paused: window.__TGG_WORLD__?.hud.paused,
    dialogue: window.__TGG_WORLD__?.hud.dialogueOpen,
  })).catch(() => null);
  record('walk:stalled-diagnostic', { waypoint: name, diagnostic });
  throw new Error(`walk:${name}: timed out at ${now.player.x},${now.player.z}`);
}

async function interact(expected, label) {
  // A newly mounted scene can render several frames before its first HUD prompt.
  // Wait for the actual interaction, not just the existence of the debug object.
  const deadline = Date.now() + 20000;
  let text = '';
  while (Date.now() < deadline) {
    await skipCinematic(label);
    text = await prompt();
    if (expected.test(text)) break;
    await page.waitForTimeout(200);
  }
  if (!expected.test(text)) {
    throw new Error(`interact:${label}: expected ${expected} but prompt was "${text}"`);
  }
  await controls.press('e');
  if (['wake', 'dress', 'pack', 'gear', 'family', 'breakfast', 'leave', 'load'].includes(label)) {
    await page.waitForFunction((id) => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes(id),
      label, { timeout: 45000 });
  } else {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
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
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  const start = await pose();
  if (chapterOne) {
    const browserStartup = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0];
      return { timeToGameMs:Math.round(performance.now()), loadMs:Math.round(navigation?.loadEventEnd || 0),
        transferredBytes:performance.getEntriesByType('resource').reduce((sum,e)=>sum+e.transferSize,0),
        sources:'browser timing and resource entries; fixture, cache and backend may affect transfer' };
    });
    record('chapter:startup',browserStartup);
  }
  record('life:start', { scene: start.scene, position: start.player, cash: await page.evaluate(() => window.__TGG_WORLD__.save.profile.cash) });
  if (start.scene !== 'scene-family-home') fail('life:start', `expected family home, got ${start.scene}`);
  const selected = await page.evaluate(() => ({ id:window.__TGG_WORLD__.save.world.garage.activeVehicleId,
    spawned:window.__TGG_WORLD__.session.debugVehicle(), pending:window.__TGG_WORLD__.save.world.entry.starterGaragePending }));
  if (selected.pending) {
    const parked=await drive();
    if (!selected.spawned.inScene || selected.spawned.id!==selected.id || Math.abs(parked.x-12.2)>0.15 ||
        Math.abs(parked.z-2.2)>0.15 || Math.abs(parked.heading)>0.1 || parked.mode!=='foot') {
      throw new Error('Fresh save did not stage its chosen car nose-out in the garage: '+JSON.stringify({parked,selected}));
    }
    record('garage:starter-parked',{id:selected.id,vehicle:parked});
  }
  if ((garageStartOnly || chapterOne) && !selected.pending) throw new Error('The fresh career did not opt in to the garage opening.');

}

async function resumeGarage() {
  await page.getByRole('button',{name:/^continue\b/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.worldPosition()?.vehicle, null, {timeout:90000});
}

let starter;
async function checkpoint(stage) {
  const snapshot = () => page.evaluate(() => {
    const {session,save} = window.__TGG_WORLD__;
    const {entry,garage} = save.world;
    const id = garage.activeVehicleId;
    const cars = garage.vehicles.filter(v=>v.id===id);
    const live = session.debugVehicle();
    return {...session.worldPosition(), identity:{slot:save.slot,id,plate:cars[0]?.plate},
      owned:cars.length, live:live.inScene ? live.id : null, speed:session.debugDriveState().speed,
      done:entry.movingDay.done, pending:entry.starterGaragePending===true};
  });
  await captureCheckpoint(stage+'-before');
  const before = await snapshot();
  starter ??= before.identity;
  record('garage:'+stage+':before', {before});
  await page.reload({waitUntil:'domcontentloaded'});
  await resumeGarage();
  const after = await snapshot();
  record('garage:'+stage+':after', {after});
  await captureCheckpoint(stage+'-after');
  verifyGarage(stage,before,after,starter);
}

async function garageDeparture() {
  if (garageSave) await checkpoint('before-load');
  await interact(/load the boxes and music gear/i, 'load');
  if ((await drive()).mode!=='foot' || (await moving()).includes('leave')) {
    throw new Error('Loading must keep the player on foot and not award the drive-out step.');
  }
  if (garageSave) await checkpoint('loaded');
  else if (garageStartOnly) {
    const before = await drive();
    const playerBefore = (await pose()).player;
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue\b/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home');
    const after = await drive();
    const playerAfter = (await pose()).player;
    if (Math.hypot(before.x-after.x,before.z-after.z)>0.12 || Math.abs(before.heading-after.heading)>0.1 ||
        Math.hypot(playerBefore.x-playerAfter.x,playerBefore.z-playerAfter.z)>0.35 ||
        !(await moving()).includes('load') || (await moving()).includes('leave')) {
      throw new Error('Continue lost garage position or load progress: '+JSON.stringify({before,after,playerBefore,playerAfter}));
    }
    record('garage:continue-resumed-car-and-load',{vehicle:after,position:playerAfter});
  }
  await interact(/get in your car/i, 'garage driver door');
  await waitForSeatedDriver('garage driver door');
  await pullOutOfFamilyGarage();
  const driven = await moving();
  if (driven.length!==10 || !driven.includes('leave')) {
    throw new Error('The actual garage crossing should complete all ten Moving Day steps: '+driven.join(','));
  }
  await captureCheckpoint('garage-main-street');
  if (garageSave) await checkpoint('street');
}

async function movingDay() {
  await interact(/get out of bed/i, 'wake');
  await captureCheckpoint('family-home');
  await walkTo(-7.6, -3.2, { tolerance: 0.85, label: 'wardrobe' });
  await interact(/get dressed/i, 'dress');
  await walkTo(-6.0, -0.9, { tolerance: 0.9, label: 'boxes' });
  await interact(/pack the boxes/i, 'pack');
  await walkTo(-4.2, -4.4, { tolerance: 0.9, label: 'gear' });
  await interact(/pack the studio gear/i, 'gear');

  await controls.press('p');
  await page.waitForTimeout(900);
  await controls.press('p');
  await page.waitForTimeout(500);
  record('phone:checked', { prompt: await prompt() });

  for (const [x, z, label] of [
    [-1.5, -3.0, 'clear bedroom doorway'],
    [-1.5, -1.0, 'hall'],
    [-1.6, 1.5, 'hall south'],
    [-1.6, 2.8, 'living opening'],
    [-1.6, 4.2, 'living'],
    [2.5, 5.7, 'kitchen approach'],
    [4.0, 5.7, 'kitchen doorway'],
    [4.4, 3.6, 'family'],
  ]) {
    await walkTo(x, z, { tolerance: 0.6, timeout: 30000, label });
  }
  await interact(/talk to your mother/i, 'family');
  await walkTo(7.2, 3.0, { tolerance: 0.85, timeout: 30000, label: 'breakfast' });
  await interact(/eat something/i, 'breakfast');
  const pending = await page.evaluate(() => window.__TGG_WORLD__.save.world.entry.starterGaragePending === true);
  if (pending) {
    for (const [x,z,label,tolerance] of [
      [7.75,3.0,'kitchen east aisle',0.38],
      // A keyboard step can settle slightly off center while still lined up
      // with the clear doorway (z 2.4–4.1). Do not make it chase a point along
      // the wall; the next tight waypoint proves it physically crossed.
      [8.35,touch ? 3.25 : 3.30,'garage side door approach',touch ? 0.27 : 0.42],
      [10.05,3.25,'inside garage',0.27], [10.52,2.91,'garage car loading side',0.42],
    ]) await walkTo(x,z,{tolerance,timeout:45000,label});
    await captureCheckpoint('garage-starter-car');
    await garageDeparture();
    return;
  }

  for (const [x, z, label, tolerance = 0.6] of [
    // Return along the clear aisle west of the dining chairs, then cross the
    // kitchen wall through its opening. A path at x=5 clips the chair at 5.3.
    [4.1, 2.9, 'west of dining chairs', 0.5],
    [4.1, 5.6, 'kitchen exit', 0.5],
    [2.4, 5.6, 'living east', 0.4],
    [0.2, 5.9, 'front room'],
    [0.0, 6.4, 'front door'],
  ]) {
    await walkTo(x, z, { tolerance, timeout: 30000, label });
  }
  await interact(/open the front door/i, 'leave');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().scene === 'scene-neighborhood');
  const done = await moving();
  // `load` is marked by the driveway car interaction, so nine is the correct
  // count when the front door closes; the tenth is asserted after sitting down.
  record('moving-day:house', { done, count: done.length });
  if (done.length !== 9) fail('moving-day:house', `expected 9 house steps, got ${done.length}: ${done.join(',')}`);
}

// Use walking-pace inputs to clear the garage before turning on Main.
// A short backing adjustment keeps the sedan away from oncoming 77X traffic
// and the opposite kerb. The script never writes a position or heading.
async function pullOutOfFamilyGarage() {
  const deadline=Date.now()+150000;
  let nextLog=Date.now()+15000;
  let crossed=false;
  let phase=0;
  let aligned=false;
  try {
    while (Date.now()<deadline) {
      const current=await scene(), car=await drive();
      if (!car.canDrive) throw new Error('Lost driver state during garage departure.');
      if (!crossed && current==='scene-neighborhood') {
        crossed=true;
        // A rendered sample can already have turned several frames onto
        // Main Street. Project back to the gate plane before checking width.
        const atGateX=car.x-(car.z-11.85)*Math.tan(car.heading);
        if (Math.abs(atGateX-12.2)>0.98 || car.z<11.77 || car.speed<=0) {
          throw new Error('Unexpected Main Street driveway handoff: '+JSON.stringify({vehicle:car,atGateX}));
        }
        record('garage:physical-main-street-handoff',{vehicle:car,atGateX});
        if (streetRevealCheck) {
          const camera = await page.evaluate(() => window.__TGG_WORLD__.session.debugState.camera);
          const cinematic = await page.locator('.w-cinema:not([hidden]) .w-cinema-skip').isVisible();
          if (cinematic || !car.canDrive || camera.vehicle !== 'chase' ||
              (streetRevealCheck === 'reduced' ? camera.streetReveal !== 0 : !(camera.streetReveal > 0))) {
            throw new Error('Unexpected street reveal/camera state: ' + JSON.stringify({camera, cinematic, car, streetRevealCheck}));
          }
          record('garage:street-reveal', { policy:streetRevealCheck, camera, driving:car.canDrive });
          if (streetRevealCheck === 'play') await captureCheckpoint('garage-live-street-reveal');
          if (streetRevealCheck === 'skip') {
            if (touch) { walkStick=null; await updateTouch(); }
            else await applyRoadKeys(new Set());
            await controls.press('c');
            await page.waitForFunction(() => {
              const camera=window.__TGG_WORLD__.session.debugState.camera;
              return camera.streetReveal===0 && camera.vehicle==='chase-close';
            },null,{timeout:12000});
            record('garage:street-reveal-skipped',{ input:touch?'touch CAM':'keyboard C' });
          }
        }
      }
      if (crossed && phase===0 && car.heading>=0.93) phase=1;
      if (phase===1 && car.heading>=1.72) phase=2;
      if (phase===2 && car.heading>=2.13) phase=3;
      if (phase===3 && car.heading<=1.58) {
        aligned=true;
        record('garage:eastbound-turn',{vehicle:car});
        break;
      }
      const turn=car.z>=9.35 || crossed;
      const steer=(phase===1||phase===3)?-1:turn?1:0;
      const throttle=phase===1 ? (car.speed>-1.65?-1:0) : (car.speed<2.55?1:0);
      if (touch) {
        // Keep one thumb on the stick; no rapid switching between touch IDs
        // that can strand a brake or throttle gesture at the driveway gate.
        walkStick={x:-steer*0.99,y:-throttle*0.5};
        await updateTouch();
      } else {
        const keys=new Set();
        if (steer) keys.add(steer>0?'a':'d');
        if (throttle) keys.add(throttle>0?'w':'s');
        await applyRoadKeys(keys);
      }
      if (Date.now()>=nextLog) {
        console.log('GARAGE DEPARTURE',phase,JSON.stringify(car));
        nextLog=Date.now()+15000;
      }
      await nextPaint();
    }
  } finally {
    if (touch) { walkStick=null; await updateTouch(); }
    else await applyRoadKeys(new Set());
  }
  if (!crossed || !aligned) throw new Error('The starter car did not finish its Main Street departure: '+JSON.stringify({crossed,phase,vehicle:await drive()}));
  if (garageStartOnly) {
    await driveUntil('Space',(_,car)=>Math.abs(car.speed)<0.25,'garage:main-street-stopped');
    if (streetRevealCheck && await page.evaluate(() => window.__TGG_WORLD__.session.debugState.camera.streetReveal) !== 0) {
      throw new Error('Street-reveal camera cue had not settled after the eastbound turn.');
    }
  }
  const after=await drive(), entry=await page.evaluate(()=>window.__TGG_WORLD__.save.world.entry);
  if (after.mode!=='vehicle' || entry.starterGaragePending || entry.stage!=='chester' ||
      (await scene())!=='scene-neighborhood') {
    throw new Error('The garage handoff did not retain the driver and advance the saved tour: '+JSON.stringify({after,entry}));
  }
}

async function parkAfterOutboundArrival() {
  const initial = await drive();
  if (initial.mode !== 'vehicle') {
    if (chapterOne) throw new Error('Opening chapter requires an automatic in-vehicle arrival.');
    record('apartments:legacy-arrival-on-foot', { vehicle: initial });
    return;
  }
  await waitForSeatedDriver('721 East eastbound arrival');
  if (Math.sin(initial.heading) < 0.8 || Math.abs(initial.z - 24) > 3) {
    throw new Error('721 East did not receive a driving arrival on the eastbound entrance: ' + JSON.stringify(initial));
  }
  if (initial.x < -1.5) {
    // The new handoff preserves a driver at the west entrance. Stay on the
    // physical lane until the lot; do not accept a debug/spawn jump.
    await driveUntil('w', (currentScene, state) => currentScene === 'scene-apartments' && state.x >= -1.5, 'apartments:eastbound-drive-to-lot');
  }
  await driveUntil('Space', (_, state) => Math.abs(state.speed) <= 0.5, 'apartments:eastbound-stop');
  const parked = await drive();
  if ((await scene()) !== 'scene-apartments' || parked.x < -6 || parked.x > 17) {
    throw new Error('Eastbound arrival did not park in the 721 East lot: ' + JSON.stringify(parked));
  }
  await interact(/e to get out/i, 'eastbound arrival parking');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().mode === 'foot', null, { timeout: 45000 });
  const feet = (await pose()).player;
  record('apartments:eastbound-parked-on-foot', { vehicle: parked, position: feet });
}

async function driveToCharlotte() {
  await page.waitForTimeout(1200);
  if ((await drive()).mode!=='vehicle') {
    await walkTo(-5.6, 9.6, { tolerance: 1.7, timeout: 30000, label: 'legacy driveway car' });
    await interact(/get in your car/i, 'load');
    await waitForSeatedDriver('legacy driveway car');
  } else {
    const outbound=await drive();
    await followRoad('garage:eastbound-alignment',[[outbound.x,outbound.z],[27,10.7],[47,11.95]],{cruise:4.8,tolerance:2.1});
  }
  const seated = await drive();
  const loadedDone = await moving();
  record('vehicle:seated', { mode: seated.mode, seated: seated.seated, canDrive: seated.canDrive, vehicle: seated.x, movingDay: loadedDone.length });
  if (seated.mode !== 'vehicle') fail('vehicle:enter', 'E did not put the player in the car');
  if (loadedDone.length !== 10) fail('moving-day:load', `expected 10 steps after loading the car, got ${loadedDone.length}: ${loadedDone.join(',')}`);

  await controls.down('w');
  let entered = false;
  for (let second = 1; second <= 120; second += 1) {
    await page.waitForTimeout(1000);
    if (second % 10 === 0) console.log('CHESTER', second, JSON.stringify(await drive()));
    if ((await scene()) === 'scene-corridor') {
      entered = true;
      await skipCinematic('interstate');
      record('i77:entered', { second, speed: (await drive()).speed, position: await pose().then((p) => p.player) });
      await captureCheckpoint('interstate');
      break;
    }
  }
  if (!entered) {
    await controls.up('w');
    throw new Error(`Main Street did not hand over to the corridor: ${JSON.stringify(await drive())}`);
  }

  for (let second = 1; second <= 240; second += 1) {
    await page.waitForTimeout(1000);
    if ((await scene()) === 'scene-apartments') break;
    await skipCinematic('interstate');
    const state = await drive();
    if (second % 30 === 0) console.log('I77', second, JSON.stringify(state));
    if ((await scene()) === 'scene-apartments' || (!chapterOne && state.z >= 888)) break;
  }
  await controls.up('w');
  if ((await scene()) !== 'scene-apartments') {
    await controls.down('Space');
    await page.waitForTimeout(2200);
    await controls.up('Space');
  }
  if ((await scene()) === 'scene-apartments') {
    await skipCinematic('charlotte');
    record('i77:arrival', { automatic: true });
    await parkAfterOutboundArrival();
    record('apartments:parked', { scene: await scene(), position: (await pose()).player, prompt: await prompt() });
    return;
  }
  if (chapterOne) throw new Error('Opening chapter never reached the automatic Charlotte gate: ' + JSON.stringify(await drive()));
  // A destination distance label is not an actionable E prompt. Approach
  // with normal controls until the actual arrival action appears or the
  // physical gate hands the car over. Never press E on a distance label:
  // doing so exits the vehicle early and strands the player on the corridor.
  const arrivalAction = /press e to arrive (?:at 721 east apartments|in charlotte)/i;
  const deadline = Date.now() + 30000;
  let arrivalPrompt = await prompt();
  while ((await scene()) === 'scene-corridor' &&
         !arrivalAction.test(arrivalPrompt) && Date.now() < deadline) {
    const state = await drive();
    if (state.mode !== 'vehicle') throw new Error('Arrival approach lost driver mode: '+JSON.stringify(state));
    const key = state.z < 912 ? 'w' : 's';
    await controls.down(key);
    try { await page.waitForTimeout(700); }
    finally { await controls.up(key); }
    await page.waitForTimeout(350);
    arrivalPrompt = await prompt();
    console.log('ARRIVAL NUDGE', state.z, arrivalPrompt);
  }
  if ((await scene()) !== 'scene-apartments') {
    const arrival = await drive();
    record('i77:arrival', { position: { x: arrival.x, z: arrival.z }, prompt: arrivalPrompt });
    if (!arrivalAction.test(arrivalPrompt)) throw new Error('No actionable arrival prompt: '+JSON.stringify({arrival,arrivalPrompt}));
    await interact(arrivalAction, 'arrive');
  } else record('i77:arrival', { automatic: true });
  // Require the real scene transition, not a sleep or a debug teleport.
  await page.waitForFunction(() => window.__TGG_WORLD__.session.sceneName === 'apartments', null, { timeout: 20000 });
  await skipCinematic('charlotte');
  await parkAfterOutboundArrival();
  const parked = await pose();
  record('apartments:parked', { scene: parked.scene, position: parked.player, prompt: await prompt() });
  if (parked.scene !== 'scene-apartments') fail('apartments:parked', `expected apartments, got ${parked.scene}`);
}

async function driveUntil(key, predicate, checkpoint, { speedCap = null } = {}) {
  const deadline = Date.now() + 60000;
  const limited = key === 'w' && speedCap !== null;
  if (!limited) await controls.down(key);
  try {
    while (Date.now() < deadline) {
      const [currentScene, state] = await Promise.all([scene(), drive()]);
      if (predicate(currentScene, state)) {
        record(checkpoint, { scene: currentScene, vehicle: state });
        return;
      }
      // On the opening return, use the actual accelerator/brake rather than
      // holding full throttle across the speed-enforced Charlotte connector.
      if (limited) await applyRoadKeys(new Set(state.speed > speedCap + .6
        ? ['Space'] : state.speed < speedCap - .6 ? ['w'] : []));
      await page.waitForTimeout(100);
    }
  } finally {
    if (limited) await applyRoadKeys(new Set());
    else await controls.up(key);
  }
  throw new Error(`${checkpoint} stalled in ${await scene()}: ${JSON.stringify(await drive())}`);
}

async function visitMainCity() {
  // Follow the actual parked vehicle, not the former parking slot.
  const parked = await drive();
  await walkTo(parked.x - 2.5, parked.z, { tolerance: 0.65, label: '721 East car' });
  await interact(/get in your car/i, '721 East car');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await driveUntil('w', (currentScene) => currentScene === 'scene-district', 'meridian:entered');
  await captureCheckpoint('meridian');
  // Reverse along the same northbound junction for a return to the parking lot.
  await driveUntil('s', (currentScene) => currentScene === 'scene-apartments', 'meridian:return');
  await driveUntil('w', (currentScene, state) => currentScene === 'scene-apartments' && state.x <= 9, 'apartments:return-parking');
  await driveUntil('Space', (_, state) => Math.abs(state.speed) <= 0.5, 'apartments:stopped');
  await interact(/e to get out/i, 'park at 721 East');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().mode === 'foot');
  record('apartments:on-foot', { position: (await pose()).player, vehicle: await drive() });
}

// Route evidence only: steering comes from keyboard/touch events. The QA
// hooks read position and gear; they never place, rotate or move the car.
const roadKeys = new Set();
async function applyRoadKeys(keys) {
  if (touch) {
    let changed = false;
    for (const key of roadKeys) if (!keys.has(key)) { held.delete(key); changed = true; }
    for (const key of keys) if (!roadKeys.has(key)) { held.add(key); changed = true; }
    if (changed) await updateTouch();
  } else {
    for (const key of roadKeys) if (!keys.has(key)) await controls.up(key);
    for (const key of keys) if (!roadKeys.has(key)) await controls.down(key);
  }
  roadKeys.clear();
  for (const key of keys) roadKeys.add(key);
}

async function followRoad(name, points, { expectedHandoff = null, cruise = 8, tolerance = 2.5 } = {}) {
  let segment = 0;
  let maxCenterlineError = 0;
  const startScene = await scene();
  const deadline = Date.now() + 210000;
  let nextLog = Date.now() + 15000;
  try {
    while (Date.now() < deadline) {
      const [currentScene, state] = await Promise.all([scene(), drive()]);
      if (expectedHandoff && currentScene === expectedHandoff) {
        record(name, { scene: currentScene, vehicle: state, maxCenterlineError });
        return;
      }
      if (currentScene !== startScene || !state.canDrive) throw new Error(name + ' lost its driving scene: ' + JSON.stringify({ currentScene, state }));
      const [x0, z0] = points[segment];
      const [x1, z1] = points[segment + 1];
      const dx = x1 - x0;
      const dz = z1 - z0;
      const length = Math.hypot(dx, dz);
      const along = ((state.x - x0) * dx + (state.z - z0) * dz) / length;
      const lateral = Math.abs((state.x - x0) * dz - (state.z - z0) * dx) / length;
      const remaining = length - along;
      maxCenterlineError = Math.max(maxCenterlineError, lateral);
      if (lateral > tolerance + 2.5) throw new Error(name + ' left the paved route at segment ' + segment + ': ' + JSON.stringify(state));
      if (!expectedHandoff && segment === points.length - 2 && remaining <= 1.4 && lateral <= tolerance) {
        record(name, { scene: currentScene, vehicle: state, maxCenterlineError });
        return;
      }
      if (segment < points.length - 2 && remaining <= 1.5 && lateral <= tolerance) {
        segment += 1;
        continue;
      }
      const lookAhead = Math.max(4, Math.min(11, Math.abs(state.speed) * 0.7));
      const t = Math.min(1, Math.max(0, (along + lookAhead) / length));
      let targetX = x0 + dx * t;
      let targetZ = z0 + dz * t;
      if (segment < points.length - 2 && remaining < lookAhead) {
        const [x2, z2] = points[segment + 2];
        const nextLength = Math.hypot(x2 - x1, z2 - z1);
        const across = Math.min(0.5, (lookAhead - Math.max(0, remaining)) / nextLength);
        targetX = x1 + (x2 - x1) * across;
        targetZ = z1 + (z2 - z1) * across;
      }
      if (expectedHandoff && segment === points.length - 2 && remaining < 3) {
        targetX = x1 + 3 * dx / length;
        targetZ = z1 + 3 * dz / length;
      }
      const error = norm(Math.atan2(targetX - state.x, targetZ - state.z) - state.heading);
      const keys = new Set();
      if (Math.abs(error) > 0.075) keys.add(error > 0 ? 'a' : 'd');
      const turnSpeed = Math.abs(error) > 0.22 ? 5.5 : cruise;
      const nearPoint = remaining <= 9 && !expectedHandoff;
      const speedCap = Math.min(turnSpeed, nearPoint ? (segment === points.length - 2 ? 3.2 : 6.5) : cruise);
      if (state.speed < speedCap - 0.65) keys.add('w');
      if (state.speed > speedCap + 1.7) keys.add('Space');
      await applyRoadKeys(keys);
      await nextPaint();
      if (Date.now() > nextLog) {
        console.log('RETURN ROUTE', name, segment, JSON.stringify(state));
        nextLog = Date.now() + 15000;
      }
    }
  } finally {
    await applyRoadKeys(new Set());
  }
  throw new Error(name + ' timed out at segment ' + segment + ': ' + JSON.stringify(await drive()));
}

async function waitForSeatedDriver(label) {
  const deadline = Date.now() + 60000;
  let nextLog = Date.now() + 6000;
  let last;
  while (Date.now() < deadline) {
    last = await drive();
    if (last.canDrive && last.seat === 'driver') return last;
    if (Date.now() >= nextLog) {
      console.log('DRIVER WAIT', label, JSON.stringify({ vehicle: last, scene: await scene(), prompt: await prompt() }));
      nextLog = Date.now() + 6000;
    }
    await page.waitForTimeout(200);
  }
  throw new Error(label + ' failed to seat the driver: ' + JSON.stringify({ vehicle: last, scene: await scene(), prompt: await prompt() }));
}

async function richburgAndChesterReturn({ walletCheckpoint = null } = {}) {
  // visitMainCity ends on foot beside the same west-facing parked car.
  await interact(/get in your car/i, 'return to Chester car');
  await waitForSeatedDriver('return to Chester car');
  await driveUntil('w', (currentScene) => currentScene === 'scene-corridor', 'i77:southbound-entered', {
    speedCap: walletCheckpoint ? 10 : null,
  });
  await walletCheckpoint?.('entered I-77 southbound');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const started = await drive();
  if (started.z < 825 || Math.cos(started.heading) > -0.8) {
    throw new Error('The 721 East west exit did not enter the southbound carriageway: ' + JSON.stringify(started));
  }
  await followRoad('richburg:south-exit-approach', [[started.x, started.z], [25.4, 545], [29.4, 510], [29.4, 454]], { cruise: walletCheckpoint ? 12.5 : 15 });
  await walletCheckpoint?.('Richburg southbound ramp approach');
  await followRoad('richburg:south-arrived', [[29.4, 454], [43, 417], [57, 366], [57, 326]], { cruise: 7 });
  await driveUntil('Space', (_, state) => Math.abs(state.speed) <= 0.5, 'richburg:south-stopped');
  const stopped = await drive();
  if ((await scene()) !== 'scene-corridor' || stopped.x < 53 || stopped.x > 61 || stopped.z < 320 || stopped.z > 331) {
    throw new Error('Not stopped in the southbound facilities aisle: ' + JSON.stringify(stopped));
  }
  await captureCheckpoint('richburg-southbound');
  await walletCheckpoint?.('Richburg southbound facilities');
  await followRoad('richburg:south-rejoined', [[stopped.x, stopped.z], [57, 307], [53, 286], [42, 265], [29.4, 227]], { cruise: 7 });
  await followRoad('chester:exit-78-ramp', [[29.4, 227], [25, 190], [25, 130], [2, 58], [0, 22]], { cruise: 8 });
  await followRoad('chester:return-handoff', [[0, 22], [0, 5]], { expectedHandoff: 'scene-neighborhood', cruise: 5.5 });
  const returned = await drive();
  if ((await scene()) !== 'scene-neighborhood' || returned.x > 52 || Math.abs(returned.z - 12) > 4.6) {
    throw new Error('Unexpected scene or position after physical Chester handoff: ' + JSON.stringify(returned));
  }
  await captureCheckpoint('chester-return');
  await walletCheckpoint?.('Chester Main Street handoff');
}

async function chapterButton(locator) {
  if (touch) await locator.tap();
  else await locator.click();
}

async function furnishChapterApartment() {
  // Use the kitchen aisle, not a straight diagonal through the counter or bathroom.
  const opening = [
    [11.1, -5.8, 'kitchen hall', 0.22],
    [11.1, -3.7, 'kitchen entrance', 0.14],
    [11.1, -0.65, 'counter aisle', 0.13],
    [11.15, 1.12, 'wet-room aisle', 0.14],
    [11.35, 2.7, 'living-room opening', 0.18],
    [12.5, 5.2, 'Build / Buy', 0.26],
  ];
  for (const [x,z,label,tolerance] of opening) await walkTo(x,z,{tolerance,label,timeout:45000});
  const wallet = () => page.evaluate(() => window.__TGG_WORLD__.save.profile.cash);
  const before = await wallet();
  if ((await apartment())?.furnitureRoom?.items?.length) throw new Error('Expected an unfurnished fresh 2B.');
  await interact(/Build\s*\/\s*Buy/i,'open furnishing catalog');
  const dialog = page.getByRole('dialog',{name:'Apartment 2B Build and Buy'});
  await dialog.waitFor();
  await dialog.getByLabel('Furniture catalog',{exact:true}).selectOption('lounge-chair');
  await chapterButton(dialog.getByRole('button',{name:'Place / move',exact:true}));
  if (before !== await wallet() || (await apartment())?.furnitureRoom?.items?.length) {
    throw new Error('A preview must not debit the wallet or save furniture.');
  }
  await chapterButton(dialog.getByRole('button',{name:'Apply layout',exact:true}));
  await dialog.waitFor({state:'hidden'});
  const items = (await apartment())?.furnitureRoom?.items;
  const after = await wallet();
  if (items?.length !== 1 || items[0].catalogId !== 'lounge-chair' || before - after !== 120) {
    throw new Error('Buying the lounge chair did not place one catalog item for $120.');
  }
  record('chapter:chair-purchased',{chair:items[0],before,after});
  const chair = items[0];
  const yaw = chair.rotation * Math.PI / 180;
  const approachX = chair.x + Math.sin(yaw) * (0.75/2 + 0.52);
  const approachZ = chair.z + Math.cos(yaw) * (0.75/2 + 0.52);
  await walkTo(approachX,approachZ,{tolerance:0.15,label:'chair approach',timeout:45000});
  await interact(/sit on the lounge chair/i,'use purchased chair');
  await page.waitForFunction(({x,z}) => {
    // Furniture seats intentionally leave the standing physics capsule at the
    // approach; read the animated 3D body, not the saved foot coordinates.
    const p = window.__TGG_WORLD__.session.debugBody();
    return p?.visible && Math.hypot(p.x-x,p.z-z)<0.20 &&
      /stand up/i.test(document.querySelector('.w-prompt-label')?.textContent||'');
  },chair,{timeout:15000});
  await captureCheckpoint('chapter-purchased-chair');
  await interact(/stand up/i,'stand from purchased chair');
  await page.waitForFunction(({x,z}) => {
    const p = window.__TGG_WORLD__.session.debugBody();
    return p?.visible && Math.hypot(p.x-x,p.z-z)<0.20 &&
      !/stand(?:ing| up)/i.test(document.querySelector('.w-prompt-label')?.textContent||'');
  },{x:approachX,z:approachZ},{timeout:15000});
  record('chapter:chair-used',{position:(await pose()).player});
  for (const [x,z,label,tolerance] of opening.slice(0,-1).reverse()) {
    await walkTo(x,z,{tolerance,label:'return '+label,timeout:45000});
  }
  await walkTo(14.8,-5.8,{tolerance:0.35,label:'return to 2B studio hall'});
}

async function reloadChapterApartment() {
  const getState = () => page.evaluate(() => {
    const world = window.__TGG_WORLD__, save = world.save;
    const a = save.world.life?.apartment || {};
    return { cash:save.profile.cash, profileId:save.profile.id ?? save.profile.name,
      keys:a.keys, lease:a.lease?.number, studio:a.studio, movedIn:a.movedIn, furniture:a.furnitureRoom?.items,
      firstNightClosed:save.world.entry?.movingDay?.firstNightClosed === true,
      position:world.session.debugPose().player };
  });
  const before = await getState();
  await chapterButton(page.getByRole('button',{name:'Pause',exact:true}));
  await chapterButton(page.getByRole('button',{name:/Save career/i}));
  await page.getByText('Career saved.',{exact:true}).waitFor({timeout:15000});
  await page.reload({waitUntil:'domcontentloaded'});
  await chapterButton(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugPose().scene === 'scene-apartments',null,{timeout:45000});
  const after = await getState();
  const stable = ({position,...rest}) => rest;
  const gap = Math.hypot(before.position.x-after.position.x,before.position.z-after.position.z);
  if (JSON.stringify(stable(before))!==JSON.stringify(stable(after)) || gap>0.8) {
    throw new Error('Continue did not preserve the furnished apartment, career wallet and player location: '+JSON.stringify({before,after,gap}));
  }
  record('chapter:continue-preserved',{...after,gap});
}

// Compute walk waypoints from the actual parked nose/door side. The driver
// exits on the traffic side of a west-facing car; a straight line to the
// sidewalk from there crosses the cabin instead of going around it.
function vaultCurbWaypoints(parked, player, goal) {
  const fx=Math.sin(parked.heading), fz=Math.cos(parked.heading);
  const rx=fz, rz=-fx;
  const project=(point)=>[
    (point.x-parked.x)*fx+(point.z-parked.z)*fz,
    (point.x-parked.x)*rx+(point.z-parked.z)*rz,
  ];
  const [fromAlong,fromAcross]=project(player);
  const [,toAcross]=project(goal);
  if (fromAcross*toAcross>=0) return [];
  const point=(along,across)=>[parked.x+fx*along+rx*across,parked.z+fz*along+rz*across];
  const nearSide=Math.sign(fromAcross)*Math.max(2.1,Math.abs(fromAcross));
  const curbSide=Math.sign(toAcross)*2.1;
  // 3.8 m from the center clears the family sedan's rear and the walker radius.
  return [point(fromAlong,nearSide),point(-3.8,nearSide),point(-3.8,curbSide)];
}

// Integration-only: this requires the first-career runtime. It never marks paid
// work from a studio self-test or from staged data.
async function firstPaidProducerGig() {
  const console = page.locator('.w-console');
  await chapterButton(console.getByRole('button',{name:'Leave the console',exact:true}));
  await console.waitFor({state:'hidden'});
  const phone = page.locator('.w-phone');
  const card = phone.locator('[aria-label="First career gig"]');
  async function openPhoneHome() {
    await controls.press('p');
    await chapterButton(phone.getByRole('button',{name:'Phone home',exact:true}));
  }
  await openPhoneHome();
  await chapterButton(phone.getByRole('button',{name:'Gig details',exact:true}));
  await card.getByText('Pitch the next session',{exact:true}).waitFor();
  await chapterButton(card.getByRole('button',{name:'Route to The Vault',exact:true}));
  await phone.waitFor({state:'hidden'});
  record('career:producer-gig-routed');
  for (const [x,z,label,tolerance] of [
    [16.4,-0.4,'studio aisle',0.4],[16.7,-2.6,'studio east',0.36],
    [14.8,-3.2,'2B opening',0.4],[15.4,-6.8,'2B hallway',0.6],
    [5.9,-6.0,'office hall',0.55],[5.9,-9.2,'leasing office',0.55],
    [7.6,-9.2,'office north',0.5],[7.6,-12.0,'office east',0.55],
    [4.4,-12.0,'desk west',0.55],[-1.2,-12.1,'office door east',0.5],
    [-4.0,-12.0,'office door west',0.55],[-12.0,-8.0,'lobby',0.6],
    [-12.0,-2.2,'front entrance',0.6],[-12.0,4.0,'front path',0.6],
    [-10.0,10.0,'courtyard',0.6],[-10.0,16.0,'courtyard south',0.6],
    [-10.0,22.0,'parking exit',0.6],[-6.0,24.0,'parking west',0.6],
  ]) await walkTo(x,z,{tolerance,label:'career: '+label,timeout:45000});
  const parked = await drive();
  await walkTo(parked.x-2.5,parked.z,{tolerance:0.65,label:'career: parked car'});
  await interact(/get in your car/i,'career 721 East car');
  await waitForSeatedDriver('career 721 East car');
  await driveUntil('w',currentScene=>currentScene==='scene-district','career:meridian-road');
  const city = await drive();
  if (city.mode !== 'vehicle') throw new Error('Meridian career route lost the driver.');
  await openPhoneHome();
  await phone.locator('.w-home-now').filter({hasText:'NAVIGATING'}).getByText('The Vault',{exact:true}).waitFor();
  await chapterButton(phone.getByRole('button',{name:'Close phone',exact:true}));
  await followRoad('career:8th-street-drive',[
    [city.x,city.z],[0,-38],[-1,-27],[-6,-20],[-15,-18],[-30,-18],[-39,-14],
  ],{cruise:8,tolerance:3.2});
  await driveUntil('Space',(_,state)=>Math.abs(state.speed)<=0.45,'career:vault-parking');
  const vaultParked=await drive();
  await interact(/e to get out/i,'career park near Vault');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().mode==='foot',null,{timeout:45000});
  const exitPose=(await pose()).player;
  const vaultDoor={x:-39,z:-8.2};
  const curbWaypoints=vaultCurbWaypoints(vaultParked,exitPose,vaultDoor);
  record('career:vault-curb-approach',{parked:vaultParked,exitPose,curbWaypoints});
  for (const [index,[x,z]] of curbWaypoints.entries()) {
    await walkTo(x,z,{tolerance:0.30,label:'career: around parked sedan '+(index+1),timeout:45000});
  }
  await walkTo(vaultDoor.x,vaultDoor.z,{tolerance:0.5,label:'career: Vault entrance'});
  await interact(/enter The Vault/i,'enter the real Vault');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.venue==='the-vault',null,{timeout:45000});
  // The activity reaches z=-3.4; the host desk begins at z=-5.3.
  await walkTo(0,-3.75,{tolerance:0.22,label:'career: clear Vault pitch approach'});
  // Leave the normal clock running. Don't edit time or seed an opened venue.
  // One game hour requires 24s of simulation: allow the real evening window.
  const opens = /pitch the room/i;
  const deadline = Date.now()+12*60*1000;
  let check = await prompt();
  while (!opens.test(check) && Date.now()<deadline) {
    await page.waitForTimeout(2000);
    check=await prompt();
    if (!/vault|closed|opens/i.test(check)) break;
  }
  if (!opens.test(check)) throw new Error('No normally-open Vault pitch before deadline: '+check);
  const payout = () => page.evaluate(() => ({cash:window.__TGG_WORLD__.save.profile.cash,
    receipt:window.__TGG_WORLD__.save.world.career?.completedGigs?.['producer-vault-pitch'] ?? null}));
  const before = await payout();
  if (before.receipt) throw new Error('First producer job already paid on this fresh run.');
  await interact(opens,'pitch the real room');
  const choose = page.getByRole('button',{name:'A cut of the door',exact:true});
  for (let i=0;i<3 && !await choose.isVisible();i++) {
    await chapterButton(page.getByRole('button',{name:/^continue ▸$/i}));
  }
  await chapterButton(choose);
  await chapterButton(page.getByRole('button',{name:/^finish ▸$/i}));
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__.save.world.career?.completedGigs?.['producer-vault-pitch']),null,{timeout:45000});
  const paid = await payout();
  if (!paid.receipt || paid.cash <= before.cash) throw new Error('Producer pitch has no positive cash payout and saved receipt.');
  record('career:first-producer-paid',{payout:paid.cash-before.cash,receipt:paid.receipt});
  await page.reload({waitUntil:'domcontentloaded'});
  await chapterButton(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session && window.__TGG_WORLD__?.save.world.career?.completedGigs?.['producer-vault-pitch']),null,{timeout:45000});
  const reloaded = await payout();
  if (JSON.stringify(paid)!==JSON.stringify(reloaded)) throw new Error('Continue lost or duplicated the first producer payment.');
  await openPhoneHome();
  await chapterButton(phone.getByRole('button',{name:/Jobs/}).first());
  await card.getByRole('heading',{name:'First gig complete'}).waitFor();
  await captureCheckpoint('chapter-first-paid-producer-after-reload');
  record('career:first-producer-receipt-preserved',{...reloaded});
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
  const toast = page.locator('.w-toast');
  const arrival = await toast.textContent();
  if (!/^First night in 2B[.]/.test(arrival || '') || !/bed|bedroom/i.test(arrival) || !/recording corner/.test(arrival)) {
    throw new Error('The first 2B door beat did not offer the two existing physical activities: '+arrival);
  }
  await toast.waitFor({ state: 'hidden', timeout: 12000 });
  await interact(/open the door to 2b/i, 'unit revisit');
  if (await toast.isVisible() && /^First night in 2B[.]/.test(await toast.textContent() || '')) {
    throw new Error('The first arrival replayed at an already opened door.');
  }
  const revisited = await apartment();
  if (JSON.stringify(boxed) !== JSON.stringify(revisited)) throw new Error('Reopening the door changed the apartment save.');
  record('first-night:arrival-once', { freeChoice: true, saveUnchangedOnRevisit: true });

  if (chapterOne) await furnishChapterApartment();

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

  await captureCheckpoint('apartment-2b');
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugState?.weather?.ambience === '721-east-unit-2b',
    null, { timeout: 12000 });
  record('first-night:window-room-tone', { authoredRoom: '721-east-unit-2b' });
  if (chapterOne && !returnAfterNight) {
    await reloadChapterApartment();
    const toast = page.locator('.w-toast:not(.hidden)');
    if (await toast.count() && /^First night in 2B[.]/.test(await toast.textContent() || '')) throw new Error('Continue replayed the first arrival.');
  } else if (!chapterOne) {
    await interact(/open your recording corner/i, 'physical first-night console');
    await page.locator('.w-console').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByRole('button',{name:'Leave the console',exact:true}).click();
    await page.locator('.w-console').waitFor({ state: 'hidden' });
    record('first-night:physical-console', { opened: true, closed: true, noRecordingRequested: true });
  }
  await controls.press('p');
  await page.waitForTimeout(800);
  const records = page.locator('.w-phone button').filter({ hasText: /Records/i }).first();
  if (chapterOne) await chapterButton(records); else await records.click();
  await page.waitForTimeout(500);
  const openConsole = page.locator('.w-phone button').filter({ hasText: /Open the studio console/i }).first();
  if (chapterOne) await chapterButton(openConsole); else await openConsole.click();
  await page.locator('.w-console').waitFor({ state: 'visible', timeout: 15000 });
  record('studio:console-open', { visible: true });

  const selfTest = page.getByRole('button', { name: /Self-test recording/i }).first();
  if (chapterOne) await chapterButton(selfTest); else await selfTest.click();
  if (chapterOne) {
    await page.waitForFunction(() => /self-test passed/i.test(document.querySelector('.w-console-status')?.textContent || ''), null, { timeout: 45000 });
  } else await page.waitForTimeout(9000);
  const status = await page.evaluate(() => document.querySelector('.w-console-status')?.textContent?.trim() || '');
  const lane = await page.evaluate(() => document.querySelectorAll('.w-console-lane-sub')[1]?.textContent?.trim() || '');
  record('studio:self-test', { status, vocalLane: lane, careerPayoutVerified: false });

  if (!chapterOne) await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(1200);
  await mkdir(evidenceDir, { recursive: true });
  const shot = path.join(evidenceDir, 'batch17-acceptance-studio.png');
  await page.screenshot({ path: shot, fullPage: false });
  record('screenshot', { path: shot });
}

// Compare the real persisted fields, including every apartment field. The
// simulation's day/needs and physical fuel/wear live outside this invariant.
function firstNightDifferences(expected, actual, prefix = '') {
  if (isDeepStrictEqual(expected, actual)) return [];
  if (expected && actual && typeof expected === 'object' && typeof actual === 'object' &&
      Array.isArray(expected) === Array.isArray(actual)) {
    const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
    const fields = [...keys].flatMap(key => firstNightDifferences(expected[key], actual[key], prefix ? prefix + '.' + key : key));
    if (fields.length) return fields;
  }
  return [{ field: prefix || '(root)', before: expected === undefined ? '(missing)' : expected, after: actual === undefined ? '(missing)' : actual }];
}

function assertFirstNightState(checkpoint, expected, actual) {
  const differences = firstNightDifferences(expected, actual);
  const rawOrderMatched = JSON.stringify(expected) === JSON.stringify(actual);
  record('first-night:state-comparison', { checkpoint, differences, rawOrderMatched });
  if (differences.length) {
    throw new Error(checkpoint + ' changed persisted Moving Day state: ' + JSON.stringify(differences));
  }
}

async function enterFamilyHouseFromMainStreet() {
  const car = await drive();
  const goal = { x:0, z:7.4 }; // Chester's existing home-door anchor.
  await followRoad('chester:drive-to-family-frontage', [[car.x,car.z],[23,12],[4,12]], {
    cruise:4.5, tolerance:1.25,
  });
  await driveUntil('Space', (_, state) => Math.abs(state.speed) <= .3, 'chester:stop-at-family-frontage');
  const parked = await drive();
  if (parked.x < -.5 || parked.x > 8 || Math.abs(parked.z - 12) > 1.65) {
    throw new Error('The car did not stop in the family frontage lane: ' + JSON.stringify(parked));
  }
  await interact(/e to get out/i, 'step out at family frontage');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().mode === 'foot');
  const leavingCar = (await pose()).player;
  for (const [x,z] of vaultCurbWaypoints(parked, leavingCar, goal)) {
    await walkTo(x,z,{label:'Chester walk around the parked car',tolerance:.38,timeout:35000});
  }
  await walkTo(0,9,{label:'family front path',tolerance:.45,timeout:35000});
  await walkTo(goal.x,goal.z,{label:'family front door',tolerance:.55,timeout:35000});
  await interact(/go back into the house/i, 'use the real family front door');
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugPose().scene === 'scene-family-home');
  const inside = await pose();
  if (Math.abs(inside.player.x)>1.3 || inside.player.z>6.5 || inside.player.z<4.2 || inside.mode!=='foot') {
    throw new Error('The family front door did not land in the living room: '+JSON.stringify(inside));
  }
  await captureCheckpoint('chester-family-living-room');
  record('chester:walked-into-family-home',{floor:'living room',normalControls:true});
}

async function closeNightAndReturnToChester() {
  const console = page.locator('.w-console');
  await chapterButton(console.getByRole('button',{name:'Leave the console',exact:true}));
  await console.waitFor({state:'hidden'});
  const snapshot = () => page.evaluate(() => {
    const save=window.__TGG_WORLD__.save;
    return {
      cash:save.profile.cash,
      // Durable ledger: the real traffic-law callback writes a fine alert
      // when it charges $25 speeding / $50 red light. Ignore other new alerts.
      fines:(save.world.phone?.alerts || []).filter(row=>row.kind==='fine')
        .map(({id,title,body})=>({id,title,body})),
      garageVehicle:save.world.garage?.activeVehicleId || save.world.entry.vehicleId,
      apartment:save.world.life.apartment,
      closed:save.world.entry.movingDay.firstNightClosed === true,
    };
  });
  const before = await snapshot();
  if (before.closed) throw new Error('The studio or elapsed time closed Moving Day without the player.');
  for (const [x,z,label,tolerance] of [
    [16.4,-0.4,'leave the recording corner',.36],
    [16.62,-2.5,'first night closing point',.29],
  ]) await walkTo(x,z,{label,tolerance,timeout:35000});
  await interact(/finish moving day for tonight/i,'explicit first-night finish');
  await page.waitForFunction(() => window.__TGG_WORLD__?.save?.world?.entry?.movingDay?.firstNightClosed === true);
  const after = await snapshot();
  assertFirstNightState('explicit 2B close',{...before,closed:true},after);
  await captureCheckpoint('first-night-closed');
  await reloadChapterApartment();
  const afterContinue = await snapshot();
  assertFirstNightState('Continue in 2B',after,afterContinue);
  await page.waitForFunction(() => !/finish moving day for tonight/i.test(document.querySelector('.w-prompt-label')?.textContent||''));
  record('first-night:closed-and-reloaded',{ explicit:true, noFee:true, sameVehicle:after.garageVehicle });
  // Backtrack the exact lobby and parking waypoints that the same run used
  // on arrival. Never place or turn the car through a QA hook.
  for (const [x,z,label] of [
    [14.8,-3.2,'2B exit opening'], [15.4,-6.8,'2B door'], [5.9,-6,'hall'],
    [5.9,-9.2,'north office'], [7.6,-9.2,'office east end'], [7.6,-12,'office east'],
    [4.4,-12,'office aisle'], [-1.2,-12.1,'office west'], [-4,-12,'office door'],
    [-12,-8,'lobby'], [-12,-2.2,'front entrance'], [-12,4,'front path'],
    [-10,10,'courtyard'], [-10,16,'courtyard south'], [-10,22,'parking exit'], [-6,24,'parking west'],
  ]) await walkTo(x,z,{label,tolerance:.45,timeout:40000});
  const parked = await drive();
  // The preceding Meridian round trip left the car pointing west in this lot.
  const approach = vaultCurbWaypoints(parked, (await pose()).player, {x:parked.x-2.5,z:parked.z});
  for (const [x,z] of approach) await walkTo(x,z,{label:'return car clearance',tolerance:.38,timeout:35000});
  await walkTo(parked.x-2.5,parked.z,{label:'return car approach',tolerance:.5,timeout:35000});
  const walletCheckpoint = async checkpoint => {
    const {cash,fines} = await snapshot();
    const prior = new Set(afterContinue.fines.map(row=>row.id));
    record('first-night:road-wallet', {checkpoint,cash,startingCash:afterContinue.cash,
      newFines:fines.filter(row=>!prior.has(row.id)),vehicle:await drive()});
  };
  await walletCheckpoint('721 East before boarding');
  await richburgAndChesterReturn({walletCheckpoint});
  const returned = await snapshot();
  assertFirstNightState('Chester Main Street arrival',afterContinue,returned);
  record('first-night:physical-return-to-chester',{cash:returned.cash,vehicle:returned.garageVehicle,lease:returned.apartment?.lease?.unitId,closed:returned.closed});
  await enterFamilyHouseFromMainStreet();
  const inHouse = await snapshot();
  assertFirstNightState('inside family living room',afterContinue,inHouse);
  record('first-night:physical-return-to-family-home',{cash:inHouse.cash,vehicle:inHouse.garageVehicle,lease:inHouse.apartment?.lease?.unitId,closed:inHouse.closed});
}

async function returnToFamilyDoorAfterContinue() {
  const directions = /Tap ACT for family door directions/i;
  const porchVisual = process.env.TGG_FAMILY_PORCH_VISUAL;
  const supportProof = process.env.TGG_PORCH_SUPPORT_PROOF;
  async function probeSupport(x, side, expectedScene) {
    const north=side==='north', startZ=north?8.29:10.15, sign=north?1:-1;
    await walkTo(x,startZ,{label:'approach solid porch support '+x+' '+side,tolerance:.12,timeout:45000});
    const before=await pose();
    const heading=before.player.yaw+before.player.orbitYaw;
    const samples=[];
    try {
      walkStick={x:sign*Math.sin(heading)*.67,y:-sign*Math.cos(heading)*.67};
      await updateTouch();
      for(let i=0;i<32;i++){
        await nextPaint();
        const p=await pose();
        samples.push(p.player);
        if((p.player.z-9.2)*sign>.35) break;
      }
    } finally {walkStick=null;await updateTouch();}
    const after=await pose();
    const farthest=Math.max(...samples.map(p=>(p.z-9.2)*sign));
    const moved=sign*(after.player.z-before.player.z);
    if(after.scene!==expectedScene || moved<.12 || samples.some(p=>Math.abs(p.x-x)>.29)) {
      throw new Error('Support probe did not aim straight at the fixture: '+JSON.stringify({x,side,before,after,moved}));
    }
    if(supportProof==='candidate' && (farthest>-.55 || moved>.58)) {
      throw new Error('Walked into or through the solid porch support: '+JSON.stringify({x,side,before,after,farthest,moved}));
    }
    if(supportProof==='baseline' && farthest<.35) throw new Error('Baseline did not reproduce walk-through: '+JSON.stringify({x,side,before,after,farthest,moved}));
    record('family-door:porch-support-held-touch',{build:supportProof,x,side,scene:after.scene,farthest,moved});
  }
  async function verifyLegacySupportSave(snapshot,resume) {
    if(supportProof!=='candidate') return;
    await chapterButton(page.getByRole('button',{name:'Pause',exact:true}));
    await chapterButton(page.getByRole('button',{name:/Save career/i}));
    await page.getByText('Career saved.',{exact:true}).waitFor();
    const expected=await snapshot();
    const seed=await page.evaluate(() => {
      const key='tgg-world:saves:v1';
      const record=JSON.parse(localStorage.getItem(key));
      const slot=record.slots.find(row=>row.slot==='slot-1');
      slot.world.position={version:1,sceneId:'scene-family-home',mode:'foot',
        player:{x:2.6,y:.12,z:9.2,heading:.37},seatId:null,vehicle:null};
      return JSON.stringify(record);
    });
    // Seed before app initialization so the live game cannot overwrite the
    // synthetic old position with its ordinary outdoor autosave before reload.
    await page.addInitScript(saved=>{
      if (sessionStorage.getItem('porch-legacy-seeded')) return;
      sessionStorage.setItem('porch-legacy-seeded','1');
      localStorage.setItem('tgg-world:saves:v1',saved);
    },seed);
    await page.reload({waitUntil:'domcontentloaded'});
    await resume.waitFor();
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('tgg-world:saves:v1')||'{}')
      .slots?.find(row=>row.slot==='slot-1')?.world.position);
    if(stored?.sceneId!=='scene-family-home' || stored.player.x!==2.6 || stored.player.z!==9.2) {
      throw new Error('Old-format fixture was not in the selected slot before Continue: '+JSON.stringify(stored));
    }
    await chapterButton(resume);
    try {
      await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home',null,{timeout:30000});
    } catch (error) {
      record('family-door:legacy-support-continue-failure',await page.evaluate(()=>({
        pose:window.__TGG_WORLD__?.session?.debugPose?.(), actual:window.__TGG_WORLD__?.save?.world?.position,
        entry:window.__TGG_WORLD__?.save?.world?.entry?.stage,
      })));
      throw error;
    }
    const fixed=await snapshot();
    const moved=Math.hypot(fixed.pos.x-2.6,fixed.pos.z-9.2);
    if(moved<.53 || moved>.70 || Math.abs(fixed.pos.heading-.37)>.04 || fixed.sleeping) {
      throw new Error('Old support-overlap save did not Continue onto the nearest porch floor: '+JSON.stringify({fixed,moved}));
    }
    assertFirstNightState('legacy porch support save resolution',expected.stable,fixed.stable);
    // After a second document reload, wait for the real joystick rather
    // than dispatching a moved touch while the loading/menu layer owns it.
    await page.waitForFunction(()=>{
      const stick=document.querySelector('.w-stick');
      if(!stick) return false;
      const r=stick.getBoundingClientRect();
      return r.width>0 && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.w-stick')===stick;
    },null,{timeout:30000});
    await cdp.detach();
    cdp=await page.context().newCDPSession(page);
    const rect=await page.locator('.w-stick').boundingBox();
    const center={id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});
    previousPoints=[center];
    await nextPaint();
    await walkTo(0,8.28,{label:'leave corrected old save pose on foot',tolerance:.22,timeout:45000});
    record('family-door:legacy-support-save',{fixed:fixed.pos,offset:moved,walked:true});
    // Leave the additional legacy subcase at the same Chester end state the
    // enclosing ordinary route expects, using held touch rather than a warp.
    await traceWalking('legacy-support-outbound',[[0,11.65,'walk out of the recovered porch save']],'scene-neighborhood');
  }
  const cameraVisual = process.env.TGG_FAMILY_CAMERA_VISUAL;
  const cameraProof = {};
  async function sampleFollow(label, exercise) {
    if (!cameraVisual) return exercise();
    await page.evaluate(() => {
      const frames = [];
      let count = 0;
      window.__tggFollowProof = frames;
      const sample = t => {
        if (window.__tggFollowProof!==frames) return;
        if (++count%2===0) {
          const session=window.__TGG_WORLD__.session;
          const p=session.debugPose();
          const follow=session.debugFootFollow?.() ?? null;
          frames.push({t,...p,visible:session.debugState.bodyVisible,follow});
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    try { await exercise(); }
    finally {
      const frames=await page.evaluate(() => {
        const frames=window.__tggFollowProof;
        window.__tggFollowProof=null;
        return frames;
      });
      const active=frames.filter(f=>f.mode==='foot' && f.player.speed>.2);
      const distances=active.map(f=>Math.hypot(f.camera.x-f.player.x,f.camera.z-f.player.z)).sort((a,b)=>a-b);
      const pct=(fn)=>active.length ? active.filter(fn).length/active.length : 0;
      const speeds=frames.slice(1).map((f,i)=> {
        const a=frames[i];
        return Math.hypot(f.camera.x-a.camera.x,f.camera.y-a.camera.y,f.camera.z-a.camera.z)*1000/Math.max(16,f.t-a.t);
      }).sort((a,b)=>a-b);
      const percentile=(list,p)=>list[Math.floor((list.length-1)*p)]??0;
      const receipt={frames:active.length, p10Boom:percentile(distances,.10), p50Boom:percentile(distances,.50),
        closePct:distances.filter(d=>d<.9).length/Math.max(1,active.length),
        bodyPct:pct(f=>f.visible), framedPct:pct(f=>f.follow?.bodyVisible), feetPct:pct(f=>f.follow?.feetInFrame),
        audited:active.filter(f=>f.follow).length, clips:active.filter(f=>f.follow?.clip).length,
        cameraP95Mps:percentile(speeds,.95)};
      cameraProof[label]=receipt;
      await writeFile(path.join(evidenceDir,'camera-'+label+'.json'),JSON.stringify({receipt,frames},null,2)+'\n');
      record('family-door:actual-touch-camera-follow',{label,...receipt});
      if (active.length<10) throw new Error('Not enough actual touch-walking samples for '+label);
    }
  }
  let canonicalPorch;
  async function inspectRenderedPorch(label, side, expectedScene) {
    if (!porchVisual) return;
    const inspected = await page.evaluate(() => {
      const session=window.__TGG_WORLD__.session;
      const scene=session.debugScene();
      const player=session.debugPose().player;
      session.debugObserve({x:0.15,y:2.85,z:14.35,tx:0,ty:1.55,tz:8.4});
      return {scene:scene.sceneId, player, porches:scene.stackhousePorches ?? null};
    });
    try {
      if (inspected.scene !== expectedScene) throw new Error(label+' '+side+' wrong render scene: '+inspected.scene);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await captureCheckpoint(label+'-porch-'+side);
    } finally {
      await page.evaluate(() => window.__TGG_WORLD__.session.debugObserve());
    }
    if (porchVisual === 'candidate') {
      if (inspected.porches?.length !== 1 || inspected.porches[0].length !== 3 ||
          !inspected.porches[0].some(part=>part.name==='family-frontage-batched' && part.vertices > 1000)) {
        throw new Error('Canonical visible porch missing or duplicated: '+JSON.stringify(inspected));
      }
      canonicalPorch ??= inspected.porches[0];
      if (!isDeepStrictEqual(canonicalPorch, inspected.porches[0])) {
        throw new Error('Porch geometry/material/world alignment changed at the seam: '+JSON.stringify(inspected));
      }
    }
    record('family-door:matched-porch-render',{label,side,...inspected});
  }
  async function traceWalking(label, targets, expected) {
    await inspectRenderedPorch(label,'before',expected==='scene-neighborhood'?'scene-family-home':'scene-neighborhood');
    await page.evaluate(() => {
      const trace=[];
      window.__stackhouseProofTrace=trace;
      const sample=t => {
        if(window.__stackhouseProofTrace!==trace) return;
        trace.push({ t, ...window.__TGG_WORLD__.session.debugPose() });
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    try {
      const walking = async()=>{
        for (const [x,z,name] of targets) await walkTo(x,z,{label:name,tolerance:.22,timeout:45000,seamSpeed:Boolean(supportProof)});
      };
      if (label==='second-outbound') await sampleFollow('living-porch',walking);
      else await walking();
    } finally {
      const trace=await page.evaluate(() => { const trace=window.__stackhouseProofTrace; window.__stackhouseProofTrace=null; return trace; });
      const seams=[];
      for(let i=1;i<trace.length;i++) {
        const a=trace[i-1],b=trace[i];
        const moved=Math.hypot(a.player.x-b.player.x,a.player.z-b.player.z);
        if(moved>=.48) throw new Error(label+' moved too far for one frame: '+JSON.stringify({a,b,moved}));
        if(a.scene===b.scene) continue;
        const camera=Math.hypot(a.camera.x-b.camera.x,a.camera.y-b.camera.y,a.camera.z-b.camera.z);
        const leaving=a.scene==='scene-family-home';
        const brackets=leaving ? a.player.z<=10.85 && b.player.z>=10.85
          : a.player.z>=10.85 && b.player.z<=10.85;
        // The baseline control may sample a full touch frame on either side
        // of the line. Require the directional segment to cross the exact
        // seam within the unchanged movement cap; keep the candidate's
        // original post-sample distance gate as well.
        if(!brackets || (porchVisual!=='baseline' && Math.abs(b.player.z-10.85)>.30) ||
            b.player.speed<=0 || camera>=1.25 || Math.abs(norm(b.player.yaw-a.player.yaw))>=.04) {
          throw new Error(label+' did not preserve a held touch step at the seam: '+JSON.stringify({a,b,moved,camera}));
        }
        seams.push({from:a.scene,to:b.scene,z:b.player.z,moved,camera});
      }
      await writeFile(path.join(evidenceDir,label+'-frames.json'),JSON.stringify({seams,trace},null,2)+'\n');
      if(seams.length!==1 || seams[0].to!==expected) throw new Error(label+' did not cross exactly once: '+JSON.stringify(seams));
      record('family-door:continuous-crossing',{label,...seams[0],heldTouch:true});
    }
    await inspectRenderedPorch(label,'after',expected);
  }
  const snapshot = () => page.evaluate(() => {
    const {save,session} = window.__TGG_WORLD__;
    const {profile,world,progress} = save;
    const body=session.debugBody();
    return {scene:session.debugPose().scene, pos:session.debugPose().player, sleeping:body?.openingBed,
      stable:{slot:save.slot,profileId:profile.id,cash:profile.cash,entry:world.entry,
        ownedCar:world.garage?.activeVehicleId,garage:world.garage,
        story:world.story,missions:progress.missionsCompleted,apartment:world.life?.apartment ?? null}};
  });
  await interact(/get out of bed/i,'wake');
  await sampleFollow('bedroom-hall',async()=>{
  for (const [x,z,label,tolerance] of [
    [-1.5,-3.0,'bedroom doorway',.56],[-1.5,-1.0,'hall',.5],[-1.6,1.5,'hall south',.5],
    [-1.6,2.8,'living opening',.45],[-1.6,4.2,'living',.45],[0.2,5.9,'front room',.45],
    [0,6.4,'inside front door',.4],
  ]) await walkTo(x,z,{label,tolerance,timeout:35000});
  });
  await page.getByText('Walk through the front door and across the porch.',{exact:true}).waitFor();
  await walkTo(0,8.3,{label:'walk through the front leaf onto the real porch',tolerance:.22,timeout:45000});
  if ((await scene())!=='scene-family-home') throw new Error('Porch must remain part of the house.');
  if(supportProof) {
    for(const x of [-2.6,2.6]) {
      await walkTo(0,8.29,{label:'clear center landing',tolerance:.12,timeout:45000});
      await probeSupport(x,'north','scene-family-home');
      await walkTo(0,8.29,{label:'clear side support',tolerance:.12,timeout:45000});
      await walkTo(0,10.15,{label:'cross the intentional center step opening',tolerance:.12,timeout:45000});
      await probeSupport(x,'south','scene-family-home');
    }
    await walkTo(0,8.3,{label:'return to normal center route',tolerance:.18,timeout:45000});
  }
  await traceWalking('first-outbound',[[0,11.65,'hold touch outside across the outer seam']],'scene-neighborhood');
  if(supportProof) {
    await walkTo(2.6,11.65,{label:'use the street-side porch edge',tolerance:.15,timeout:45000});
    await probeSupport(2.6,'south','scene-neighborhood');
    await walkTo(2.6,11.65,{label:'clear street-side support',tolerance:.15,timeout:45000});
  }
  await walkTo(4.7,11.65,{label:'outside the door directions range',tolerance:.22,timeout:45000});
  if(directions.test(await prompt())) throw new Error('Street checkpoint is still in the doorway approach.');
  await chapterButton(page.getByRole('button',{name:'Pause',exact:true}));
  await chapterButton(page.getByRole('button',{name:/Save career/i}));
  await page.getByText('Career saved.',{exact:true}).waitFor();
  const outside = await snapshot();
  const durable = () => page.evaluate(() => {
    const slot=JSON.parse(localStorage.getItem('tgg-world:saves:v1')||'{}').slots?.find(row=>row.slot==='slot-1');
    return slot ? {id:slot.profile.id,position:slot.world.position} : null;
  });
  const stored = await durable();
  if (stored?.id!==outside.stable.profileId || stored.position?.sceneId!=='scene-neighborhood' ||
      Math.hypot(stored.position.player.x-outside.pos.x,stored.position.player.z-outside.pos.z)>.4) {
    throw new Error('Save Career did not store this exact outdoor checkpoint: '+JSON.stringify({stored,outside:outside.pos}));
  }
  await captureCheckpoint('family-door-outside-saved');
  await page.reload({waitUntil:'domcontentloaded'});
  if (!isDeepStrictEqual(await durable(),stored)) throw new Error('The outdoor save slot changed during reload.');
  const resume=page.getByRole('navigation',{name:'Main menu',exact:true})
    .locator('button').filter({has:page.getByText('Continue',{exact:true})});
  await chapterButton(resume);
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood',null,{timeout:60000});
  const resumed = await snapshot();
  const gap=Math.hypot(outside.pos.x-resumed.pos.x,outside.pos.z-resumed.pos.z);
  assertFirstNightState('resume outside family house',outside.stable,resumed.stable);
  if (gap>.4 || resumed.sleeping || directions.test(await prompt())) throw new Error('Continue did not restore the same walking position outside: '+JSON.stringify({gap,resumed}));
  record('family-door:continued-outside',{position:resumed.pos,gap,awayFromDoor:true});
  await page.locator('.w-prompt[data-kind="guide"] .w-prompt-label')
    .filter({hasText:/Walk to the Stackhouse family front door.*north side of Main Street/i}).waitFor();
  record('family-door:outside-guide',{hint:await prompt()});
  await walkTo(0,11.65,{label:'approach the porch from the saved street',tolerance:.22,timeout:45000});
  await page.getByText('Tap ACT for family door directions',{exact:true}).waitFor();
  await page.locator('.w-touch-btn.interact').waitFor({state:'visible'});
  await captureCheckpoint('family-door-visible-act-for-directions');
  const beforeAct=await snapshot();
  await interact(directions,'ACT for directions only');
  await page.getByText('Walk up the front path, across the porch and through the door.',{exact:true}).waitFor();
  const afterAct=await snapshot();
  if(afterAct.scene!=='scene-neighborhood' || Math.hypot(afterAct.pos.x-beforeAct.pos.x,afterAct.pos.z-beforeAct.pos.z)>.12) {
    throw new Error('Directions ACT incorrectly moved the player: '+JSON.stringify({before:beforeAct.pos,after:afterAct.pos}));
  }
  assertFirstNightState('ACT directions is read-only',beforeAct.stable,afterAct.stable);
  await traceWalking('inbound-after-continue',[[0,8.3,'hold touch across the seam onto the porch']],'scene-family-home');
  await walkTo(0,6.1,{label:'walk through the actual front leaf into living room',tolerance:.22,timeout:45000});
  const inside=await snapshot();
  if (Math.abs(inside.pos.x)>1.3 || inside.pos.z<4.8 || inside.pos.z>6.3 || inside.sleeping) throw new Error('Touch walking did not enter the real living room: '+JSON.stringify(inside));
  assertFirstNightState('reenter family living room',resumed.stable,inside.stable);
  await captureCheckpoint('family-door-reentered');
  await traceWalking('second-outbound',[[0,11.65,'hold touch through front door and across porch again']],'scene-neighborhood');
  const again=await snapshot();
  assertFirstNightState('leave again after reentry',resumed.stable,again.stable);
  record('family-door:normal-touch-round-trip',{scene:again.scene,continuedAtSavedPosition:true,directionsActDidNotMove:true,reenteredLivingRoomByHeldTouch:true,leftAgain:true});
  await verifyLegacySupportSave(snapshot,resume);
  if(cameraVisual) await writeFile(path.join(evidenceDir,'camera-summary.json'),JSON.stringify(cameraProof,null,2)+'\n');
}

try {
  if (resumeFamilyDoor) {
    await createLife();
    await returnToFamilyDoorAfterContinue();
  } else if (garageSave) {
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await resumeGarage();
    await garageDeparture();
  } else {
    await createLife();
    await movingDay();
  }
  if (failures.length || (await scene()) !== 'scene-neighborhood') throw new Error('Moving Day did not reach the neighborhood; refusing downstream drive checks');
  if (!garageStartOnly && !resumeFamilyDoor) {
    await driveToCharlotte();
    if (failures.length || (await scene()) !== 'scene-apartments') throw new Error('Drive did not reach apartments; refusing downstream studio checks');
    await captureCheckpoint('charlotte-arrival');
    if (!chapterOne || returnAfterNight) await visitMainCity();
    if (richburgReturn) await richburgAndChesterReturn();
    else await apartmentAndStudio();
    if (firstCareer) await firstPaidProducerGig();
    if (returnAfterNight) await closeNightAndReturnToChester();
  }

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
    buildRef: process.env.GITHUB_SHA || process.env.TGG_BUILD_REF || null,
    physicalAndroid: false,
    viewport: { width, height },
    route: resumeFamilyDoor ? 'family-door-normal-touch-save-continue-round-trip' : garageSave ? 'continue-garage-three-checkpoints' : firstCareer ? 'fresh-garage-through-first-paid-producer-gig' : returnAfterNight ? 'fresh-bedroom-2b-first-night-continue-southbound-chester' : chapterOne ? 'fresh-garage-to-furnished-2b-and-recording' : garageStartOnly ? 'fresh-bedroom-to-garage-to-main-street' : richburgReturn ? 'southbound-richburg-and-chester-return' : 'unit-2b-recording-studio',
    startedAt,
    finishedAt: new Date().toISOString(),
    base,
    normalControlsOnly: true,
    input: touch ? 'touch' : 'keyboard',
    rendererMode: 'Chromium SwiftShader software rendering',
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
  await writeFile(path.join(evidenceDir, 'batch17-acceptance.json'), JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), base, buildRef: process.env.GITHUB_SHA || process.env.TGG_BUILD_REF || null, physicalAndroid: false, viewport: { width, height }, normalControlsOnly: true, input: touch ? 'touch' : 'keyboard', rendererMode: 'Chromium SwiftShader software rendering', debugTeleportUsed: false, steps, failures, passed: false }, null, 2) + '\n');
  await page.screenshot({ path: path.join(evidenceDir, 'acceptance-failure.png') }).catch(() => {});
} finally {
  await browser.close();
}
