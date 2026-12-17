/**
 * Draft offline transport from the #821 game-only room adapter to the existing
 * Studio iframe handshake.
 *
 * No DOM, network, timers, queue or grant store. The caller supplies the
 * existing Studio post(kind, key) sender and passes verified iframe messages
 * to receiveGameMessage().
 */
import { SCOPE as STUDIO_SCOPE } from '../../src/world/game/beta-room-bridge.js';
import { normalizeGameOnlyCommand } from './game-only-commands.js';

export const ROOM_SCOPE = 'tgg-game-only-room-v1';
const NAME = /^[A-Za-z0-9_-]{1,48}$/;

export function createGameOnlyRoomTransport({ roomId, token, sendToGame } = {}) {
  if (!NAME.test(roomId ?? '')) throw new TypeError('A named room is required.');
  if (typeof token !== 'string' || token.length < 16) throw new TypeError('A room token is required.');
  if (typeof sendToGame !== 'function') throw new TypeError('A Studio game sender is required.');

  let closed = false;
  let offeredGrant = null;
  let ackedGrant = null;
  let ackProof = null;
  let commandSequence = 0;
  const listeners = new Set();

  const emit = message => { for (const listener of [...listeners]) listener(message); };
  const roomMessage = (kind, details = {}) => ({
    scope: ROOM_SCOPE, token, roomId, kind, ...details,
  });
  const clearGrant = () => {
    offeredGrant = null;
    ackedGrant = null;
    ackProof = null;
    commandSequence = 0;
  };
  const forward = (kind, key) => {
    const sent = key === undefined ? sendToGame(kind) : sendToGame(kind, key);
    if (sent === false) throw new Error('Studio did not send the game command.');
  };
  const fail = message => { throw new Error(message); };
  const validEnvelope = message => Boolean(message) && message.scope === ROOM_SCOPE &&
    message.token === token && message.roomId === roomId;
  const proofFor = (grantId, sequence) => `game-ack:${roomId}:${grantId}:${sequence}`;

  function onMessage(listener) {
    if (typeof listener !== 'function') throw new TypeError('A message listener function is required.');
    if (closed) return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function send(message) {
    if (closed) fail('The room transport is closed.');
    if (!validEnvelope(message)) fail('The room message is not for this room.');
    const grantId = message.grantId;
    if (!NAME.test(grantId ?? '')) fail('A named grant is required.');

    if (message.kind === 'offer') {
      if (offeredGrant && offeredGrant !== grantId) {
        try { forward('revoke', offeredGrant); } finally { clearGrant(); }
      }
      forward('grant', grantId);
      offeredGrant = grantId;
      ackedGrant = null;
      ackProof = null;
      commandSequence = 0;
      return true;
    }
    if (message.kind === 'step-forward') {
      if (message.sequence !== 1) fail('Only one forward step is allowed.');
      if (offeredGrant !== grantId || ackedGrant !== grantId) {
        fail('The game has not confirmed this grant.');
      }
      forward('pulse', 'w');
      return true;
    }
    if (message.kind === 'command') {
      if (offeredGrant !== grantId || ackedGrant !== grantId) {
        fail('The game has not confirmed this grant.');
      }
      if (!Number.isSafeInteger(message.sequence) || message.sequence !== commandSequence + 1) {
        fail('The command sequence is not next.');
      }
      const command = normalizeGameOnlyCommand(message.command);
      if (!command) fail('Unsupported game command.');
      forward(command.kind, command.key);
      commandSequence = message.sequence;
      return true;
    }
    if (message.kind === 'revoke') {
      if (offeredGrant !== grantId) fail('The grant is no longer current.');
      try { forward('revoke', grantId); } finally { clearGrant(); }
      return true;
    }
    fail('Unsupported room message.');
  }

  function receiveGameMessage(event) {
    if (closed || !event) return false;
    const message = event.data ?? event;
    if (!message || message.scope !== STUDIO_SCOPE || message.token !== token) return false;

    if (message.kind === 'scene') {
      emit(roomMessage('feed'));
      return true;
    }
    if (message.kind !== 'state' || typeof message.armed !== 'boolean') return false;

    if (!message.armed) {
      if (!message.grantId || message.grantId !== ackedGrant) return true;
      ackedGrant = null;
      ackProof = null;
      disconnect();
      return true;
    }
    if (!offeredGrant || ackedGrant === offeredGrant) return true;
    if (message.grantId !== offeredGrant) return true;
    if (!Number.isInteger(message.sequence) || message.sequence < 1) return false;
    ackedGrant = offeredGrant;
    ackProof = proofFor(offeredGrant, message.sequence);
    emit(roomMessage('ack', { grantId: offeredGrant, proof: ackProof }));
    return true;
  }

  function verifyAck({ grantId, roomId: ackRoomId, proof } = {}) {
    return Boolean(!closed && ackedGrant && grantId === ackedGrant &&
      ackRoomId === roomId && proof === ackProof);
  }

  function disconnect() {
    if (closed) return false;
    closed = true;
    clearGrant();
    emit(roomMessage('disconnected'));
    listeners.clear();
    return true;
  }

  function close() {
    if (closed) return;
    closed = true;
    clearGrant();
    listeners.clear();
  }

  return Object.freeze({
    send, onMessage, receiveGameMessage, verifyAck, disconnect, close,
  });
}
