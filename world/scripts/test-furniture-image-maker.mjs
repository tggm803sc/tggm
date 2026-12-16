import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true } });
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-webgl'] });
  try {
    const page = await browser.newPage({ ...devices['Pixel 7'], acceptDownloads: true });
    const errors = [];
    const external = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => { if (!request.url().startsWith(origin)) external.push(request.url()); });
    await page.route('**/builder-api/**', (route) => route.fulfill({ status: 503, body: '{}' }));
    await page.addInitScript(() => localStorage.setItem('tgg-world:saves:v1', 'disposable-career-sentinel'));
    await page.goto(new URL('builder.html#furniture-image-maker', origin).href);
    const form = page.locator('#furniture-image-maker');
    const status = form.locator('[role="status"]');
    await status.filter({ hasText: 'Lounge chair' }).waitFor();
    await form.getByLabel('Find furniture').fill('writing desk');
    await form.getByLabel('Catalog item').selectOption('kit-modern-desk-1');
    const canvas = form.locator('canvas');
    const initialPng = await canvas.evaluate((e) => e.toDataURL());
    assert.equal(await canvas.evaluate((e) => e.getContext('2d').getImageData(0, 0, 1, 1).data[3]), 0, 'product image corner is transparent');
    assert.ok(await canvas.evaluate((e) => e.getContext('2d').getImageData(0, 0, e.width, e.height).data.some((n, i) => i % 4 === 3 && n === 255)), 'product image is not blank');
    await form.getByRole('button', { name: 'Generate image' }).click();
    assert.equal(await canvas.evaluate((e) => e.toDataURL()), initialPng, 'repeat rendering is stable in this browser');

    const dl = async (name) => {
      const downloading = page.waitForEvent('download');
      await form.getByRole('button', { name }).click();
      const download = await downloading;
      return [download.suggestedFilename(), await readFile(await download.path())];
    };
    const [file, png] = await dl('Download PNG');
    assert.equal(file, 'tgg-kit-modern-desk-1-product-catalog.png');
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [900, 720]);
    const [refFile, ref] = await dl('Download asset reference');
    assert.equal(refFile, 'tgg-kit-modern-desk-1-product-catalog.json');
    assert.equal(JSON.parse(ref).catalogId, 'kit-modern-desk-1');
    assert.equal(JSON.parse(ref).gamePlacement, false);
    await form.getByLabel('Output style').selectOption('blueprint');
    await form.getByLabel('View', { exact: true }).selectOption('top');
    assert.notEqual(await canvas.evaluate((e) => e.toDataURL()), initialPng);
    assert.equal(await canvas.evaluate((e) => e.getContext('2d').getImageData(0, 0, 1, 1).data[3]), 255, 'blueprint has a background');
    await form.getByLabel('Model type').selectOption('bench');
    await form.getByLabel('Model finish').selectOption('slate');
    await form.getByLabel('Compact size').check();
    const [modelName, glb] = await dl('Generate and download GLB');
    assert.equal(modelName, 'tgg-bench-slate-compact.glb');
    assert.equal(glb.toString('ascii',0,4),'glTF');
    assert.equal(glb.readUInt32LE(4),2);
    assert.equal(glb.readUInt32LE(8),glb.length);
    const json = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)).trim());
    assert.equal(json.nodes.find(n=>n.extras?.kind==='bench').extras.units,'meters');
    assert.ok(json.meshes.length>=2);
    assert.ok(json.buffers.every(buffer=>!buffer.uri),'no external geometry URI');
    await form.getByLabel('Find furniture').fill('no matching catalog item');
    assert.equal(await form.getByRole('button', { name: 'Download PNG' }).isDisabled(), true);
    assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'disposable-career-sentinel');
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    console.log('Builder: emulated Android touch viewport, WebGL disabled, offline Builder API; repeatable transparent PNG, blueprint, correct receipt and untouched save.');
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
