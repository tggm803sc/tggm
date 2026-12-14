import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { poseToClip } from '../../src/character/rig.js';
import { motionTakeReceipt } from '../../src/anim/motion-take-receipt.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const address = server.httpServer.address();
const origin = 'http://127.0.0.1:' + address.port;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 412, height: 820 }, isMobile: true, hasTouch: true });
  const outgoing = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    outgoing.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => {
    window.testCameraCalls = 0;
    if (navigator.mediaDevices) Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => { window.testCameraCalls++; return Promise.reject(new Error('Camera must remain unused')); },
    });
  });
  const clip = poseToClip({ id: 'private-rig-do-not-export' }, [
    { t: 0, quat: { Hips: [0, 0, 0, 1] } },
    { t: 0.6, quat: { Hips: [0, 0, 0, 1] } },
  ], { fps: 30, name: 'private take name' });
  clip.id = 'clip-browser-fixture';
  const receipt = JSON.stringify(motionTakeReceipt(clip));
  await page.goto(origin + '/animators-supervisor/index.html');
  const input = page.getByRole('textbox', { name: 'Motion take receipt JSON' });
  const add = page.getByRole('button', { name: 'Add motion take' });
  await input.fill(JSON.stringify({ ...motionTakeReceipt(clip), sourceFileName: 'private.mp4' }));
  await add.tap();
  await page.locator('#motion-take-message').filter({ hasText: 'Use the metadata receipt' }).waitFor();
  await input.fill(receipt);
  await add.tap();
  await page.locator('#motion-take-list').filter({ hasText: 'clip-browser-fixture' }).waitFor();
  await page.getByRole('button', { name: 'Link take', exact: true }).tap();
  await page.locator('#review-motion-take').filter({ hasText: 'Linked motion take: clip-browser-fixture' }).waitFor();
  await page.getByRole('button', { name: 'Approve reviewed shot' }).tap();
  await page.locator('#review-message').filter({ hasText: 'Approval blocked:' }).waitFor();
  await page.reload();
  await page.locator('#motion-take-list').filter({ hasText: 'clip-browser-fixture' }).waitFor();
  await page.locator('#review-motion-take').filter({ hasText: 'Linked motion take: clip-browser-fixture' }).waitFor();
  assert.equal(await page.evaluate(() => window.testCameraCalls), 0);
  assert.deepEqual(outgoing, []);
  assert.deepEqual(errors, []);
  console.log('Motion take receipt imports and links in Animators Supervisor after reload; approval is blocked without evidence; no camera or external requests.');
} finally {
  if (browser) await browser.close();
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
