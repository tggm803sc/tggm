import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const port = server.httpServer.address().port;
  const origin = 'http://127.0.0.1:' + port;
  browser = await chromium.launch({ headless: true, args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  ] });
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('body.ready').waitFor({ timeout: 60_000 });
  await page.locator('.mode-btn[data-mode=film]').click();
  const panel = page.locator('#mode-panel');
  await panel.getByRole('button', { name: /Add shot/ }).first().click();
  await panel.getByRole('button', { name: /Caption and Credits/ }).click();
  const modal = page.getByRole('dialog', { name: 'Caption and Credits Studio' });
  await modal.getByLabel('Caption starts in shot (seconds)').fill('0.100');
  await modal.getByLabel('Caption ends in shot (seconds)').fill('0.500');
  await modal.getByLabel('Caption text').fill('[Rain on the window]');
  await modal.getByRole('button', { name: 'Add caption', exact: true }).click();
  await modal.getByRole('status').filter({ hasText: 'Caption added to the edit.' }).waitFor();
  await modal.getByLabel('Credit role').fill('Sound');
  await modal.getByLabel('Credit name').fill('Synthetic Test Crew');
  await modal.getByRole('button', { name: 'Add credit', exact: true }).click();
  await modal.getByRole('status').filter({ hasText: 'Credit added to the edit.' }).waitFor();
  const getDownload = async (label) => {
    const [download] = await Promise.all([page.waitForEvent('download'), modal.getByRole('button', { name: label, exact: true }).click()]);
    return { name: download.suggestedFilename(), text: await readFile(await download.path(), 'utf8') };
  };
  const vtt = await getDownload('Export WebVTT');
  assert.ok(vtt.name.endsWith('.vtt'));
  assert.match(vtt.text, /^WEBVTT\n\n\d\d:\d\d:\d\d\.\d{3} --> \d\d:\d\d:\d\d\.\d{3}\n\[Rain on the window\]\n$/);
  const credits = await getDownload('Export credits text');
  assert.match(credits.name, /-credits\.txt$/);
  assert.ok(credits.text.includes('Sound — Synthetic Test Crew'));
  await modal.getByRole('button', { name: 'Close caption studio', exact: true }).click();
  await panel.getByRole('button', { name: /Caption and Credits/ }).click();
  await modal.getByRole('list', { name: 'Authored captions' }).getByText('[Rain on the window]', { exact: false }).waitFor();
  await modal.getByRole('list', { name: 'Authored credits' }).getByText('Sound — Synthetic Test Crew').waitFor();
  assert.deepEqual(errors, []);
  console.log('Real Film workspace Output: authored shot caption and named credit; exported WebVTT and credit sidecars; reopened the same edit.');
} finally {
  if (browser) await browser.close();
  await server.close();
}
