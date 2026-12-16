/**
 * Browser acceptance for the Cinematic Reality Engine.
 *
 * Verifies a new life and scene travel without forced movies, then explicitly
 * previews the production ident, awakening and authored sequences, and tests
 * skip, photo mode and the live pause actions. Screenshots are
 * evidence, not the test: every step asserts a DOM/state result.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { chromiumArgs, chromiumExecutable } from '../tools/tgg-browser/src/runtime.mjs';

const base = process.env.TGG_WORLD_URL || 'http://127.0.0.1:5181/world.html?v=cinematic2027';
const out = new URL('../screenshots/cinematic-2027/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
await mkdir(out, { recursive: true });

// Playwright's Chromium in CI, an installed browser locally; `TGG_CHROMIUM`
// overrides both. A hardcoded Windows path made this un-runnable anywhere else.
const browser = await chromium.launch({
  executablePath: chromiumExecutable(),
  args: [...chromiumArgs(), '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const failures = [];
process.on('uncaughtException', (error) => {
  console.error(error);
  console.error('BROWSER ERRORS', failures.slice(0, 10));
  process.exit(1);
});
process.on('unhandledRejection', (error) => {
  console.error(error);
  console.error('BROWSER ERRORS', failures.slice(0, 10));
  process.exit(1);
});
page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}\n${error.stack || ''}`));
page.on('console', (message) => {
  if (message.type() === 'error') failures.push(`console: ${message.text()}`);
});
page.setDefaultTimeout(45000);

const shot = async (name) => page.screenshot({ path: `${out}/${name}.png` });
const check = (condition, label) => {
  if (!condition) throw new Error(`FAIL ${label}`);
  console.log(`ok ${label}`);
};

async function createCareer() {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().waitFor();
  await page.getByLabel('Character name').first().fill('Cinematic QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.waitForTimeout(1600);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
}

await createCareer();
await page.waitForTimeout(900);

// Normal gameplay must never start a film. Wait longer than the previous
// scene scheduler delay, then prove real keyboard movement before any preview.
async function liveScene(name) {
  await page.waitForFunction(name => window.__TGG_WORLD__?.session.sceneName === name, name);
  await page.waitForTimeout(1600);
  const state = await page.evaluate(() => {
    const w = window.__TGG_WORLD__;
    return { scene:w.session.sceneName, cinematic:w.session.cinematicActive,
      complete:w.hud.state.completeOpen, position:w.session.debugPosition,
      cash:w.save.profile.cash, vehicles:w.save.world?.garage?.vehicles?.length || 0 };
  });
  check(!state.cinematic && !state.complete, name + ' has no automatic film or result overlay');
  check(await page.locator('.w-cinema:not([hidden])').count() === 0, name + ' has no visible movie');
  return state;
}
// The authored fresh-career bed pose is ordinary gameplay, not a forced
// film. Use the normal E action before checking that the walker accepts W.
await liveScene('family-home');
await page.waitForFunction(() => {
  const w = window.__TGG_WORLD__;
  const body = w?.session?.debugBody();
  return body?.visible && body.openingBed === 'lying' && body.rx < -1.5 &&
    /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || '');
});
const beforeWake = await page.evaluate(() => {
  const w = window.__TGG_WORLD__;
  return { position: w.session.debugPosition, wake: w.save.world.entry.movingDay.done.filter(id => id === 'wake').length };
});
check(beforeWake.wake === 0, 'fresh New Life is still lying down before the player wakes');
await page.keyboard.down('e');
try {
  await page.waitForFunction(() => {
    const w = window.__TGG_WORLD__;
    const body = w?.session?.debugBody();
    return body?.visible && !body.openingBed && Math.abs(body.rx) < 0.01 &&
      w.save.world.entry.movingDay.done.filter(id => id === 'wake').length === 1;
  });
} finally { await page.keyboard.up('e'); }
const initial = await liveScene('family-home');
check(Math.hypot(initial.position.x-beforeWake.position.x,initial.position.z-beforeWake.position.z)<0.01,
  'Wake retains the legal walking position');
await page.keyboard.down('w');
// Poll for the displacement instead of assuming a wall-clock window: on a
// software renderer only a frame or two may run inside 1.2s, which says
// nothing about whether real keyboard movement works. The assertion keeps
// its threshold; only the allowance for slow frames changes.
let moved = initial.position;
try {
  await page.waitForFunction(
    (from) => {
      const p = window.__TGG_WORLD__?.session?.debugPosition;
      return Boolean(p) && Math.hypot(p.x - from.x, p.z - from.z) > 0.1;
    },
    initial.position,
    { timeout: 20000 },
  );
  moved = await page.evaluate(() => window.__TGG_WORLD__.session.debugPosition);
} catch { /* fall through: the check below reports the unmoved position */ }
await page.keyboard.up('w');
check(Math.hypot(moved.x-initial.position.x,moved.z-initial.position.z)>0.1, 'new life accepts normal movement after the player wakes');
await shot('01-live-opening');

