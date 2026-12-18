import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const entry = new URL(process.argv[2]);
assert.ok(['127.0.0.1', 'localhost'].includes(entry.hostname), 'Use a disposable loopback World build');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  await context.route('**/*', route => new URL(route.request().url()).origin === entry.origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const pmremWarnings = [];
  const pageErrors = [];
  page.on('console', message => {
    if (/sigmaRadians.*(?:too large|clip)/i.test(message.text())) pmremWarnings.push(message.text());
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  page.setDefaultTimeout(45000);
  await page.goto(entry.href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Start a New Life', exact: true }).click();
  const stage = page.getByRole('region', { name: 'Character stage' });
  const canvas = stage.getByLabel('3D avatar preview');
  await canvas.waitFor();
  await page.waitForFunction(() =>
    document.querySelector('.w-create-preview-card [role="status"]')?.textContent === '');
  assert.ok(await canvas.evaluate(el => el.width > 1 && el.height > 1), '3D avatar rendered to the canvas');
  await page.getByRole('button', { name: 'Face Close-Up', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Face Close-Up', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(pmremWarnings, []);
  console.log('PMREM proof: avatar rendered, close-up worked, zero sigmaRadians warnings.');
} finally {
  await browser.close();
}
