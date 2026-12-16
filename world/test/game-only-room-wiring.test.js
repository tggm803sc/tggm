import assert from 'node:assert/strict';
import test from 'node:test';
import { MessageChannel } from 'node:worker_threads';
import { createDisposableRoomAdapter } from '../game-studio/src/game-only-room-adapter.js';
import { createGameOnlyRoomWiring } from '../game-studio/src/game-only-room-wiring.js';

const SCOPE = 'tgg-game-only-room-v1';
const TOKEN = '0123456789abcdef0123456789abcdef';
const until = async (check, message) => {
  const limit = Date.now() + 1000;
  while (!check()) {
    if (Date.now() > limit) throw new Error(message);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
};

function fakeRoom({ roomId = 'qa-room', proofFor = id => 'room-ack-' + id, autoAck = true,
  failOffer = false, failCommand = false } = {}) {
  const sent = [];
  const listeners = new Set();
  let closed = false;
  const emit = data => { for (const fn of [...listeners]) fn({ data }); };
  const transport = {
    send(message) {
      if (closed) throw new Error('closed');
      if ((failOffer && message.kind === 'offer') || (failCommand && message.kind === 'command')) {
        throw new Error('send failed');
      }
      sent.push(message);
      if (autoAck && message.kind === 'offer') {
        queueMicrotask(() => {
          if (closed) return;
          emit({ scope: SCOPE, token: TOKEN, roomId, kind: 'ack',
            grantId: message.grantId, proof: proofFor(message.grantId) });
        });
      }
    },
    onMessage(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close() { closed = true; listeners.clear(); },
  };
  return {
    transport,
    feed: () => emit({ scope: SCOPE, token: TOKEN, roomId, kind: 'feed' }),
    disconnect: () => emit({ scope: SCOPE, token: TOKEN, roomId, kind: 'disconnected' }),
    ack: (grantId, proof = proofFor(grantId), room = roomId) =>
      emit({ scope: SCOPE, token: TOKEN, roomId: room, kind: 'ack', grantId, proof }),
    offers: () => sent.filter(m => m.kind === 'offer'),
    steps: () => sent.filter(m => m.kind === 'step-forward'),
    commands: () => sent.filter(m => m.kind === 'command'),
    revokes: () => sent.filter(m => m.kind === 'revoke'),
    closed: () => closed,
  };
}

function fixture(t, overrides = {}) {
  const room = fakeRoom(overrides.roomOptions);
  const adapter = createDisposableRoomAdapter({
    disposable: true, roomId: 'qa-room', token: TOKEN, transport: room.transport,
  });
  let clock = 100, next = 0;
  const wiring = createGameOnlyRoomWiring({
    room: adapter,
    receiver: { clientId: 'qa-agent', proof: 'pair-7f3a' },
    authenticate: ({ clientId, roomId, proof }) =>
      clientId === 'qa-agent' && roomId === 'qa-room' && proof === 'pair-7f3a',
    verifyGameAck: ({ grantId, roomId, proof }) =>
      roomId === 'qa-room' && proof === 'room-ack-' + grantId,
    createChannel: () => new MessageChannel(),
    now: () => clock,
    random: () => String(++next),
    ...overrides.wiring,
  });
  t.after(() => wiring.close());
  return { room, adapter, wiring, tick: ms => { clock += ms; } };
}

async function connected(t, overrides = {}) {
  const f = fixture(t, overrides);
  f.room.feed();
  assert.equal(f.wiring.offerGrant(), true);
  await until(() => f.wiring.status().offer && f.wiring.status().awaitingAcknowledgement,
    'The room offer was not recorded.');
  assert.equal(f.wiring.approve(), true);
  await until(() => f.wiring.status().connected, 'The room did not become connected.');
  return f;
}

test('room adapter requires a disposable named room, token and transport', () => {
  const transport = { send() {}, onMessage() {}, close() {} };
  assert.throws(() => createDisposableRoomAdapter({ disposable: false, roomId: 'qa-room', token: TOKEN, transport }), /disposable room/);
  assert.throws(() => createDisposableRoomAdapter({ disposable: true, roomId: '', token: TOKEN, transport }), /named room/);
  assert.throws(() => createDisposableRoomAdapter({ disposable: true, roomId: 'qa-room', token: 'short', transport }), /room token/);
  assert.throws(() => createDisposableRoomAdapter({ disposable: true, roomId: 'qa-room', token: TOKEN }), /room transport/);
});

test('wiring requires a disposable room, named receiver, proof and verification', () => {
  const room = { disposable: true, roomId: 'qa-room',
    offer() {}, stepForward() {}, command() {}, revoke() {}, onAck() {}, onFeed() {}, onDisconnect() {}, close() {} };
  const base = {
    room,
    receiver: { clientId: 'qa-agent', proof: 'pair-7f3a' },
    authenticate: () => true,
    verifyGameAck: () => true,
  };
  assert.throws(() => createGameOnlyRoomWiring({ ...base, room: { ...room, disposable: false } }), /disposable room adapter/);
  assert.throws(() => createGameOnlyRoomWiring({ ...base, room: { ...room, roomId: '' } }), /named disposable room/);
  assert.throws(() => createGameOnlyRoomWiring({ ...base, receiver: null }), /named receiver/);
  assert.throws(() => createGameOnlyRoomWiring({ ...base, receiver: { clientId: 'qa-agent' } }), /Receiver proof/);
  assert.throws(() => createGameOnlyRoomWiring({ ...base, authenticate: undefined }), /authentication/);
  assert.throws(() => createGameOnlyRoomWiring({ ...base, verifyGameAck: undefined }), /game acknowledgement/);
  assert.throws(() => createGameOnlyRoomWiring({ ...base, room: { disposable: true, roomId: 'qa-room' } }), /Room adapter method offer/);
});

test('wires one offer, approval, forward step and Take Back through the room', async t => {
  const f = await connected(t);
  const grantId = f.wiring.status().offer.grantId;
  assert.equal(f.room.offers().length, 1);
  assert.equal(f.room.offers()[0].grantId, grantId);
  assert.equal(f.room.offers()[0].roomId, 'qa-room');

  assert.equal(f.wiring.stepForward(), true);
  await until(() => f.room.steps().length === 1, 'The forward step did not reach the room.');
  assert.equal(f.room.steps()[0].grantId, grantId);
  assert.equal(f.room.steps()[0].sequence, 1);
  assert.equal(f.wiring.stepForward(), false, 'second step is rejected');
  assert.equal(f.room.steps().length, 1);

  assert.equal(f.wiring.takeBack(), true);
  await until(() => f.room.revokes().length === 1, 'Take Back did not reach the room.');
  assert.equal(f.room.revokes()[0].grantId, grantId);
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.wiring.stepForward(), false);
  assert.equal(f.room.steps().length, 1);
});

test('routes bounded commands through the host and room after connection', async t => {
  const f = fixture(t);
  assert.equal(f.wiring.command({ kind: 'pulse', key: 'w' }), false);
  f.room.feed();
  assert.equal(f.wiring.offerGrant(), true);
  await until(() => f.wiring.status().offer && f.wiring.status().awaitingAcknowledgement,
    'The room offer was not recorded.');
  assert.equal(f.wiring.command({ kind: 'pulse', key: 'w' }), false, 'no command before approval');
  assert.equal(f.wiring.approve(), true);
  await until(() => f.wiring.status().connected, 'The room did not become connected.');
  const grantId = f.wiring.status().offer.grantId;

  assert.equal(f.wiring.command({ kind: 'pulse', key: 'Enter' }), false, 'unknown action is rejected');
  assert.equal(f.wiring.command({ kind: 'pulse', key: 'w' }), true);
  assert.equal(f.wiring.command({ kind: 'drive', key: 'wa' }), true);
  assert.equal(f.wiring.command({ kind: 'corridor-look', key: { target: 'trees', variant: 'tall' } }), true);
  await until(() => f.room.commands().length === 3, 'The commands did not reach the room.');
  assert.deepEqual(f.room.commands().map(message => message.sequence), [1, 2, 3]);
  assert.deepEqual(f.room.commands().map(message => message.command), [
    { kind: 'pulse', key: 'w' },
    { kind: 'drive', key: 'wa' },
    { kind: 'corridor-look', key: { target: 'trees', variant: 'tall' } },
  ]);
  assert.deepEqual(f.room.commands()[0], {
    scope: SCOPE, token: TOKEN, roomId: 'qa-room', kind: 'command',
    grantId, sequence: 1, command: { kind: 'pulse', key: 'w' },
  });

  assert.equal(f.wiring.takeBack(), true);
  assert.equal(f.wiring.command({ kind: 'pulse', key: 's' }), false);
});

test('a bad room acknowledgement does not connect; a later good one does', async t => {
  let checks = 0;
  const f = fixture(t, {
    roomOptions: { proofFor: () => 'wrong-proof' },
    wiring: {
      verifyGameAck: ({ grantId, roomId, proof }) => {
        checks++;
        return roomId === 'qa-room' && proof === 'room-ack-' + grantId;
      },
    },
  });
  f.room.feed();
  f.wiring.offerGrant();
  await until(() => f.wiring.status().offer && f.wiring.status().awaitingAcknowledgement,
    'The room offer was not recorded.');
  assert.equal(f.wiring.approve(), true);
  await until(() => checks > 0, 'The bad room acknowledgement was not checked.');
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.wiring.stepForward(), false);
  assert.equal(f.room.steps().length, 0);

  const grantId = f.wiring.status().offer.grantId;
  f.room.ack(grantId, 'room-ack-' + grantId);
  await until(() => f.wiring.status().connected, 'The good room acknowledgement did not connect.');
});

