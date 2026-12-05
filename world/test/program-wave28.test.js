/**
 * Wave 28 — W4-30 integration diagnostics report.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearDiagnostics, recordDiagnostic } from '../src/core/diagnostics.js';
import { integrationHealth } from '../src/integrations/health.js';
import {
  DIAGNOSTICS_REPORT_MAX_CHARS,
  DIAGNOSTICS_REPORT_VERSION,
  integrationDiagnosticsReport,
} from '../src/integrations/diagnostics-report.js';

const readyBridge = {
  available: true,
  handshake: {
    state: 'ready',
    host: { id: 'tgg-game', name: 'TGG Game', version: '3.2.0', capabilities: ['glb'] },
    elapsedMs: 1000,
    error: null,
  },
};
const healthy = integrationHealth({ bridge: readyBridge });

function parse(options) {
  return JSON.parse(integrationDiagnosticsReport(options));
}

test('the report carries the version, health report, caller context and log', () => {
  const report = parse({ health: healthy, extra: { mode: 'create', project: 'Pilot' } });
  assert.equal(report.reportVersion, DIAGNOSTICS_REPORT_VERSION);
  assert.equal(report.app, 'tgg-creative-universe');
  assert.ok(Number.isFinite(report.at));
  assert.equal(report.mode, 'create');
  assert.equal(report.project, 'Pilot');
  assert.equal(report.integration.status, 'ok');
  assert.equal(report.integration.services.length, 12);
  assert.equal(report.integration.bridge.state, 'ready');
  assert.ok(Array.isArray(report.events));
  assert.equal(report.oversized, undefined);
});

test('caller context is redacted by key name before it is serialised', () => {
  const json = integrationDiagnosticsReport({
    health: healthy,
    extra: {
      mode: 'create',
      provider: { apiKey: 'sk-live-123', model: 'gpt', API_KEY: 'second-secret' },
      authorization: 'Bearer abc',
      nested: [{ password: 'hunter2', label: 'visible' }],
      capabilities: ['glb', 'project'],
    },
  });
  assert.ok(!json.includes('sk-live-123'));
  assert.ok(!json.includes('second-secret'));
  assert.ok(!json.includes('Bearer abc'));
  assert.ok(!json.includes('hunter2'));
  const report = JSON.parse(json);
  assert.equal(report.provider.apiKey, '[redacted]');
  assert.equal(report.provider.API_KEY, '[redacted]');
  assert.equal(report.provider.model, 'gpt');
  assert.equal(report.authorization, '[redacted]');
  assert.equal(report.nested[0].password, '[redacted]');
  assert.equal(report.nested[0].label, 'visible');
  assert.deepEqual(report.capabilities, ['glb', 'project'], 'ordinary words are not treated as secrets');
});

test('the log is trimmed from the oldest events to fit the budget', () => {
  clearDiagnostics();
  for (let index = 1; index <= 40; index += 1) recordDiagnostic('test', `event ${index}`);

  const json = integrationDiagnosticsReport({ health: healthy, maxChars: 6000 });
  const report = JSON.parse(json);
  assert.ok(json.length <= 6000, `report is ${json.length} characters`);
  assert.ok(report.eventsTruncated > 0, 'old events were dropped');
  assert.ok(report.events.length < 40);
  const seqs = report.events.map((event) => event.seq);
  assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b), 'remaining events keep their order');
  assert.equal(seqs.at(-1), 40, 'the newest event survives');
  clearDiagnostics();
});

test('an impossible budget returns a reduced report marked oversized', () => {
  clearDiagnostics();
  for (let index = 1; index <= 5; index += 1) recordDiagnostic('test', `event ${index}`);

  const report = parse({ health: healthy, maxChars: 600 });
  assert.equal(report.oversized, true);
  assert.deepEqual(report.events, []);
  assert.equal(report.reportVersion, DIAGNOSTICS_REPORT_VERSION);
  assert.equal(report.integration.status, 'ok');
  assert.ok(report.eventsTruncated >= 5, 'the reduced report says how much was dropped');
  clearDiagnostics();
});

test('injected health is reported as-is instead of re-probing the bridge', () => {
  const injected = integrationHealth({ bridge: { available: false, handshake: { state: 'timeout', host: null, elapsedMs: 1500, error: 'No acknowledgement within 1500 ms.' } } });
  const report = parse({ health: injected });
  assert.equal(report.integration.status, 'attention');
  assert.deepEqual(report.integration.issues.map((issue) => issue.code), ['bridge.timeout']);
  assert.equal(report.integration.bridge.state, 'timeout');
});

test('the default report stays under the document budget', () => {
  clearDiagnostics();
  const json = integrationDiagnosticsReport({ health: healthy });
  assert.ok(json.length <= DIAGNOSTICS_REPORT_MAX_CHARS);
  assert.equal(JSON.parse(json).oversized, undefined);
});
