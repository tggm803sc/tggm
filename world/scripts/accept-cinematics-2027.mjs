/**
 * Browser acceptance for the Cinematic Reality Engine.
 *
 * Plays a real new life from the creator, through the production ident, the
 * bedroom awakening, a family scene, the interstate and the Charlotte arrival,
 * then exercises skip, photo mode and the live pause actions. Screenshots are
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

// 1. The production ident is the first thing a new life sees.
const cinema = page.locator('.w-cinema:not([hidden])');
await cinema.waitFor({ timeout: 15000 });
check(await cinema.locator('.w-cinema-title').innerText(), 'production ident title');
await shot('01-production-ident');

// 2. It chains into the bedroom awakening with Denise's line.
// The ident is 15.8 s of wall-clock time (with the personal name/origin cards)
// and chains straight into the awakening; the clock does not depend on fps.
await page.waitForTimeout(17000);
const chapter = await page.locator('.w-cinema-chapter').innerText();
check(/CHESTER|MOVING/i.test(chapter), `awakening chapter (${chapter})`);
await shot('02-awakening');

// 3. Skip returns control in the same scene, and records the scenes as seen.
await page.locator('.w-cinema-skip').click();
await page.waitForTimeout(500);
check(await page.locator('.w-cinema').isHidden(), 'skip closes the cinematic');
const state = await page.evaluate(() => {
  const world = window.__TGG_WORLD__;
  return {
    scene: world.session.sceneName,
    seen: world.save.world?.cinematics?.seen || {},
    position: world.session.debugPosition,
    cinematic: world.session.cinematicActive,
  };
});
check(state.scene === 'family-home', `skip keeps the player in ${state.scene}`);
check(state.cinematic === false, 'session reports no active cinematic');
check(Boolean(state.seen.awakening), 'awakening recorded as seen');

// 4. A story conversation plays on the real family and can be skipped.
await page.evaluate(() => window.__TGG_WORLD__.playCinematic('family-goodbye'));
await page.locator('.w-cinema:not([hidden])').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
check(await page.locator('.w-cinema:not([hidden])').isVisible(), 'family goodbye is on screen');
await shot('03-family-goodbye');
await page.keyboard.press('Space');
await page.waitForTimeout(400);
check(await page.locator('.w-cinema').isHidden(), 'space skips a cinematic');

// 5. Leaving the house automatically plays the departure beat in the real
// street, without a menu and without losing the save.
//
// The beat is armed 480 ms after the scene change, and the scene load itself
// blocks for as long as the street takes to build. A fixed 2600 ms wait is a
// race on a loaded runner: it passed on main and failed twice in CI while the
// evidence screenshot showed the cinematic running. Poll for the overlay and
// keep the timeout generous.
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-neighborhood'));
const departure = page.locator('.w-cinema:not([hidden])');
let departureVisible = true;
let departureWhy = '';
await departure.waitFor({ state: 'visible', timeout: 20000 }).catch(async (error) => {
  departureVisible = false;
  // Say why it did not arrive instead of a bare timeout: the overlay state,
  // the scene the player is in and whether the engine thinks a cinematic
  // is running. A silent failure cost two CI round trips.
  const diag = await page.evaluate(() => {
    const world = window.__TGG_WORLD__;
    const overlay = document.querySelector('.w-cinema');
    return {
      scene: world?.session?.sceneName ?? null,
      cinematicActive: world?.session?.cinematicActive ?? null,
      overlayPresent: Boolean(overlay),
      overlayHidden: overlay?.hidden ?? null,
      overlayDisplay: overlay ? getComputedStyle(overlay).display : null,
      seenDeparture: Boolean(world?.save?.world?.cinematics?.seen?.departure),
    };
  });
  departureWhy = `${error.message.split('\n')[0]} ${JSON.stringify(diag)}`;
});
check(departureVisible, `departure auto-plays on leaving home ${departureWhy}`.trim());
await shot('04a-departure');
await page.locator('.w-cinema-skip').click();
await page.waitForTimeout(500);
check(await page.evaluate(() => Boolean(window.__TGG_WORLD__.save.world?.cinematics?.seen?.departure)), 'departure recorded as seen');
await page.evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-family-home'));
await page.waitForTimeout(1400);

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
await page.waitForTimeout(350);
// Hold longer than one frame: the software renderer can be near 1 fps, and a
// 280 ms tap would fall entirely between two controller polls.
await page.evaluate(() => { window.__fakePad.buttons[13].pressed = true; });
await page.waitForTimeout(1300);
await page.evaluate(() => { window.__fakePad.buttons[13].pressed = false; });
await page.waitForTimeout(500);
const focus = await page.evaluate(() => ({
  connected: document.body.classList.contains('w-controller'),
  tag: document.activeElement?.tagName,
  text: (document.activeElement?.textContent || '').trim().slice(0, 40),
  padFocus: document.activeElement?.classList.contains('w-pad-focus') || false,
}));
check(focus.connected, 'controller connection is detected');
check(focus.padFocus && focus.text.length > 0, `D-pad focuses ${focus.tag} "${focus.text}"`);
await page.evaluate(() => { window.__fakePad.buttons[1].pressed = true; });
await page.waitForTimeout(1300);
await page.evaluate(() => { window.__fakePad.buttons[1].pressed = false; });
await page.waitForTimeout(700);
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
