import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { rehearseWorldPreview } from '../rehearse-world-preview.mjs';

const baselineCommit = 'a'.repeat(40);
const candidateCommit = 'b'.repeat(40);
async function pair(t, candidateOptions = {}) {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-rehearsal-test-'));
  t.after(() => fs.rm(box, { recursive: true, force: true }));
  const baseline = path.join(box, 'base'), candidate = path.join(box, 'next');
  async function build(dir, commit, options = {}) {
    await fs.mkdir(path.join(dir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(dir, 'tgg-preview-build.json'), JSON.stringify({ commit: options.marker || commit }));
    const module = options.remote ? 'https://example.org/foreign.js' : './assets/world-' + commit[0] + '.js';
    if (!options.missingWorld) await fs.writeFile(path.join(dir, 'world.html'), '<script type="module" src="' + module + '"></script>');
    await fs.writeFile(path.join(dir, 'index.html'), '<p>Existing Deploy fallback must not hide missing JS</p>');
    if (!options.missing) await fs.writeFile(path.join(dir, 'assets', 'world-' + commit[0] + '.js'), 'export const commit = "' + commit + '";');
  }
  await build(baseline, baselineCommit);
  await build(candidate, candidateCommit, candidateOptions);
  return { baseline, baselineCommit, candidate, candidateCommit };
}

test('serves both exact revisions, exercises rollback and leaves external state alone', async t => {
  const input = await pair(t);
  const prod = path.join(path.dirname(input.baseline), 'production-sentinel');
  await fs.mkdir(prod);
  const sentinel = path.join(prod, 'marker');
  await fs.writeFile(sentinel, 'keep');
  const prev = process.env.TGG_DEPLOY_DATA;
  process.env.TGG_DEPLOY_DATA = prod;
  try {
    const out = await rehearseWorldPreview(input);
    assert.equal(out.ok, true);
    assert.equal(out.candidate.smoke.commit, candidateCommit);
    assert.notEqual(out.baseline.digest, out.candidate.digest);
    assert.equal(out.baseline.digest, out.rollback.digest);
    assert.equal(out.baseline.module, out.rollback.module);
    assert.equal(out.productionChanged, false);
    assert.deepEqual(await fs.readdir(prod), ['marker']);
    assert.equal(await fs.readFile(sentinel, 'utf8'), 'keep');
  } finally {
    if (prev === undefined) delete process.env.TGG_DEPLOY_DATA;
    else process.env.TGG_DEPLOY_DATA = prev;
  }
});

test('missing compiled JavaScript fails smoke and restores baseline from verified bytes', async t => {
  const out = await rehearseWorldPreview(await pair(t, { missing: true }));
  assert.equal(out.ok, false);
  assert.match(out.candidate.error, /content type/);
  assert.equal(out.rollback.commit, baselineCommit);
  assert.equal(out.rollback.digest, out.baseline.digest);
});

test('external script never fetched and failed candidate is restored', async t => {
  const out = await rehearseWorldPreview(await pair(t, { remote: true }));
  assert.equal(out.ok, false);
  assert.match(out.candidate.error, /one local compiled module/);
  assert.equal(out.rollback.commit, baselineCommit);
});

test('rejects wrong, repeated and partial Git pins before preview', async t => {
  const input = await pair(t, { marker: 'c'.repeat(40) });
  await assert.rejects(rehearseWorldPreview(input), /match pinned commit/);
  await assert.rejects(rehearseWorldPreview({ ...input, candidateCommit: baselineCommit }), /different commits/);
  await assert.rejects(rehearseWorldPreview({ ...input, candidateCommit: 'b0' }), /full lowercase Git/);
});

test('HTML fallback cannot stand in for missing World entry', async t => {
  const input = await pair(t, { missingWorld: true });
  await fs.writeFile(path.join(input.candidate, 'index.html'), '<script type="module" src="./assets/world-b.js"></script>');
  const out = await rehearseWorldPreview(input);
  assert.equal(out.ok, false);
  assert.match(out.candidate.error, /missing its World entry HTML/);
  assert.equal(out.rollback.commit, baselineCommit);
});
