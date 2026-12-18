// Exercises real game UI and renderer, not the recorder model in isolation.
// TGG_CHROME and TGG_PLAYTEST_PORTRAIT are optional.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { skipMovingDay } from '../src/world/entry.js';
import { SAVE_KEY, createCareerSave, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = new URL(process.argv[2] || 'http://127.0.0.1:4173/world.html');
assert(['127.0.0.1', 'localhost'].includes(url.hostname), 'Run against a disposable localhost game only');
const portrait = process.env.TGG_PLAYTEST_PORTRAIT === '1';
const save = skipMovingDay(createCareerSave({ stage:'chester', vehicleId:'family-sedan',
  profile:{ id:'recorder-qa', name:'Jordan', careerId:'music-producer' },
}).save).save;
save.world.entry.starterGaragePending = false;
// Use the actual reduced renderer budget so TV/desktop UI proof is stable
// under software WebGL. No user save or game mechanics are changed.
save.settings = { ...save.settings, sound:false, reducedMotion:true, displayProfile:'mobile' };
const fixture = withWorldPosition(save, { version:1, sceneId:'scene-family-home', mode:'foot',
  player:{ x:7.42, y:0, z:2.02, heading:Math.PI / 2 }, vehicle:null, seatId:null,
});
const records = new Map();
assert(writeSave(fixture, { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value) }).ok);
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath:process.env.TGG_CHROME } : {}),
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],
});
const context = await browser.newContext({
  permissions:['microphone'],
  serviceWorkers:'block',
  storageState:{ cookies:[], origins:[{ origin:url.origin, localStorage:[
    { name:SAVE_KEY, value:records.get(SAVE_KEY) },
    { name:'tgg-world:qa:family-house:saves:v1', value:records.get(SAVE_KEY) },
  ] }] },
  viewport:portrait ? { width:390, height:844 } : { width:1280, height:720 },
  hasTouch:portrait, isMobile:portrait,
});
try {
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    return target.origin === url.origin || ['blob:','data:'].includes(target.protocol)
      ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => process.stderr.write('page error: ' + error.message + '\n'));
  const writers = [];
  const crashPosts = [];
  if (process.env.TGG_PLAYTEST_CRASH_MODULE) {
    // Use the production module and simulate the authenticated portal replies,
    // not the browser-side consent/capture implementation.
    const module = await readFile(process.env.TGG_PLAYTEST_CRASH_MODULE, 'utf8');
    await page.route(url.origin + '/beta/crash-capture.mjs', route => route.fulfill({
      contentType:'text/javascript', body:module,
    }));
    await page.route(url.origin + '/api/beta/crash**', async route => {
      const payload = route.request().postDataJSON();
      crashPosts.push(payload);
      await route.fulfill({ json:{ ok:true, ...('enabled' in payload ? {enabled:payload.enabled} : {}) } });
    });
  }
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!['HEAD','GET','OPTIONS'].includes(request.method())) writers.push(request.method());
  });
  await page.addInitScript(() => {
    const pad = {
      id:'mock-private-controller-serial', index:0, mapping:'standard',
      connected:false, timestamp:0, axes:[0,0,0,0],
      buttons:Array.from({length:17}, () => ({pressed:false, value:0})),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => pad.connected ? [pad] : [] });
    window.__mockPlaytestPad = pad;
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = blob => {
      if (blob.type === 'application/json') window.__playtestExport = blob;
      return createObjectURL(blob);
    };
    window.__playtestMicRequests = 0;
    navigator.mediaDevices.getUserMedia = (...args) => { ++window.__playtestMicRequests; return getUserMedia(...args); };
  });
  page.setDefaultTimeout(60_000);
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto(url.href);
  await page.getByRole('button', { name:/^continue/i }).first().click();
  await page.locator('.w-canvas-host canvas').waitFor();
  console.log('Entered the 3D world');
  const skip = page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if (await skip.isVisible()) await skip.click();
  await page.waitForFunction(() => !document.querySelector('.w-cinema:not([hidden])'));
  const dialog = page.getByRole('dialog', { name:'TGG Playtest' });
  async function click(control) {
    // Use a real compositor hit test without timing-sensitive animation/RAF
    // stability checks while software WebGL is saturating the browser.
    await control.evaluate(element => element.scrollIntoView({ block:'nearest' }));
    const box = await control.boundingBox();
    assert(box && box.width > 0 && box.height > 0, 'control is missing a clickable box');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  await page.keyboard.press('F9');
  await dialog.waitFor();
  console.log('Opened recorder through F9');
  assert.equal(await page.evaluate(() => window.__playtestMicRequests), 0);
  await click(dialog.getByRole('button', { name:'Start trace and play' }));
  await dialog.waitFor({state:'hidden', timeout:20_000});
  // Native dialog close and HUD unpause complete on different tasks.
  await page.locator('.w-pause').waitFor({state:'hidden'});
  await page.locator('.tgg-playtest-live').waitFor({state:'visible'});
  console.log('Started opted-in live trace');
  await page.keyboard.down('w');
  await page.waitForTimeout(600);
  await page.keyboard.up('w');
  await page.evaluate(() => {
    window.__mockPlaytestPad.connected = true;
    window.__mockPlaytestPad.axes[0] = .75;
  });
  await page.waitForTimeout(2200);
  await page.evaluate(() => window.__mockPlaytestPad.axes[0] = 0);
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  await click(page.getByRole('button', { name:/TGG Playtest/ }));
  await dialog.waitFor();
  await click(dialog.getByRole('button', { name:'Stop trace' }));
  console.log('Reopened through Pause and ended trace');
  await dialog.getByLabel('Report title').fill('Chair collision');
  await dialog.getByLabel('Feedback notes').fill('Local review only.');
  await click(dialog.getByRole('button', { name:'Capture game screenshot' }));
  const capture = dialog.getByRole('img', { name:'Gameplay screenshot 1' });
  await capture.waitFor();
  assert(await capture.evaluate(img => img.naturalWidth > 0 && img.naturalHeight > 0));
  assert.equal(await page.evaluate(() => window.__playtestMicRequests), 0);
  console.log('Read game JPEG from live renderer');
  await click(dialog.getByRole('button', { name:'Record voice note' }));
  await dialog.getByText('Microphone is on', { exact:false }).waitFor();
  await page.waitForTimeout(1000);
  await click(dialog.getByRole('button', { name:'Stop recording voice' }));
  await dialog.getByText('Voice note saved locally for review.').waitFor();
  console.log('Recorded and finalized fake-mic voice');
  const received = page.waitForEvent('download');
  await click(dialog.getByRole('button', { name:'Download local report' }));
  const download = await received;
  assert.match(download.suggestedFilename(), /^TGG-Beta-Report-[a-f0-9-]+\.json$/);
  const payload = await page.evaluate(() => window.__playtestExport.text());
  const { schema, report, signature } = JSON.parse(payload);
  assert.equal(schema,'tgg.beta.report.v1');
  assert.equal(signature,null);
  assert.equal(report.title,'Chair collision');
  assert.equal(report.notes,'Local review only.');
  assert.equal(report.device.input,'mixed');
  assert.equal(report.screenshots[0].mime,'image/jpeg');
  assert(report.audio.data.length > 0);
  assert(report.inputs.some(event => event.action === 'move-forward' && event.phase === 'start'));
  assert(report.inputs.some(event => event.action === 'move-right' && event.phase === 'start'));
  assert(!payload.includes('mock-private-controller-serial'));
  assert(!payload.includes('localhost'));
  assert(!payload.includes('127.0.0.1'));
  assert.deepEqual(writers, []);
  assert.deepEqual(errors, []);
  if (process.env.TGG_PLAYTEST_SCREENSHOT) await page.screenshot({ path:process.env.TGG_PLAYTEST_SCREENSHOT });
  await click(dialog.getByRole('button', { name:'Discard report' }));
  await dialog.getByText('No evidence captured yet.').waitFor();
  console.log('Verified local report and discarded in-memory evidence');
  const simulatedCrash = () => page.evaluate(() => {
    window.dispatchEvent(new ErrorEvent('error', { message:'private debug message', filename:'https://secret.invalid/path' }));
  });
  if (process.env.TGG_PLAYTEST_CRASH_MODULE) {
    await simulatedCrash();
    assert.deepEqual(crashPosts, []);
    await click(dialog.getByRole('button', { name:'Share crash counts with beta portal' }));
    await dialog.getByText('Crash counts are shared', {exact:false}).waitFor();
    const posted = page.waitForResponse(response => response.url() === url.origin + '/api/beta/crash');
    await simulatedCrash();
    await posted;
    const revoked = page.waitForResponse(response => response.url() === url.origin + '/api/beta/crash/consent' &&
      response.request().postDataJSON().enabled === false);
    await click(dialog.getByRole('button', { name:'Turn off crash sharing' }));
    await revoked;
    await dialog.getByText('Crash sharing is off in this game.').waitFor();
    await simulatedCrash();
    assert.deepEqual(crashPosts, [{enabled:true}, {kind:'runtime-error', release:null}, {enabled:false}]);
  }
  await page.evaluate(() => { window.__mockPlaytestPad.buttons[1] = { pressed:true, value:1 }; });
  await dialog.waitFor({ state:'hidden' });
  await page.evaluate(() => { window.__mockPlaytestPad.buttons[1] = { pressed:false, value:0 }; });
  await page.keyboard.press('Shift+F9');
  await page.getByText('Collision overlay', { exact:false }).first().waitFor();
  console.log(JSON.stringify({ viewport:report.device, actions:report.inputs.length, metrics:report.metrics,
    screenshotBytes:Buffer.from(report.screenshots[0].data,'base64').length, soundBytes:Buffer.from(report.audio.data,'base64').length,
    pageErrors:errors.length, reportNetworkWrites:writers.length - crashPosts.length, crashPosts:crashPosts.length, result:'pass' }));
} finally {
  await browser.close();
}
