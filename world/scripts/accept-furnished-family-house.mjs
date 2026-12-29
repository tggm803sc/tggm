/**
 * Real Chromium, no save or pose manipulation in acceptance mode. Camera-only
 * shots are separate from gameplay proof. Run against an isolated localhost build.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {CHESTER_HOUSE_SETBACK} from '../src/world/life/chester-property-layout.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
const mode = process.argv[3] || 'play';
const out = process.env.TGG_EVIDENCE_DIR || 'artifacts/furnished-family-house';
assert(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a separate loopback server only');
assert(['play', 'captures'].includes(mode));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const canonical = 'tgg-world:saves:v1';
const sentinel = 'regular-career-must-not-change';
const play = mode === 'play';
const portrait = play && process.env.TGG_FAMILY_VIEWPORT === 'portrait';
const page = await browser.newPage({
  viewport: portrait ? { width: 390, height: 844 } : { width: 720, height: 440 },
  hasTouch: play, isMobile: play,
  storageState: { cookies: [], origins: [{ origin: base.origin,
    localStorage: [{ name: canonical, value: sentinel }] }] },
});
const cdp = await page.context().newCDPSession(page);
await page.emulateMedia({ reducedMotion: 'reduce' });
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', line => {
  if (/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(line.text())) errors.push(line.text());
});
const prompt = page.locator('.w-prompt-label');
const pose = () => page.evaluate(() => window.__TGG_WORLD__.session.debugPose());
const entry = () => page.evaluate(() => window.__TGG_WORLD__.save.world.entry);
const paint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const checkScene = scene => page.waitForFunction(value => window.__TGG_WORLD__?.session.debugPose().scene === value, scene);
const skip = async () => {
  const skipButton = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skipButton.isVisible()) await skipButton.click();
};
const evidence = [];
async function record(name, value = {}) {
  evidence.push({ name, ...value });
  console.log(name, JSON.stringify(value));
}
async function walk(x, z, name, radius = .52) {
  let sent = false;
  const until = Date.now() + 75000;
  try {
    while (Date.now() < until) {
      await skip();
      const { player: p } = await pose();
      const dx = x - p.x, dz = z - p.z, gap = Math.hypot(dx, dz);
      if (gap <= radius) {
        await record('Walk ' + name, { x: p.x, z: p.z });
        return;
      }
      const a = p.yaw + p.orbitYaw;
      const strength = Math.max(.42, Math.min(1, gap * .75));
      const vx = (-dx * Math.cos(a) + dz * Math.sin(a)) * strength / gap;
      const vy = -(dx * Math.sin(a) + dz * Math.cos(a)) * strength / gap;
      const rect = await page.locator('.w-stick').boundingBox();
      if (!rect) throw new Error('No touch joystick in gameplay');
      await cdp.send('Input.dispatchTouchEvent', {
        type: sent ? 'touchMove' : 'touchStart',
        touchPoints: [{ id: 1, x: rect.x + rect.width * (.5 + .38 * vx), y: rect.y + rect.height * (.5 + .38 * vy) }],
      });
      sent = true;
      await paint();
    }
    throw new Error('Blocked at ' + name + ': ' + JSON.stringify(await pose()));
  } finally {
    if (sent) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}
async function interact(re, name) {
  await page.waitForFunction(source => new RegExp(source, 'i').test(document.querySelector('.w-prompt-label')?.textContent || ''), re.source, { timeout: 20000 });
  await record('Interact ' + name, { prompt: await prompt.textContent() });
  await page.locator('.w-touch-btn.interact').tap();
}
async function newLife() {
  console.log('Opening Game', base.href);
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().click();
  console.log('Waiting for Chester rendering');
  await checkScene('scene-family-home');
  await skip();
}
async function resume(scene, { saveFirst = true } = {}) {
  if (saveFirst) {
    await page.getByRole('button', { name: /^pause/i }).first().click();
    await page.getByRole('button', { name: /save career/i }).click();
    await page.getByText('Career saved.', { exact: true }).waitFor();
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^continue(?:\s|$)/i }).first().click();
  await checkScene(scene);
  await paint();
}
async function capture(name, cam) {
  const [x,y,z,tx,ty,tz] = cam;
  await page.evaluate(p => window.__TGG_WORLD__.session.debugObserve(p), { x,y,z,tx,ty,tz });
  await paint();
  await paint();
  const info = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
  assert(info.perf.drawCalls > 10, 'No rendered scene');
  const image = await page.evaluate(() => window.__TGG_WORLD__.session.captureFrame());
  assert(image?.startsWith('data:image/png;base64,'), 'No engine PNG');
  const png=Buffer.from(image.split(',')[1],'base64');
  await writeFile(join(out, name + '.png'),png);
  await record(name, { scene:info.sceneId,draws:info.perf.drawCalls,camera:cam,
    viewport:page.viewportSize(),width:png.readUInt32BE(16),height:png.readUInt32BE(20),inEngine:true });
}
try {
  await newLife();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), canonical), sentinel, 'Build must use the separate QA save key');
  if(play){
   await interact(/get out of bed/,'wake up in bed');
   if(process.env.TGG_FAMILY_YARD==='1'){
     for(const [x,z,name,radius] of [
       [-4.8,-3.03,'bedroom aisle for yard',.45],[-1.5,-3,'bedroom exit for yard',.55],
       [0,-6,'rear door interior',.35],[0,-8.2,'rear step',.35],[0,-10.9,'back patio west of table',.3],
       [0,-12.13,'wide rear passage east',.22],[-7.6,-12.13,'rear passage west',.22],
       [-7.6,-8.63,'shed west approach',.22],[-7.12,-8.63,'shed door from lawn',.22],
     ])await walk(x,z,name,radius);
     await paint();
     const image=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
     assert.ok(image?.startsWith('data:image/png;base64,'),'actual rendered game frame at shed');
     await writeFile(join(out,'actual-yard-shed-arrival.png'),Buffer.from(image.split(',')[1],'base64'));
     await record('Rear shed exterior reached by normal movement',{inEngine:true,pose:await pose(),regularSaveUnchanged:await page.evaluate(key=>localStorage.getItem(key),canonical)===sentinel});
     for(const [x,z,name,radius] of [[-7.6,-8.63,'shed return',.22],[-7.6,-12.13,'west rear return',.22],[0,-12.13,'east rear return',.22],[0,-10.9,'patio return',.3],[0,-8.2,'step return',.35],[0,-6,'rear door return',.35],[-1.5,-3,'hall return',.45],[-4.8,-3.03,'return to bedroom aisle',.45]])await walk(x,z,name,radius);
   }
   for(const [x,z,name,radius] of [[-4.8,-3.03,'bedroom aisle',.45],[-1.5,-3,'bedroom door',.55],[-2,-5.7,'sister room hall approach',.30],[-2,-8.50,'sister bedroom via door',.35],[-2,-5.7,'sister bedroom return through door',.35],[-1.5,-1,'north hall',.55],[-1.6,1.5,'south hall',.55],[-1.6,2.8,'living opening',.48],[-1.6,4.2,'living room',.52],[2.5,5.7,'kitchen approach',.55],[4,5.7,'kitchen doorway',.52],[4.4,3.6,'family table',.50],[4.1,5.6,'kitchen exit',.50],[4,5.7,'garage approach start',.43],[4.25,3.30,'west of table',.27],[7.75,3,'kitchen east aisle',.38],[8.35,3.25,'garage approach',.29],[10.05,3.25,'garage side door',.42],[10.52,2.91,'garage parked car',.42]])await walk(x,z,name,radius);
   await page.screenshot({path:join(out,'actual-garage-arrival.png')});
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),canonical),sentinel);
   await record('Playable bedroom to hall/living/kitchen and garage route verified',{regularSaveUnchanged:true});
  }else{
   await page.addStyleTag({content:'.w-hud,.w-overlay-host,.w-cinema,.w-touch,.w-radar,.w-map,.w-photo-overlay,.tgg-scene-card{visibility:hidden!important}'});
   await page.setViewportSize({width:1280,height:800});
   await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(9.5));
   for(const [name,shot] of [
    ['01-jordan-bedroom',[-3.72,1.54,-1.12,-6.78,1.0,-5.25]],
    ['02-jordan-studio',[-4.7,1.40,-4.6,-3.95,1.0,-5.95]],
    ['03-bathroom',[-4,1.55,2.0,-7.5,1,1.6]],
    ['04-hall',[0,1.55,-1.8,2.67,.95,-3.16]],
    ['05-living',[-2,1.55,5.7,-6.4,.8,5.45]],
    ['06-dining',[4.1,1.5,3.2,6,.8,4.7]],
    ['07-kitchen',[4.5,1.65,5.7,7.9,1.1,6.5]],
    ['08a-sister-bedroom',[-1.65,1.57,-7.82,-3.67,.95,-10.15]],
    ['08-parents-bedroom',[4.3,1.5,-5.1,7.8,.85,-4.6]],
    ['09-parents-ensuite',[4.9,1.55,-8,7.5,.9,-9.5]],
    ['10-laundry',[6,1.5,-1.1,8.2,.8,-1.8]],
    ['10a-laundry-machines',[6.28,1.48,-1.12,4.65,.55,-2.96]],
    ['11-garage',[10,1.6,2.5,12,.9,-2]],
    ['12-rear-annex-and-yard',[-.12,2.1,-12.45,-3.0,1.35,-9.7]],
    ['13-shed-exterior',[-7.75,1.6,-11.9,-5.8,1.1,-8.75]],
   ]) await capture(name,shot);
  }
  assert.deepEqual(errors, [], 'Uncaught browser errors');
} catch (error) {
  await page.screenshot({ path: join(out, 'failure.png') }).catch(() => {});
  await record('Blocked', { message: error.message, pose: await pose().catch(() => null),
    prompt: await prompt.textContent({ timeout: 2000 }).catch(() => null), errors });
  throw error;
} finally {
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ mode, evidence }, null, 2));
  await browser.close();
}
