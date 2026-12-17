import assert from 'node:assert/strict';
import { mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { createEngine } from '../tools/tgg-browser/src/engine.mjs';

const data = await realpath(await mkdtemp(join(tmpdir(), 'tgg-browser-view-fixture-')));
const vite = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false } });
let engine;
try {
  await vite.listen();
  const { port } = vite.httpServer.address();
  const origin = 'http://127.0.0.1:' + port;
  engine = await createEngine({ evidenceDir: data });
  for (const viewport of ['desktop', 'pixel7']) {
    const s = await engine.session({ name: viewport, viewport });
    try {
      await s.context.route('**/*', route => new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort());
      await s.context.addInitScript(() => {
        // Observe, but don't touch the existing Studio's pre-existing storage keys.
        window.tggFixtureStorageCalls = [];
        for (const method of ['setItem', 'removeItem', 'clear']) {
          const original = Storage.prototype[method];
          Storage.prototype[method] = function (...args) {
            window.tggFixtureStorageCalls.push(method);
            return original.apply(this, args);
          };
        }
      });
      assert.equal((await s.goto(origin + '/game-studio/index.html')).status, 200);
      const locator = x => s.page.locator('#browser-view-' + x);
      const control = (role, action) => s.page.locator('[data-browser-view-role="' + role + '"][data-browser-view-action="' + action + '"]');
      await s.page.waitForFunction(() => document.querySelector('#browser-view-status').textContent === 'No preview opened.');
      const storageBefore = await s.evaluate(() => tggFixtureStorageCalls.length);
      await locator('start').click();
      await control('guest', 'lamp').waitFor();
      assert.equal(await control('guest','lamp').isDisabled(), true);
      await locator('offer').click();
      assert.equal(await control('guest','lamp').isDisabled(), true);
      assert.match(await locator('status').innerText(), /Waiting for the guest/);
      await locator('accept').click();
      assert.equal(await control('owner','lamp').isDisabled(), true);
      await control('guest','lamp').click();
      assert.equal(await locator('guest-lamp').innerText(), 'Lamp on');
      assert.equal(await locator('owner-lamp').innerText(), 'Lamp on');
      await control('guest','checks').click();
      assert.equal(await locator('owner-checks').isVisible(), true);
      assert.equal(await locator('guest-checks').isVisible(), true);
      await locator('take-back').click();
      assert.equal(await control('guest','desk').isDisabled(), true);
      await control('owner','desk').click();
      assert.equal(await locator('guest-page').isVisible(), true);
      assert.equal(await locator('accept').isDisabled(), true);
      await locator('stop').click();
      assert.equal(await locator('demo').isVisible(), false);
      await locator('start').click();
      assert.equal(await locator('owner-lamp').innerText(), 'Lamp off');
      await locator('offer').click();
      await locator('accept').click();
      // Simulated lifecycle event, using the real Studio module's event listener.
      await s.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
      assert.equal(await locator('demo').isVisible(), false);
      assert.equal(await s.evaluate(() => tggFixtureStorageCalls.length), storageBefore);
      assert.equal(s.page.url(), origin + '/game-studio/index.html');
      assert.equal(s.evidence().pageErrors.length, 0);
      console.log(viewport + ': existing Studio entry, owner/guest handoff, synced lamp and checks, Take Back, Stop/reset, pagehide, no navigation or storage writes');
    } finally { await s.close(); }
  }
} finally {
  try { await engine?.close(); } finally { await vite.close(); }
}
