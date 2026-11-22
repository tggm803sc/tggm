/** Wave 54 — game export budget, texture limits and warning gate. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatGameBudget, gameExportBudget, gameExportGate } from '../src/game/export-budget.js';

const MiB = 1024 * 1024;

test('W5-25 export budget summarises meshes, triangles, textures and GLB bytes', () => {
  const budget = gameExportBudget({
    ok: true,
    data: { byteLength: 2 * MiB },
    validation: { stats: { meshes: 3, vertices: 120, triangles: 40, materials: 2 } },
    textureReport: { ok: true, count: 2, totalEncodedBytes: 1.5 * MiB, limits: { totalEncodedBytes: 24 * MiB } },
    warnings: ['Fallback material used.'],
  });
  assert.deepEqual(budget, {
    meshes: 3,
    triangles: 40,
    textures: 2,
    textureBytes: 1.5 * MiB,
    textureLimit: 24 * MiB,
    glbBytes: 2 * MiB,
  });
  assert.equal(formatGameBudget(budget), '3 meshes · 40 tris · 2 textures (1.5 MB / 24 MB) · 2.00 MB GLB');
  assert.equal(formatGameBudget({}), 'No export data yet.');
});

test('W5-27 invalid validation and texture overruns block an export', () => {
  const invalid = gameExportGate({
    ok: false,
    message: 'The exported glTF failed validation.',
    validation: { ok: false, errors: ['Missing POSITION accessor.'] },
    textureReport: { ok: false, warnings: ['Textures exceed the budget.'] },
  });
  assert.equal(invalid.allowed, false);
  assert.deepEqual(invalid.blockers, [
    'The exported glTF failed validation.',
    'Missing POSITION accessor.',
    'Textures exceed the budget.',
  ]);

  const valid = gameExportGate({
    ok: true,
    validation: { ok: true, stats: { meshes: 1, triangles: 2 } },
    textureReport: { ok: true, count: 0 },
    warnings: ['Shader fallback used.'],
  });
  assert.equal(valid.allowed, true);
  assert.deepEqual(valid.blockers, []);
  assert.deepEqual(valid.warnings, ['Shader fallback used.']);
  assert.equal(valid.budget.meshes, 1);
});

test('W5-26 texture overruns remain visible in the budget warning list', () => {
  const result = {
    ok: true,
    validation: { ok: true, stats: { meshes: 1, triangles: 2 } },
    textureReport: {
      ok: false,
      count: 1,
      totalEncodedBytes: 26 * MiB,
      limits: { totalEncodedBytes: 24 * MiB },
      warnings: ['Embedded textures use 26.00 MB; budget is 24.00 MB.'],
    },
  };
  const gate = gameExportGate(result);
  assert.equal(gate.allowed, false);
  assert.match(gate.blockers[0], /26\.00 MB/);
  assert.deepEqual(gate.warnings, gate.blockers);
  assert.equal(gate.budget.textureLimit, 24 * MiB);
});
