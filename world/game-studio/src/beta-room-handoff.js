/**
 * Shared Test Room handoff composition for the #821 game-only authority and
 * the offline room transport.
 *
 * No grant or command state lives here. The #821 host, receiver, room adapter
 * and wiring remain the only authority.
 */
import { createDisposableRoomAdapter } from './game-only-room-adapter.js';
import { createGameOnlyRoomWiring } from './game-only-room-wiring.js';
import { createGameOnlyRoomTransport } from './game-only-room-transport.js';

export const STUDIO_RECEIVER_ID = 'studio-owner';

export function createBetaRoomHandoff({
  roomId,
  token,
  proof,
  sendToGame,
  now,
  random,
  onOffer,
  onReady,
  onRevoked,
  onStepForwarded,
} = {}) {
  const transport = createGameOnlyRoomTransport({ roomId, token, sendToGame });
  const room = createDisposableRoomAdapter({
    disposable: true, roomId, token, transport,
  });
  const wiring = createGameOnlyRoomWiring({
    room,
    receiver: { clientId: STUDIO_RECEIVER_ID, proof },
    authenticate: ({ clientId, roomId: authenticatedRoom, proof: offeredProof }) =>
      clientId === STUDIO_RECEIVER_ID && authenticatedRoom === roomId && offeredProof === proof,
    verifyGameAck: ({ clientId, grantId, roomId: acknowledgedRoom, proof: offeredProof }) =>
      clientId === STUDIO_RECEIVER_ID && acknowledgedRoom === roomId &&
      transport.verifyAck({ grantId, roomId: acknowledgedRoom, proof: offeredProof }),
    leaseMs: Number.POSITIVE_INFINITY,
    now,
    random,
    onOffer,
    onReady,
    onRevoked,
    onStepForwarded,
  });

  return Object.freeze({
    receiveGameMessage: message => transport.receiveGameMessage(message),
    roomFeed: () => wiring.roomFeed(),
    offerGrant: () => wiring.offerGrant(),
    approve: () => wiring.approve(),
    stepForward: () => wiring.stepForward(),
    command: (kind, key) => wiring.command({ kind, key }),
    takeBack: reason => wiring.takeBack(reason),
    close: () => wiring.close(),
    status: () => wiring.status(),
  });
}
