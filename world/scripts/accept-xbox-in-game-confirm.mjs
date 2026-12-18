import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const url = new URL(process.argv[2] || 'http://127.0.0.1:48821/world.html');
assert.equal(url.hostname, '127.0.0.1');
const { profile } = createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'Jordan Original' }), careerId: 'producer', backgroundId: 'graft', now: 1001 });
const { save } = createCareerSave({ profile, now: 1001 });
const snapshot = JSON.stringify({ format: save.format, version: save.version, slots: [{ ...save, revision: 1 }] });
const browser = await chromium.launch({ executablePath: process.env.TGG_CHROMIUM || undefined, args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
  await context.addInitScript(({ key, bytes }) => {
    localStorage.setItem(key, bytes);
    window.testPad = { axes: [0,0,0,0], buttons: Array(17).fill(0) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{
      id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', connected: true, mapping: 'standard',
      axes: window.testPad.axes, buttons: window.testPad.buttons.map(n => ({ pressed: Boolean(n), value: n, touched: false })),
    }] });
  }, { key: SAVE_KEY, bytes: snapshot });
  const page = await context.newPage();
  const native = [];
  page.on('dialog', async dialog => { native.push(dialog.type()); await dialog.dismiss(); });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.locator('body.w-controller').waitFor({ state: 'attached' });
  const trigger = page.getByRole('button', { name: 'Start a New Life', exact: true });
  const modal = page.getByRole('dialog', { name: 'Start a new life?' });
  const studio = page.getByLabel('Character name').first();
  const pad = async (index, value) => {
    await page.evaluate(([index,value]) => window.testPad.buttons[index] = value, [index,value]);
    // More than two controller polls; the held value stays down across polls.
    await page.waitForTimeout(240);
  };
  await trigger.focus();
  await pad(0, 1);
  await modal.waitFor();
  assert.equal(await studio.isVisible(), false, 'the same held A cannot confirm');
  assert.equal(await modal.getByRole('button',{ name:'Open Character Studio' }).evaluate(el => el === document.activeElement), true);
  await pad(0, 0);
  await pad(14, 1); // D-pad left from Continue to Cancel.
  assert.equal(await modal.getByRole('button',{ name:'Cancel' }).evaluate(el => el === document.activeElement), true);
  await pad(14, 0);
  await page.evaluate(() => window.testPad.axes[2] = 1);
  await page.waitForTimeout(240);
  await page.evaluate(() => window.testPad.axes[2] = 0);
  assert.equal(await modal.getByRole('button',{ name:'Open Character Studio' }).evaluate(el => el === document.activeElement), true);
  await pad(1, 1); // B cancels regardless of focus.
  await modal.waitFor({ state:'hidden' });
  await pad(1, 0);
  assert.ok(await trigger.evaluate(el => el === document.activeElement));
  assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY), snapshot);
  await page.keyboard.press('Enter');
  await modal.waitFor();
  await page.keyboard.press('Tab');
  assert.ok(await modal.getByRole('button', { name: 'Cancel' }).evaluate(el => el === document.activeElement));
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await pad(0, 1);
  await modal.waitFor();
  await pad(0, 0);
  await pad(0, 1);
  await studio.waitFor();
  await pad(0, 0);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), SAVE_KEY), snapshot, 'opening Character Studio does not overwrite the career');
  assert.deepEqual(errors, []);
  assert.deepEqual(native, []);
  console.log('PASS: synthetic Xbox A opens the New Game dialog; held A cannot activate it; D-pad and right stick move focus; Enter/Tab/Escape work; B cancels and restores focus; a fresh second A reaches actual Character Studio. Save bytes unchanged, no browser-native dialog.');
} finally {
  await browser.close();
}
