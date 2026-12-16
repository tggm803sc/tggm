import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const target = new URL(process.argv[2] || 'http://127.0.0.1:41985/world.html');
assert.ok(target.protocol === 'http:' && target.hostname === '127.0.0.1' && target.pathname === '/world.html'
  && !target.username && !target.password && !target.search && !target.hash, 'Use a disposable local World build.');
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await page.context().route('**/*', route => new URL(route.request().url()).origin === target.origin ? route.continue() : route.abort());
  page.setDefaultTimeout(60000);
  await page.goto(target.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Touch Focus QA');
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
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugPose().scene === 'scene-family-home');
  if (await page.evaluate(() => !!window.__TGG_WORLD__.session.debugBody()?.openingBed)) {
    await page.locator('.w-touch-btn.interact').tap();
    await page.waitForFunction(() => !window.__TGG_WORLD__.session.debugBody()?.openingBed);
  }
  const cinematic = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  async function finishOpeningCut() {
    if (await cinematic.isVisible()) await cinematic.tap();
    await page.waitForFunction(() => !window.__TGG_WORLD__.session.cinematicActive);
  }
  await finishOpeningCut();
  // Stage only the seated starting position in the disposable career.
  await page.evaluate(() => window.__TGG_WORLD__.session.debugEnterVehicle());
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const cdp = await page.context().newCDPSession(page);
  const events = (type, points = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const start = async (selector, offset = 0) => {
    const rect = await page.locator(selector).boundingBox();
    assert.ok(rect, selector + ' has no visible touch target');
    const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height * (0.5 + offset), id: 1 };
    await events('touchStart', [point]);
    return point;
  };
  const state = () => page.evaluate(() => ({ ...window.__TGG_WORLD__.hud.touchState }));
  const neutral = { x: 0, y: 0, brake: false, interact: false, active: false };
  const blur = () => page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const hidden = () => page.evaluate(() => {
    const previous = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try { document.dispatchEvent(new Event('visibilitychange')); }
    finally { if (previous) Object.defineProperty(document, 'visibilityState', previous); else delete document.visibilityState; }
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await start('.w-touch-btn.gas');
  assert.ok((await state()).y < 0, 'GAS is held before focus loss');
  await blur();
  assert.deepEqual(await state(), neutral, 'blur clears held forward throttle before pointerup');
  await events('touchEnd');
  await start('.w-touch-btn.brake');
  assert.equal((await state()).brake, true, 'brake is held before hide');
  await hidden();
  assert.deepEqual(await state(), neutral, 'background and return do not replay brake');
  await events('touchEnd');
  const reverse = await start('.w-stick', 0.35);
  assert.ok((await state()).y > 0, 'stick is held in reverse');
  await blur();
  await events('touchMove', [{ ...reverse, y: reverse.y + 4 }]);
  assert.deepEqual(await state(), neutral, 'late move from old reverse touch is ignored');
  await events('touchEnd');
  await page.evaluate(() => {
    window.touchFocusEvents = [];
    function record(event) {
      const history = window.touchFocusEvents;
      if (history.length >= 32) return;
      history.push({ type: event.type, pointerType: event.pointerType, id: event.pointerId,
        target: event.target?.closest?.('button')?.textContent.trim().slice(0, 65) || event.target?.className,
        hidden: window.__TGG_WORLD__?.hud.overlayRoot.querySelector('.w-pause')?.hidden });
    }
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) {
      document.addEventListener(type, record, true);
    }
  });
  await start('.w-touch-btn.gas');
  assert.ok((await state()).y < 0, 'fresh gas works after cancellation');
  const pause = await page.getByRole('button', { name: 'Pause', exact: true }).boundingBox();
  assert.ok(pause, 'Pause control not on screen');
  await page.mouse.click(pause.x + pause.width / 2, pause.y + pause.height / 2);
  await page.waitForFunction(() => window.__TGG_WORLD__.hud.paused);
  assert.deepEqual(await state(), neutral, 'pause neutralizes an already held gas control');
  await events('touchEnd');
  await blur();
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.hud.paused), true, 'focus loss must not resume a paused game');
  console.log('Q085: held gas, brake and reverse cleared; Pause held through focus loss');
  const beforeResume = await page.evaluate(() => {
    const world = window.__TGG_WORLD__;
    const overlay = world.hud.overlayRoot.querySelector('.w-pause');
    const button = overlay?.querySelector('.tgg-pause-item.is-primary');
    return { cinematic: world.session.cinematicActive, phone: world.hud.phoneOpen,
      dialogue: world.hud.dialogueOpen, hidden: overlay?.hidden, rootAttached: overlay?.isConnected,
      button: button?.textContent, display: button && getComputedStyle(button).display,
      visibility: button && getComputedStyle(button).visibility,
      focus: document.activeElement?.textContent?.slice(0, 65),
      history: window.touchFocusEvents,
      overlays: [...document.querySelectorAll('[role=dialog]:not([hidden])')].map(x => x.getAttribute('aria-label')) };
  });
  console.log('Q085 resume preflight', JSON.stringify(beforeResume));
  await finishOpeningCut();
  await page.locator('.w-pause:not([hidden]) .tgg-pause-item.is-primary').tap({ timeout: 15000 });
  await page.waitForFunction(() => !window.__TGG_WORLD__.hud.paused);
  assert.deepEqual(await state(), neutral, 'resume does not replay gas');
  await start('.w-touch-btn.gas');
  assert.ok((await state()).y < 0, 'gas works on a new press after resume');
  await events('touchEnd');
  assert.deepEqual(await state(), neutral);
  console.log('Q085 PASS emulated Chromium touch; scripted browser blur/background events; real World HUD; staged only car entry; not physical Android');
} finally { await browser.close(); }
