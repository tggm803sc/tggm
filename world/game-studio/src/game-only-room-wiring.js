/**
 * Draft offline wiring for the #821 game-only host adapter.
 *
 * Connects the host adapter to a disposable room adapter and a named receiver.
 * No network route, endpoint, native host or installed-UI import. The room
 * adapter is injected; this module only maps host callbacks to room methods
 * and room events back to the host.
 */
import { createGameOnlyHost } from './game-only-host.js';

const NAME = /^[A-Za-z0-9_-]{1,48}$/;

export function createGameOnlyRoomWiring({
  room,
  receiver,
  authenticate,
  verifyGameAck,
  createChannel,
  now,
  random,
  leaseMs,
  onOffer,
  onReady,
  onRevoked,
  onStepForwarded,
} = {}) {
  if (!room || room.disposable !== true) throw new TypeError('A disposable room adapter is required.');
  if (!NAME.test(room.roomId ?? '')) throw new TypeError('A named disposable room is required.');
  if (!receiver || !NAME.test(receiver.clientId ?? '')) throw new TypeError('A named receiver is required.');
  if (typeof receiver.proof !== 'string' || receiver.proof.length === 0) {
    throw new TypeError('Receiver proof is required.');
  }
  if (typeof authenticate !== 'function') {
    throw new TypeError('Out-of-band receiver authentication is required.');
  }
  if (typeof verifyGameAck !== 'function') {
    throw new TypeError('Verified game acknowledgement is required.');
  }
  for (const method of ['offer', 'stepForward', 'command', 'revoke', 'onAck', 'onFeed', 'onDisconnect', 'close']) {
    if (typeof room[method] !== 'function') {
      throw new TypeError(`Room adapter method ${method} is required.`);
    }
  }

  let closed = false;
  let closing = false;
  const pendingAcks = new Map();

  const host = createGameOnlyHost({
    disposable: true,
    clientId: receiver.clientId,
    roomId: room.roomId,
    receiverProof: receiver.proof,
    authenticate,
    verifyGameAck,
    createChannel,
    now,
    random,
    leaseMs,
    onOffer: offer => {
      for (const id of pendingAcks.keys()) if (id !== offer.grantId) pendingAcks.delete(id);
      const ack = pendingAcks.get(offer.grantId);
      if (ack && ack.roomId === offer.roomId) {
        pendingAcks.delete(offer.grantId);
        host.gameAcknowledged(ack.grantId, ack.roomId, ack.proof);
      }
      onOffer?.(offer);
    },
    onReady,
    onRevoked,
    onStepForwarded,
    game: {
      offer: (grantId, roomId) => {
        if (closed || closing) return false;
        return room.offer({ grantId, roomId });
      },
      stepForward: grantId => {
        if (closed || closing) return false;
        return room.stepForward(grantId);
      },
      command: (grantId, command) => {
        if (closed || closing) return false;
        return room.command(grantId, command);
      },
      revoke: grantId => {
        if (closed) return;
        room.revoke(grantId);
      },
    },
  });

  const handleAck = ack => {
    if (closed || closing || !ack) return;
    const offer = host.status().offer;
    if (!offer || offer.grantId !== ack.grantId || offer.roomId !== ack.roomId) {
      pendingAcks.set(ack.grantId, { grantId: ack.grantId, roomId: ack.roomId, proof: ack.proof });
      return;
    }
    host.gameAcknowledged(ack.grantId, ack.roomId, ack.proof);
  };
  const offAck = room.onAck(handleAck);
  const offFeed = room.onFeed(() => {
    if (closed || closing) return;
    host.roomFeed();
  });
  const offDisconnect = room.onDisconnect(() => {
    if (closed || closing) return;
    try { host.takeBack('room-disconnected'); } finally { close(); }
  });

  function roomFeed() {
    if (closed) return false;
    return host.roomFeed();
  }
  function offerGrant() {
    if (closed) return false;
    return host.offerGrant();
  }
  function approve() {
    if (closed) return false;
    return host.approve();
  }
  function stepForward() {
    if (closed) return false;
    return host.stepForward();
  }
  function command(value) {
    if (closed) return false;
    return host.command(value);
  }
  function takeBack(reason = 'take-back') {
    if (closed) return false;
    return host.takeBack(reason);
  }
  function close() {
    if (closed || closing) return;
    closing = true;
    try {
      host.close();
    } finally {
      closed = true;
      closing = false;
      pendingAcks.clear();
      if (typeof offAck === 'function') offAck();
      if (typeof offFeed === 'function') offFeed();
      if (typeof offDisconnect === 'function') offDisconnect();
      room.close();
    }
  }

  return Object.freeze({
    roomFeed, offerGrant, approve, stepForward, command, takeBack, close,
    status: () => ({ ...host.status(), roomId: room.roomId, receiver: receiver.clientId }),
  });
}
