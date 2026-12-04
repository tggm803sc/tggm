import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { censusReport, countExtensions, walkFiles } from '../scripts/lib/asset-census.mjs';

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tgg-census-'));
  for (const [relative, bytes] of Object.entries(files)) {
    const full = path.join(root, relative);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, bytes);
  }
  return root;
}

test('counting ignores extensions outside the census', () => {
  const counts = countExtensions(['a.glb', 'b.glb', 'c.jpg', 'd.hdr', 'e.js', 'f.map']);
  assert.deepEqual(counts, { '.glb': 2, '.jpg': 1, '.hdr': 1 });
});

test('walking skips the directories that are never shipped', () => {
  const root = tree({
    'src/assets/a.glb': 'x',
    'src/node_modules/pkg/b.glb': 'x',
    'public/assets/studio/c.glb': 'x',
    'test-support/assets/d.glb': 'x',
    'deploy/e.glb': 'x',
  });
  const files = walkFiles(root).sort();
  assert.deepEqual(files, ['public/assets/studio/c.glb', 'src/assets/a.glb']);
  assert.deepEqual(countExtensions(files), { '.glb': 2, '.jpg': 0, '.hdr': 0 });
});

test('a bundle that matches its sources passes', () => {
  const report = censusReport({
    floors: { '.glb': 2, '.jpg': 1, '.hdr': 0 },
    sources: { '.glb': 2, '.jpg': 1, '.hdr': 0 },
    bundle: { '.glb': 2, '.jpg': 1, '.hdr': 0 },
  });
  assert.equal(report.ok, true, report.problems.join('; '));
  assert.deepEqual(report.rows.map((row) => row.ext), ['.glb', '.jpg', '.hdr']);
});

test('a build that drops an asset fails with the count it lost', () => {
  const report = censusReport({
    floors: { '.glb': 2 },
    sources: { '.glb': 2 },
    bundle: { '.glb': 1 },
    extensions: ['.glb'],
  });
  assert.equal(report.ok, false);
  assert.match(report.problems.join(' '), /build ships 1 \.glb file\(s\) but the source tree has 2/);
});

test('deleting a committed asset fails even though the build is consistent', () => {
  const report = censusReport({
    floors: { '.glb': 40 },
    sources: { '.glb': 12 },
    bundle: { '.glb': 12 },
    extensions: ['.glb'],
  });
  assert.equal(report.ok, false);
  assert.match(report.problems.join(' '), /an asset was deleted rather than dropped by the build/);
});

test('committed asset floors are minimums and allow additional delivered assets', () => {
  const report = censusReport({
    floors: { '.glb': 12, '.jpg': 31, '.hdr': 3 },
    sources: { '.glb': 43, '.jpg': 31, '.hdr': 3 },
    bundle: { '.glb': 43, '.jpg': 31, '.hdr': 3 },
  });
  assert.equal(report.ok, true, report.problems.join('; '));
});

test('the repository still meets every committed asset floor', () => {
  const floors = JSON.parse(fs.readFileSync('scripts/lib/asset-floors.json', 'utf8'));
  const sources = countExtensions([...walkFiles('src'), ...walkFiles('public')]);
  for (const ext of ['.glb', '.jpg', '.hdr']) {
    assert.ok(
      sources[ext] >= floors[ext.slice(1)],
      `${ext}: the source tree has ${sources[ext]} but the committed floor requires at least ${floors[ext.slice(1)]}; update scripts/lib/asset-floors.json only when a real runtime asset is intentionally removed`,
    );
  }
});
