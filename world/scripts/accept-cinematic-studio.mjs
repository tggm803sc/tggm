/**
 * Browser acceptance for the Cinematic Studio.
 *
 * A real Chrome, a real career, the real editor: load a shipped sequence, edit
 * a field, preview it through the session player, export the literal back into
 * the shipped file, re-import that literal, and refuse a pasted attack. Every
 * step asserts a DOM or data result; screenshots are evidence, not the test.
 *
 *   node scripts/accept-cinematic-studio.mjs [url]
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { chromiumArgs, chromiumExecutable } from '../tools/tgg-browser/src/runtime.mjs';

const base = process.argv[2] || process.env.TGG_WORLD_URL || 'http://127.0.0.1:5185/world.html';
const out = new URL('../screenshots/cinematic-studio/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
await mkdir(out, { recursive: true });

// The same browser resolution the TGG browser suite uses: Playwright's own
// Chromium in CI, an installed one locally, `TGG_CHROMIUM` to override both.
const browser = await chromium.launch({
  executablePath: chromiumExecutable(),
  args: chromiumArgs(),
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();

const steps = [];
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') pageErrors.push(`console: ${message.text()}`);
});
page.setDefaultTimeout(30000);

const failures = [];
const check = (condition, label, detail = '') => {
  steps.push({ label, ok: Boolean(condition), detail });
  if (!condition) failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
};
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

async function createCareer() {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().waitFor();
  await page.getByLabel('Character name').first().fill('Studio QA');
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.waitForTimeout(1600);
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60000 });
}

const editor = page.locator('.tgg-timeline');
const status = page.locator('.tgg-timeline-status');
const headerClose = page.locator('.tgg-timeline-head .tgg-timeline-action.is-close');

async function openStudio() {
  await page.evaluate(() => window.__TGG_WORLD__.openCinematicEditor());
  await editor.waitFor();
}

async function run() {
  console.log('Opening the game and creating a career…');
  await createCareer();

  // 1. Open the Studio.
  console.log('Opening the Studio…');
  await openStudio();
  check(await page.locator('.tgg-timeline-title').isVisible(), 'the Studio opens');
  const select = page.locator('.tgg-timeline-source select');
  check(await select.isVisible(), 'the sequence picker is offered');
  const options = await select.locator('option').allTextContents();
  check(options.includes('apartment-intro'), 'shipped sequences are listed');
  await shot('01-studio-open');

  // 2. Load a real sequence.
  console.log('Loading apartment-intro…');
  await select.selectOption('apartment-intro');
  await page.waitForTimeout(400);
  const loadedRows = await page.locator('.tgg-timeline-shot').count();
  check(loadedRows === 4, 'apartment-intro loads every shot', `${loadedRows} rows`);
  check(/Unit 2B/i.test(await page.locator('.tgg-timeline-title').textContent()), 'the sequence names itself');
  check(/4 shots · 12\.8s/.test(await status.textContent()), 'the status reports the real duration', await status.textContent());
  await shot('02-apartment-intro-loaded');

  // 3. Edit a title.
  const firstTitle = page.locator('.tgg-timeline-shot').first().locator('input').nth(1);
  await firstTitle.fill('UNIT 2B — EDITED');
  await firstTitle.blur();
  await page.waitForTimeout(250);
  check((await firstTitle.inputValue()) === 'UNIT 2B — EDITED', 'a title can be edited');

  // 4. Export back into the shipped file, and confirm the camera survived.
  console.log('Exporting into cinematic-sequences.js…');
  await page.getByRole('button', { name: 'To sequence code' }).click();
  await page.locator('.tgg-timeline-panel:not([hidden])').waitFor();
  const panelTitle = await page.locator('.tgg-timeline-panel-title').textContent();
  const literalText = await page.locator('.tgg-timeline-export').inputValue();
  check(/apartment-intro replaced/.test(panelTitle), 'the export patches the shipped file', panelTitle);
  check(/UNIT 2B — EDITED/.test(literalText), 'the patched file carries the edit');
  check(/apartment-intro/.test(literalText) && /const shot =/.test(literalText), 'the patched file is the whole file');
  const patchedEntry = await page.evaluate(() => window.__TGG_WORLD__.sequenceSource('apartment-intro'));
  check(/pos: \[/.test(patchedEntry) && /fov:/.test(patchedEntry), 'the camera is not lost by an edit', patchedEntry.slice(0, 60));
  check(/line: \{/.test(patchedEntry) && /cue: \{/.test(patchedEntry), 'dialogue and sound cues are not lost by an edit');
  await shot('03-exported-into-file');
  await page.locator('.tgg-timeline-panel button', { hasText: 'Close' }).last().click();

  // 5. Re-import the exported entry.
  console.log('Re-importing the exported entry…');
  await page.getByRole('button', { name: 'Paste…' }).click();
  await page.locator('.tgg-timeline-import').fill(patchedEntry);
  await page.getByRole('button', { name: 'Load' }).click();
  await page.waitForTimeout(500);
  check(/Loaded sequence apartment-intro/.test(await status.textContent()), 'the exported entry re-imports', await status.textContent());
  check(await page.locator('.tgg-timeline-shot').count() === 4, 'the re-import keeps every shot');

  // 6. A pasted attack is refused without running.
  console.log('Pasting an attack…');
  await page.evaluate(() => { window.__STUDIO_PASTE_RAN__ = false; });
  await page.getByRole('button', { name: 'Paste…' }).click();
  await page.locator('.tgg-timeline-import').fill(
    "{ id: 'evil', shots: [shot(1, null, { title: (window.__STUDIO_PASTE_RAN__ = true) })] }",
  );
  await page.getByRole('button', { name: 'Load' }).click();
  await page.waitForTimeout(400);
  check(/Could not load/.test(await status.textContent()), 'a pasted attack is refused', await status.textContent());
  check((await page.evaluate(() => window.__STUDIO_PASTE_RAN__)) === false, 'the pasted code did not run');
  await shot('04-attack-refused');
  await page.locator('.tgg-timeline-panel button', { hasText: 'Cancel' }).last().click();

  // 7. Preview through the session player.
  console.log('Previewing…');
  await headerClose.click();
  await openStudio();
  await page.locator('.tgg-timeline-source select').selectOption('apartment-intro');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Preview' }).click();
  await page.waitForTimeout(900);
  check(await editor.evaluate((node) => node.classList.contains('is-previewing')), 'Preview hands the frame to the session player');
  // The preview is the session's own player: the world keeps rendering its HUD
  // and no legacy overlay (`.tgg-cine`) is mounted beside it.
  check(await page.locator('.tgg-cine').count() === 0, 'no second cinematic overlay is drawn');
  check(await page.locator('.tgg-timeline').count() === 1, 'the Studio stays mounted under the preview');
  await shot('05-preview');
  await page.evaluate(() => window.__TGG_WORLD__.skipCinematic());
  await page.waitForTimeout(700);
  check(!(await page.locator('.tgg-timeline').evaluate((node) => node.classList.contains('is-previewing'))), 'the preview returns control to the Studio');

  await headerClose.click();
  await page.waitForTimeout(200);
  check(await editor.count() === 0, 'the Studio closes');
  await shot('06-closed');

  // 8. Author a real camera frame and capture the same rendered preview.
  await openStudio();
  await page.getByRole('button', { name: 'Frame shot 1 from game' }).click();
  check(/uses the current game camera/.test(await status.textContent()), 'the shot references the live game camera');
  await page.getByRole('button', { name: 'Copy JSON' }).click();
  const frame = JSON.parse(await page.locator('.tgg-timeline-export').inputValue()).shots[0].story;
  check(frame?.pos?.length === 3 && frame?.target?.length === 3 && Number.isFinite(frame?.fov), 'the actual camera pose exports as editable shot data');
  const hold = page.locator('.tgg-timeline-shot').first().locator('input').nth(3);
  await hold.fill('900');
  await hold.blur();
  await page.getByRole('button', { name: 'Record review take' }).click();
  const recorded = page.getByLabel('Recorded game preview');
  await page.waitForFunction(() => Boolean(
    document.querySelector('.tgg-timeline-review-video, .tgg-timeline-status.is-error'),
  ), null, { timeout: 95_000 });
  if (!await recorded.count()) throw Error('Review take failed: ' + await status.textContent());
  await recorded.evaluate((video) => video.play());
  await page.waitForFunction(() => {
    const video = document.querySelector('.tgg-timeline-review-video');
    return video?.videoWidth > 0 && video?.videoHeight > 0 && video.currentTime > 0.15;
  });
  check(Number((await status.textContent()).match(/^(\d+) game frames/)?.[1]) >= 5, 'a short export contains at least five real rendered frames');
  const nonblank = await recorded.evaluate((video) => {
    const canvas = document.createElement('canvas');
    canvas.width = 16; canvas.height = 9;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    video.pause();
    const rgb = Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
      .filter((_, index) => index % 4 !== 3);
    return Math.max(...rgb) - Math.min(...rgb) > 10;
  });
  check(nonblank && (await recorded.getAttribute('src')).startsWith('blob:'), 'the local take plays a decoded, nonblank game frame');
  check(/^tgg-review-take\.(webm|mp4)$/.test(await page.getByRole('link', { name: 'Save take' }).getAttribute('download')), 'local export identifies the recorded format');
  await shot('07-review-take');
  await headerClose.click();
}

try {
  await run();
} catch (error) {
  await shot('99-failure').catch(() => {});
  failures.push(`crashed: ${error.message.split('\n')[0]}`);
}

const report = {
  ok: failures.length === 0,
  url: base,
  steps,
  failures,
  pageErrors: pageErrors.filter((line) => !/favicon|React DevTools|WebGL/i.test(line)).slice(0, 10),
};
await browser.close();
console.log(JSON.stringify(report, null, 2));
if (!report.ok) {
  console.error('CINEMATIC STUDIO ACCEPTANCE FAILED');
  process.exit(1);
}
console.log('CINEMATIC STUDIO ACCEPTANCE PASSED');