test('an acknowledgement for another room is ignored', async t => {
  let checks = 0;
  const f = fixture(t, {
    roomOptions: { autoAck: false },
    wiring: {
      verifyGameAck: ({ grantId, roomId, proof }) => {
        checks++;
        return roomId === 'qa-room' && proof === 'room-ack-' + grantId;
      },
    },
  });
  f.room.feed();
  f.wiring.offerGrant();
  await until(() => f.wiring.status().offer && f.wiring.status().awaitingAcknowledgement,
    'The room offer was not recorded.');
  const grantId = f.wiring.status().offer.grantId;
  f.room.ack(grantId, 'room-ack-' + grantId, 'other-room');
  assert.equal(checks, 0, 'an acknowledgement for another room is dropped');
  assert.equal(f.wiring.approve(), true);
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.wiring.stepForward(), false);

  f.room.ack(grantId, 'room-ack-' + grantId);
  await until(() => f.wiring.status().connected, 'The room acknowledgement did not connect.');
});

test('feed loss revokes the grant and blocks movement', async t => {
  const f = await connected(t);
  const grantId = f.wiring.status().offer.grantId;
  f.tick(1900);
  assert.equal(f.wiring.roomFeed(), true, 'roomFeed reports the receiver is still open');
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.room.revokes().length, 1);
  assert.equal(f.room.revokes()[0].grantId, grantId);
  assert.equal(f.wiring.stepForward(), false);
  assert.equal(f.room.steps().length, 0);
});