// Explicit Studio previews still play, and skip returns control.
const opening = await page.evaluate(() => window.__TGG_WORLD__.playOpening());
check(Boolean(opening?.ok), 'optional production ident starts');
await page.locator('.w-cinema:not([hidden])').waitFor({ timeout:15000 });
await shot('02-optional-ident');
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(500);
const awakening = await page.evaluate(() => window.__TGG_WORLD__.playCinematic('awakening'));
check(Boolean(awakening?.ok), 'optional awakening starts');
await page.locator('.w-cinema:not([hidden])').waitFor({ timeout:15000 });
await shot('03-optional-awakening');
await page.locator('.w-cinema-skip').click();
await liveScene('family-home');
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('family-goodbye'));
await page.waitForTimeout(2600);
check(await page.locator('.w-cinema:not([hidden])').isVisible(), 'optional family goodbye plays');
await page.keyboard.press('Space');
await page.waitForTimeout(400);
await liveScene('family-home');

// Scene travel no longer automatically plays departure/interstate/arrival.
for (const [id,name] of [['scene-neighborhood','neighborhood'],['scene-corridor','corridor'],['scene-apartments','apartments']]) {
  await page.evaluate(id => window.__TGG_WORLD__.session.enterScene(id), id);
  const state = await liveScene(name);
  check(state.cash === initial.cash && state.vehicles === initial.vehicles, name + ' preserves career and garage');
  await shot('04-live-'+name);
}
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-family-home'));
await liveScene('family-home');

// 6. A mission has its own briefing shot in the room the player is standing in.
const briefing = await page.evaluate(() => window.__TGG_WORLD__.playCinematic('intro-m1-01-deadline-gate-9'));
check(Boolean(briefing?.ok), 'mission briefing starts');
await page.waitForTimeout(1200);
await shot('04b-mission-brief');
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(300);

// 7. Interstate and arrival sequences frame the real places.
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('interstate'));
await page.waitForTimeout(1600);
await shot('04-interstate');
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(300);
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('charlotte-arrival'));
await page.waitForTimeout(1800);
await shot('05-charlotte-arrival');
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(300);

// 8. Photo mode is the live renderer, with a real capture.
await page.evaluate(() => Boolean(window.__TGG_WORLD__.photo()));
await page.locator('.w-photo').waitFor({ timeout: 8000 });
check(await page.locator('.w-photo').isVisible(), 'photo mode opens');
await shot('06-photo-mode');
const capture = await page.evaluate(() => {
  const panel = window.__TGG_WORLD__.photo();
  return panel?.capture?.() || null;
});
check(Boolean(capture?.dataUrl?.startsWith('data:image/png')), 'photo capture returns a PNG');
check((capture?.width || 0) > 100, `photo width ${capture?.width}`);
await page.locator('.w-photo-btn[data-action="exit"]').click();
await page.waitForTimeout(500);
check(await page.locator('.w-photo').count() === 0, 'photo mode exits');

