import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const origin = new URL(process.argv[2] || 'http://127.0.0.1:4190').origin;
const beforePath = '/studio-2027-59b5bf1-20261214224908/game-studio/index.html';
const afterPath = '/studio-2027-a128a72-20261214232255/game-studio/index.html';
const address = origin + beforePath;
let released = false;
const browser = await chromium.launch({
  args: ['--single-process', '--no-zygote', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 820 } });
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.route(url => url.origin === origin && (url.pathname.startsWith('/beta-') || url.pathname.startsWith('/studio-2027-')), async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/beta-driving-f76e1b6/game-studio/index.html') {
      return route.fulfill({ contentType:'text/html', body:`<!doctype html><script>location.replace("${released ? afterPath : beforePath}")</script>` });
    }
    const version = /^\/(studio-2027-(?:59b5bf1|a128a72)-\d{14})\//.exec(url.pathname);
    if (!version) return route.continue();
    const newer = version[1].includes('a128a72');
    url.pathname = url.pathname.slice(version[0].length - 1);
    if (url.pathname === '/tgg-preview-build.json') {
      return route.fulfill({json:{commit:(newer?'b':'a').repeat(40),run:newer?102:101}});
    }
    return route.fulfill({response:await route.fetch({url:url.href})});
  });
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  const build = page.locator('[data-qa-preview-build]');
  assert.equal(await build.textContent(),'Not reported','does not guess a commit from the versioned path');
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'beta-room-must-not-touch'));
  await page.getByRole('button', { name: 'Open disposable game' }).click();
  const game = page.frameLocator('iframe[title="TGG World beta gameplay"]');
  await game.getByRole('button', { name: /^start a new life/i }).evaluate(x => x.click());
  const click = name => game.getByRole('button', { name }).first().evaluate(x => x.click());
  await game.getByLabel('Character name').fill('Beta Room QA');
  await click(/^continue$/i);
  await game.locator('.w-card-choice').first().evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^start career$/i);
  await game.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x => x.click());


  await game.locator('body').evaluate(() => {
    const session = window.__TGG_WORLD__.session;
    session.enterScene('scene-corridor');
    session.debugEnterVehicle('driver');
  });
  const frame = await page.locator('iframe').elementHandle().then(el => el.contentFrame());
  await frame.waitForFunction(() => window.__TGG_WORLD__?.session?.betaParkedForUpdate());
  const original = await frame.evaluate(() => window.__TGG_WORLD__.session.worldPosition());
  assert.equal(original?.mode,'vehicle');
  assert.equal(original?.sceneId,'scene-corridor');
  await page.getByRole('button',{name:'Hand over game controls'}).click();
  await page.getByText(/Handoff active/).first().waitFor();
  released = true;
  await page.getByText(/Update ready. Waiting for the truck/).waitFor();
  assert.equal(new URL(page.url()).pathname,beforePath);
  assert.equal(await build.textContent(),'a'.repeat(40),'shows the verified current manifest, not the waiting replacement');
  await page.getByRole('button',{name:'Take back controls'}).click();
  await page.waitForURL(url => url.pathname === afterPath);
  const resumedHandle = await page.locator('iframe').elementHandle();
  const resumedFrame = await resumedHandle.contentFrame();
  await resumedFrame.waitForFunction(() => window.__TGG_WORLD__?.session?.worldPosition()?.mode === 'vehicle');
  const resumed = await resumedFrame.evaluate(() => window.__TGG_WORLD__.session.worldPosition());
  assert.equal(resumed.sceneId,original.sceneId);
  assert.deepEqual(resumed.vehicle,original.vehicle);
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'beta-room-must-not-touch');
  assert.deepEqual(errors,[]);
  console.log('PASS: authorized update held during handoff, then checkpointed and resumed the same parked vehicle and unchanged live save.');
} finally { await browser.close(); }
