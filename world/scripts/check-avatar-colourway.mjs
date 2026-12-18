// Run against Vite dev, e.g. node scripts/check-avatar-colourway.mjs http://localhost:5173
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:5173').origin;
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 820, height: 780 } });
  await page.route(`${origin}/avatar-wardrobe-qa`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.route('**/casual-man-rigged.glb*', route => new URL(route.request().url()).searchParams.has('import') ? route.continue() : route.abort());
  await page.goto(`${origin}/avatar-wardrobe-qa`);
  await page.evaluate(async () => {
    const { openAvatarStudio } = await import('/src/world/ui/avatar-studio.js');
    const { defaultAvatarConfig } = await import('/src/world/avatar-config.js');
    openAvatarStudio({
      avatar: { ...defaultAvatarConfig(), name: 'Wardrobe QA', outfit: 'street', identityId: 'casual-man-cc0' },
      onSave: look => { window.wardrobeQaSave = look; },
    });
  });
  const alert = page.getByText('Your selected identity and outfit are unchanged.', { exact: false });
  await alert.waitFor();
  await page.getByRole('tab', { name: /style/i }).first().click();
  const colourway = page.getByRole('combobox', { name: 'Colourway' });
  assert.equal(await colourway.inputValue(), 'street');
  await colourway.selectOption('workwear');
  await page.getByRole('button', { name: /save the current look in/i }).first().click();
  await colourway.selectOption('studio');
  await page.locator('#studio-undo').click();
  assert.equal(await colourway.inputValue(), 'workwear');
  await page.locator('#studio-redo').click();
  assert.equal(await colourway.inputValue(), 'studio');
  await page.locator('.w-studio-look-slot.filled').first().click();
  assert.equal(await colourway.inputValue(), 'workwear');
  await alert.waitFor();
  await page.locator('#studio-save').click();
  const saved = await page.evaluate(() => window.wardrobeQaSave);
  assert.equal(saved.identityId, 'casual-man-cc0');
  assert.equal(saved.bodySource, 'licensed');
  assert.equal(saved.outfit, 'workwear');
  console.log('PASS: colourway undo/redo/load and licensed identity preservation with failed model fetch');
} finally {
  await browser.close();
}
