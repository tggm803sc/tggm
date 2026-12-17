/** Start a disposable cinematic QA career through the public menu and showroom. */
export async function createCinematicCareer(page, { url, name }) {
  // The callers each create a fresh non-persistent context. A reload here
  // would only mount and tear down the menu's WebGL preview a second time.
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  // Each screen replaces its buttons synchronously. Use normal keyboard
  // activation rather than waiting for pointer stability/acknowledgement from
  // a moving preview or a button that the transition has already removed.
  const enabled = page.locator('button:enabled:not([aria-disabled="true"])');
  const press = (button) => button.and(enabled).press('Enter', { noWaitAfter: true, timeout: 90000 });
  const named = (name) => page.getByRole('button', { name }).first();
  await press(named(/^start a new life/i));
  await page.getByLabel('Character name').first().fill(name);
  const next = () => press(named(/^continue$/i));
  await next();
  await press(page.locator('.w-card-choice').first());
  await next();
  await next();
  await press(page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }));
  await next();
  await press(named(/^start career$/i));

  console.log('Selecting the Meridian Horizon starter car…');
  const showroom = page.locator('.w-showroom');
  await showroom.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  // Activating the car replaces the showroom and builds Chester. Prove the
  // correct career, selected vehicle and live scene before opening the editor.
  const ready = page.waitForFunction((careerName) => {
    if (window.__TGG_WORLD__?.session?.sceneName !== 'family-home') return false;
    if (window.__TGG_WORLD__?.save?.profile?.name !== careerName) return false;
    if (window.__TGG_WORLD__?.save?.world?.garage?.activeVehicleId !== 'family-sedan') return false;
    return !document.querySelector('#world-loading.is-active:not(.is-ready)');
  }, name, { polling: 100, timeout: 90000 });
  const activate = press(showroom.getByRole('button', { name: /^Meridian Horizon, Family sedan/i }));
  // A render-heavy startup can delay Chromium's key acknowledgement even
  // after the transition completed. Neither that delay nor a resolved key
  // alone is proof of failure/success; the world must become ready.
  await Promise.any([ready, activate]).catch(() => ready);
  await ready;
}
