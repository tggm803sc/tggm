// Focused Chromium proof using actual controls and synthesized silence. It
// neither starts gameplay nor opens any owner audio, network path, or save.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const OUTPUT_URL = 'http://rotation.test/';
const modules = await build({
  stdin: {
    contents: `
      import { makeCustomMusicControls, createCustomMusicPlayback, linkCatalogToWorldRadio } from './src/world/game/custom-music-playback.js';
      import { superstarReleaseRotationFor } from './src/world/story/superstar-release-rotation.js';
      import { createWorldRadio } from './src/world/game/world-radio.js';
      const effects = [];
      const media = [];
      const radio = createWorldRadio({ station: 'charlotte-heat' });
      radio.setMix({ zone:'car' });
      const player = createCustomMusicPlayback({ createMedia: () => {
        const item = new Audio();
        const play = item.play.bind(item);
        item.play = () => {
          effects.push(radio.snapshot().audible ? 'overlap' : 'held');
          return play();
        };
        media.push(item);
        return item;
      } });
      linkCatalogToWorldRadio(player, radio);
      const listen = document.createElement('button');
      listen.textContent = 'Listen to built-in radio';
      listen.addEventListener('click', () => radio.toggle(true));
      const controls = makeCustomMusicControls({ player });
      document.body.append(listen, controls.root);
      window.fixture = { effects, media, radio, player,
        use(source) { controls.setSource(source, superstarReleaseRotationFor(source)); }
      };
      window.fixture.use('car');
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
});
function syntheticSilence() {
  const rate = 8000, samples = rate * 4, data = Buffer.alloc(44 + samples * 2);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  return data;
}
const browser = await chromium.launch({
  ...(process.env.TGG_CHROMIUM_PATH ? { executablePath: process.env.TGG_CHROMIUM_PATH } : {}),
  args:['--disable-dev-shm-usage'],
});
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const unexpected = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url === OUTPUT_URL) return route.fulfill({ contentType:'text/html', body: '<!doctype html><title>Rotation proof</title><link rel="icon" href="data:,"><body><script type="module" src="/fixture.js"></script></body>' });
    if (url === OUTPUT_URL + 'fixture.js') return route.fulfill({ contentType:'text/javascript', body:modules.outputFiles[0].text });
    unexpected.push(url);
    return route.abort();
  });
  await page.goto(OUTPUT_URL);
  const findButton = name => page.getByRole('button', { name, exact:true });
  const picker = page.getByLabel('Choose a catalog track');
  for (const source of ['car', 'studio', 'boombox', 'stage']) {
    await page.evaluate(source => window.fixture.use(source), source);
    await page.locator('summary').click();
    assert.equal(await picker.locator('option').count(), 21);
    assert.match(await page.getByRole('status').textContent(), /no recording is included/);
    assert.equal(await findButton('Play track').isDisabled(), true);
    assert.equal(await page.evaluate(() => window.fixture.media.length), 0);
  }
  await page.evaluate(() => window.fixture.use('car'));
  await page.locator('summary').click();
  await picker.selectOption('yung-superstar-release:dark-spirits');
  await page.locator('input[type=file]').setInputFiles({ name:'synthetic-silence.wav', mimeType:'audio/wav', buffer:syntheticSilence() });
  assert.match(await page.getByRole('status').textContent(), /Press Play/);
  assert.equal(await page.evaluate(() => window.fixture.media.length), 0);
  assert.equal(await page.evaluate(() => window.fixture.radio.snapshot().audible), false, 'default is silent');
  await findButton('Listen to built-in radio').click();
  await page.waitForFunction(() => window.fixture.radio.snapshot().audible);
  await findButton('Play track').click();
  await page.waitForFunction(() => window.fixture.player.state.state === 'playing');
  assert.deepEqual(await page.evaluate(() => ({
    held:window.fixture.radio.snapshot().catalogActive,
    playing:window.fixture.media.at(-1).paused === false,
    started:window.fixture.effects,
  })), { held:true, playing:true, started:['held'] });
  await findButton('Stop').click();
  await page.waitForFunction(() => window.fixture.radio.snapshot().audible);
  assert.equal(await page.evaluate(() => window.fixture.media.at(-1).hasAttribute('src')), false);
  await page.evaluate(() => window.fixture.use('studio'));
  await page.locator('summary').click();
  await findButton('Play track').click();
  await page.waitForFunction(() => window.fixture.player.state.state === 'playing');
  await page.evaluate(() => window.fixture.use(null));
  assert.equal(await page.evaluate(() => window.fixture.player.state.state), 'idle');
  assert.equal(await page.evaluate(() => window.fixture.radio.snapshot().audible), true);
  assert.equal(await page.evaluate(() => window.fixture.media.at(-1).hasAttribute('src')), false);
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  await page.reload();
  await page.locator('summary').click();
  assert.equal(await findButton('Play track').isDisabled(), true, 'reload never retains the file');
  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors, []);
  console.log('PASS: car/studio/boombox/stage each list 21 releases; no audio by default; explicit local Play held and restored built-in radio; leaving cleared playback; reload forgot the file; zero network audio or save writes.');
} finally {
  await browser.close();
}
