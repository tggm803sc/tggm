// Real Phone/Jobs entry on a disposable career; mission gate states are tested in the domain suite.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:4173/world.html';
const out = process.env.TGG_EVIDENCE_DIR || 'artifacts/career-crossover';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill('Festival QA');
  const next = () => page.getByRole('button', { name: /^continue$/i }).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();
  await next();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await next();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => window.__TGG_WORLD__?.session?.debugPose().scene === 'scene-family-home', null, { timeout:90000 });
  const snapshot = () => page.evaluate(() => {
    const { profile, world, progress } = window.__TGG_WORLD__.save;
    return { cash: profile.cash, career: world.career, bank: world.careers, story: world.story, completed: progress.missionsCompleted };
  });
  const before = await snapshot();
  await page.getByRole('button', { name: /^Phone(?:,|$)/ }).tap();
  const phone = page.getByRole('dialog', { name: 'Phone', exact: true });
  // The rail is deliberately hidden on the launcher. The Work group contains
  // the player-facing Jobs tile (the dock repeats it and badges may add a suffix).
  const openJobs = async () => {
    await phone.getByRole('button', { name: 'Phone home', exact: true }).tap();
    await phone.getByRole('group', { name: 'Work apps', exact: true })
      .getByRole('button', { name: /^Jobs(?:,|$)/i }).tap();
    await phone.locator('.w-phone-appbar-title').filter({ hasText: /^Jobs$/i }).waitFor();
  };
  await openJobs();
  const board = phone.getByRole('region', { name: 'Career Crossover Board' });
  const producer = board.locator('[data-career-chapter="m4-22-producer-room"]');
  await producer.getByText(/Current · \d+\/120 career XP/).waitFor();
  await producer.getByText('Finish The Meridian Festival first.', { exact: true }).waitFor();
  await board.locator('[data-career-finale]').getByText('Finale · The Last Twenty', { exact: true }).waitFor();
  assert.equal(await board.locator('[data-career-chapter]').count(), 7);
  assert.equal(await board.getByText('Locked', { exact: true }).count(), 8);
  await producer.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(out, 'career-crossover-phone.png'), timeout: 10000 });
  await board.getByRole('button', { name: 'Open Missions', exact: true }).tap();
  await phone.locator('.w-phone-appbar-title').filter({ hasText: /^Missions$/i }).waitFor();
  await openJobs();
  assert.equal(await board.count(), 1);
  assert.deepEqual(await snapshot(), before);
  const receipt = { phoneJobs: true, roles: 7, sharedFinale: true, allLockedForNewCareer: true, missionsLink: true, noCareerOrStoryWrite: true };
  await writeFile(join(out, 'career-crossover.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log('Career Crossover Board', JSON.stringify(receipt));
} catch (error) {
  await page.screenshot({ path: join(out, 'career-crossover-failure.png'), timeout: 5000 }).catch(() => {});
  const diagnostics = await page.evaluate(() => {
    const phone = document.querySelector('.w-phone');
    return {
      phoneVisible: Boolean(phone && !phone.hidden),
      launcher: Boolean(phone?.querySelector('.w-phone-shell.is-home')),
      app: phone?.querySelector('.w-phone-appbar-title')?.textContent ?? null,
    };
  }).catch(() => null);
  console.error('Career Crossover browser failure', JSON.stringify(diagnostics));
  throw error;
} finally {
  await browser.close();
}
