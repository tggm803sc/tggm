/**
 * Wave 25 — W4-25 bridge manifest handshake.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_ACK,
  BRIDGE_EVENT,
  BRIDGE_HELLO,
  BRIDGE_PROTOCOL_VERSION,
  INTEGRATION_ID,
} from '../src/core/contracts.js';
import { INTEGRATION_MANIFEST } from '../src/integrations/manifest.js';
import {
  BRIDGE_HANDSHAKE_TIMEOUT_MS,
  acceptBridgeMessage,
  bridgeHello,
  createBridgeHandshake,
  readBridgeAck,
} from '../src/integrations/bridge-handshake.js';
import { beginBridgeHandshake, bridgeStatus, initBridgeHandshake } from '../src/integrations/tgg.js';

function ack(requestId, overrides = {}) {
  return {
    type: BRIDGE_ACK,
    protocol: BRIDGE_PROTOCOL_VERSION,
    requestId,
    host: { id: 'tgg-game', name: 'TGG Game', version: '3.2.0', capabilities: ['glb', 'game-export'] },
    ...overrides,
  };
}

function fakeClock(nowValue = 100) {
  const timers = [];
  return {
    timers,
    now: () => nowValue,
    schedule: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    cancel: (id) => {
      const timer = timers[id - 1];
      if (timer) timer.cancelled = true;
    },
  };
}

test('the hello carries the studio manifest a host needs to decide', () => {
  const hello = bridgeHello({ requestId: 'hs-1', at: 1000 });
  assert.equal(hello.type, BRIDGE_HELLO);
  assert.equal(hello.protocol, BRIDGE_PROTOCOL_VERSION);
  assert.equal(hello.requestId, 'hs-1');
  assert.equal(hello.at, 1000);
  assert.equal(hello.studio.id, INTEGRATION_ID);
  assert.equal(hello.studio.bridgeEvent, BRIDGE_EVENT);
  assert.deepEqual(hello.studio.formats, Object.keys(INTEGRATION_MANIFEST.formats));
  assert.deepEqual(hello.studio.services, INTEGRATION_MANIFEST.services.map((service) => service.id));
  assert.match(bridgeHello({ at: 1000 }).requestId, /^hello-/);
});

test('a valid acknowledgement normalises the host identity', () => {
  const result = readBridgeAck(ack('hs-1'), { requestId: 'hs-1' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.host, {
    id: 'tgg-game',
    name: 'TGG Game',
    version: '3.2.0',
    capabilities: ['glb', 'game-export'],
  });

  const minimal = readBridgeAck({ type: BRIDGE_ACK, protocol: BRIDGE_PROTOCOL_VERSION, host: { id: ' tgg-daw ' } });
  assert.equal(minimal.ok, true);
  assert.deepEqual(minimal.host, { id: 'tgg-daw', name: 'tgg-daw', version: '', capabilities: [] });
});

test('malformed acknowledgements name what the host got wrong', () => {
  const cases = [
    [null, /not an object/],
    ['ack', /not an object/],
    [{ type: 'other' }, /not a bridge acknowledgement/],
    [{ type: BRIDGE_ACK, requestId: 'hs', host: { id: 'x' } }, /no bridge protocol version/],
    [ack('hs', { protocol: 0 }), /not supported/],
    [ack('hs', { protocol: 2 }), /not supported/],
    [ack('hs', { host: null }), /no host identity/],
    [ack('hs', { host: { id: '   ' } }), /needs an id/],
  ];
  cases.forEach(([data, pattern]) => {
    const result = readBridgeAck(data);
    assert.equal(result.ok, false);
    assert.match(result.reason, pattern);
  });
  assert.equal(readBridgeAck(ack('hs-1'), { requestId: 'hs-2' }).reason, 'The acknowledgement answers a different handshake.');
});

test('begin posts one hello and a matching ack makes the bridge ready', () => {
  const clock = fakeClock();
  const changes = [];
  const sent = [];
  const host = { postMessage: (message, origin) => sent.push({ message, origin }) };
  const controller = createBridgeHandshake({ ...clock, onChange: (status) => changes.push(status.state) });

  const status = controller.begin({ targets: [host], requestId: 'hs-1' });
  assert.equal(status.state, 'pending');
  assert.equal(status.elapsedMs, 0);
  assert.equal(status.attempts, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].origin, '*');
  assert.equal(sent[0].message.type, BRIDGE_HELLO);
  assert.equal(sent[0].message.requestId, 'hs-1');
  assert.equal(clock.timers.length, 1);
  assert.equal(clock.timers[0].ms, BRIDGE_HANDSHAKE_TIMEOUT_MS);

  const accepted = controller.accept(ack('hs-1'), { source: host });
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.state, 'ready');
  assert.equal(accepted.host.id, 'tgg-game');
  assert.deepEqual(accepted.host.capabilities, ['glb', 'game-export']);
  assert.equal(accepted.error, null);
  assert.equal(clock.timers[0].cancelled, true);
  assert.deepEqual(changes, ['pending', 'ready']);
  assert.equal(controller.status().state, 'ready');
});

test('no acknowledgement times out and a late ack still completes the handshake', () => {
  const clock = fakeClock();
  const host = { postMessage() {} };
  const controller = createBridgeHandshake(clock);
  controller.begin({ targets: [host], requestId: 'hs-2' });

  clock.timers[0].fn();
  const timedOut = controller.status();
  assert.equal(timedOut.state, 'timeout');
  assert.match(timedOut.error, new RegExp(`No acknowledgement within ${BRIDGE_HANDSHAKE_TIMEOUT_MS} ms`));

  const late = controller.accept(ack('hs-2'), { source: host });
  assert.equal(late.accepted, true, 'a stalled main thread must not turn a real host into a timeout');
  assert.equal(late.state, 'ready');
  assert.equal(late.error, null);
  assert.equal(controller.status().host.id, 'tgg-game');

  const duplicate = controller.accept(ack('hs-2'), { source: host });
  assert.equal(duplicate.accepted, false);
  assert.equal(duplicate.reason, 'No handshake is pending.');
});

test('an ack from a previous handshake or an old host is rejected after a new begin', () => {
  const clock = fakeClock();
  const oldHost = { postMessage() {} };
  const newHost = { postMessage() {} };
  const controller = createBridgeHandshake(clock);
  controller.begin({ targets: [oldHost], requestId: 'hs-old' });
  controller.begin({ targets: [newHost], requestId: 'hs-new' });

  const oldWindow = controller.accept(ack('hs-old'), { source: oldHost });
  assert.equal(oldWindow.accepted, false);
  assert.equal(oldWindow.reason, 'The acknowledgement did not come from a host window.');

  const staleRequest = controller.accept(ack('hs-old'), { source: newHost });
  assert.equal(staleRequest.accepted, false);
  assert.equal(staleRequest.reason, 'The acknowledgement answers a different handshake.');
  assert.equal(controller.status().state, 'pending');

  assert.equal(controller.accept(ack('hs-new'), { source: newHost }).accepted, true);
});

test('acknowledgements are only accepted from windows that received the hello', () => {
  const clock = fakeClock();
  const controller = createBridgeHandshake(clock);
  const host = { postMessage() {} };
  const stranger = { postMessage() {} };
  controller.begin({ targets: [host], requestId: 'hs-src' });

  const rejected = acceptBridgeMessage(controller, { data: ack('hs-src'), source: stranger });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.reason, 'The acknowledgement did not come from a host window.');
  assert.equal(controller.status().state, 'pending');
  assert.equal(controller.status().error, null, 'a stray window must not write into the handshake state');
  assert.ok(!clock.timers[0].cancelled, 'the pending timer keeps running');

  const accepted = acceptBridgeMessage(controller, { data: ack('hs-src'), source: host });
  assert.equal(accepted.accepted, true);
  assert.equal(controller.status().state, 'ready');
  assert.equal(clock.timers[0].cancelled, true);
});

test('a call with no source window cannot complete the handshake', () => {
  const controller = createBridgeHandshake(fakeClock());
  const host = { postMessage() {} };
  controller.begin({ targets: [host], requestId: 'hs-nosrc' });

  const bare = controller.accept(ack('hs-nosrc'));
  assert.equal(bare.accepted, false);
  assert.equal(bare.reason, 'The acknowledgement did not come from a host window.');
  assert.equal(controller.status().state, 'pending');
  assert.equal(controller.status().host, null);
  assert.equal(controller.accept(ack('hs-nosrc'), {}).accepted, false, 'an empty options object is still no source');
});

test('a message with no source window, or arriving after a reset, is ignored', () => {
  const controller = createBridgeHandshake(fakeClock());
  const host = { postMessage() {} };
  controller.begin({ targets: [host], requestId: 'hs-src-2' });

  const sourceless = acceptBridgeMessage(controller, { data: ack('hs-src-2') });
  assert.equal(sourceless.accepted, false);
  assert.equal(sourceless.reason, 'The acknowledgement did not come from a host window.');
  assert.equal(controller.status().state, 'pending');

  // Reset forgets the windows we posted to, so an old host cannot revive it.
  controller.reset();
  const afterReset = acceptBridgeMessage(controller, { data: ack('hs-src-2'), source: host });
  assert.equal(afterReset.accepted, false);
  assert.equal(afterReset.reason, 'The acknowledgement did not come from a host window.');
  assert.equal(controller.status().state, 'idle');
  assert.equal(controller.status().host, null);
});

test('an invalid ack keeps the handshake pending and records the reason', () => {
  const host = { postMessage() {} };
  const controller = createBridgeHandshake(fakeClock());
  controller.begin({ targets: [host], requestId: 'hs-3' });

  const wrongRequest = controller.accept(ack('other'), { source: host });
  assert.equal(wrongRequest.accepted, false);
  assert.equal(controller.status().state, 'pending');
  assert.equal(controller.status().error, 'The acknowledgement answers a different handshake.');

  const accepted = controller.accept(ack('hs-3'), { source: host });
  assert.equal(accepted.accepted, true);
  assert.equal(controller.status().state, 'ready');
  assert.equal(controller.status().error, null);
});

test('no host target is reported as unavailable and reset clears the attempt', () => {
  const controller = createBridgeHandshake(fakeClock());
  const status = controller.begin({ targets: [], requestId: 'hs-4' });
  assert.equal(status.state, 'unavailable');
  assert.equal(status.attempts, 1);
  assert.match(status.error, /No host bridge to handshake with/);

  controller.begin({ targets: [{ postMessage() {} }], requestId: 'hs-5' });
  assert.equal(controller.status().attempts, 2);
  const reset = controller.reset();
  assert.equal(reset.state, 'idle');
  assert.equal(reset.attempts, 0);
  assert.equal(reset.requestId, null);
  assert.equal(reset.host, null);
});

test('the studio bridge exposes and safely begins the handshake without a window', () => {
  const status = bridgeStatus();
  assert.equal(status.available, false);
  assert.equal(status.handshake.state, 'idle');
  assert.equal(status.handshake.attempts, 0);
  assert.equal(initBridgeHandshake().state, 'idle');

  const began = beginBridgeHandshake({ requestId: 'node-handshake' });
  assert.equal(began.state, 'unavailable');
  assert.equal(began.requestId, 'node-handshake');
  assert.match(began.error, /No host bridge to handshake with/);

  const bridgeService = INTEGRATION_MANIFEST.services.find((service) => service.id === 'bridge');
  ['beginBridgeHandshake', 'initBridgeHandshake'].forEach((name) => {
    assert.ok(bridgeService.exports.includes(name), `${name} is a declared bridge export`);
  });
});
