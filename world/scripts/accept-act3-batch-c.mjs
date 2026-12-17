import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { exerciseStream } from './accept-act3-stream.mjs';
import { exerciseFestival } from './accept-act3-festival.mjs';
import { exerciseDynasty } from './accept-act3-dynasty.mjs';

const entry = new URL(process.argv[2] || 'http://127.0.0.1:48753/world.html');
assert.equal(entry.protocol, 'http:');
assert.equal(entry.hostname, '127.0.0.1', 'Run in an isolated loopback career only.');
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROMIUM || process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const receipt = [];
const failures = [];
const cases = [['stream', 'TGG Stream', exerciseStream], ['festival', 'TGG Fest', exerciseFestival], ['dynasty', 'Dynasty', exerciseDynasty]];
const pick = process.argv.slice(3);
assert.ok(pick.every(key => cases.some(([id]) => id === key)), 'Unknown Batch C exercise.');
const selected = pick.length ? cases.filter(([id]) => pick.includes(id)) : cases;
try {
  for (const [, name, exercise] of selected) {
    const context = await browser.newContext({ viewport: { width: 1120, height: 760 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const blocked = [], errors = [];
    try {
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
      const character = ('Batch C ' + name).slice(0,24);
      const ready = async (expected = character) => {
        await page.waitForFunction(name => window.__TGG_WORLD__?.save?.profile?.name === name && Boolean(window.__TGG_WORLD__.session), expected);
        await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low', { silent: true }));
      };
      await page.goto(entry.href, { waitUntil: 'domcontentloaded' });
      await button(/^(new game|start a new life)\b/i).click();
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
      const resume = async (expected = character) => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await button(/^continue\b/i).click();
        await ready(expected);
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
          const panel = phone.locator(`.w-phone-shell[data-app="${app}"]`);
          if (await panel.count()) return;
          const goHome = phone.getByRole('button', { name: 'Back to phone home' });
          if (await goHome.isVisible()) await goHome.click();
          if (app !== 'home') await phone.locator(`button.w-home-app[data-app="${app}"]`).first().click();
          await panel.waitFor();
        }
      };
      // Fixture prerequisites live only under the disposable build key after a
      // normal New Life. Approval, gameplay, payout and Continue use the UI.
      const seed = async (fixture) => {
        await page.evaluate((fixture) => {
          const key = 'tgg-world:qa:act3-batch-c:saves:v1';
          const data = JSON.parse(localStorage.getItem(key));
          if (!data?.slots?.[0]) throw new Error('Start with a real career in the Act III QA build.');
          const slot = data.slots[0];
          Object.assign(slot.world, fixture.world || {});
          Object.assign(slot.profile, fixture.profile || {});
          if (fixture.progress) Object.assign(slot.progress, fixture.progress);
          slot.revision += 100; // An orderly unload cannot overwrite the fixture.
          localStorage.setItem(key, JSON.stringify(data));
        }, fixture);
        await resume();
      };
      const evidence = await exercise({ page, openPhone, resume, stage, seed, character, ready });
      assert.deepEqual(errors, [], name + ' uncaught browser errors');
      assert.deepEqual(blocked, [], name + ' external request attempts');
      receipt.push(evidence);
      console.log(evidence);
    } catch (error) {
      console.error(name + ' failed:', error, 'Browser errors:', errors, 'Blocked requests:', blocked);
      failures.push(error);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (failures.length) throw new AggregateError(failures, 'One or more Act III browser exercises failed.');
assert.equal(receipt.length, selected.length);
