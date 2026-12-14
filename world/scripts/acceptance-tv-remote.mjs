// Chromium maps a keyboard to the TV's DOM keys; this is not a Tizen emulator.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
assert.equal(url.hostname, '127.0.0.1', 'disposable loopback preview only');
url.searchParams.set('controls', 'tv');
const tizenLike = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 Chromium/120.0 Safari/537.36';
const output = process.env.TGG_EVIDENCE_DIR || '/tmp/tgg-tv-remote';
await mkdir(output, { recursive: true });
const fixtures = await readFile(new URL('../test/fixtures/garage-before-load.json', import.meta.url), 'utf8');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const errors = [];
const wakeSnapshot = page => page.evaluate(() => {
  const { session, save } = window.__TGG_WORLD__;
  return {
    body: session.debugBody(), pose: session.debugPose(),
    cinematic: session.cinematicActive,
    wakes: save.world.entry.movingDay.done.filter(id => id === 'wake').length,
  };
});
const upright = s => s.body.visibleSkinnedMeshes > 0 && Math.abs(s.body.rx) < 0.01
  && Math.abs(s.body.y) < 0.04 && !s.cinematic;
const waitUpright = page => page.waitForFunction(() => {
  const session = window.__TGG_WORLD__?.session;
  const body = session?.debugBody();
  return body?.visibleSkinnedMeshes > 0 && Math.abs(body.rx) < 0.01 && Math.abs(body.y) < 0.04
    && !session.cinematicActive;
});
const pageFor = async options => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce', ...options });
  page.setDefaultTimeout(90000);
  page.on('pageerror', error => errors.push(error.message));
  return page;
};

async function choose(page, label) {
  const visited = new Set();
  for (let count = 0; count < 90; count++) {
    const name = await page.evaluate(() => {
      const el = document.activeElement;
      return (el?.getAttribute('aria-label') || el?.querySelector('.w-menu-entry-label')?.textContent ||
        el?.textContent || '').trim().replace(/\s+/g, ' ');
    });
    visited.add(name.slice(0, 90));
    if (label.test(name)) {
      await page.keyboard.press('Enter');
      return;
    }
    await page.keyboard.press('ArrowDown');
  }
  throw new Error('TV focus never found ' + label + ': ' + [...visited].join(' · '));
}

async function back(page) {
  // Emulate the browser's Samsung semantic Back event; no privileged API.
  await page.evaluate(() => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Back', bubbles: true, cancelable: true,
  })));
}

async function legacyUp(page, phase) {
  return page.evaluate(phase => {
    const target = document.activeElement || document.body;
    const send = (type, key) => {
      const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'keyCode', { value: 38 });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const downConsumed = phase !== 'release' ? send('keydown', 'Up') : null;
    // Cover a release that uses the standard key spelling, not the
    // sender's legacy down label. A tap is delivered inside this one task.
    if (phase !== 'hold') send('keyup', 'ArrowUp');
    return downConsumed;
  }, phase);
}

async function holdUntil(page, key, predicate, arg) {
  await page.keyboard.down(key);
  try { await page.waitForFunction(predicate, arg, { timeout: 60000 }); }
  finally { await page.keyboard.up(key); }
}

async function started(page) {
  await page.waitForFunction(() => window.__TGG_WORLD__?.session.debugPose().scene === 'scene-family-home');
  assert.equal(await page.locator('html').getAttribute('data-tgg-controls'), 'tv');
}

