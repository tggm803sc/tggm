/** Richburg parking/rejoin acceptance. One staged corridor approach, then real keyboard inputs only. */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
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
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 615 }, serviceWorkers: 'block', recordVideo: {dir: evidenceDir, size: {width:960,height:615}} });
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

async function followRoad(name, points, { expectedHandoff = null, cruise = 8, tolerance = 2.5, onMotion } = {}) {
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
      if (await onMotion?.(state, segment)) continue;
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
const route=isSouth
  ? {x:29.4,z:503,heading:Math.PI,signZ:472, path:[[29.4,503],[29.4,454],[43,417],[57,366],[57,326]]}
  : {x:2.6,z:185,heading:0,signZ:216, path:[[2.6,185],[2.6,227],[-9,259],[-36,302],[-36,326]]};
const zGap=(z, target)=>isSouth?z-target:target-z;
const desired=[
  ['01-sign-at-22m',v=>v.speed>1 && zGap(v.z,route.signZ)<=22],
  ['02-sign-at-15m',v=>v.speed>1 && zGap(v.z,route.signZ)<=15],
  ['03-sign-at-10m',v=>v.speed>1 && zGap(v.z,route.signZ)<=10],
  ['04-ramp-mouth',v=>v.speed>1 && zGap(v.z,route.path[1][1])<=4],
  ['05-committed-to-ramp',v=>v.speed>1 && zGap(v.z,route.path[2][1])<=3],
  ['06-shelter-approach',v=>v.speed>1 && zGap(v.z,route.path[3][1])<=4],
  ['07-lot-arrival',v=>v.speed>1 && zGap(v.z,326)<=11],
];
const samples=[], frames=[];
let last=0;
const stamp=async(label,v,segment)=>{
  const age=Date.now()-started;
  const proof={name:label,elapsedMs:age,direction,segment,v,scene:await scene(),distanceBeforeSign:zGap(v.z,route.signZ),prompt:await prompt()};
  const filename=label+'.png';
  await page.screenshot({path:path.join(evidenceDir,filename)});
  frames.push({...proof,filename});
  record('frame',proof);
};
let started;
try {
  await mkdir(evidenceDir,{recursive:true});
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
  const initial=await waitForSeatedDriver(direction);
  started=Date.now();
  await stamp('00-staged-approach',initial,0);
  await followRoad(direction+':moving-signs-to-lot',route.path,{cruise:6.4, onMotion:async(v,segment)=>{
    const ms=Date.now()-started;
    if(ms-last>=250){ samples.push({ms,segment,x:v.x,z:v.z,speed:v.speed,heading:v.heading});last=ms; }
    const [wanted,at]=desired[frames.length-1]||[];
    if(!at?.(v)) return false;
    // Native captures can take seconds; never hold a steering input through one.
    await applyRoadKeys(new Set());
    await stamp(wanted,v,segment);
    return true;
  }});
  await driveUntil('Space', (_,v)=>Math.abs(v.speed)<=0.5,direction+':stop-in-aisle');
  const end=await drive();
  await stamp('08-from-driver-arrival',end,route.path.length-2);
  if((isSouth?Math.abs(end.x-57):Math.abs(end.x+36))>4||Math.abs(end.z-326)>5)throw Error('Driver did not reach the matching aisle: '+JSON.stringify(end));
  if(frames.length!==9||frames.slice(1,4).some(x=>x.distanceBeforeSign<5||x.v.speed<=1))throw Error('No comparable moving approach frames');
  if(pageErrors.length)throw Error('Page errors: '+JSON.stringify(pageErrors));
  console.log('RICHBURG_Q035_CAPTURE_PASS '+JSON.stringify({direction,chrome:browser.version(),frames:frames.length,elapsedMs:Date.now()-started,stagedApproachOnly:true,visualReviewNeeded:true}));
}catch(e){console.error('RICHBURG_Q035_FAIL '+direction,e);process.exitCode=1}
finally{
  await writeFile(path.join(evidenceDir,'receipt.json'),JSON.stringify({commit:process.env.TGG_QA_HEAD,direction,route,frames,samples,pageErrors},null,2));
  await browser.close();
}
