import { localQaLaunchMode, protectLocalQaPage, stopLocalQaBrowser } from './local-qa-browser-guard.mjs';
/** Richburg parking/rejoin acceptance. One staged corridor approach, then real keyboard inputs only. */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
const base = process.argv[2] || 'http://127.0.0.1:5173/world.html';
const url = new URL(base);
if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
  throw new Error('Use a disposable World build served on loopback.');
}
const direction = process.env.TGG_REST_DIRECTION || 'north';
if (!['north', 'south'].includes(direction)) throw new Error('TGG_REST_DIRECTION must be north or south.');
const evidenceDir = path.resolve(process.env.TGG_EVIDENCE_DIR || 'artifacts/richburg-parking');
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  ...(process.env.TGG_SHOW === '1' ? {headless: false} : {}),
  ...localQaLaunchMode(),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
stopLocalQaBrowser(browser);
const page = await browser.newPage({ viewport: { width: 640, height: 400 }, serviceWorkers: 'block' });
const controls = page.keyboard;
page.setDefaultTimeout(45000);
const record = (name, detail) => console.log('STEP', name, JSON.stringify(detail));
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));


const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
const prompt = () => page.evaluate(() => document.querySelector('.w-prompt-label')?.textContent?.trim() || '');
const drive = () => page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());

const scene = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose().scene);

const norm = (value) => Math.atan2(Math.sin(value), Math.cos(value));
const nextPaint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function skipCinematic(checkpoint) {
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (!await skip.isVisible()) return;
  await skip.click();
  await skip.waitFor({ state: 'hidden' });
  record('cinematic:skip', { checkpoint });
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
  await nextPaint();
  record(`interact:${label}`, { prompt: text });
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
  await page.locator('.w-menu-entry:not(.is-disabled)').first().dispatchEvent('click',{button:0});
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });
  await page.waitForTimeout(2000);
  if ((await pose()).scene !== "scene-family-home") throw new Error("New Life did not reach family home");
}

async function driveUntil(key, predicate, checkpoint) {
  const deadline = Date.now() + 60000;
  await controls.down(key);
  try {
    while (Date.now() < deadline) {
      const [currentScene, state] = await Promise.all([scene(), drive()]);
      if (predicate(currentScene, state)) {
        record(checkpoint, { scene: currentScene, vehicle: state });
        return;
      }
      await page.waitForTimeout(100);
    }
  } finally {
    await controls.up(key);
  }
  throw new Error(`${checkpoint} stalled in ${await scene()}: ${JSON.stringify(await drive())}`);
}

const roadKeys = new Set();
async function applyRoadKeys(keys) {
    for (const key of roadKeys) if (!keys.has(key)) await controls.up(key);
    for (const key of keys) if (!roadKeys.has(key)) await controls.down(key);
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

const isSouth = direction==='south';
const route=isSouth ? {
  x:29.4,z:475,heading:Math.PI,path:[[29.4,475],[29.4,454],[43,417],[57,366],[57,326]],
  rejoin:[[57,307],[53,286],[42,265],[29.4,227],[25.4,210]],bounds:[53,61,319,332],
} : {
  x:2.6,z:210,heading:0,path:[[2.6,210],[2.6,227],[-9,259],[-36,302],[-36,326]],
  rejoin:[[-36,333],[-34,355],[-27,377],[-11,407],[2.6,440],[2.6,456]],bounds:[-40,-32,319,332],
};
try {
  await protectLocalQaPage(page, base);
  await createLife();
  await page.evaluate(({x,z,heading,isSouth})=>{
    const world=window.__TGG_WORLD__, s=world.session;
    delete world.save.world.entry.starterGaragePending;
    s.syncSave(world.save);
    s.setJourney(isSouth?'chester':'charlotte');
    s.enterScene('scene-corridor');
    s.debugSetHour(14);
    s.debugEnterVehicle('driver');
    s.debugDrive({x,z,heading,speed:0});
  },{x:route.x,z:route.z,heading:route.heading,isSouth});
  await waitForSeatedDriver(direction);
  await followRoad(direction+':drive-to-rest',route.path,{cruise:7});
  await driveUntil('Space', (_,v)=>Math.abs(v.speed)<=0.5,direction+':park');
  const stopped=await drive();
  const [minX,maxX,minZ,maxZ]=route.bounds;
  if(stopped.x<minX || stopped.x>maxX || stopped.z<minZ || stopped.z>maxZ) throw new Error('Not stopped in the facilities aisle: '+JSON.stringify(stopped));
  await interact(/(?:to )?get out/i,direction+':exit-driver-seat');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().mode==='foot');
  const feet=(await pose()).player;
  await mkdir(evidenceDir,{recursive:true});
  await page.screenshot({ path:path.join(evidenceDir,direction+'-parked.png') });
  await interact(/get in (?:your|the) car|drive/i,direction+':re-enter-car');
  await waitForSeatedDriver(direction+':driver-restored');
  const parked=await drive();
  await followRoad(direction+':rejoin-same-carriageway',[[parked.x,parked.z],...route.rejoin],{cruise:7});
  await driveUntil('Space', (_,v)=>Math.abs(v.speed)<=0.5,direction+':rejoin-stopped');
  const returned=await drive();
  if(isSouth ? returned.x<21||returned.x>31||returned.z>215||Math.cos(returned.heading)>-0.8 : returned.x<0||returned.x>8||returned.z<451||Math.cos(returned.heading)<0.8) throw new Error('Wrong lane or heading after rejoin: '+JSON.stringify(returned));
  await page.screenshot({ path:path.join(evidenceDir,direction+'-rejoined.png') });
  if (pageErrors.length) throw new Error('Page errors: '+JSON.stringify(pageErrors));
  console.log('RICHBURG_PASS '+JSON.stringify({direction,chrome:browser.version(),stagedRoadApproachOnly:true,stopped,feet,rejoined:returned}));
}catch(e){console.error('RICHBURG_FAIL '+direction,e);process.exitCode=1}
finally{await browser.close()}
