/**
 * Wave 29 — W4-27 bridge event versioning.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_ACK, BRIDGE_EVENT, BRIDGE_EVENT_VERSION, BRIDGE_PROTOCOL_VERSION } from '../src/core/contracts.js';
import { INTEGRATION_MANIFEST } from '../src/integrations/manifest.js';
import { bridgeHello } from '../src/integrations/bridge-handshake.js';
import { BRIDGE_LIMITS, bridgeExport, readBridgeMessage } from '../src/integrations/bridge-schema.js';

function event(overrides = {}) {
  return { ...bridgeExport({ kind: 'daw-cuesheet', payload: { title: 'Pilot' } }, { at: 42 }), ...overrides };
}

test('the export builder stamps the current event version', () => {
  const built = bridgeExport({ kind: 'daw-cuesheet' }, { at: 7 });
  assert.equal(built.type, BRIDGE_EVENT);
  assert.equal(built.version, BRIDGE_EVENT_VERSION);
  assert.equal(built.direction, 'export');
  assert.equal(built.at, 7);

  const read = readBridgeMessage(built);
  assert.equal(read.ok, true);
  assert.equal(read.version, BRIDGE_EVENT_VERSION);
});

test('an event written before versioning is read as version 1', () => {
  const legacy = event();
  delete legacy.version;
  const read = readBridgeMessage(legacy);
  assert.equal(read.ok, true);
  assert.equal(read.version, 1);
  assert.equal(read.kind, 'daw-cuesheet');
});

test('a newer event version is rejected, not half-read', () => {
  const read = readBridgeMessage(event({ version: BRIDGE_EVENT_VERSION + 1 }));
  assert.equal(read.ok, false);
  assert.match(read.reason, new RegExp(`Bridge event version ${BRIDGE_EVENT_VERSION + 1} is not supported`));
  assert.equal(read.payload, undefined);
});

test('an unusable event version is rejected', () => {
  [0, -1, 1.5, 'one', null, {}].forEach((version) => {
    const read = readBridgeMessage(event({ version }));
    assert.equal(read.ok, false, `version ${String(version)} is rejected`);
    assert.match(read.reason, /no usable version/);
  });
});

test('the manifest advertises the event version independently of the handshake protocol', () => {
  assert.equal(BRIDGE_EVENT_VERSION, 1);
  assert.equal(INTEGRATION_MANIFEST.bridge.version, BRIDGE_EVENT_VERSION);
  assert.equal(INTEGRATION_MANIFEST.bridge.event, BRIDGE_EVENT);
  assert.equal(BRIDGE_PROTOCOL_VERSION, 1);

  const hello = readBridgeMessage(bridgeHello({ requestId: 'hs-version', at: 1 }));
  assert.equal(hello.ok, true);
  assert.equal(hello.studio.bridgeVersion, BRIDGE_EVENT_VERSION);

  const bridgeService = INTEGRATION_MANIFEST.services.find((service) => service.id === 'bridge');
  assert.ok(!bridgeService.exports.includes('bridgeExport'), 'the builder is internal, not host API');

  const ack = readBridgeMessage({
    type: BRIDGE_ACK,
    protocol: BRIDGE_PROTOCOL_VERSION,
    requestId: 'hs-1',
    host: { id: 'tgg-game', capabilities: ['glb'] },
  });
  assert.equal(ack.ok, true, 'the ack still uses the handshake protocol');
  assert.equal(ack.host.id, 'tgg-game');
});

test('versioning does not bypass the payload bound or kind clamp', () => {
  const oversized = readBridgeMessage(event({
    version: BRIDGE_EVENT_VERSION,
    payload: { kind: 'huge', note: 'x'.repeat(BRIDGE_LIMITS.payloadChars) },
  }));
  assert.equal(oversized.ok, false);
  assert.match(oversized.reason, /the limit is/);

  const read = readBridgeMessage(event({ payload: { kind: 'k'.repeat(BRIDGE_LIMITS.kind + 10) } }));
  assert.equal(read.ok, true);
  assert.equal(read.kind.length, BRIDGE_LIMITS.kind);
});
