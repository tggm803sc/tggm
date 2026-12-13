// Focused Chromium touch check of World title Settings using a disposable save.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:4299/world.html');
const evidence = process.argv[3];
if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
  throw new Error('Use a built World on an isolated loopback preview.');
}
const fixture = JSON.parse(await readFile(new URL('../test/fixtures/garage-before-load.json', import.meta.url)));
for (const save of fixture.slots) {
  save.settings = { ...save.settings, displayProfile: 'performance' };
  delete save.settings.allowSnow;
}
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    storageState: { cookies: [], origins: [{ origin: url.origin, localStorage: [
      { name: 'tgg-world:saves:v1', value: JSON.stringify(fixture) },
    ] }] },
  });
  const open = () => page.getByRole('button', { name: /^Settings\b/i }).first().tap({ timeout: 45_000 });
  const snow = page.getByRole('switch', { name: 'Experimental snow', exact: true });
  const check = async on => {
    assert.equal(await snow.getAttribute('aria-checked'), String(on));
    assert.equal(await snow.locator('.tgg-set-switch-label').textContent(), on ? 'ON' : 'OFF');
  };
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await open();
  await check(false);
  await snow.tap({ timeout: 18_000 });
  await check(true);
  const layout = await snow.evaluate(el => ({
    switchBottom: el.getBoundingClientRect().bottom,
    footerTop: document.querySelector('.tgg-set-foot').getBoundingClientRect().top,
  }));
  assert(layout.switchBottom <= layout.footerTop, 'the mobile footer must not cover the switch');
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.screenshot({ path: join(evidence, 'mobile-settings-snow-on.png') });
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await open();
  await check(true);
  await snow.tap({ timeout: 18_000 });
  await check(false);
  const report = { passed: true, viewport: [390, 844], emulatedTouch: true, defaultOff: true,
    visibleLabelUpdated: true, persistedOnReload: true, toggledOffAgain: true, ...layout };
  if (evidence) await writeFile(join(evidence, 'mobile-settings-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
