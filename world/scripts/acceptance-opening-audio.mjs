import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

// Exact built entry point, normal fresh-career UI. Later location calls are
// deliberately staged: this is an audio smoke, not a continuous driving test.
const base = process.argv[2] || 'http://127.0.0.1:4173/world.html';
const output = process.argv[3] || 'screenshots/opening-audio';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await mkdir(output, { recursive: true });
const context = await browser.newContext({ viewport: { width: 640, height: 400 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
const pageErrors = [];
const results = [];
page.on('pageerror', error => pageErrors.push(error.message));
page.setDefaultTimeout(45000);
await page.addInitScript(() => {
  // The title score has a separate, earlier AudioContext that remains
  // running at near-zero gain after starting a career. Identify the gameplay
  // master by its authored initial gain (audio.js), not context creation order.
  // An analyser in series still sends the original signal to the destination.
  const NativeAudioContext = window.AudioContext;
  window.__openingAudioProof = [];
  window.AudioContext = class extends NativeAudioContext {
    createGain() {
      const node = super.createGain();
      const connect = node.connect;
      node.connect = (...args) => {
        if (args[0] !== this.destination || node.gain.value !== 0.5) return connect.apply(node, args);
        const analyser = this.createAnalyser();
        analyser.fftSize = 2048;
        connect.call(node, analyser);
        analyser.connect(this.destination);
        window.__openingAudioProof.push({ context: this, analyser });
        return this.destination;
      };
      return node;
    }
  };
});

const tap = (label) => page.getByRole('button', { name: label }).first().tap();
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await tap(/^start a new life/i);
  await page.getByLabel('Character name').first().fill('Opening Audio QA');
  await tap(/^continue$/i);
  await page.locator('.w-card-choice').first().tap();
  await tap(/^continue$/i);
  await tap(/^continue$/i);
  await page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }).tap();
  await tap(/^continue$/i);
  await tap(/^start career$/i);
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().tap();
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 90000 });

  for (const [index, [scene, expected, position]] of [
    ['scene-family-home', 'stackhouse-interior'],
    ['scene-neighborhood', 'chester-main-street'],
    ['scene-corridor', 'i77-open-road'],
    ['scene-apartments', '721-east-residential'],
    ['scene-family-home', 'stackhouse-interior'],
    // Stage samples in the same loaded house; a scene restart would hide a
    // broken room-to-room crossfade. Near-boundary poses must hold the bed.
    ['scene-family-home', 'stackhouse-interior', [9.1, 3.25]],
    ['scene-family-home', 'stackhouse-garage', [10.1, 3.25]],
    ['scene-family-home', 'stackhouse-garage', [9.1, 3.25]],
    ['scene-family-home', 'stackhouse-interior', [8.6, 3.25]],
  ].entries()) {
    if (position) {
      const staged = await page.evaluate(([x, z]) => window.__TGG_WORLD__.session.debugTeleport(x, z), position);
      assert.ok(staged, `stage listener at ${position}`);
    } else if (index) {
      const staged = await page.evaluate(id => window.__TGG_WORLD__.session.enterScene(id), scene);
      assert.equal(staged.ok, true, `stage ${scene}`);
    }
    await page.waitForFunction(({ scene, expected }) => {
      const session = window.__TGG_WORLD__.session;
      return session.debugPose().scene === scene && session.debugState.weather.ambience === expected &&
        window.__openingAudioProof.some(tap => tap.context.state === 'running');
    }, { scene, expected });
    const sample = await page.evaluate(async () => {
      const running = window.__openingAudioProof.filter(tap => tap.context.state === 'running');
      if (running.length !== 1) throw new Error(`Expected one running game master, found ${running.length}`);
      const [chain] = running;
      const samples = new Float32Array(chain.analyser.fftSize);
      let peakRms = 0;
      let maxAbsoluteSample = 0;
      const begin = chain.context.currentTime;
      // Allow the 420ms blend to settle before sampling the actual game mix.
      await new Promise(resolve => setTimeout(resolve, 500));
      for (let n = 0; n < 6; n++) {
        chain.analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        peakRms = Math.max(peakRms, rms);
        for (const value of samples) maxAbsoluteSample = Math.max(maxAbsoluteSample, Math.abs(value));
        await new Promise(resolve => setTimeout(resolve, 40));
      }
      const session = window.__TGG_WORLD__.session;
      return { scene: session.debugPose().scene, profile: session.debugState.weather.ambience,
        rain: session.debugState.weather.rainAmbience, context: chain.context.state,
        elapsedAudioSeconds: chain.context.currentTime - begin, peakRms, maxAbsoluteSample };
    });
    assert.equal(sample.scene, scene);
    assert.equal(sample.profile, expected);
    assert.ok(sample.elapsedAudioSeconds > 0.4 && sample.peakRms > 0.00001 && sample.peakRms < 0.5 && sample.maxAbsoluteSample < 1,
      `no non-clipping output on running game mix: ${JSON.stringify(sample)}`);
    console.log('AUDIO', JSON.stringify(sample));
    results.push({ staged: index !== 0, position: position || null, ...sample });
    await page.screenshot({ path: join(output, `${index}-${expected}.png`) });
  }
  assert.deepEqual(pageErrors, []);
} finally {
  await writeFile(join(output, 'opening-audio.json'), JSON.stringify({
    entry: base, renderer: 'Chromium SwiftShader emulated touch', initialCareerViaUI: true,
    laterScenesStaged: true, garagePositionsStaged: true, signal: 'gameplay master analyser, title context excluded; combined game mix, not an isolated listening assessment',
    physicalDevice: false, results, pageErrors,
  }, null, 2) + '\n');
  await browser.close();
}