try {
  const fresh = await pageFor({ reducedMotion: 'no-preference', userAgent: tizenLike });
  const auto = new URL(url.href);
  auto.searchParams.delete('controls');
  await fresh.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    window.__creatorBudget = { active: false, gl: 0 };
    HTMLCanvasElement.prototype.getContext = function(type, ...options) {
      if (window.__creatorBudget.active && /^(?:webgl2?|experimental-webgl)$/i.test(type)) window.__creatorBudget.gl++;
      return original.call(this, type, ...options);
    };
  });
  await fresh.goto(auto.href, { waitUntil: 'domcontentloaded' });
  await fresh.getByRole('button', { name: /^start a new life/i }).first().waitFor();
  const creatorAssets = [];
  const inspect = request => {
    const path = new URL(request.url()).pathname;
    if (/creation-preview[-.][^/]*\.js$|\.(?:glb|gltf|ktx2)$/i.test(path)) creatorAssets.push(path);
  };
  fresh.on('request', inspect);
  await fresh.evaluate(() => { window.__creatorBudget.active = true; });
  assert.equal(await fresh.locator('html').getAttribute('data-tgg-controls'), 'tv', 'Tizen-like detection without an override');
  await choose(fresh, /^start a new life/i);
  const characterName = fresh.getByLabel('Character name');
  await characterName.waitFor();
  const stage = fresh.locator('.w-create-preview[data-preview-mode="static"]');
  await stage.getByRole('img', { name: 'Avatar preview' }).waitFor();
  assert.equal(await stage.locator('filter').count(), 0, 'TV SVG uses no blur filter');
  await fresh.evaluate(() => { window.__tvOriginalPortrait = document.querySelector('.w-avatar-svg'); });
  assert.equal(await stage.locator('canvas').count(), 0, 'TV character stage must not allocate a WebGL canvas');
  // Deliberately establish editor focus with automation; arrows and Backspace
  // then run as genuine browser editing keys, not game movement/actions.
  await characterName.focus();
  await characterName.fill('JordanQ');
  await fresh.keyboard.press('ArrowLeft');
  assert.equal(await characterName.evaluate(el => el.selectionStart), 6, 'TV mode must not consume the name-field caret');
  await fresh.keyboard.press('ArrowRight');
  await fresh.keyboard.press('Backspace');
  assert.equal(await characterName.inputValue(), 'Jordan');
  await characterName.blur();
  const menu = name => fresh.getByRole('button', { name }).first();
  // Stage the first three choices; exercise the reported 04 → 05 boundary
  // and Start Career with remote-equivalent D-pad and OK only.
  await menu(/^continue$/i).click();
  await fresh.locator('.w-card-choice').first().click();
  await menu(/^continue$/i).click();
  await menu(/^continue$/i).click();
  await fresh.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).waitFor();
  assert.equal(await stage.locator('canvas').count(), 0);
  await choose(fresh, /Music Producer/i);
  async function assertVisibleControl(control) {
    const box = await control.boundingBox();
    const size = fresh.viewportSize();
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height,
      'TV action must stay on screen');
  }
  await assertVisibleControl(menu(/^continue$/i));
  await choose(fresh, /^continue$/i);
  await menu(/^start career$/i).waitFor();
  await assertVisibleControl(menu(/^start career$/i));
  assert.equal(await fresh.evaluate(() => window.__tvOriginalPortrait === document.querySelector('.w-avatar-svg')), true,
    'Career and Profile must reuse the unchanged portrait');
  assert.deepEqual(creatorAssets, [], 'no 3D preview chunk or model request before entering gameplay');
  assert.equal(await fresh.evaluate(() => window.__creatorBudget.gl), 0, 'no attempted TV WebGL context');
  fresh.off('request', inspect);
  await fresh.evaluate(() => { window.__creatorBudget.active = false; delete window.__tvOriginalPortrait; });
  assert.equal(await stage.locator('canvas').count(), 0);
  await choose(fresh, /^start career$/i);
  console.log('PASS auto-detected TV static portrait, zero preview/model requests and WebGL contexts, visible controls, remote-only Career to Profile and Start Career');
  await fresh.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await fresh.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await started(fresh);
  await fresh.waitForFunction(() => /OK.*get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
  await fresh.waitForFunction(() => window.__TGG_WORLD__?.session.debugBody().rx < -1.5);
  const lying = await wakeSnapshot(fresh);
  assert.equal(lying.wakes, 0);
  assert.ok(lying.body.visibleSkinnedMeshes > 0 && lying.body.bounds.min[1] >= 0.74 && lying.body.bounds.min[1] < 0.88,
    'fresh TV route must show the licensed lying figure fitted to the mattress, not an upright placeholder');
  const wakePrompt = fresh.locator('.w-prompt');
  await wakePrompt.focus();
  await wakePrompt.evaluate(el => {
    el.dataset.qaClicks = '0';
    el.addEventListener('click', () => { el.dataset.qaClicks = String(Number(el.dataset.qaClicks) + 1); });
  });
  assert.equal(await wakePrompt.evaluate(el => document.activeElement === el), true);
  assert.equal(await wakePrompt.locator('.w-prompt-hint').textContent(), 'OK');
  await fresh.screenshot({ path: output + '/tv-bedroom-ok.png' });
  await fresh.keyboard.press('Enter');
  await fresh.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('wake'));
  assert.equal(await wakePrompt.getAttribute('data-qa-clicks'), '0');
  await waitUpright(fresh);
  const standing = await wakeSnapshot(fresh);
  assert.equal(standing.wakes, 1);
  assert.ok(upright(standing), 'OK completes the ordinary wake and the actor stands after the rise');
  assert.equal(standing.pose.player.x, lying.pose.player.x);
  assert.equal(standing.pose.player.z, lying.pose.player.z);
  await fresh.screenshot({ path: output + '/tv-bedroom-standing.png' });
  console.log('PASS focused bedroom OK reaches ACT, no duplicate native button click');
  const start = await fresh.evaluate(() => window.__TGG_WORLD__.session.debugPose().player);
  const downConsumed = await legacyUp(fresh, 'tap');
  assert.equal(downConsumed, true, 'TV gameplay must consume the delivered legacy directional packet');
  await fresh.waitForFunction(({x,z}) => {
    const p = window.__TGG_WORLD__.session.debugPose().player;
    return Math.hypot(p.x-x,p.z-z) >= 0.015;
  }, start);
  const tapped = await wakeSnapshot(fresh);
  await fresh.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }));
  const quiet = await wakeSnapshot(fresh);
  assert.equal(tapped.pose.player.x, quiet.pose.player.x, 'tap cannot latch world movement');
  assert.equal(tapped.pose.player.z, quiet.pose.player.z, 'tap cannot latch world movement');
  console.log('PASS legacy Up/38 same-task tap walks once, standard ArrowUp release stays stopped');
  await holdUntil(fresh, 'ArrowUp', ({x,z}) => {
    const p = window.__TGG_WORLD__.session.debugPose().player;
    return Math.hypot(p.x-x,p.z-z)>0.22;
  }, start);
  await back(fresh);
  await fresh.locator('.w-pause:not([hidden])').waitFor();
  await fresh.screenshot({ path: output + '/tv-pause.png' });
  await choose(fresh, /save career/i);
  await fresh.locator('.w-pause').waitFor({ state: 'hidden' });
  const saved = await fresh.evaluate(() => JSON.parse(localStorage.getItem('tgg-world:saves:v1')));
  assert.ok(saved.slots.some(s => s.world.entry.movingDay.done.includes('wake')));
  const savedAt = await wakeSnapshot(fresh);
  await fresh.reload({ waitUntil: 'domcontentloaded' });
  await fresh.getByRole('button', { name: /^continue\b/i }).first().waitFor();
  await choose(fresh, /^continue\b/i);
  await started(fresh);
  await waitUpright(fresh);
  const continued = await wakeSnapshot(fresh);
  assert.equal(continued.wakes, 1);
  assert.ok(upright(continued), 'D-pad Continue restores a standing actor rather than restaging bed');
  assert.ok(Math.hypot(continued.pose.player.x - savedAt.pose.player.x,
    continued.pose.player.z - savedAt.pose.player.z) < 0.4, 'Continue restores the ordinary saved spot');
  await fresh.screenshot({ path: output + '/tv-continue-standing.png' });
  console.log('PASS title D-pad/Enter, native name editing, lying → OK → stand, D-pad walk, Back pause, Save → Continue standing');
  await fresh.close();

  const garage = await pageFor({storageState:{cookies:[],origins:[{origin:url.origin,
    localStorage:[{name:'tgg-world:saves:v1',value:fixtures}],
  }]}});
  await garage.goto(url.href,{waitUntil:'domcontentloaded'});
  await garage.getByRole('button',{name:/^continue\b/i}).first().waitFor();
  await choose(garage,/^continue\b/i);
  await started(garage);
  console.log('Fixture resumed on foot in the family garage');
  await garage.waitForFunction(() => /OK.*load the boxes/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
  await garage.keyboard.press('Enter');
  await garage.waitForFunction(() => window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('load'));
  await garage.waitForFunction(() => /OK.*get in your car/i.test(document.querySelector('.w-prompt-label')?.textContent || ''));
  await garage.keyboard.press('Enter');
  await garage.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const car = await garage.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
  assert.equal(await legacyUp(garage, 'hold'), true);
  try {
    await garage.waitForFunction(({x,z}) => {
      const p = window.__TGG_WORLD__.session.debugDriveState();
      return p.canDrive && Math.hypot(p.x-x,p.z-z)>0.35;
    }, car);
  } finally {
    await legacyUp(garage, 'release');
  }
  await garage.screenshot({path:output+'/tv-driving.png'});
  await back(garage);
  await garage.locator('.w-pause:not([hidden])').waitFor();
  await back(garage);
  await garage.locator('.w-pause').waitFor({state:'hidden'});
  console.log('PASS garage fixture Continue, OK load, OK driver seat, legacy D-pad held throttle, standard release, Back pause/resume');

  const unavailable = await pageFor({ userAgent: tizenLike });
  const keyboard = new URL(url.href);
  keyboard.searchParams.set('controls', 'keyboard');
  let blockedOptional = 0;
  await unavailable.route(/\/assets\/creation-preview-[^/]+\.js$/, route => {
    blockedOptional++;
    return route.abort('failed');
  });
  await unavailable.goto(keyboard.href, { waitUntil: 'domcontentloaded' });
  assert.notEqual(await unavailable.locator('html').getAttribute('data-tgg-controls'), 'tv');
  await unavailable.getByRole('button', { name: /^start a new life/i }).first().click();
  await unavailable.getByText('3D preview is unavailable. You can still finish your profile.', { exact: true }).waitFor();
  assert.equal(blockedOptional,1,'override requested only one optional renderer module');
  await unavailable.locator('.w-create-preview[data-preview-mode="illustrated"] svg').waitFor();
  await unavailable.getByRole('button', { name: /^continue$/i }).first().click();
  await unavailable.locator('.w-create-2027[data-step="background"]').waitFor();
  await unavailable.close();
  assert.deepEqual(errors, []);
  console.log('PASS explicit keyboard override: failed optional renderer leaves portrait and Continue working');
} finally {
  await browser.close();
}
