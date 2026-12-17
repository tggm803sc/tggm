/**
 * Draft offline host adapter for the #821 game-only receiver contract.
 *
 * No network route, endpoint, native host or installed-UI import. The host
 * owns a disposable room, authenticates the named receiver out of band, binds
 * it to a private MessageChannel, and routes only a verified game
 * acknowledgement to confirmGame().
 */
import { createGameReceiver } from './game-only-receiver.js';
import { normalizeGameOnlyCommand } from './game-only-commands.js';

const SCOPE = 'tgg-disposable-game-control-v1';
const NAME = /^[A-Za-z0-9_-]{1,48}$/;

export function createGameOnlyHost({
  disposable = false,
  clientId,
  roomId,
  receiverProof,
  game,
  authenticate,
  verifyGameAck,
  createChannel = () => new MessageChannel(),
  now,
  random,
  leaseMs,
  onOffer = () => {},
  onReady = () => {},
  onRevoked = () => {},
  onStepForwarded = () => {},
} = {}) {
  if (disposable !== true) throw new TypeError('A disposable room is required.');
  if (!NAME.test(clientId ?? '') || !NAME.test(roomId ?? '')) {
    throw new TypeError('A named receiver and room are required.');
  }
  if (typeof authenticate !== 'function') {
    throw new TypeError('Out-of-band receiver authentication is required.');
  }
  if (typeof verifyGameAck !== 'function') {
    throw new TypeError('Verified game acknowledgement is required.');
  }
  if (!game || !['offer', 'stepForward', 'revoke'].every(k => typeof game[k] === 'function')) {
    throw new TypeError('A disposable game adapter is required.');
  }
  if (authenticate({ clientId, roomId, proof: receiverProof }) !== true) {
    throw new Error('Receiver authentication failed.');
  }

  const { port1, port2 } = createChannel();
  const receiver = createGameReceiver({
    disposable: true, clientId, port: port1, game, now, random, leaseMs,
  });
  let offer = null, approved = false, stepped = false, closed = false, commandSequence = 0;

  const send = (kind, details = {}) => {
    if (closed || !offer) return false;
    try {
      port2.postMessage({
        scope: SCOPE, kind, clientId,
        grantId: offer.grantId, roomId: offer.roomId, ...details,
      });
      return true;
    } catch { return false; }
  };
  const clear = () => { offer = null; approved = false; stepped = false; commandSequence = 0; };

  function onMessage(event) {
    const data = event.data;
    if (closed || !data || data.scope !== SCOPE || data.clientId !== clientId) return;
    if (data.kind === 'offered') {
      if (!NAME.test(data.grantId ?? '') || data.roomId !== roomId) return;
      offer = { grantId: data.grantId, roomId: data.roomId };
      approved = false;
      stepped = false;
      onOffer({ ...offer });
    } else if (data.kind === 'ready') {
      if (!offer || data.grantId !== offer.grantId || data.roomId !== offer.roomId) return;
      onReady({ ...offer });
    } else if (data.kind === 'revoked') {
      clear();
      onRevoked({ reason: data.reason });
    } else if (data.kind === 'step-forwarded') {
      if (!offer || data.grantId !== offer.grantId || data.sequence !== 1) return;
      stepped = true;
      onStepForwarded({ ...offer });
    }
  }

  port2.addEventListener('message', onMessage);
  port2.start?.();
  receiver.roomFeed(roomId);

  // Call on each verified game heartbeat for this disposable room.
  function roomFeed() {
    if (closed) return false;
    return receiver.roomFeed(roomId);
  }
  function offerGrant() {
    if (closed) return false;
    try { receiver.takeBack('replaced'); } finally { clear(); }
    return receiver.offer();
  }
  function approve() {
    if (closed || !offer || approved || !receiver.status().awaitingAcknowledgement) return false;
    if (!send('accept')) return false;
    approved = true;
    return true;
  }
  function gameAcknowledged(grantId, roomId, proof) {
    if (closed || !offer || grantId !== offer.grantId || roomId !== offer.roomId) return false;
    if (!receiver.status().awaitingAcknowledgement) return false;
    let verified = false;
    try { verified = verifyGameAck({ grantId, roomId, proof, clientId }) === true; }
    catch { return false; }
    if (!verified) return false;
    return receiver.confirmGame(grantId, roomId);
  }
  function stepForward() {
    if (closed || !offer || !approved || stepped) return false;
    if (!receiver.status().connected) return false;
    if (!send('step-forward', { sequence: 1 })) return false;
    stepped = true;
    return true;
  }
  function command(value) {
    if (closed || !offer || !approved) return false;
    if (typeof game.command !== 'function' || !receiver.status().connected) return false;
    const normalized = normalizeGameOnlyCommand(value);
    if (!normalized) return false;
    const sequence = commandSequence + 1;
    if (!send('command', { sequence, command: normalized })) return false;
    commandSequence = sequence;
    return true;
  }
  function takeBack(reason = 'take-back') {
    if (closed) return false;
    try { return receiver.takeBack(reason); }
    finally { clear(); }
  }
  function close(reason = 'host-closed') {
    if (closed) return;
    try { receiver.takeBack(reason); } finally {
      closed = true;
      clear();
      port2.removeEventListener('message', onMessage);
      port2.close?.();
      receiver.close();
    }
  }

  return Object.freeze({
    roomFeed, offerGrant, approve, gameAcknowledged, stepForward, command, takeBack, close,
    status: () => {
      const state = closed ? { connected: false, awaitingAcknowledgement: false } : receiver.status();
      return {
        closed,
        offer: offer ? { ...offer } : null,
        approved,
        stepped,
        connected: state.connected,
        awaitingAcknowledgement: state.awaitingAcknowledgement,
      };
    },
  });
}
