import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const address = process.argv[2] || 'http://127.0.0.1:4187/game-studio/index.html';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(45000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const getVideo = () => document.querySelector('[data-team-viewer-picture]').shadowRoot
  .querySelector('iframe')?.contentDocument?.querySelector('video') ?? null;
try {
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.setItem('tgg-world:saves:v1', 'team-viewer-must-not-touch'));
  await page.getByRole('button', { name: 'Open disposable game' }).click();
  const game = page.frameLocator('iframe[title="TGG World beta gameplay"]');
  const click = name => game.getByRole('button', { name }).first().evaluate(x => x.click());
  await click(/^start a new life/i);
  await game.getByLabel('Character name').fill('Team Viewer QA');
  await click(/^continue$/i);
  await game.locator('.w-card-choice').first().evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^continue$/i);
  await game.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).evaluate(x => x.click());
  await click(/^continue$/i);
  await click(/^start career$/i);
  await game.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().evaluate(x => x.click());
  const start = page.getByRole('button', { name: 'Start Live Share' });
  const stop = page.getByRole('button', { name: 'Stop Live Share' });
  assert.equal(await page.evaluate(`(${getVideo.toString()})()`), null);
  assert.equal(await page.locator('iframe').count(), 1, 'ordinary test room has only its game frame');
  await start.click();
  await page.locator('[data-team-viewer-status]').filter({ hasText: 'Live · game view only' }).waitFor();
  const snap = () => page.evaluate(`(async () => {
    const v = (${getVideo.toString()})();
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No fresh frame from the game canvas')), 12000);
      v.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
    });
    const c = document.createElement('canvas'); c.width = 64; c.height = 36;
    const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    return { bytes: [...data], audio: v.srcObject.getAudioTracks().length, width: v.videoWidth,
      differentDocument: v.ownerDocument !== document };
  })()`);
  const first = await snap();
  assert.ok(first.width > 0 && new Set(first.bytes).size > 8, 'viewer shows a real, nonblank game frame');
  assert.equal(first.audio, 0);
  assert.equal(first.differentDocument, true);
  const canvas = game.locator('.w-canvas-host canvas');
  await canvas.focus();
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(1100);
  await page.keyboard.down('KeyW');
  try { await page.waitForTimeout(1550); }
  finally { await page.keyboard.up('KeyW'); }
  const second = await snap();
  const changed = first.bytes.filter((byte, index) => Math.abs(second.bytes[index] - byte) >= 8).length;
  assert.ok(changed > 30, `game action produces a perceptible change in the separate viewer (changed ${changed})`);
  assert.match(await page.locator('[data-beta-status]').textContent(), /Your controls/);
  await page.evaluate(`window.oldTrack = (${getVideo.toString()})().srcObject.getVideoTracks()[0]`);
  await stop.click();
  assert.equal(await page.evaluate(`(${getVideo.toString()})()`), null);
  assert.equal(await page.evaluate(() => window.oldTrack.readyState), 'ended');
  assert.equal(await page.locator('iframe').count(), 1, 'Stop removes the separate viewing frame');
  await start.click();
  await page.locator('[data-team-viewer-status]').filter({ hasText: 'Live · game view only' }).waitFor();
  await page.getByRole('button', { name: 'End test session' }).click();
  assert.equal(await page.evaluate(`(${getVideo.toString()})()`), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'team-viewer-must-not-touch');
  assert.deepEqual(errors, []);
  console.log('PASS: real TGG World live frames changed in a separate view-only frame; no audio; Stop and End cut video; regular save untouched.');
} finally { await browser.close(); }
