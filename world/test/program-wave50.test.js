/**
 * Wave 50 — W2-01 material audit and W4-32 secrets boundary.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MATERIAL_PRESETS } from '../src/create/materials.js';
import { auditMaterialPresets } from '../src/create/material-audit.js';
import { auditSecretsBoundary } from '../src/integrations/secrets-boundary.js';

const preset = (overrides = {}) => ({ label: 'Test', color: '#112233', roughness: 0.5, metalness: 0, ...overrides });

test('W2-01 the shipped presets pass with physical coverage', () => {
  const report = auditMaterialPresets();
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.equal(report.status, 'ok');
  assert.equal(report.coverage.total, Object.keys(MATERIAL_PRESETS).length);
  assert.ok(report.coverage.metal >= 3);
  assert.ok(report.coverage.transparent >= 1);
  assert.ok(report.coverage.emissive >= 2);
  assert.ok(report.ids.includes('chrome') && report.ids.includes('glass'));
});

test('W2-01 the audit catches bad values and duplicate labels', () => {
  const report = auditMaterialPresets({
    a: preset({ label: 'Same' }),
    b: preset({ label: 'same', color: 'red', roughness: 2, metalness: -1 }),
    c: preset({ transparent: true }),
    d: preset({ emissive: 'nope', emissiveIntensity: 0 }),
  });
  assert.equal(report.ok, false);
  const fields = report.issues.map((issue) => issue.field);
  assert.ok(fields.includes('label'));
  assert.ok(fields.includes('color'));
  assert.ok(fields.includes('roughness'));
  assert.ok(fields.includes('metalness'));
  assert.ok(fields.includes('opacity'));
  assert.ok(fields.includes('emissive'));
  assert.ok(fields.includes('emissiveIntensity'));
});

test('W4-32 clean exports report clean', () => {
  const report = auditSecretsBoundary({
    project: JSON.stringify({ format: 'tgg-creative-universe', name: 'Scene', objects: [] }),
    diagnostics: { status: 'ok', issues: [] },
  });
  assert.deepEqual(report, { ok: true, status: 'clean', scanned: ['project', 'diagnostics'], findings: [] });
});

test('W4-32 secret-shaped values are reported by location and never echoed', () => {
  const fakeGoogle = `AIza${'A'.repeat(24)}`;
  const report = auditSecretsBoundary({
    project: { name: 'Scene', nested: { note: `key ${fakeGoogle}` } },
    payload: 'Authorization: Bearer abcdefghijklmnop',
  });
  assert.equal(report.ok, false);
  assert.equal(report.status, 'review');
  assert.equal(report.findings.length, 2);
  assert.ok(report.findings.some((finding) => /Possible Google API key/.test(finding.reason)));
  assert.ok(report.findings.some((finding) => /bearer token/.test(finding.reason)));
  const text = JSON.stringify(report);
  assert.equal(text.includes(fakeGoogle), false);
  assert.equal(text.includes('abcdefghijklmnop'), false);
});

test('W4-32 secret-named fields are found without scanning live keys', () => {
  const report = auditSecretsBoundary({
    payload: { nested: { apiKey: 'not-a-real-value' }, authorization: '' },
  });
  assert.equal(report.findings.length, 1);
  assert.match(report.findings[0].where, /payload\.nested\.apiKey$/);
  assert.match(report.findings[0].reason, /Secret-named field/);
  assert.equal(JSON.stringify(report).includes('not-a-real-value'), false);
});
