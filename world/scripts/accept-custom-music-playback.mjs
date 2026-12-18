/** A contained Chromium exercise for the media boundary. It serves an in-memory
 * sine wave, not a recording, on a throwaway loopback-only origin. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const sampleRate = 8000;
const pcm = Buffer.alloc(sampleRate * 12 * 2);
for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(1200 * Math.sin(2 * Math.PI * 240 * i / sampleRate)), i * 2);
const wavHeader = Buffer.alloc(44);
wavHeader.write('RIFF'); wavHeader.writeUInt32LE(36 + pcm.length, 4); wavHeader.write('WAVEfmt ', 8);
wavHeader.writeUInt32LE(16, 16); wavHeader.writeUInt16LE(1, 20); wavHeader.writeUInt16LE(1, 22);
wavHeader.writeUInt32LE(sampleRate, 24); wavHeader.writeUInt32LE(sampleRate * 2, 28);
wavHeader.writeUInt16LE(2, 32); wavHeader.writeUInt16LE(16, 34);
wavHeader.write('data', 36); wavHeader.writeUInt32LE(pcm.length, 40);
const wav = Buffer.concat([wavHeader, pcm]);

const prefix = '/nested/world';
const playbackModule = await readFile(new URL('../src/world/game/custom-music-playback.js', import.meta.url));
const catalogModule = await readFile(new URL('../src/world/story/custom-music-catalog.js', import.meta.url));
let audioRequests = [];
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (path === prefix + '/world.html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(`<!doctype html><meta charset="utf-8"><body><main></main>
      <script type="module">
        import { createCustomMusicPlayback, makeCustomMusicControls } from './src/world/game/custom-music-playback.js';
        let muted = false;
        const track = { id: 'tone', title: 'Synthetic tone', audioPath: './audio/tgg-catalog/Synthetic%20tone.wav' };
        const missing = { id: 'missing', title: 'Missing recording', audioPath: 'Missing.wav' };
        const rejected = { id: 'rejected', title: 'Off-origin reference', audioPath: 'https://invalid.invalid/bad.wav' };
        const items = [];
        const original = createCustomMusicPlayback({ isMuted: () => muted, createMedia: () => {
          const audio = new Audio(); items.push(audio); return audio;
        } });
        const controls = makeCustomMusicControls({player: original});
        document.querySelector('main').append(controls.root);
        controls.setSource('car', [track, missing, rejected]);
        window.exercise = { items, state: () => original.state, mute: value => { muted = value; },
          source: id => controls.setSource(id, id ? [track] : []) };
      </script>`);
  }
  if (path === prefix + '/src/world/game/custom-music-playback.js' || path === prefix + '/src/world/story/custom-music-catalog.js') {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    return res.end(path.includes('/game/') ? playbackModule : catalogModule);
  }
  if (path.startsWith(prefix + '/audio/tgg-catalog/')) audioRequests.push(path);
  if (path === prefix + '/audio/tgg-catalog/Synthetic%20tone.wav') {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    if (range) {
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${wav.length}`);
    }
    res.setHeader('Content-Length', end - start + 1);
    return res.end(wav.subarray(start, end + 1));
  }
  res.statusCode = 404;
  res.end('Not found');
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.TGG_CHROME || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const offOrigin = [];
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    offOrigin.push(route.request().url());
    return route.abort();
  });
  await page.goto(origin + prefix + '/world.html');
  const panel = page.locator('.w-custom-music');
  const select = panel.getByLabel('Choose a catalog track');
  const play = panel.getByRole('button', { name: 'Play track' });
  const status = panel.getByRole('status');
  await panel.locator('summary').tap();
  await select.selectOption('tone');
  assert.equal(audioRequests.length, 0, 'a visible source and chosen track do not load any audio');
  await page.evaluate(() => window.exercise.mute(true));
  await play.tap();
  await status.filter({ hasText: 'Game sound is muted' }).waitFor();
  assert.equal(audioRequests.length, 0);
  await page.evaluate(() => window.exercise.mute(false));
  assert.equal(await page.evaluate(() => window.exercise.items.length), 0);
  await play.tap();
  await status.filter({ hasText: 'Playing “Synthetic tone”' }).waitFor();
  await page.waitForFunction(() => window.exercise.items[0].currentTime > 0);
  assert.ok(audioRequests.every(path => path === prefix + '/audio/tgg-catalog/Synthetic%20tone.wav'));

  await page.evaluate(() => window.exercise.source('studio'));
  assert.equal(await page.evaluate(() => window.exercise.state().state), 'idle');
  assert.equal(await page.evaluate(() => window.exercise.items[0].paused && !window.exercise.items[0].hasAttribute('src')), true);
  await panel.locator('summary').tap();
  await play.tap();
  await status.filter({ hasText: 'Playing “Synthetic tone”' }).waitFor();
  await panel.getByRole('button', { name: 'Stop' }).tap();
  await status.filter({ hasText: 'Choose a track' }).waitFor();

  // Recreate the car's options and prove invalid metadata never generates a request.
  await page.reload();
  await panel.locator('summary').tap();
  await select.selectOption('missing');
  await play.tap();
  await status.filter({ hasText: 'Audio could not play' }).waitFor();
  const beforeRejected = audioRequests.length;
  await select.selectOption('rejected');
  await play.tap();
  await status.filter({ hasText: 'Audio could not play' }).waitFor();
  assert.equal(audioRequests.length, beforeRejected);
  assert.deepEqual(offOrigin, []);
  console.log('PASS: browser played a generated WAV after tap; no autoplay, no audio while muted, source switch and Stop detached media, missing file recovered, zero off-origin requests.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
