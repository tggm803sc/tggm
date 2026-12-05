/**
 * Wave 47 — W4-31 integration settings panel summary.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { integrationPanelLines, integrationPanelSummary } from '../src/integrations/panel.js';

const handled = {
  handshake: { state: 'ready', host: { id: 'tgg', name: 'TGG Game', version: '2.1', capabilities: ['glb', 'film'] } },
  globals: ['TGG', '__tgg'],
};

test('the summary reports counts, host and queue without the scene', () => {
  const summary = integrationPanelSummary({
    bridge: handled,
    health: { status: 'attention', services: [{}, {}], formats: [{}, {}, {}], issues: [{ severity: 'warning', message: 'Bridge handshake is stale.' }] },
    queueSize: 2.6,
  });
  assert.equal(summary.status, 'attention');
  assert.equal(summary.handshake, 'ready');
  assert.equal(summary.services, 2);
  assert.equal(summary.formats, 3);
  assert.deepEqual(summary.globals, ['TGG', '__tgg']);
  assert.deepEqual(summary.host, { name: 'TGG Game', version: '2.1', capabilities: 2 });
  assert.deepEqual(summary.issues, [{ severity: 'warning', message: 'Bridge handshake is stale.' }]);
  assert.equal(summary.queue, 3);
});

test('notes are capped and long text is truncated', () => {
  const issues = Array.from({ length: 7 }, (_, index) => ({ severity: 'info', message: `note ${index}` }));
  issues[0].message = 'x'.repeat(500);
  const summary = integrationPanelSummary({ health: { issues }, queueSize: -4 });
  assert.equal(summary.issueCount, 7);
  assert.equal(summary.issues.length, 4);
  assert.equal(summary.issues[0].message.length, 120);
  assert.equal(summary.queue, 0);
});

test('missing inputs degrade to idle defaults', () => {
  const summary = integrationPanelSummary();
  assert.equal(summary.status, 'unknown');
  assert.equal(summary.handshake, 'idle');
  assert.equal(summary.host, null);
  assert.equal(summary.queue, 0);
  assert.ok(summary.services > 0, 'manifest services back the count');
});

test('panel lines add only queue and note detail', () => {
  const summary = integrationPanelSummary({
    bridge: handled,
    health: { status: 'ok', services: [{}], formats: [{}], issues: [{ severity: 'info', message: 'No host bridge is available.' }] },
    queueSize: 1,
  });
  const lines = integrationPanelLines(summary);
  assert.deepEqual(lines, [
    '1 export waiting for delivery',
    'Notes (1): info: No host bridge is available.',
  ]);

  assert.deepEqual(integrationPanelLines(integrationPanelSummary()), []);
});
