/**
 * Draft offline disposable-room adapter for the #821 game-only wiring.
 *
 * Wraps an injected transport (for example a future beta-room bridge). No
 * network route, endpoint, native host or installed-UI import. The transport
 * must provide send(message), onMessage(callback) and close().
 */
import { normalizeGameOnlyCommand } from './game-only-commands.js';

const SCOPE = 'tgg-game-only-room-v1';
const NAME = /^[A-Za-z0-9_-]{1,48}$/;

export function createDisposableRoomAdapter({
  disposable = false,
  roomId,
  token,
  transport,
} = {}) {
  if (disposable !== true) throw new TypeError('A disposable room is required.');
  if (!NAME.test(roomId ?? '')) throw new TypeError('A named room is required.');
  if (typeof token !== 'string' || token.length < 16) throw new TypeError('A room token is required.');
  if (!transport || !['send', 'onMessage', 'close'].every(k => typeof transport[k] === 'function')) {
    throw new TypeError('A room transport is required.');
  }

  let closed = false;
  let offeredGrant = null;
  let stepped = false;
  let commandSequence = 0;
  const ackListeners = new Set();
  const feedListeners = new Set();
  const disconnectListeners = new Set();

  const emit = (set, value) => { for (const fn of [...set]) fn(value); };
  const subscribe = (set, fn) => {
    if (typeof fn !== 'function') throw new TypeError('A listener function is required.');
    set.add(fn);
    return () => set.delete(fn);
  };

  const offMessage = transport.onMessage(event => {
    if (closed || !event) return;
    const data = event.data ?? event;
    if (!data || data.scope !== SCOPE || data.token !== token || data.roomId !== roomId) return;
    if (data.kind === 'ack') {
      if (data.grantId !== offeredGrant || typeof data.proof !== 'string') return;
      emit(ackListeners, { grantId: data.grantId, roomId, proof: data.proof });
    } else if (data.kind === 'feed') {
      emit(feedListeners, { roomId });
    } else if (data.kind === 'disconnected') {
      emit(disconnectListeners, { roomId });
    }
  });

  function send(kind, details = {}) {
    if (closed) return false;
    try {
      transport.send({ scope: SCOPE, token, roomId, kind, ...details });
      return true;
    } catch { return false; }
  }

  function offer({ grantId, roomId: offerRoomId } = {}) {
    if (closed || !NAME.test(grantId ?? '') || offerRoomId !== roomId) return false;
    if (offeredGrant && offeredGrant !== grantId) revoke(offeredGrant);
    if (!send('offer', { grantId })) return false;
    offeredGrant = grantId;
    stepped = false;
    commandSequence = 0;
    return true;
  }

  function stepForward(grantId) {
    if (closed || !offeredGrant || grantId !== offeredGrant || stepped) return false;
    if (!send('step-forward', { grantId, sequence: 1 })) return false;
    stepped = true;
    return true;
  }

  function command(grantId, value) {
    if (closed || !offeredGrant || grantId !== offeredGrant) return false;
    const normalized = normalizeGameOnlyCommand(value);
    if (!normalized) return false;
    const sequence = commandSequence + 1;
    if (!send('command', { grantId, sequence, command: normalized })) return false;
    commandSequence = sequence;
    return true;
  }

  function revoke(grantId) {
    if (closed) return false;
    const target = grantId ?? offeredGrant;
    if (!NAME.test(target ?? '')) return false;
    if (target === offeredGrant) {
      offeredGrant = null;
      stepped = false;
      commandSequence = 0;
    }
    return send('revoke', { grantId: target });
  }

  function onAck(fn) { return subscribe(ackListeners, fn); }
  function onFeed(fn) { return subscribe(feedListeners, fn); }
  function onDisconnect(fn) { return subscribe(disconnectListeners, fn); }

  function close() {
    if (closed) return;
    if (offeredGrant) {
      try { revoke(offeredGrant); } catch { /* Close must still release local state. */ }
    }
    closed = true;
    try {
      if (typeof offMessage === 'function') offMessage();
    } finally {
      ackListeners.clear();
      feedListeners.clear();
      disconnectListeners.clear();
      transport.close();
    }
  }

  return Object.freeze({
    disposable: true,
    roomId,
    offer,
    stepForward,
    command,
    revoke,
    onAck,
    onFeed,
    onDisconnect,
    close,
  });
}
