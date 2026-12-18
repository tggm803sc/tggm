import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { exerciseGoldlineCircuit } from './accept-goldline-circuit.mjs';
import { exerciseRaces } from './accept-batchb-races.mjs';
import { exerciseConvoy } from './accept-batchb-convoy.mjs';
import { exerciseStorefront } from './accept-batchb-storefront.mjs';

const entry = new URL(process.argv[2] || 'http://127.0.0.1:48742/world.html');
assert.equal(entry.protocol, 'http:');
assert.equal(entry.hostname, '127.0.0.1', 'Run in an isolated loopback career only.');
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROMIUM || process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const receipt = [];
const cases = [['races', 'Rival races', exerciseRaces], ['convoy', 'Tape convoy', exerciseConvoy], ['storefront', 'Storefront empire', exerciseStorefront], ['circuit', 'Goldline Circuit', exerciseGoldlineCircuit]];
const pick = process.argv.slice(3);
assert.ok(pick.every(key => cases.some(([id]) => id === key)), 'Unknown Batch B exercise.');
const selected = pick.length ? cases.filter(([id]) => pick.includes(id)) : cases.filter(([id]) => id !== 'circuit');
try {
  for (const [, name, exercise] of selected) {
    const context = await browser.newContext({ viewport: { width: 1120, height: 760 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
      const blocked = [], errors = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === entry.origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
        blocked.push(url.origin);
        return route.abort();
      });
      console.log('Checking ' + name + ' in a fresh career…');
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(75_000);
      const button = name => page.getByRole('button', { name }).first();
      const next = () => button(/^continue$/i).click();
      const character = ('Batch B ' + name).slice(0,24);
      const ready = async () => {
        await page.waitForFunction(name => window.__TGG_WORLD__?.save?.profile?.name === name && Boolean(window.__TGG_WORLD__.session), character);
        await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low', { silent: true }));
      };
      await page.goto(entry.href, { waitUntil: 'domcontentloaded' });
      await button(/^start a new life/i).click();
      await page.getByLabel('Character name').first().fill(character);
      await next();
      await page.locator('.w-card-choice').first().click();
      await next();
      await next();
      await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
      await next();
      await button(/^start career$/i).click();
      await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
      await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
      await ready();
      const resume = async () => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await button(/^continue\b/i).click();
        await ready();
      };
      // Only disposable setup: no debug assistance is used for a tested action.
      const stage = ({ scene, spawn, hour, day, cash } = {}) => page.evaluate(({ scene, spawn, hour, day, cash }) => {
        const { session } = window.__TGG_WORLD__;
        if (scene) session.enterScene(scene, { spawn });
        if (Number.isFinite(hour)) session.debugSetHour(hour);
        if (Number.isFinite(day)) session.debugSetDay(day);
        if (Number.isFinite(cash)) window.__TGG_WORLD__.save.profile.cash = cash;
      }, { scene, spawn, hour, day, cash });
      const openPhone = async (app) => {
        if (!(await page.getByRole('dialog', { name: 'Phone', exact: true }).isVisible())) await page.keyboard.press('p');
        const phone = page.getByRole('dialog', { name: 'Phone', exact: true });
        await phone.waitFor();
        if (app) {
          // The phone's existing navigation is opened in an otherwise normal
          // game session; downstream interactions use visible Playwright input.
          await page.evaluate(id => window.__TGG_WORLD__.hud.togglePhone(true, id), app);
        }
      };
      const evidence = await exercise({ page, openPhone, resume, stage });
      assert.deepEqual(errors, [], name + ' uncaught browser errors');
      assert.deepEqual(blocked, [], name + ' external request attempts');
      receipt.push(evidence);
      console.log(evidence);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
assert.equal(receipt.length, selected.length);
