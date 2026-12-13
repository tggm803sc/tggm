// Integration-only: real World source scene plus a loopback-only private controller fixture.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createPrivateControllerRelay } from '../server/lib/private-controller-relay.mjs';

const origin = 'http://127.0.0.1:4197';
const identities = new Map([
  ['qa-host', 'controller:host'],
  ['qa-pad', 'controller:pad'],
]);
const relay = createPrivateControllerRelay({
  appOrigin: origin,
  authenticate(req) {
    const sessionId = req.headers.cookie?.match(/(?:^|; )integration-fixture=(qa-host|qa-pad)(?:;|$)/)?.[1];
    if (!identities.has(sessionId)) return null;
    return { privateIngress: true, active: true, revoked: false, subject: 'integration-test',
      sessionId, scopes: [identities.get(sessionId)], expiresAt: Date.now() + 60000 };
  },
});
const server = await createServer({
  server: { host: '127.0.0.1', port: 4197, strictPort: true },
  plugins: [{
    name: 'integration-loopback-only',
    configureServer(vite) {
      vite.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/__tgg/controller/')) {
          void relay(req, res, req.url.split('?')[0]).catch(() => {
            if (!res.headersSent) res.writeHead(500);
            res.end();
          });
          return;
        }
        if (req.url === '/integration-phone-fixture') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
            <body><main></main><script type="module">
            import { mountPrivateController } from '/src/world/game/private-controller-panel.mjs';
            mountPrivateController(document.querySelector('main'), 'pad');
            </script></body></html>`);
          return;
        }
        next();
      });
    },
  }],
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const tv = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const [context, value] of [[tv,'qa-host'],[mobile,'qa-pad']]) {
    await context.addCookies([{ name: 'integration-fixture', value, url: origin, httpOnly: true, sameSite: 'Strict' }]);
  }
  const host = await tv.newPage();
  const phone = await mobile.newPage();
  host.setDefaultTimeout(90000);
  phone.setDefaultTimeout(30000);
  await host.goto(origin + '/world.html?controls=tv', { waitUntil: 'domcontentloaded' });
  const menu = name => host.getByRole('button', { name }).first();
  const next = () => menu(/^continue$/i).click();
  await menu(/^start a new life/i).click();
  await host.getByLabel('Character name').first().fill('Integration Fixture');
  await next();
  await host.locator('.w-card-choice').first().click();
  await next(); await next();
  await host.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await menu(/^start career$/i).click();
  await host.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await host.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await host.waitForFunction(() => {
    const world = window.__TGG_WORLD__;
    return world?.session.debugBody().visibleSkinnedMeshes > 0 &&
      /OK.*get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent || '');
  }, null, {timeout:90000});
  const snapshot = page => page.evaluate(() => {
    const world = window.__TGG_WORLD__;
    return { wake: world.save.world.entry.movingDay.done.filter(x => x === 'wake').length,
      body: world.session.debugBody().rx, player: world.session.debugPose().player,
      cinematic: world.session.cinematicActive };
  });
  const before = await snapshot(host);
  assert.ok(before.body < -1.5 && before.wake === 0);
  await host.evaluate(async () => {
    const { mountPrivateController } = await import('/src/world/game/private-controller-panel.mjs');
    const panel = document.createElement('aside');
    panel.style.cssText = 'position:fixed;z-index:9999;left:0;top:0;background:#fff;color:#000';
    document.body.append(panel);
    mountPrivateController(panel, 'host');
  });
  await phone.goto(origin + '/integration-phone-fixture');
  await host.getByRole('button', { name: 'Start phone pairing' }).click();
  const output = host.locator('aside output');
  await output.waitFor({state:'visible'});
  const code = await output.textContent();
  assert.ok(/^[a-f0-9]{20}$/.test(code));
  await phone.getByLabel('Private pairing code').fill(code);
  await phone.getByRole('button', { name: 'Join phone controller' }).tap();
  await host.getByRole('status').getByText('Phone controller connected.').waitFor();
  assert.equal((await snapshot(host)).wake, 0, 'pairing alone must not wake the career');
  await phone.getByRole('button', { name: 'Interact', exact: true }).tap();
  await host.waitForFunction(() => {
    const w = window.__TGG_WORLD__;
    return w.save.world.entry.movingDay.done.includes('wake') && !w.session.cinematicActive;
  });
  const after = await snapshot(host);
  assert.ok(Math.abs(after.body) < 0.01 && after.wake === 1);
  assert.deepEqual([after.player.x, after.player.z], [before.player.x, before.player.z]);
  await host.getByRole('button', { name: 'Stop phone controller' }).click();
  await phone.getByRole('status').getByText('Controller disconnected. Ask the host for a new code.').waitFor();
  // A fixture panel is not part of TV focus navigation. Blur it, then exercise real TV movement.
  await host.evaluate(() => document.activeElement?.blur());
  await host.keyboard.down('ArrowUp');
  try {
    await host.waitForFunction(({x,z}) => {
      const p = window.__TGG_WORLD__.session.debugPose().player;
      return Math.hypot(p.x - x, p.z - z) > .22;
    }, after.player, {timeout:30000});
  } finally {
    await host.keyboard.up('ArrowUp');
  }
  assert.equal((await snapshot(host)).wake, 1);
  console.log('PASS real stacked TV-mode game: horizontal new career, authenticated fixture phone ACT wakes once, unchanged spawn, revoke, TV D-pad movement.');
} finally {
  await browser?.close();
  await server.close();
}
