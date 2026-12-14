import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { inspectAssetReviewPack } from '../src/graphics/asset-packager.js';

const output = process.env.TGG_EVIDENCE_DIR;
assert.ok(output, 'Provide a separate evidence directory.');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'] });
try {
  const cases = [
    { key: 'building', sample: '#gx-sample', viewport: { width: 1440, height: 1050 } },
    { key: 'terrain', sample: '#gx-sample-textured', viewport: { width: 430, height: 950 } },
  ];
  for (const entry of cases) {
    const page = await browser.newPage({ acceptDownloads: true, viewport: entry.viewport });
    page.setDefaultTimeout(60_000);
    await page.goto(new URL('/graphics.html', process.argv[2]).href);
    await page.locator(entry.sample).click();
    await page.waitForFunction(() => !document.querySelector('#gx-handoff-build').disabled);
    await page.locator('#gx-asset-id').fill('tgg.qa-pack-' + entry.key);
    await page.locator('#gx-asset-version').fill('1.0.0');
    await page.locator('#gx-handoff-build').click();
    await page.waitForFunction(() => !document.querySelector('#gx-handoff-validate').disabled);
    await page.locator('#gx-handoff-validate').click();
    await page.locator('#gx-handoff-state[data-state=ready]').waitFor();
    await page.locator('#gx-pack-category').selectOption(entry.key);
    await page.locator('#gx-pack-creator').fill('TGG QA');
    await page.locator('#gx-pack-source').fill('Checked-in Graphics Studio sample');
    await page.locator('#gx-pack-license').fill('Test fixture only; no distribution approval');

    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#gx-pack-export').click()]);
    const packPath = join(output, entry.key + '.tggreview.json');
    await download.saveAs(packPath);
    const original = await inspectAssetReviewPack(await readFile(packPath, 'utf8'));
    assert.equal(original.provenance.category, entry.key);
    assert.ok(original.preview.length > 200);

    const originStorage = await page.evaluate(() => JSON.stringify(localStorage));
    await page.locator('#gx-pack-file').setInputFiles(packPath);
    await page.waitForFunction(() => document.querySelector('#gx-pack-status').textContent.includes('Verified for review.'));
    await page.waitForFunction(() => document.querySelector('#gx-pack-preview').naturalWidth > 0);
    assert.equal(await page.locator('#gx-pack-extract').isDisabled(), true);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), originStorage);
    await page.locator('#gx-pack-reviewed').check();
    const [verifiedHandoff] = await Promise.all([page.waitForEvent('download'), page.locator('#gx-pack-extract').click()]);
    assert.match(verifiedHandoff.suggestedFilename(), /\.tggworld\.json$/);
    assert.equal(await readFile(await verifiedHandoff.path(), 'utf8'), original.handoffText);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), originStorage);
    await page.locator('#gx-pack-check-count').click();
    assert.ok(await page.locator('#gx-pack-checks li').count() > 8);
    await page.locator('#gx-pack-check-count').click();
    const card = page.locator('#gx-asset-packager');
    await card.scrollIntoViewIfNeeded();
    const bounds = await card.boundingBox();
    assert.ok(bounds && bounds.height < entry.viewport.height - 40, 'The review card fits inside the viewport.');
    await card.screenshot({ path: join(output, 'asset-packager-' + entry.key + '.png') });
    await page.close();
    console.log('PASS Graphics Studio load → valid model → review pack → gated byte-identical handoff:', entry.key);
  }
} finally {
  await browser.close();
}
