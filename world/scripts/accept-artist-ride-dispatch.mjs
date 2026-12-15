// Staged start: exercise the real Studio 808 booking writer and phone route,
// not a full drive, taxi pickup, or show. No save data leaves this context.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:4173/world.html';
const out = process.env.TGG_EVIDENCE_DIR || 'artifacts/artist-ride-dispatch';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Dispatch QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => !!window.__TGG_WORLD__, null, { timeout: 90000 });
  const snapshot = () => page.evaluate(() => {
    const save = window.__TGG_WORLD__.save;
    return {
      cash: save.profile.cash,
      room: save.world.venues?.['studio-808']?.booking || null,
      ride: save.world.tggRide || null,
    };
  });
  const district = () => page.evaluate(() => {
    const session = window.__TGG_WORLD__.session;
    session.enterScene('scene-district', { spawn: { x: 40, z: -32, heading: 0 } });
    session.debugSetHour(22);
  });
  await district();
  await page.waitForFunction(() => window.__TGG_WORLD__.session.debugState.sceneId === 'scene-district');
  const phone = page.getByRole('dialog', { name: 'Phone', exact: true });
  const openHome = async () => {
    await page.getByRole('button', { name: /^Phone(?:,|$)/ }).tap();
    await phone.getByRole('button', { name: 'Phone home', exact: true }).tap();
  };
  const openRide = async () => {
    await openHome();
    await phone.getByRole('button', { name: /^RIDE$/i }).tap();
    await phone.locator('.w-phone-appbar-title').filter({ hasText: /^TGG RIDE$/i }).waitFor();
  };
  const card = phone.getByRole('region', { name: 'Artist Ride Dispatch' });
  await openRide();
  assert.equal(await card.count(), 0);
  await phone.getByRole('button', { name: 'Close phone', exact: true }).tap();
  const first = await snapshot();
  const paid = await page.evaluate(() => window.__TGG_WORLD__.session.debugStudioBooking({ optionId: 'studio-two-hours' }));
  assert.equal(paid.ok, true, paid.reason);
  const booked = await snapshot();
  assert.equal(first.cash - booked.cash, 180);
  assert.equal(booked.room.status, 'booked');
  await openRide();
  await card.getByText(/Studio 808 · Room One/).waitFor();
  await card.getByText(/Estimated from The Neon Room/).waitFor();
  await card.getByText('Doors open', { exact: true }).waitFor();
  await page.screenshot({ path: join(out, 'artist-ride-dispatch.png'), timeout: 10000 });
  await card.getByRole('button', { name: 'Route to Studio 808', exact: true }).tap();
  await phone.waitFor({ state: 'hidden' });
  await openHome();
  await phone.locator('.w-home-now').filter({ hasText: 'NAVIGATING' }).getByText('Studio 808', { exact: true }).waitFor();
  assert.deepEqual(await snapshot(), booked);
  await phone.getByRole('button', { name: /^RIDE$/i }).tap();
  assert.equal(await card.count(), 1);
  assert.deepEqual(await snapshot(), booked);
  const receipt = { staged: true, roomPaidOnce: 180, readOnly: true, from: 'The Neon Room', to: 'Studio 808', realMapMarker: true, oneCard: true };
  await writeFile(join(out, 'artist-ride-dispatch.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log('Artist Ride Dispatch', JSON.stringify(receipt));
} finally {
  await browser.close();
}
