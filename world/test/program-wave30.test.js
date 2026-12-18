/**
 * Wave 30 — W4-28 bridge error reporting.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_ACK, BRIDGE_EVENT, BRIDGE_PROTOCOL_VERSION } from '../src/core/contracts.js';
import { clearDiagnostics, listDiagnostics } from '../src/core/diagnostics.js';
import { BRIDGE_ERROR_CODES as CODE, reportBridgeError } from '../src/integrations/bridge-errors.js';
import { createBridgeHandshake, readBridgeAck } from '../src/integrations/bridge-handshake.js';
import { readBridgeMessage } from '../src/integrations/bridge-schema.js';
import { beginBridgeHandshake } from '../src/integrations/tgg.js';

function fakeClock() {
  const timers = [];
  return {
    timers,
    now: () => 100,
    schedule: (fn) => { timers.push({ fn }); return timers.length; },
    cancel: () => {},
  };
}

function hostAck(overrides = {}) {
  return {
    type: BRIDGE_ACK,
    protocol: BRIDGE_PROTOCOL_VERSION,
    requestId: 'hs-1',
    host: { id: 'tgg-game', capabilities: ['glb'] },
    ...overrides,
  };
}

test('a coded error keeps the reason and falls back to a default message', () => {
  const explicit = reportBridgeError({ code: CODE.PROTOCOL, reason: 'Host bridge protocol 2 is not supported.' }, { record() {} });
  assert.deepEqual(explicit, { ok: false, code: 'bridge.protocol', message: 'Host bridge protocol 2 is not supported.' });

  assert.equal(reportBridgeError({ code: CODE.SOURCE }, { record() {} }).message, 'The acknowledgement did not come from a host window.');
  assert.equal(reportBridgeError({ code: 'custom.code' }, { record() {} }).message, 'Bridge error.');
  assert.equal(reportBridgeError({ code: CODE.ACK }, { record() {} }).ok, false);
  assert.ok(Object.isFrozen(CODE));
});

test('reporting records one bounded diagnostic and returns the coded error', () => {
  const recorded = [];
  const result = reportBridgeError(
    { code: CODE.EXPORT_PAYLOAD, reason: 'The bridge export payload is 999 characters; the limit is 262144.' },
    { record: (kind, detail) => recorded.push({ kind, detail }) },
  );
  assert.deepEqual(recorded, [{ kind: 'bridge', detail: `bridge.export-payload: The bridge export payload is 999 characters; the limit is 262144.` }]);
  assert.equal(result.code, 'bridge.export-payload');
  assert.equal(result.ok, false);

  recorded.length = 0;
  reportBridgeError('just a message', { record: (kind, detail) => recorded.push({ kind, detail }) });
  assert.match(recorded[0].detail, /^bridge\.error: just a message$/);
});

test('schema failures carry codes for every rejection class', () => {
  const cases = [
    [null, CODE.MALFORMED],
    [{ type: 'tgg:unknown' }, CODE.TYPE],
    [hostAck({ protocol: 2 }), CODE.PROTOCOL],
    [hostAck({ host: null }), CODE.ACK],
    [{ type: BRIDGE_EVENT, direction: 'export', version: 2, payload: {}, at: 1 }, CODE.EXPORT_VERSION],
    [{ type: BRIDGE_EVENT, direction: 'export', payload: { a: 'x'.repeat(300000) }, at: 1 }, CODE.EXPORT_PAYLOAD],
    [{ type: BRIDGE_EVENT, direction: 'import', payload: {}, at: 1 }, CODE.EXPORT],
  ];
  cases.forEach(([data, code]) => {
    const result = readBridgeMessage(data);
    assert.equal(result.ok, false);
    assert.equal(result.code, code);
  });
  assert.equal(readBridgeAck(hostAck(), { requestId: 'other' }).code, CODE.REQUEST);
});

test('handshake rejections carry codes the reporter can act on', () => {
  const stranger = { postMessage() {} };
  const host = { postMessage() {} };
  const controller = createBridgeHandshake(fakeClock());
  controller.begin({ targets: [host], requestId: 'hs-1' });

  assert.equal(controller.accept(hostAck(), { source: stranger }).code, CODE.SOURCE);
  assert.equal(controller.accept(hostAck({ requestId: 'hs-old' }), { source: host }).code, CODE.REQUEST);
  assert.equal(controller.accept(hostAck({ host: {} }), { source: host }).code, CODE.ACK);
  assert.equal(controller.accept(hostAck(), { source: host }).accepted, true);
  assert.equal(controller.accept(hostAck(), { source: host }).code, CODE.IDLE);
});

test('a handshake with no host logs one coded failure in diagnostics', () => {
  clearDiagnostics();
  const status = beginBridgeHandshake({ requestId: 'hs-report' });
  assert.equal(status.state, 'unavailable');

  const bridgeEvents = listDiagnostics().filter((event) => event.kind === 'bridge');
  assert.equal(bridgeEvents.length, 1);
  assert.equal(bridgeEvents[0].detail, 'bridge.handshake-unavailable: No host bridge to handshake with.');

  clearDiagnostics();
});