test('room disconnect revokes, closes and blocks further movement', async t => {
  const f = await connected(t);
  const grantId = f.wiring.status().offer.grantId;
  f.room.disconnect();
  await until(() => f.wiring.status().closed, 'The room disconnect did not close the wiring.');
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.room.revokes().length, 1);
  assert.equal(f.room.revokes()[0].grantId, grantId);
  assert.equal(f.room.closed(), true);
  assert.equal(f.wiring.stepForward(), false);
  assert.equal(f.wiring.offerGrant(), false);
});

test('a stale acknowledgement after Take Back cannot re-arm', async t => {
  const f = await connected(t);
  const grantId = f.wiring.status().offer.grantId;
  assert.equal(f.wiring.takeBack(), true);
  await until(() => f.room.revokes().length === 1, 'Take Back did not reach the room.');
  f.room.ack(grantId, 'room-ack-' + grantId);
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.wiring.status().offer, null);
  assert.equal(f.wiring.stepForward(), false);
});

test('a new offer replaces and revokes the old grant', async t => {
  const f = await connected(t);
  const oldId = f.wiring.status().offer.grantId;
  assert.equal(f.wiring.offerGrant(), true);
  await until(() => f.wiring.status().offer && f.wiring.status().offer.grantId !== oldId &&
    f.wiring.status().awaitingAcknowledgement, 'The new offer was not recorded.');
  const newId = f.wiring.status().offer.grantId;
  assert.notEqual(newId, oldId);
  assert.equal(f.room.revokes().length, 1);
  assert.equal(f.room.revokes()[0].grantId, oldId);
  assert.equal(f.room.offers().length, 2);
  assert.equal(f.wiring.status().connected, false);
  assert.equal(f.wiring.approve(), true);
  await until(() => f.wiring.status().connected, 'The new offer did not connect.');
});

