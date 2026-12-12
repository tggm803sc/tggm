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
