import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeStudioWaveform, waveformWidth } from '../src/world/game/studio-waveform.js';
import { decodePeaks } from '../src/world/studio-console.js';

test('signed display keeps real channel transients and silence without changing older mono peaks', async () => {
  const left = Float32Array.of(0, 0, 0.75, -0.25, 0.5, 0.5);
  const right = Float32Array.of(0, 0, -0.75, 0.25, -0.5, -0.5);
  const wave = await analyzeStudioWaveform([left, right], { buckets: 3 });
  assert.deepEqual([...wave.low], [0, -0.75, -0.5]);
  assert.deepEqual([...wave.high], [0, 0.75, 0.5]);
  assert.deepEqual(wave.peaks, [0, 0, 0]);
  const mono = Float32Array.of(0.25, 0.75, -0.5, -0.25, 0, 0);
  const signed = await analyzeStudioWaveform([mono], { buckets: 3 });
  assert.deepEqual([...signed.low], [0.25, -0.5, 0]);
  assert.deepEqual([...signed.high], [0.75, -0.25, 0]);
  assert.deepEqual(signed.peaks, decodePeaks(mono, 3));
});

test('analysis yields against a sample-read budget and stops on abort', async () => {
  const pcm = Float32Array.from({ length: 100 }, (_, i) => i / 100);
  const batch = await analyzeStudioWaveform([pcm, pcm], { buckets: 3 });
  let yields = 0;
  const sliced = await analyzeStudioWaveform([pcm, pcm], {
    buckets: 3, samplesPerSlice: 16, yieldControl: async () => { yields++; },
  });
  assert.equal(yields, 12);
  assert.deepEqual(sliced, batch);
  assert.deepEqual(batch.peaks, decodePeaks(pcm, 3));
  const abort = new AbortController();
  await assert.rejects(analyzeStudioWaveform([pcm], { signal: abort.signal, samplesPerSlice: 8,
    yieldControl: async () => { abort.abort(); } }), { name: 'AbortError' });
});

test('lane width is source seconds on the shared timeline, not separate stretching', () => {
  assert.equal(waveformWidth(3, 12, 320), 80);
  assert.equal(waveformWidth(12, 12, 320), 320);
  assert.equal(waveformWidth(3, 0, 320), 0);
});
