/** Staged entry and matched actual cockpit captures with normal controls on I-77. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url, prefix, out, widthArg='390', heightArg='844', mode='proof'] = process.argv.slice(2);
const width=Number(widthArg), height=Number(heightArg);
assert(url && prefix && out);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().tap();
  await page.getByLabel('Character name').first().fill('Horizon QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().tap();
  await next();
  await page.locator('.w-card-choice').first().tap();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).tap();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().tap();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({ hasText: 'Meridian Horizon' }).first().tap();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.session));
  await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    session.enterScene('scene-corridor');
    session.debugSetHour(15);
    session.debugEnterVehicle('driver');
    session.debugDrive({ x: 9.8, z: 192, heading: 0, speed: 0 });
  });
  await page.waitForFunction(() => {
    const s = window.__TGG_WORLD__.session;
    return s.sceneName === 'corridor' && s.debugDriveState().canDrive;
  });
  const cam = page.locator('.w-touch-btn.camera');
  await cam.waitFor();
  const cycle = [];
  for (let i = 0; i < 8; ++i) {
    const mode = await cam.getAttribute('data-mode');
    cycle.push(mode);
    if (mode === 'cockpit') break;
    await cam.tap();
    await page.waitForTimeout(150);
  }
  assert.equal(await cam.getAttribute('data-mode'), 'cockpit', JSON.stringify(cycle));
  const waitFrame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const record = async (name) => {
    const state = await page.evaluate(() => window.__TGG_WORLD__.session.debugState);
    const box = await page.locator('canvas').first().boundingBox();
    assert.equal(state.sceneId, 'scene-corridor');
    assert.equal(state.vehicle, 'family-sedan');
    assert.ok(state.perf.drawCalls > 10);
    assert.equal(await cam.getAttribute('data-mode'), 'cockpit');
    await page.screenshot({path: join(out, prefix + '-' + name + '.png')});
    return { name, position: state.van, instruments: state.instruments, camera: state.camera, perf: state.perf, box };
  };
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugState.instruments?.engine === 'running');
  await page.waitForTimeout(1300);
  await waitFrame();
  await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low', {silent:true}));
  await waitFrame();
  const strip = page.locator('.w-portrait-horizon');
  // The before build can predate the strip or already have it once the
  // original cockpit change lands in main. Do not infer capability from
  // the capture's filename; still require it in the candidate and verify its
  // real visibility and instrument values on every build that includes it.
  const stripCount = await strip.count();
  assert.ok(stripCount <= 1, 'only one Horizon instrument strip is rendered');
  if (prefix.startsWith('after')) assert.equal(stripCount, 1, 'candidate includes the Horizon instrument strip');
  const checkStrip = stripCount === 1 && width / height < 0.78;
  assert.equal(await strip.isVisible(), checkStrip, 'strip visibility is portrait-Horizon cockpit only');
  const idle = await record('cockpit-idle');
  assert.ok(Math.abs(idle.position.x - 9.8) < .02 && Math.abs(idle.position.z - 192) < .02);

  const cdp = await page.context().newCDPSession(page);
  const stick = page.locator('.w-stick');
  const move = async (dy, verify, name) => {
    const rect = await stick.boundingBox();
    assert.ok(rect);
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2 + dy * rect.width * .42;
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{id:1,x,y}] });
    try {
      await page.waitForFunction(verify, null, {timeout: 30000});
      await waitFrame();
      if (checkStrip) {
        const [mph, direction, fuel] = await strip.locator('strong').allTextContents();
        assert.equal(direction, name.startsWith('reverse') ? 'R' : 'D');
        assert.ok(Number(mph) >= 1);
        assert.match(fuel, /^\d+%$/);
      }
      return await record(name);
    }
    finally { await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
  };
  const forward=mode==='idle-only' ? null : await move(-1, () => {const s=window.__TGG_WORLD__.session.debugState;return s.instruments?.direction==='D'&&s.instruments.speedKmh>=8&&s.van.z>192.1;}, 'drive-low');
  const quality = await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-balanced', {silent:true}));
  assert.equal(quality,'mobile-balanced');
  const reverse=mode==='idle-only' ? null : await move(1, () => {const s=window.__TGG_WORLD__.session.debugState;return s.instruments?.direction==='R'&&s.instruments.speedKmh>=2&&s.van.speed<-.55;}, 'reverse-balanced');
  if (mode!=='idle-only') {
    // Test ordinary switching out of cockpit too, including the two modes
    // that come after it in the same camera picker.
    for (const next of ['cinematic','rear','chase']) {
      await cam.tap();
      await page.waitForTimeout(150);
      const actual = await cam.getAttribute('data-mode');
      cycle.push(actual);
      assert.equal(actual,next);
      await strip.waitFor({ state: 'hidden' });
    }
  }
  assert.deepEqual(errors, []);
  const frames=mode==='idle-only' ? [idle] : [idle,forward,reverse]; 
  await writeFile(join(out, prefix+'.json'), JSON.stringify({viewport:page.viewportSize(),stage:'I-77; preview and touch driving after staging',cycle,frames},null,2));
  console.log(JSON.stringify({prefix,cycle,frames:frames.map(({name,position,instruments,box})=>({name,position,instruments,box}))}));
} finally { await browser.close(); }
