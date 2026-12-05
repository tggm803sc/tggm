/**
 * Wave 37 — W4-35 conflict-resolution metadata.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_DELIVERY_ACK, BRIDGE_EVENT, BRIDGE_PROTOCOL_VERSION } from '../src/core/contracts.js';
import { bridgeExport, readBridgeMessage, readDeliveryAck } from '../src/integrations/bridge-schema.js';
import {
  CONFLICT_POLICY,
  CONFLICT_STATUS,
  compareRevisions,
  exportStamp,
  resolveConflict,
} from '../src/assets/conflict.js';

test('an export stamp normalises its asset id, revision and base', () => {
  const stamp = exportStamp({ assetId: '  daw-cuesheet  ', revision: 12.9, baseRevision: 8, at: 500 });
  assert.deepEqual(stamp, { assetId: 'daw-cuesheet', revision: 12, baseRevision: 8, at: 500 });

  assert.equal(exportStamp({ assetId: '', at: 400 }).revision, 400, 'the timestamp is the default revision');
  assert.equal(exportStamp({ assetId: '', at: 400 }).assetId, 'asset');
  assert.equal(exportStamp({ revision: -1, at: 400 }).revision, 400, 'invalid revisions fall back');
  assert.equal(exportStamp({ revision: 3 }).baseRevision, null);
});

test('revisions classify as same, local-newer, host-newer, diverged or unknown', () => {
  assert.equal(compareRevisions({ local: 5, host: 5 }), CONFLICT_STATUS.SAME);
  assert.equal(compareRevisions({ local: 6, base: 5, host: 5 }), CONFLICT_STATUS.LOCAL_NEWER);
  assert.equal(compareRevisions({ local: 5, base: 5, host: 6 }), CONFLICT_STATUS.HOST_NEWER);
  assert.equal(compareRevisions({ local: 7, base: 5, host: 6 }), CONFLICT_STATUS.DIVERGED);
  assert.equal(compareRevisions({ local: 7, host: 6 }), CONFLICT_STATUS.DIVERGED);
  assert.equal(compareRevisions({ local: 7, host: null }), CONFLICT_STATUS.UNKNOWN);
  assert.equal(compareRevisions({ local: null, host: 7 }), CONFLICT_STATUS.UNKNOWN);
  assert.equal(compareRevisions({ local: -1, host: 7 }), CONFLICT_STATUS.UNKNOWN);
});

test('the default policy asks a person before overwriting the host', () => {
  assert.deepEqual(
    resolveConflict({ local: 5, host: 4 }),
    {
      status: CONFLICT_STATUS.DIVERGED,
      policy: CONFLICT_POLICY.MANUAL,
      action: 'ask',
      winner: 'none',
      reason: 'The revisions diverged from different bases; a person must choose.',
    },
  );
  assert.equal(resolveConflict({ local: 5, base: 5, host: 6 }).action, 'ask');
  assert.equal(resolveConflict({ local: 5, base: 5, host: 6 }).status, CONFLICT_STATUS.HOST_NEWER);
});

test('explicit policies send, receive or stay advisory', () => {
  assert.deepEqual(
    resolveConflict({ local: 5, base: 5, host: 6, policy: CONFLICT_POLICY.PREFER_LOCAL }),
    {
      status: CONFLICT_STATUS.HOST_NEWER,
      policy: CONFLICT_POLICY.PREFER_LOCAL,
      action: 'send',
      winner: 'local',
      reason: 'Policy prefers the local revision.',
    },
  );
  assert.equal(
    resolveConflict({ local: 7, base: 5, host: 6, policy: CONFLICT_POLICY.PREFER_HOST }).action,
    'receive',
  );
  assert.equal(
    resolveConflict({ local: 6, base: 5, host: 5, policy: CONFLICT_POLICY.PREFER_HOST }).action,
    'send',
    'a local revision that is strictly newer still goes out',
  );
  assert.equal(resolveConflict({ local: 5, host: 5 }).winner, 'none');
  assert.equal(resolveConflict({ local: 5, host: null }).action, 'send');
  assert.equal(resolveConflict({ local: 5, host: null }).status, CONFLICT_STATUS.UNKNOWN);
});

test('an export carries its id and conflict metadata through the schema', () => {
  const stamp = exportStamp({ assetId: 'daw-cuesheet', revision: 20, baseRevision: 12, at: 1000 });
  const envelope = bridgeExport({ kind: 'daw-cuesheet', payload: {} }, { at: 1000, id: 'export-1', meta: stamp });
  assert.equal(envelope.id, 'export-1');
  assert.deepEqual(envelope.meta, stamp);

  const read = readBridgeMessage(envelope);
  assert.equal(read.ok, true);
  assert.equal(read.id, 'export-1');
  assert.deepEqual(read.meta, stamp);

  const legacy = readBridgeMessage({ type: BRIDGE_EVENT, direction: 'export', payload: {}, at: 1 });
  assert.equal(legacy.ok, true);
  assert.equal(legacy.id, null);
  assert.equal(legacy.meta, null);

  const broken = readBridgeMessage({
    type: BRIDGE_EVENT, direction: 'export', id: 'x', meta: { assetId: '', revision: 'soon' }, payload: {}, at: 1,
  });
  assert.equal(broken.meta, null, 'an invalid stamp is dropped, not fatal');
});

test('a delivery ack names the export and optionally the host revision', () => {
  const ack = readDeliveryAck({
    type: BRIDGE_DELIVERY_ACK,
    protocol: BRIDGE_PROTOCOL_VERSION,
    deliveryId: 'export-1',
    revision: 21,
  });
  assert.deepEqual(ack, {
    ok: true,
    type: BRIDGE_DELIVERY_ACK,
    protocol: BRIDGE_PROTOCOL_VERSION,
    deliveryId: 'export-1',
    revision: 21,
  });

  assert.equal(readDeliveryAck({
    type: BRIDGE_DELIVERY_ACK, protocol: BRIDGE_PROTOCOL_VERSION, deliveryId: 'export-1',
  }).revision, null);
  assert.equal(readDeliveryAck({ type: BRIDGE_DELIVERY_ACK, protocol: 2, deliveryId: 'export-1' }).ok, false);
  assert.equal(readDeliveryAck({ type: BRIDGE_DELIVERY_ACK, protocol: BRIDGE_PROTOCOL_VERSION }).ok, false);
  assert.equal(readDeliveryAck({ type: 'tgg:bridge-ack' }).ok, false);
  assert.equal(readBridgeMessage({ type: BRIDGE_DELIVERY_ACK, protocol: BRIDGE_PROTOCOL_VERSION, deliveryId: 'export-1' }).ok, true);
});
