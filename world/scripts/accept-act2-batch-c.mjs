import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const world = new URL(process.argv[2] || 'http://127.0.0.1:43826/world.html');
assert.equal(world.protocol, 'http:');
assert.equal(world.hostname, '127.0.0.1', 'Exercise disposable loopback builds only');
const browser = await chromium.launch({
  chromiumSandbox: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
try {
  const context = await browser.newContext({
    viewport: { width: 900, height: 650 }, reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: true,
  });
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    return target.origin === world.origin || ['data:', 'blob:'].includes(target.protocol) ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => { pageErrors.push(error.message); console.error(error.message); });
  page.setDefaultTimeout(45000);
  const button = (name, at = page) => at.getByRole('button', { name, exact: typeof name === 'string' }).first();

  async function ready() {
    await page.waitForFunction(() => Boolean(window.__TGG_WORLD__?.save?.profile), null, { timeout: 90000 });
    await page.evaluate(() => window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low', { silent: true }));
  }
  async function resume() {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button(/^continue(?:\s|$)/i).click();
    await ready();
  }
  async function culture(name) {
    await button(/^Phone(?:, [0-9]+ unread)?$/).click();
    const phone = page.getByRole('dialog', { name: 'Phone' });
    const home = button('Phone home', phone);
    await home.click();
    await button('Culture', phone).click();
    await button(name, phone).click();
  }
  async function stage(scene, x, z, heading) {
    await page.evaluate(({ scene, x, z, heading }) => {
      const game = window.__TGG_WORLD__;
      game.session.enterScene(scene, { spawn: { x, z, heading } });
      game.session.debugSetHour(12);
    }, { scene, x, z, heading });
  }

  await page.goto(world.href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'fake-regular-career'));
  await button(/^start a new life/i).click();
  await page.getByLabel('Character name').fill('Batch C Disposable');
  await button(/^continue$/i).click();
  await page.locator('.w-card-choice').first().click();
  await button(/^continue$/i).click();
  await button(/^continue$/i).click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await button(/^continue$/i).click();
  await button(/^start career$/i).click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().press('Enter');
  await ready();
  await resume();
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.profile.name), 'Batch C Disposable');
  console.log('Disposable New Life → Continue');

  // Start a local outdoor set at the court forecourt without driving the full
  // campaign. Camera, recording and share are regular keyboard/mouse inputs.
  await stage('scene-neighborhood', 51, 23, Math.PI / 2);
  await culture('Open Film Director');
  const director = page.locator('[data-act2-director]');
  await director.waitFor();
  await director.getByLabel('Take title').click();
  await director.getByLabel('Take title').fill('Carolina Take');
  console.log('Director opened and controls receive pointer input');
  await director.getByLabel('Camera move').selectOption('crane');
  await button('Roll Take', director).click();
  await page.waitForFunction(() => document.querySelector('[data-act2-director] progress')?.value > 440);
  await director.getByLabel('Camera move').selectOption('dolly-in');
  const light = director.getByLabel('Lighting');
  const altLight = await light.locator('option').nth(1).getAttribute('value');
  await light.selectOption(altLight);
  await page.waitForFunction(() => document.querySelector('[data-act2-director] progress')?.value > 1250);
  await button('Cut / Stop', director).click();

  const [replayDownload] = await Promise.all([
    page.waitForEvent('download'), button('Download Replay', director).click(),
  ]);
  assert.match(replayDownload.suggestedFilename(), /carolina-take\.tgg-replay\.json$/);
  const replay = JSON.parse(await readFile(await replayDownload.path(), 'utf8'));
  assert.equal(replay.title, 'Carolina Take');
  assert.ok(replay.cues.some(cue => cue.shot === 'crane'));
  assert.ok(replay.cues.some(cue => cue.shot === 'dolly-in' && cue.lighting === altLight));
  await button('Replay Take', director).click();
  await director.getByRole('status').filter({ hasText: 'Replay complete.' }).waitFor();
  // Exercise actual Chromium canvas capture, not just the exported JSON.
  const [videoDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 45000 }), button('Export Video', director).click(),
  ]);
  const video = await readFile(await videoDownload.path());
  assert.ok(video.length > 1024, 'video contains rendered frames');
  assert.match(videoDownload.suggestedFilename(), /\.(webm|mp4)$/);
  await button('Post to TGG Gram', director).click();
  await director.getByRole('status').filter({ hasText: 'posted' }).waitFor();
  await button('Exit Director', director).click();
  console.log('Hollywood Director: crane to dolly, lighting, playback, JSON replay and video download');

  await culture('Open TGG Gram');
  const gram = page.locator('.tgg-gram[open]');
  await gram.getByText('Carolina Take', { exact: true }).waitFor();
  await button('Play storyboard', gram).click();
  await button('Pause clip', gram).waitFor();
  const fan = gram.locator('[data-clip-id="fan-chester"]');
  await button('Play fan clip', fan).click();
  const hype = fan.locator('[data-reaction="hype"]');
  await hype.click();
  assert.equal(await hype.getAttribute('aria-pressed'), 'true');
  await button('Close', gram).click();
  await resume();
  await culture('Open TGG Gram');
  await gram.getByText('Carolina Take', { exact: true }).waitFor();
  assert.equal(await hype.getAttribute('aria-pressed'), 'true');
  await button('Close', gram).click();
  console.log('TGG Gram: fan clip, hype and shared take survive Continue');

  await culture('Open TGG Live Radio');
  const radio = page.getByRole('dialog', { name: 'TGG Live Radio' });
  await button('Charlotte 104.5 FM', radio).click();
  await button('Listen live', radio).click();
  await radio.getByText('ON AIR · listening', { exact: true }).waitFor();
  const radioTrack = radio.locator('.act2-radio-track');
  const firstTrack = await radioTrack.textContent();
  await page.waitForFunction(title => document.querySelector('.act2-radio-track')?.textContent !== title,
    firstTrack, { timeout: 25000 });
  await button('Send hype', radio).click();
  await button('Hype sent', radio).waitFor();
  await button('Close live radio', radio).click();
  console.log('Radio: switched stations, listened to original audio, observed a track change, and sent hype');

  async function cypher({ scene, x, z, heading, label, dialog }) {
    await stage(scene, x, z, heading);
    const prompt = page.locator('.w-prompt-label').filter({ hasText: label });
    await page.keyboard.down('w');
    try { await prompt.waitFor({ timeout: 30000 }); }
    finally { await page.keyboard.up('w'); }
    await page.keyboard.press('e', { delay: 100 });
    const panel = page.getByRole('dialog', { name: dialog });
    await panel.waitFor();
    await button('Start battle', panel).click();
    // Tap lit cues through DOM input on the same animation clock. This
    // exercises the ordinary rhythm input, not the private scoring state.
    await page.evaluate(() => {
      const stage = document.querySelector('.act2-radio-overlay');
      const struck = new WeakSet();
      const update = () => {
        if (!stage?.isConnected) return;
        const cue = stage.querySelector('.act2-radio-cue[data-active="true"]');
        if (cue && !struck.has(cue)) {
          struck.add(cue);
          stage.querySelector(`[data-cypher-token="${cue.dataset.token}"]`)?.click();
        }
        requestAnimationFrame(update);
      };
      requestAnimationFrame(update);
    });
    for (let verse = 0; verse < 3; verse++) {
      await panel.locator('[data-cypher-response]').first().click({ timeout: 30000 });
    }
    await panel.getByRole('status').filter({ hasText: 'Battle saved' }).waitFor();
    await button('Leave cypher', panel).click();
  }

  const beforeBattles = await page.evaluate(() => window.__TGG_WORLD__.save.world.act2Radio);
  await cypher({ scene: 'scene-neighborhood', x: 54, z: 17.9, heading: 0, label: 'Chester Park Cypher', dialog: 'Chester Street Cypher' });
  await cypher({ scene: 'scene-district', x: -86, z: 23, heading: Math.PI / 2, label: 'Charlotte West End Cypher', dialog: 'Charlotte Street Cypher' });
  const afterBattles = await page.evaluate(() => window.__TGG_WORLD__.save.world.act2Radio);
  assert.equal(afterBattles.station, 'charlotte');
  assert.ok(beforeBattles.hype > 0);
  for (const city of ['chester', 'charlotte']) {
    assert.equal(afterBattles.cities[city].plays, 1, 'one completed battle in each city');
    assert.ok(afterBattles.cities[city].best > 22, 'timed bars scored beyond reply-only points');
  }
  await resume();
  assert.deepEqual(await page.evaluate(() => window.__TGG_WORLD__.save.world.act2Radio), afterBattles);
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'fake-regular-career');
  assert.deepEqual(pageErrors, [], 'uncaught browser errors');
  console.log('Chester and Charlotte: normal walking approaches, finished battles, separately scoped career persistence');
} finally {
  await browser.close();
}
