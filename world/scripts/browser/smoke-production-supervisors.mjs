import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL(process.argv[2]);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);

  await page.goto(new URL('film-studio/digital-production.html', base).href);
  await page.getByLabel('Film title').fill('TGG Film QA');
  await page.getByLabel('Total planned budget').fill('500000');
  await page.getByRole('button', { name: 'Create production slate' }).click();
  const filmTask = page.locator('#phase-board input').first();
  await filmTask.check();
  await page.reload();
  await filmTask.waitFor();
  assert.equal(await filmTask.isChecked(), true);

  await page.goto(new URL('game-studio/index.html', base).href);
  const gameTitle = page.getByLabel('Project title');
  await gameTitle.fill('TGG Game QA');
  await page.getByLabel('Planned budget (USD)').fill('100000');
  await page.getByRole('button', { name: 'Save project profile' }).click();
  assert.equal(await page.locator('#budget-total').textContent(), '$100,000');
  assert.ok(await page.locator('#budget-rows tr').count() > 0);
  await page.locator('#add-task').click();
  await page.getByLabel('Task title').fill('Verify opening mission');
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  const gameTask = page.locator('#task-rows').getByText('Verify opening mission');
  await gameTask.waitFor();
  await page.reload();
  await gameTask.waitFor();
  assert.equal(await gameTitle.inputValue(), 'TGG Game QA');

  await page.goto(new URL('animators-supervisor/index.html', base).href);
  await page.locator('#add-shot').click();
  await page.getByLabel('Shot name').fill('Studio close-up QA');
  await page.locator('#shot-form input[name=character]').fill('Maya');
  await page.getByRole('button', { name: 'Add to queue' }).click();
  const shot = page.locator('#shot-rows').getByText('Studio close-up QA');
  await shot.waitFor();
  await page.reload();
  await shot.waitFor();

  await page.goto(new URL('world.html', base).href);
  // The entry screen now opens the creator directly; "Start career" is the
  // final wizard button and does not exist until a look and origin are chosen.
  await page.getByRole('button', { name: /^Game Modes/ }).click();
  const avatarResponse = page.waitForResponse(response => response.ok() &&
    /\/casual-man-mobile(?:-[\w-]+)?\.glb$/.test(new URL(response.url()).pathname), { timeout: 30000 });
  await page.getByRole('button', { name: /^Character Creator/ }).first().click();
  await page.getByLabel('Character name').fill('Meridian QA');
  const stage = page.getByRole('region', { name: 'Character stage' });
  await stage.getByLabel('3D avatar preview').waitFor();
  await avatarResponse;
  await page.waitForFunction(() =>
    document.querySelector('.w-create-preview-card [role="status"]')?.textContent === '', null, { timeout: 30000 });
  await page.getByRole('button', { name: 'Face Close-Up', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Face Close-Up', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByText('Player model: textured 3D bomber jacket', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Starting look', { exact: true }).count(), 0);
  assert.equal(await page.getByLabel('Hair style', { exact: true }).count(), 0);
  const colourway = page.getByLabel('Outfit colourway', { exact: true });
  await colourway.selectOption('workwear');
  assert.equal(await colourway.inputValue(), 'workwear');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  assert.equal(await page.locator('.w-creation').getAttribute('data-step'), 'background');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

  assert.deepEqual(errors, []);
  console.log('Film, game production, animation and mobile character creator checks passed at 390 × 844.');
} finally {
  await browser.close();
}
