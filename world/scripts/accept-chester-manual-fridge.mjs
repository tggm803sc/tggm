/**
 * Real Chromium, no save or pose manipulation in acceptance mode. Camera-only
 * shots are separate from gameplay proof. Run against an isolated localhost build.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
const mode = 'play';
const out = process.env.TGG_EVIDENCE_DIR || 'artifacts/manual-family-fridge';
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
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),canonical),sentinel);
  await interact(/get out of bed/,'wake up in bed');
  for(const [x,z,name,radius] of [[-4.8,-3.03,'bedroom aisle',.45],[-1.5,-3,'bedroom door',.55],[-1.5,-1,'north hall',.55],[-1.6,1.5,'south hall',.55],[-1.6,2.8,'living opening',.48],[-1.6,4.2,'living room',.52],[2.5,5.7,'kitchen approach',.55],[4,5.7,'kitchen doorway',.52],[4.4,3.6,'family table',.50],[4.25,3.30,'west of table',.27],[7.75,3,'kitchen east aisle',.29],[7.62,1.25,'safe fridge handle',.20]])await walk(x,z,name,radius);
  const fixed=[6.55,1.55,.80,8.5,1,2];
  const actor=await pose();
  const saveBefore=await page.evaluate(()=>JSON.stringify({profile:window.__TGG_WORLD__.save.profile,entry:window.__TGG_WORLD__.save.world.entry,life:window.__TGG_WORLD__.save.world.life,cash:window.__TGG_WORLD__.save.cash}));
  const snapshot=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugManualFridge());
  assert.equal((await snapshot()).active,false);
  await capture('01-closed',fixed);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await interact(/open fridge/i,'open fridge');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugManualFridge().open===1);
  assert.equal((await snapshot()).stocked,true);
  assert.ok((await snapshot()).leafDraws<=47);
  await capture('02-open-stocked',fixed);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  assert.ok(Math.hypot((await pose()).player.x-actor.player.x,(await pose()).player.z-actor.player.z)<.015);
  await interact(/close fridge/i,'close fridge');
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugManualFridge().active);
  await capture('03-closed-again',fixed);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  assert.equal(await page.evaluate(()=>JSON.stringify({profile:window.__TGG_WORLD__.save.profile,entry:window.__TGG_WORLD__.save.world.entry,life:window.__TGG_WORLD__.save.world.life,cash:window.__TGG_WORLD__.save.cash})),saveBefore);
  await interact(/open fridge/i,'open again');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugManualFridge().open===1);
  await walk(7.55,3,'walk away closes fridge',.25);
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugManualFridge().active);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),canonical),sentinel);
  assert.deepEqual(errors,[]);
  await record('Normal touch open, close, stocked render, walk-away close and isolated save preserved', {noTeleport:true,regularSaveUnchanged:true});
} catch(error) {
  await page.screenshot({path:join(out,'failure.png')}).catch(()=>{});
  await record('Blocked',{message:error.message,pose:await pose().catch(()=>null),prompt:await prompt.textContent({timeout:2000}).catch(()=>null),errors});
  throw error;
} finally {
  await writeFile(join(out,'receipt.json'),JSON.stringify({mode,evidence},null,2));
  await browser.close();
}