test('close is idempotent and blocks further room calls', async t => {
  const f = await connected(t);
  f.wiring.close();
  f.wiring.close();
  assert.equal(f.wiring.status().closed, true);
  assert.equal(f.room.closed(), true);
  assert.equal(f.wiring.offerGrant(), false);
  assert.equal(f.wiring.stepForward(), false);
  assert.equal(f.wiring.command({ kind: 'pulse', key: 'w' }), false);
  assert.equal(f.wiring.takeBack(), false);
});

test('a failed room command revokes the grant and blocks further commands', async t => {
  const f = await connected(t, { roomOptions: { failCommand: true } });
  const grantId = f.wiring.status().offer.grantId;
  assert.equal(f.wiring.command({ kind: 'pulse', key: 'w' }), true);
  await until(() => f.room.revokes().length === 1, 'The failed command did not revoke the grant.');
  assert.equal(f.room.revokes()[0].grantId, grantId);
  await until(() => f.wiring.status().connected === false,
    'The wiring stayed connected after a failed command.');
  assert.equal(f.wiring.command({ kind: 'pulse', key: 's' }), false);
});

test('a failed room offer does not leave the host waiting for acknowledgement', async t => {
  const f = fixture(t, { roomOptions: { failOffer: true } });
  f.room.feed();
  assert.equal(f.wiring.offerGrant(), false);
  await until(() => f.wiring.status().offer === null && !f.wiring.status().awaitingAcknowledgement,
    'The failed offer stayed pending.');
  assert.equal(f.wiring.approve(), false);
});

test('a stale revoke does not clear a newer offer', async t => {
  const f = await connected(t);
  const oldId = f.wiring.status().offer.grantId;
  assert.equal(f.wiring.offerGrant(), true);
  await until(() => f.wiring.status().offer && f.wiring.status().offer.grantId !== oldId &&
    f.wiring.status().awaitingAcknowledgement, 'The new offer was not recorded.');
  const newId = f.wiring.status().offer.grantId;
  assert.equal(f.wiring.approve(), true);
  await until(() => f.wiring.status().connected, 'The new offer did not connect.');
  f.adapter.revoke(oldId);
  assert.equal(f.wiring.stepForward(), true);
  await until(() => f.room.steps().length === 1, 'The forward step did not reach the room.');
  assert.equal(f.room.steps()[0].grantId, newId);
});

test('closing the room adapter directly revokes its offer', () => {
  const room = fakeRoom();
  const adapter = createDisposableRoomAdapter({
    disposable: true, roomId: 'qa-room', token: TOKEN, transport: room.transport,
  });
  room.feed();
  assert.equal(adapter.offer({ grantId: 'grant-1', roomId: 'qa-room' }), true);
  adapter.close();
  assert.equal(room.revokes().length, 1);
  assert.equal(room.revokes()[0].grantId, 'grant-1');
  assert.equal(room.closed(), true);
});
