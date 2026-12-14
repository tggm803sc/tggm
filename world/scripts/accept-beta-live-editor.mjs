import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const address = process.argv[2] || 'http://127.0.0.1:4187/game-studio/index.html';
const browser = await chromium.launch({
  args: ['--single-process', '--no-zygote', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 820 } });
page.setDefaultTimeout(45000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(address, { waitUntil: 'domcontentloaded' });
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

  await game.locator('body').evaluate(() => window.__TGG_WORLD__.session.enterScene('scene-corridor'));
  const before = await game.locator('body').evaluate(() => ({url:location.href, pos:window.__TGG_WORLD__.session.betaReadout(), save:localStorage.getItem('tgg-world:saves:v1')}));
  await page.getByRole('button', {name:'Compare with haze'}).click();
  await page.getByText('Haze comparison applied live.', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Show clearer signs'}).click();
  await page.getByText('Clearer signs applied live.', {exact:true}).waitFor();
  for (const [button, message] of [
    ['Taller roadside pines', 'Roadside pines changed live.'],
    ['Cooler streetlamps', 'Streetlamps changed live.'],
    ['Brick-colored store', 'Store facade changed live.'],
    ['Reset live edits', 'Original graphics restored.'],
  ]) {
    await page.getByRole('button', {name:button}).click();
    await page.getByText(message, {exact:true}).waitFor();
  }
  const after = await game.locator('body').evaluate(() => ({url:location.href, pos:window.__TGG_WORLD__.session.betaReadout(), save:localStorage.getItem('tgg-world:saves:v1')}));
  assert.equal(after.pos.scene,'scene-corridor');
  assert.deepEqual(after,before);
  assert.deepEqual(errors,[]);
  console.log('PASS: real embedded game acknowledged all four live editor tools and reset; scene, URL and live-save sentinel unchanged.');
} finally { await browser.close(); }
