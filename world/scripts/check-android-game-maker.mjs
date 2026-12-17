import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const phone = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (Linux; Android 13; TGG CI) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36' });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  for (const [page, opposite] of [[phone, 'desktop'], [desktop, 'android']]) {
    let writes = 0;
    // Deliberately exercise offline behavior. Do not run a real workspace here.
    await page.route('**/builder-api/**', async route => {
      if (route.request().method() !== 'GET') writes++;
      await route.fulfill({ status: 503, json: { error: 'Hosted offline test' } });
    });
    await page.goto('http://127.0.0.1:4173/game-studio/index.html');
    await page.getByRole('link', { name: 'Android Game Maker' }).click();
    await page.waitForFunction(() => document.querySelector('#device-select').value === 'android');
    assert.equal(await page.locator('#quality-select').inputValue(), 'mobile');
    await page.getByRole('button', { name: 'Desktop PC', exact: true }).click();
    assert.equal(await page.locator('#device-select').inputValue(), 'desktop');
    assert.notEqual(await page.locator('#quality-select').inputValue(), 'mobile');
    if (opposite === 'android') await page.getByRole('button', { name: 'Android phone', exact: true }).click();
    await page.locator('#brief').fill('Make a playable recording room.');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save target brief' }).click()]);
    const brief = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(brief.deviceId, opposite);
    assert.equal(brief.projectTypeId, 'game-3d');
    assert.equal(brief.verification.build, 'not-run');
    assert.equal(brief.publish, false);
    assert.equal(writes, 0, 'Selecting a target or downloading a brief must never start a build');
    console.log('Android Game Maker', opposite, brief.qualityId, 'local brief; no build POST');
  }
} finally { await browser.close(); }
