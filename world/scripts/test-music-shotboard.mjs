import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, devices } from 'playwright';
import { createServer } from 'vite';

const scratch = await mkdtemp(join(tmpdir(), 'tgg-shotboard-test-'));
const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: true } });
try {
  const video = join(scratch, 'synthetic-fixture.webm');
  const audio = join(scratch, 'test-tone.wav');
  execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc=size=128x96:rate=10','-t','3','-c:v','libvpx','-pix_fmt','yuv420p','-an',video]);
  execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440','-t','10',audio]);
  await server.listen();
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-webgl'] });
  try {
    const origin = server.resolvedUrls.local[0];
    const page = await browser.newPage({ ...devices['Pixel 7'], acceptDownloads: true });
    page.setDefaultTimeout(9_000);
    const errors = [];
    const externalRequests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(origin)) externalRequests.push(request.url());
    });
    await page.addInitScript(() => localStorage.setItem('tgg-world:saves:v1', 'career-sentinel'));
    await page.goto(new URL('film-studio/concept-designer.html#music-shotboard', origin).href);
    const board = page.locator('#music-shotboard');
    await board.getByLabel('Track title', { exact: true }).fill('Fixture track');
    await board.getByRole('button', { name: 'Set track & tempo' }).click();
    await board.getByLabel('Local soundtrack (optional)', { exact: true }).setInputFiles(audio);
    await page.waitForFunction(() => document.querySelector('#music-track-audio').duration >= 10);
    await board.getByLabel('Shot name', { exact: true }).fill('Unit 2B camera reference');
    await board.getByLabel('Game-camera reference', { exact: true }).selectOption('apartment-intro:2');
    await board.getByLabel('Cue beat', { exact: true }).fill('5');
    await board.getByLabel('Clip length (seconds)', { exact: true }).fill('0.75');
    await board.getByRole('button', { name: 'Add planned shot' }).click();
    const current = board.locator('#music-shot-list article').filter({ hasText: 'Unit 2B camera reference' });
    assert.equal(await current.getByRole('button', { name: 'Approve this take' }).isDisabled(), true);
    // The file input and the preview video are separate accessible controls.
    const input = current.getByLabel('Local draft take', { exact: true });
    const preview = current.getByLabel('Local draft take preview', { exact: true });
    assert.equal(await input.getAttribute('type'), 'file');
    assert.equal(await preview.count(), 1);
    await input.setInputFiles(video);
    await current.getByText('Take is playable.', { exact: false }).waitFor();
    await current.getByRole('button', { name: 'Review trim' }).click();
    const videoHandle = await preview.elementHandle();
    await page.waitForFunction((v) => v.paused && v.currentTime >= .75 && v.currentTime < v.duration - .5, videoHandle);
    await current.getByRole('button', { name: 'Approve this take' }).click();

    await board.getByLabel('Shot name', { exact: true }).fill('Pending take');
    await board.getByLabel('Cue beat', { exact: true }).fill('8');
    await board.getByRole('button', { name: 'Add planned shot' }).click();
    const download = page.waitForEvent('download');
    await board.getByRole('button', { name: 'Export approved edit plan' }).click();
    const file = await download;
    const result = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(result.cuts.length, 1);
    assert.equal(result.excludedCount, 1);
    assert.equal(result.cuts[0].sourceFile, 'synthetic-fixture.webm');
    assert.equal(result.cuts[0].camera.id, 'apartment-intro:2');
    assert.deepEqual([result.cuts[0].timelineStartMs, result.cuts[0].durationMs], [2000, 750]);
    assert.equal(result.track.sourceFile, 'test-tone.wav');
    assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'career-sentinel');
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
    console.log('Concept Designer: local audio and fixture video decoded; played its trim, omitted unapproved shot, exported approved TGG camera/timing reference. No network media or save writes.');
  } finally { await browser.close(); }
} finally { await server.close(); await rm(scratch, {recursive: true, force: true}); }