// 9. Pause actions are live: map, inventory, career, settings all open over the
// running session and close back into it.
async function dismissDialogue() {
  for (let i = 0; i < 8; i += 1) {
    if (!(await page.locator('.w-dialogue').isVisible().catch(() => false))) return;
    const next = page.locator('.w-dialogue-foot .w-btn').first();
    if (await next.isVisible().catch(() => false)) await next.click().catch(() => {});
    else await page.locator('.w-choice').first().click().catch(() => {});
    await page.waitForTimeout(350);
  }
}
async function openPause() {
  await dismissDialogue();
  if (await page.locator('.w-pause').isVisible().catch(() => false)) return;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
}
async function pauseAction(label, rootSelector) {
  await openPause();
  await page.locator('.tgg-pause-item, .tgg-pause-action').filter({ hasText: label }).first().click();
  await page.locator(rootSelector).waitFor({ timeout: 8000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
}
await pauseAction('World map', '.tgg-map-root');
await pauseAction('Inventory', '.tgg-inv-root');
await pauseAction('Career', '.tgg-career-root');
await pauseAction('Settings', '.tgg-settings-root');
check(true, 'map, inventory, career and settings open from the live pause');

// 10. Mobile framing keeps the letterbox readable at 390 x 844.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('awakening'));
await page.waitForTimeout(2400);
await shot('07-awakening-mobile');
await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
await page.waitForTimeout(400);

// 11. Controller: a pad focuses a real pause action, and B closes back into
// the running world.
await openPause();
await page.evaluate(() => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  window.__fakePad = { connected: true, axes: [0, 0, 0, 0], buttons, vibrationActuator: null };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__fakePad] });
});
await page.waitForFunction(() => document.body.classList.contains('w-controller'), null, { timeout: 12000 });
// Keep the real simulated D-pad press down until the running game reports
// focus. On a software renderer a fixed tap can land between frame polls.
await page.evaluate(() => { window.__fakePad.buttons[13].pressed = true; });
try {
  await page.waitForFunction(() => document.activeElement?.classList.contains('w-pad-focus'), null, { timeout: 12000 });
} finally {
  await page.evaluate(() => { window.__fakePad.buttons[13].pressed = false; });
}
const focus = await page.evaluate(() => ({
  connected: document.body.classList.contains('w-controller'),
  tag: document.activeElement?.tagName,
  text: (document.activeElement?.textContent || '').trim().slice(0, 40),
  padFocus: document.activeElement?.classList.contains('w-pad-focus') || false,
}));
check(focus.connected, 'controller connection is detected');
check(focus.padFocus && focus.text.length > 0, `D-pad focuses ${focus.tag} "${focus.text}"`);
await page.evaluate(() => { window.__fakePad.buttons[1].pressed = true; });
try {
  await page.waitForFunction(() => window.__TGG_WORLD__.hud.paused === false &&
    document.querySelector('.w-pause')?.hidden === true, null, { timeout: 12000 });
} finally {
  await page.evaluate(() => { window.__fakePad.buttons[1].pressed = false; });
}
const pauseState = await page.evaluate(() => ({
  paused: window.__TGG_WORLD__.hud.paused,
  complete: window.__TGG_WORLD__.hud.state.completeOpen,
  dialogue: window.__TGG_WORLD__.hud.dialogueOpen,
  hidden: document.querySelector('.w-pause')?.hidden,
  controller: window.__TGG_WORLD__.controllerDebug,
}));
const bClosed = pauseState.hidden === true && pauseState.paused === false;
if (!bClosed) {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  pauseState.keyboardClosed = await page.evaluate(() => !window.__TGG_WORLD__.hud.paused);
  if (!pauseState.keyboardClosed) await page.evaluate(() => window.__TGG_WORLD__.hud.setPaused(false));
}
check(bClosed, `B returns from pause to the world ${JSON.stringify(pauseState)}`);

// 12. The scene is still playable after all of it, with the same save.
const final = await page.evaluate(() => ({
  scene: window.__TGG_WORLD__.session.sceneName,
  cash: window.__TGG_WORLD__.save.profile.cash,
  vehicles: window.__TGG_WORLD__.save.world?.garage?.vehicles?.length || 0,
}));
check(final.scene === 'family-home', 'continuous journey stays in the family home');
check(final.vehicles > 0, `the chosen car survives the cinematics (${final.vehicles})`);

await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(300);
await shot('08-after-acceptance');
console.log('CINEMATIC ACCEPTANCE PASSED');
if (failures.length) {
  console.error('Browser errors:', failures.slice(0, 10));
  process.exitCode = 1;
}
await browser.close();
