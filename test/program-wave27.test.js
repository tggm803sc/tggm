/**
 * Wave 27 — W4-29 integration health check.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_PROTOCOL_VERSION } from '../src/core/contracts.js';
import { INTEGRATION_MANIFEST } from '../src/integrations/manifest.js';
import { HEALTH_HANDSHAKE_STALE_MS, healthSummary, integrationHealth } from '../src/integrations/health.js';

const readyBridge = (elapsedMs = 1000) => ({
  available: true,
  handshake: {
    state: 'ready',
    host: { id: 'tgg-game', name: 'TGG Game', version: '3.2.0', capabilities: ['glb', 'project'] },
    elapsedMs,
    error: null,
  },
});

test('a stock manifest reports healthy with every service and format accounted for', () => {
  const health = integrationHealth({ bridge: readyBridge() });
  assert.equal(health.status, 'ok');
  assert.equal(health.protocol, BRIDGE_PROTOCOL_VERSION);
  assert.equal(health.version, INTEGRATION_MANIFEST.version);
  assert.equal(health.services.length, INTEGRATION_MANIFEST.services.length);
  assert.equal(health.formats.length, Object.keys(INTEGRATION_MANIFEST.formats).length);
  assert.deepEqual(health.issues, []);
  assert.deepEqual(health.counts, { error: 0, warning: 0, info: 0 });
  assert.ok(Number.isFinite(health.checkedAt));
});

test('services record their module, export count and whether an adapter backs them', () => {
  const health = integrationHealth({ bridge: readyBridge() });
  const project = health.services.find((service) => service.id === 'project');
  const bridge = health.services.find((service) => service.id === 'bridge');
  assert.equal(project.adapter, true);
  assert.match(project.module, /project\.js$/);
  assert.ok(project.exports > 0);
  assert.equal(bridge.adapter, false, 'the bridge is a protocol, not a document adapter');
  assert.ok(bridge.exports > 0);
  health.formats.forEach((format) => {
    assert.ok(format.id, `${format.key} has an id`);
    assert.ok(format.mediaType, `${format.key} has a media type`);
    assert.ok(format.version !== null, `${format.key} has a version`);
  });
});

test('a service without an adapter degrades the report', () => {
  const health = integrationHealth({
    bridge: readyBridge(),
    services: [{ id: 'material', module: '../create/material-assets.js', exports: ['validateMaterialAsset'] }, { id: 'ghost', module: '../ghost.js', exports: ['ghost'] }],
  });
  assert.equal(health.status, 'degraded');
  assert.ok(health.issues.some((issue) => issue.code === 'service.adapter' && issue.severity === 'error' && /No adapter/.test(issue.message)));
  assert.equal(health.counts.error, health.issues.length);
});

test('duplicate services and empty export lists are errors', () => {
  const duplicated = integrationHealth({ bridge: readyBridge(), services: [INTEGRATION_MANIFEST.services[0], INTEGRATION_MANIFEST.services[0]] });
  assert.ok(duplicated.issues.some((issue) => issue.code === 'service.duplicate'));
  const empty = integrationHealth({ bridge: readyBridge(), services: [{ id: 'project', module: '../project/io.js', exports: [] }] });
  assert.ok(empty.issues.some((issue) => issue.code === 'service.exports'));
  assert.equal(empty.status, 'degraded');
});

test('an unusable format schema is an error', () => {
  const health = integrationHealth({ bridge: readyBridge(), formats: { broken: { id: '', version: 0, mediaType: '' } } });
  assert.equal(health.status, 'degraded');
  assert.equal(health.formats.length, 1);
  assert.equal(health.issues.filter((issue) => issue.code === 'format.schema').length, 3);
});

test('a ready handshake carries the host summary and is not stale', () => {
  const health = integrationHealth({ bridge: readyBridge(2000) });
  assert.equal(health.bridge.state, 'ready');
  assert.equal(health.bridge.available, true);
  assert.equal(health.bridge.stale, false);
  assert.deepEqual(health.bridge.host, { id: 'tgg-game', name: 'TGG Game', version: '3.2.0', capabilities: 2 });
});

test('an old ready handshake is a warning, and a timeout is surfaced', () => {
  const stale = integrationHealth({ bridge: readyBridge(HEALTH_HANDSHAKE_STALE_MS + 30_000) });
  assert.equal(stale.bridge.stale, true);
  assert.equal(stale.status, 'attention');
  assert.ok(stale.issues.some((issue) => issue.code === 'bridge.stale' && /630 s old/.test(issue.message)));

  const timedOut = integrationHealth({
    bridge: { available: true, handshake: { state: 'timeout', host: null, elapsedMs: 1500, error: 'No acknowledgement within 1500 ms.' } },
  });
  assert.equal(timedOut.status, 'attention');
  assert.deepEqual(timedOut.issues.map((issue) => [issue.code, issue.severity]), [['bridge.timeout', 'warning']]);
  assert.equal(timedOut.issues[0].message, 'No acknowledgement within 1500 ms.');
});

test('no host bridge is informational, not a failure', () => {
  const health = integrationHealth({
    bridge: { available: false, handshake: { state: 'idle', host: null, elapsedMs: 0, error: null } },
  });
  assert.equal(health.status, 'ok');
  assert.equal(health.bridge.state, 'idle');
  assert.deepEqual(health.issues, []);

  const unavailable = integrationHealth({
    bridge: { available: false, handshake: { state: 'unavailable', host: null, elapsedMs: 0, error: 'No host bridge to handshake with.' } },
  });
  assert.equal(unavailable.status, 'ok', 'a standalone studio is healthy');
  assert.deepEqual(unavailable.issues.map((issue) => issue.severity), ['info']);
});

test('the summary line fits the settings panel', () => {
  assert.match(healthSummary(integrationHealth({ bridge: readyBridge() })), /^Integration health: ok · 12 services · 12 formats · host TGG Game$/);
  const stale = integrationHealth({ bridge: readyBridge(HEALTH_HANDSHAKE_STALE_MS + 1000) });
  assert.match(healthSummary(stale), /^Integration health: attention · 12 services · 12 formats · host TGG Game · 1 note$/);
});
