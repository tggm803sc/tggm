import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GARAGE_PRESET, PREVIEW_HREF, buildOutcome, localStudio } from '../src/garage-build-contract.mjs';
const valid = { ...GARAGE_PRESET, state:'ready', source:'curated', checks:{ build:'passed', tests:'passed' }, previewHref:PREVIEW_HREF };
test('shows a preview only after exact preset build and test checks pass', () => {
  assert.equal(buildOutcome(200, valid).href, PREVIEW_HREF);
  for (const patch of [{ scene:'apartment' }, { source:'ollama' }, { checks:{ build:'passed' } },
    { previewHref:'https://example.invalid/world.html' }, { previewHref: PREVIEW_HREF + '?x=1' }, { state:'busy' }]) {
    assert.equal(buildOutcome(200, { ...valid, ...patch }).href, undefined);
  }
  for (const code of [401, 403, 404, 500]) assert.equal(buildOutcome(code, valid).href, undefined);
});
test('public pages and non-HTTP origins cannot request a build', () => {
  assert.equal(localStudio(new URL('http://127.0.0.1:5173/game-studio/')), true);
  assert.equal(localStudio(new URL('https://tggm803sc.github.io/tggm/world/game-studio/')), false);
  assert.equal(localStudio(new URL('file:///game-studio/index.html')), false);
});

test('correlates and validates server-confirmed job stages, cancellation and evidence', async () => {
  const { buildJobHref, buildProgress } = await import('../src/garage-build-contract.mjs');
  const jobId = 'a'.repeat(32);
  assert.equal(buildJobHref(jobId), '/__tgg/studio/build/' + jobId);
  for (const bad of ['../../bad', 'b', 'c'.repeat(65), 'https://bad.invalid/']) assert.equal(buildJobHref(bad), null);
  assert.equal(buildProgress(202, { jobId, state:'running', stage:'testing' }, jobId).active, true);
  assert.equal(buildProgress(200, { jobId, state:'running', stage:'toString' }, jobId), null);
  assert.equal(buildProgress(200, { ...valid, jobId }, 'b'.repeat(32)), null);
  assert.match(buildProgress(200, { jobId, state:'cancelled' }, jobId).text, /confirmed cancellation/);
  assert.equal(buildProgress(202, { ...valid, jobId }, jobId), null);
  assert.equal(buildProgress(200, { ...valid, jobId }, jobId).href, PREVIEW_HREF);
});
