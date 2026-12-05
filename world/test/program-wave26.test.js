/**
 * Wave 26 — W4-26 bridge postMessage schema.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_ACK, BRIDGE_EVENT, BRIDGE_HELLO, BRIDGE_PROTOCOL_VERSION } from '../src/core/contracts.js';
import { INTEGRATION_MANIFEST } from '../src/integrations/manifest.js';
import { bridgeHello } from '../src/integrations/bridge-handshake.js';
import { BRIDGE_LIMITS, readBridgeMessage } from '../src/integrations/bridge-schema.js';
import { readBridgeMessage as studioReadBridgeMessage } from '../src/integrations/tgg.js';

function ack(overrides = {}) {
  return {
    type: BRIDGE_ACK,
    protocol: BRIDGE_PROTOCOL_VERSION,
    requestId: 'hs-1',
    host: { id: 'tgg-game', name: 'TGG Game', version: '3.2.0', capabilities: ['glb', 'game-export'] },
    ...overrides,
  };
}

test('the studio hello passes its own schema and keeps the manifest summary', () => {
  const hello = bridgeHello({ requestId: 'hs-schema', at: 1000 });
  const result = readBridgeMessage(hello);
  assert.equal(result.ok, true);
  assert.equal(result.type, BRIDGE_HELLO);
  assert.equal(result.protocol, BRIDGE_PROTOCOL_VERSION);
  assert.equal(result.requestId, 'hs-schema');
  assert.equal(result.at, 1000);
  assert.equal(result.studio.id, INTEGRATION_MANIFEST.id);
  assert.deepEqual(result.studio.formats, Object.keys(INTEGRATION_MANIFEST.formats));
  assert.deepEqual(result.studio.services, INTEGRATION_MANIFEST.services.map((service) => service.id));
  assert.equal(result.studio.bridgeEvent, BRIDGE_EVENT);
});

test('an acknowledgement is normalised to its four bounded host fields', () => {
  const result = readBridgeMessage(ack({
    host: {
      id: '  tgg-game  ',
      name: 'TGG Game '.repeat(20),
      version: '9'.repeat(80),
      capabilities: ['glb', 'glb', 'game-export', 'project'],
      admin: true,
    },
    extra: 'dropped',
  }));
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result), ['ok', 'type', 'protocol', 'requestId', 'host']);
  assert.deepEqual(Object.keys(result.host), ['id', 'name', 'version', 'capabilities']);
  assert.equal(result.host.id, 'tgg-game');
  assert.ok(result.host.name.length <= BRIDGE_LIMITS.name);
  assert.equal(result.host.version, '9'.repeat(BRIDGE_LIMITS.version));
  assert.deepEqual(result.host.capabilities, ['glb', 'game-export', 'project'], 'duplicates are dropped, order kept');
});

test('capability lists are capped before they reach the panel', () => {
  const capabilities = Array.from({ length: 40 }, (_, index) => `cap-${index}`);
  const result = readBridgeMessage(ack({ host: { id: 'tgg-game', capabilities } }));
  assert.equal(result.ok, true);
  assert.equal(result.host.capabilities.length, BRIDGE_LIMITS.capabilities);
  assert.deepEqual(result.host.capabilities, capabilities.slice(0, BRIDGE_LIMITS.capabilities));
});

test('malformed messages are rejected with a reason instead of a partial object', () => {
  const cases = [
    [null, /not an object/],
    [[], /not an object/],
    [{ type: 'tgg:unknown' }, /not a bridge message type/],
    [ack({ protocol: undefined }), /no bridge protocol version/],
    [ack({ protocol: 2 }), /not supported/],
    [ack({ host: null }), /no host identity/],
    [ack({ requestId: '   ' }), /malformed request id/],
    [{ type: BRIDGE_HELLO, protocol: BRIDGE_PROTOCOL_VERSION, requestId: 'hs' }, /no timestamp/],
    [{ type: BRIDGE_HELLO, protocol: BRIDGE_PROTOCOL_VERSION, at: 1 }, /no request id/],
    [{ type: BRIDGE_HELLO, protocol: BRIDGE_PROTOCOL_VERSION, requestId: 'hs', at: 1, studio: {} }, /studio manifest is incomplete/],
    [{ type: BRIDGE_EVENT, direction: 'import', payload: {}, at: 1 }, /not an export/],
    [{ type: BRIDGE_EVENT, direction: 'export', payload: [], at: 1 }, /no payload object/],
    [{ type: BRIDGE_EVENT, direction: 'export', payload: {}, at: 'now' }, /no timestamp/],
  ];
  cases.forEach(([data, pattern]) => {
    const result = readBridgeMessage(data);
    assert.equal(result.ok, false);
    assert.match(result.reason, pattern);
  });
});

test('the export envelope keeps its payload and bounds the kind', () => {
  const payload = { kind: 'daw-' + 'x'.repeat(80), payload: { title: 'Pilot' } };
  const result = readBridgeMessage({ type: BRIDGE_EVENT, direction: 'export', payload, at: 12 });
  assert.equal(result.ok, true);
  assert.equal(result.direction, 'export');
  assert.equal(result.at, 12);
  assert.equal(result.payload, payload, 'the payload object itself is passed through, not copied');
  assert.equal(result.kind.length, BRIDGE_LIMITS.kind);
});

test('the export payload is bounded after serialisation', () => {
  const oversized = readBridgeMessage({
    type: BRIDGE_EVENT,
    direction: 'export',
    payload: { kind: 'daw-cuesheet', payload: { note: 'x'.repeat(BRIDGE_LIMITS.payloadChars) } },
    at: 1,
  });
  assert.equal(oversized.ok, false);
  assert.match(oversized.reason, new RegExp(`the limit is ${BRIDGE_LIMITS.payloadChars}`));

  const allowed = readBridgeMessage({ type: BRIDGE_EVENT, direction: 'export', payload: { kind: 'daw-cuesheet' }, at: 1 });
  assert.equal(allowed.ok, true);

  const cyclic = { kind: 'loop' };
  cyclic.self = cyclic;
  const unreadable = readBridgeMessage({ type: BRIDGE_EVENT, direction: 'export', payload: cyclic, at: 1 });
  assert.equal(unreadable.ok, false);
  assert.match(unreadable.reason, /not serialisable/);
});

test('long request ids are clamped, so a host cannot flood the state', () => {
  const result = readBridgeMessage(ack({ requestId: 'r'.repeat(500) }));
  assert.equal(result.ok, true);
  assert.equal(result.requestId.length, BRIDGE_LIMITS.requestId);
});

test('the studio re-exports the schema reader and declares it on the bridge service', () => {
  assert.equal(studioReadBridgeMessage, readBridgeMessage);
  const bridgeService = INTEGRATION_MANIFEST.services.find((service) => service.id === 'bridge');
  assert.ok(bridgeService.exports.includes('readBridgeMessage'));
});
