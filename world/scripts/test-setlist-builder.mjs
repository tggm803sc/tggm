import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true } });
try {
  await server.listen();
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-webgl'] });
  try {
    const origin = server.resolvedUrls.local[0];
    const page = await browser.newPage({ ...devices['Pixel 7'], acceptDownloads: true });
    page.setDefaultTimeout(8000);
    const errs = [];
    const external = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(origin)) external.push(r.url()); });
    await page.addInitScript(() => localStorage.setItem('tgg-world:saves:v1','disposable-career-sentinel'));
    await page.goto(new URL('film-studio/digital-production.html', origin).href);
    await page.getByRole('link', { name:'Setlist Builder' }).click();
    const section = page.locator('#tgg-setlist-builder');
    await section.getByLabel('Show title', { exact:true }).fill('Midnight show');
    await section.getByLabel('TGG room', { exact:true }).selectOption('neon-room');
    await section.getByLabel('Show start (24-hour)', { exact:true }).fill('23:59');
    await section.getByLabel('Slot in minutes', { exact:true }).fill('4');
    await section.getByRole('button', { name:'Set show details' }).click();
    const add = async (title, type, time, cue) => {
      await section.getByLabel('Block name', { exact:true }).fill(title);
      await section.getByLabel('Block type', { exact:true }).selectOption(type);
      await section.getByLabel('Duration (M:SS)', { exact:true }).fill(time);
      await section.getByLabel('Crew cue (optional)', { exact:true }).fill(cue);
      await section.getByRole('button', { name:'Add block' }).click();
    };
    await add('Original opener','track','3:00','White spot');
    await add('Mic swap','changeover','1:30','Check mic 2');
    const items = section.locator('ol li');
    await items.nth(1).getByRole('button',{name:'Move up'}).click();
    await items.nth(1).getByRole('button',{name:'Edit block'}).click();
    await section.getByLabel('Crew cue (optional)',{exact:true}).fill('Warm spot');
    await section.getByRole('button',{name:'Save block'}).click();
    await page.reload();
    assert.match(await items.first().textContent(), /Mic swap/);
    assert.match(await items.nth(1).textContent(), /Warm spot/);
    assert.match(await section.locator('#tgg-set-list-summary').textContent(), /0:30 over slot/);
    const downloading = page.waitForEvent('download');
    await section.getByRole('button',{name:'Download running order'}).click();
    const file = await downloading;
    const metadata = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(file.suggestedFilename(), 'tgg-show-running-order.json');
    assert.deepEqual([metadata.blocks[1].clock, metadata.blocks[1].cue, metadata.finish], ['00:00:30 (+1 day)', 'Warm spot', '00:03:30 (+1 day)']);
    assert.equal(metadata.fitsVenueHours, true);
    const keys = await page.evaluate(() => Object.keys(localStorage).sort());
    assert.deepEqual(keys, ['tgg-film-music-setlist-v1','tgg-world:saves:v1']);
    assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'disposable-career-sentinel');
    assert.deepEqual(errs,[]);
    assert.deepEqual(external,[]);
    console.log('Production Supervisor route: reordered, edited, persisted, and downloaded an overnight set with no live save writes.');
  } finally { await browser.close(); }
} finally { await server.close(); }
