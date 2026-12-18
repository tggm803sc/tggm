import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearDiagnostics,
  diagnosticsReport,
  listDiagnostics,
  recordDiagnostic,
} from '../src/core/diagnostics.js';

test('diagnostics keeps a bounded newest-first-safe event log', () => {
  clearDiagnostics();
  const error = new Error('disk full');
  const first = recordDiagnostic('autosave', 'Autosave failed', error);
  error.message = 'mutated after capture';

  const captured = listDiagnostics()[0];
  assert.equal(captured.kind, 'autosave');
  assert.equal(captured.detail, 'Autosave failed');
  assert.equal(captured.error.message, 'disk full', 'the error is copied, not retained');
  assert.notEqual(captured.error, error);

  const copy = listDiagnostics();
  copy[0].detail = 'changed outside the log';
  assert.equal(listDiagnostics()[0].detail, 'Autosave failed', 'callers get a copy');

  for (let i = 0; i < 60; i++) recordDiagnostic('test', `event ${i}`);
  const list = listDiagnostics();
  assert.equal(list.length, 50);
  assert.equal(list.at(-1).detail, 'event 59');
  assert.ok(list[0].seq > first.seq, 'the oldest events are dropped');

  const report = diagnosticsReport({ appVersion: '0.1.0' });
  assert.equal(report.app, 'tgg-creative-universe');
  assert.equal(report.appVersion, '0.1.0');
  assert.equal(report.events.length, 50);

  clearDiagnostics();
  assert.equal(listDiagnostics().length, 0);
});
