/** Targeted handoff: unchanged pinned game recorder -> unchanged pinned Shotboard. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const gameOrigin = 'http://127.0.0.1:5185';
const editOrigin = 'http://127.0.0.1:5186';
const recorderCommit = '3ae8c96f368b5daec20135ab96364d9eb47c53ec';
const shotboardCommit = '2c1590b4e8404b340aa377dc06b528c94ffbe165';
const digest = (data) => createHash('sha256').update(data).digest('hex');
const scratch = await mkdtemp(join(tmpdir(), 'tgg-real-footage-handoff-'));
let browser;

function probeRecording(path) {
  const result = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path,
  ], { encoding: 'utf8' }));
  assert.match(result.format.format_name, /\bwebm\b/);
  assert.equal(result.streams.length, 1, 'The exported game take contains only the picture track');
  const track = result.streams[0];
  assert.equal(track.codec_name, 'vp8');
  assert.equal(track.codec_type, 'video');
  assert.ok(Number(track.nb_read_frames) >= 5, 'The exported file itself decodes multiple game frames');
  assert.ok(Number(result.format.duration) >= 1.1, 'The take outlasts the trim window');
  return { codec: track.codec_name, frameCount: Number(track.nb_read_frames),
    width: track.width, height: track.height, seconds: Number(result.format.duration), audioTracks: 0 };
}

const statAndHash = (page) => page.evaluate(async () => {
  const el = document.querySelector('.tgg-timeline-review-video');
  const video = await (await fetch(el.src)).arrayBuffer();
  const bytes = await crypto.subtle.digest('SHA-256', video);
  return { bytes: video.byteLength,
    sha256: [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('') };
});

try {
  browser = await chromium.launch({ executablePath: chromium.executablePath(), args: [
    '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ] });
  const isolatedGame = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  const game = await isolatedGame.newPage();
  game.setDefaultTimeout(30_000);
  await game.goto(gameOrigin + '/world.html', { waitUntil: 'domcontentloaded' });
  await game.getByRole('button', { name: /^start a new life/i }).first().click();
  await game.getByLabel('Character name').first().fill('Handoff QA');
  await game.getByRole('button', { name: /^continue$/i }).first().click();
  await game.locator('.w-card-choice').first().click();
  await game.getByRole('button', { name: /^continue$/i }).first().click();
  await game.getByRole('button', { name: /^continue$/i }).first().click();
  await game.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).click();
  await game.getByRole('button', { name: /^continue$/i }).first().click();
  await game.getByRole('button', { name: /^start career$/i }).first().click();
  await game.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await game.locator('.w-menu-entry:not(.is-disabled)').first().click();
  await game.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 60_000 });
  await game.evaluate(() => window.__TGG_WORLD__.openCinematicEditor());
  const editor = game.locator('.tgg-timeline');
  await editor.waitFor();
  await editor.locator('.tgg-timeline-source select').selectOption('apartment-intro');
  const shots = editor.locator('.tgg-timeline-shot');
  assert.equal(await shots.count(), 4);
  for (let count = 4; count > 1; count -= 1) {
    await shots.last().getByRole('button', { name: 'Delete shot', exact: true }).click();
  }
  assert.equal(await shots.count(), 1);
  await editor.getByRole('button', { name: 'Frame shot 1 from game' }).click();
  const status = editor.locator('.tgg-timeline-status');
  assert.match(await status.textContent(), /current game camera/);
  const hold = shots.first().locator('input').nth(3);
  await hold.fill('1600');
  await hold.blur();
  await editor.getByRole('button', { name: 'Copy JSON', exact: true }).click();
  const authored = JSON.parse(await editor.locator('.tgg-timeline-export').inputValue());
  const gamePose = { position: authored.shots[0].story?.pos, target: authored.shots[0].story?.target, fov: authored.shots[0].story?.fov };
  assert.ok(gamePose.position?.length === 3 && gamePose.target?.length === 3 && Number.isFinite(gamePose.fov));
  assert.equal(authored.shots[0].hold, 1600);
  // Copy JSON is a textarea-only panel; Record remains available in the Studio toolbar.
  await editor.getByRole('button', { name: 'Record review take', exact: true }).click();
  await game.waitForFunction(() => Boolean(document.querySelector('.tgg-timeline-review-video, .tgg-timeline-status.is-error')), null, { timeout: 95_000 });
  const recorded = editor.getByLabel('Recorded game preview', { exact: true });
  assert.equal(await recorded.count(), 1, await status.textContent());
  assert.match(await status.textContent(), /^\d+ game frames recorded/);
  assert.match(await recorded.getAttribute('src'), /^blob:/);
  const inPage = await statAndHash(game);
  assert.ok(inPage.bytes > 100);
  const saving = game.waitForEvent('download');
  await editor.getByRole('link', { name: 'Save take', exact: true }).click();
  const take = await saving;
  assert.equal(take.suggestedFilename(), 'tgg-review-take.webm');
  const realTakePath = join(scratch, take.suggestedFilename());
  await take.saveAs(realTakePath);
  const saved = await readFile(realTakePath);
  const savedSha = digest(saved);
  assert.equal(savedSha, inPage.sha256, 'The downloaded file has the original recorder blob bytes');
  assert.equal(saved.byteLength, inPage.bytes);
  const decoded = probeRecording(realTakePath);
  console.log('Captured real game take on ' + recorderCommit + ': ' + savedSha + ' · ' + JSON.stringify(decoded));
  await isolatedGame.close();

  const isolatedEdit = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await isolatedEdit.newPage();
  page.setDefaultTimeout(10_000);
  const external = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(editOrigin)) external.push(request.url());
  });
  await page.addInitScript(() => localStorage.setItem('tgg-world:saves:v1', 'editorial-career-sentinel'));
  await page.goto(editOrigin + '/film-studio/concept-designer.html#music-shotboard');
  const board = page.locator('#music-shotboard');
  await board.getByLabel('Track title', { exact: true }).fill('Unreleased TGG review · tempo guide only');
  await board.getByLabel('Tempo (BPM)', { exact: true }).fill('120');
  await board.getByRole('button', { name: 'Set track & tempo' }).click();
  await board.getByLabel('Shot name', { exact: true }).fill('Fresh take from the actual game camera');
  // This is a recorded camera pose, not an authored preset. Keep the editorial
  // camera unbound; the separate verification receipt carries the true pose.
  await board.getByLabel('Game-camera reference', { exact: true }).selectOption('');
  await board.getByLabel('Cue beat', { exact: true }).fill('5');
  await board.getByLabel('Source in-point (seconds)', { exact: true }).fill('0.10');
  await board.getByLabel('Clip length (seconds)', { exact: true }).fill('0.40');
  await board.getByRole('button', { name: 'Add planned shot' }).click();
  const row = board.locator('#music-shot-list article').filter({ hasText: 'Fresh take from the actual game camera' });
  assert.equal(await board.getByRole('button', { name: 'Export approved edit plan' }).isDisabled(), true);
  const selectFile = row.getByLabel('Local draft take', { exact: true });
  await selectFile.setInputFiles(realTakePath);
  const selected = await selectFile.evaluate(async (input) => {
    const file = input.files[0];
    const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return { file: file.name, bytes: file.size,
      sha256: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('') };
  });
  assert.deepEqual(selected, { file: 'tgg-review-take.webm', bytes: saved.byteLength, sha256: savedSha });
  await row.getByText('Take is playable.', { exact: false }).waitFor();
  const preview = row.getByLabel('Local draft take preview', { exact: true });
  const videoHandle = await preview.elementHandle();
  await row.getByRole('button', { name: 'Review trim', exact: true }).click();
  await page.waitForFunction((v) => v.paused && v.currentTime >= 0.5 && v.currentTime < v.duration - 0.25, videoHandle);
  const review = await preview.evaluate((video) => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 9;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const samples = [...ctx.getImageData(0, 0, canvas.width, canvas.height).data].filter((_, i) => i % 4 !== 3);
    return { spread: Math.max(...samples) - Math.min(...samples), pausedAt: video.currentTime, duration: video.duration };
  });
  assert.ok(review.spread > 10, 'The handoff video decodes as a nonblank game frame');
  await row.getByRole('button', { name: 'Approve this take', exact: true }).click();
  await board.getByLabel('Shot name', { exact: true }).fill('Unapproved shot must stay out');
  await board.getByRole('button', { name: 'Add planned shot' }).click();
  const exporting = page.waitForEvent('download');
  await board.getByRole('button', { name: 'Export approved edit plan' }).click();
  const exported = await exporting;
  const editPlan = JSON.parse(await readFile(await exported.path(), 'utf8'));
  assert.equal(editPlan.cuts.length, 1);
  assert.equal(editPlan.excludedCount, 1);
  assert.deepEqual([
    editPlan.cuts[0].sourceFile, editPlan.cuts[0].beat, editPlan.cuts[0].timelineStartMs,
    editPlan.cuts[0].clipStartMs, editPlan.cuts[0].durationMs, editPlan.cuts[0].camera,
  ], ['tgg-review-take.webm', 5, 2000, 100, 400, null]);
  assert.equal(await page.evaluate(() => localStorage.getItem('tgg-world:saves:v1')), 'editorial-career-sentinel');
  assert.deepEqual(external, []);
  console.log(JSON.stringify({
    format: 'tgg.cinematic-to-shotboard-proof.v1', recorderCommit, shotboardCommit,
    source: 'Fresh actual World capture in this workflow; not historical artifact bytes or synthetic video.',
    sha256: savedSha, bytes: saved.byteLength, ...decoded, cameraPose: gamePose, nonblank: true, trimReview: review,
    approved: editPlan.cuts[0], excluded: editPlan.excludedCount,
    noExternalMediaRequests: true, editorialSaveUntouched: true, retainedVideoArtifact: false,
  }, null, 2));
} finally {
  await browser?.close();
  await rm(scratch, { recursive: true, force: true });
}
