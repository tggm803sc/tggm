import assert from 'node:assert/strict';
import test from 'node:test';
import { MessageChannel } from 'node:worker_threads';
import { createDisposableRoomAdapter } from '../game-studio/src/game-only-room-adapter.js';
import { createGameOnlyRoomWiring } from '../game-studio/src/game-only-room-wiring.js';
import { createGameOnlyRoomTransport, ROOM_SCOPE } from '../game-studio/src/game-only-room-transport.js';

const STUDIO_SCOPE = 'tgg-beta-room-v1';
const TOKEN = '0123456789abcdef0123456789abcdef';
const ROOM_ID = 'qa-room';
const wait = () => new Promise(resolve => setTimeout(resolve, 10));
const until = async (check, message) => {
  const limit = Date.now() + 1000;
  while (!check()) {
    if (Date.now() > limit) throw new Error(message);
    await wait();
  }
};

function fixture() {
  const sent = [];
  const transport = createGameOnlyRoomTransport({
    roomId: ROOM_ID,
    token: TOKEN,
    sendToGame: (kind, key) => {
      sent.push(key === undefined ? { kind } : { kind, key });
      return true;
    },
  });
  const messages = [];
  transport.onMessage(message => messages.push(message));
  return { transport, sent, messages };
}

const roomMessage = (kind, details = {}) => ({
  scope: ROOM_SCOPE, token: TOKEN, roomId: ROOM_ID, kind, ...details,
});
const gameMessage = (kind, details = {}) => ({
  scope: STUDIO_SCOPE, token: TOKEN, kind, ...details,
});
const state = (grantId, armed, sequence) => gameMessage('state', { grantId, armed, sequence });

test('transport requires a named room, room token and Studio sender', () => {
  assert.throws(() => createGameOnlyRoomTransport({ roomId: '', token: TOKEN, sendToGame() {} }), /named room/);
  assert.throws(() => createGameOnlyRoomTransport({ roomId: ROOM_ID, token: 'short', sendToGame() {} }), /room token/);
  assert.throws(() => createGameOnlyRoomTransport({ roomId: ROOM_ID, token: TOKEN }), /Studio game sender/);
});

test('offer and one forward step map to the existing Studio iframe handshake', () => {
  const { transport, sent, messages } = fixture();

  assert.equal(transport.send(roomMessage('offer', { grantId: 'grant-1' })), true);
  assert.deepEqual(sent, [{ kind: 'grant', key: 'grant-1' }]);
  assert.throws(() => transport.send(roomMessage('step-forward', { grantId: 'grant-1', sequence: 1 })),
    /not confirmed/);
  assert.equal(transport.receiveGameMessage(state('grant-1', true, 0)), false);
  assert.equal(messages.length, 0);

  const sync = state('grant-1', true, 7);
  assert.equal(transport.receiveGameMessage(sync), true);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].kind, 'ack');
  assert.equal(messages[0].scope, ROOM_SCOPE);
  assert.equal(messages[0].grantId, 'grant-1');
  assert.equal(messages[0].roomId, ROOM_ID);
  assert.equal(typeof messages[0].proof, 'string');
  assert.equal(transport.verifyAck({ grantId: 'grant-1', roomId: ROOM_ID, proof: messages[0].proof }), true);
  assert.equal(transport.verifyAck({ grantId: 'grant-1', roomId: ROOM_ID, proof: 'wrong' }), false);

  transport.receiveGameMessage(sync);
  assert.equal(messages.filter(message => message.kind === 'ack').length, 1);

  assert.equal(transport.send(roomMessage('step-forward', { grantId: 'grant-1', sequence: 1 })), true);
  assert.deepEqual(sent, [{ kind: 'grant', key: 'grant-1' }, { kind: 'pulse', key: 'w' }]);
  assert.throws(() => transport.send(roomMessage('step-forward', { grantId: 'grant-1', sequence: 2 })),
    /one forward step/);
  assert.throws(() => transport.send(roomMessage('step-forward', { grantId: 'other', sequence: 1 })),
    /not confirmed/);
});

test('only verified scenes produce feed events', () => {
  const { transport, messages } = fixture();
  assert.equal(transport.receiveGameMessage(gameMessage('scene', { armed: false, sequence: 1 })), true);
  assert.equal(transport.receiveGameMessage({ ...gameMessage('scene'), token: 'b'.repeat(32) }), false);
  assert.equal(transport.receiveGameMessage({ ...gameMessage('scene'), scope: 'other-scope' }), false);
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0], {
    scope: ROOM_SCOPE, token: TOKEN, roomId: ROOM_ID, kind: 'feed',
  });
});

test('wrong room envelope and stale revoke cannot reach the game', () => {
  const { transport, sent, messages } = fixture();
  assert.throws(() => transport.send({
    ...roomMessage('offer', { grantId: 'grant-1' }), roomId: 'other-room',
  }), /not for this room/);
  assert.throws(() => transport.send({
    ...roomMessage('offer', { grantId: 'grant-1' }), token: 'b'.repeat(32),
  }), /not for this room/);
  assert.equal(sent.length, 0);

  transport.send(roomMessage('offer', { grantId: 'grant-1' }));
  transport.receiveGameMessage(state('grant-1', true, 1));
  assert.equal(transport.send(roomMessage('revoke', { grantId: 'grant-1' })), true);
  assert.deepEqual(sent, [{ kind: 'grant', key: 'grant-1' }, { kind: 'revoke', key: 'grant-1' }]);

  transport.send(roomMessage('offer', { grantId: 'grant-2' }));
  transport.receiveGameMessage(state('grant-2', true, 2));
  assert.throws(() => transport.send(roomMessage('revoke', { grantId: 'grant-1' })),
    /no longer current/);
  assert.equal(transport.send(roomMessage('step-forward', { grantId: 'grant-2', sequence: 1 })), true);
  assert.deepEqual(sent, [
    { kind: 'grant', key: 'grant-1' }, { kind: 'revoke', key: 'grant-1' },
    { kind: 'grant', key: 'grant-2' }, { kind: 'pulse', key: 'w' },
  ]);
  assert.equal(messages.filter(message => message.kind === 'ack').length, 2);
});

test('a stale game disarm after a new offer does not disconnect the new grant', () => {
  const { transport, sent, messages } = fixture();
  transport.send(roomMessage('offer', { grantId: 'grant-1' }));
  transport.receiveGameMessage(state('grant-1', true, 1));
  transport.send(roomMessage('offer', { grantId: 'grant-2' }));
  transport.receiveGameMessage(state('grant-1', false, 2));
  assert.equal(messages.some(message => message.kind === 'disconnected'), false);
  transport.receiveGameMessage(state('grant-2', true, 3));
  assert.equal(transport.send(roomMessage('step-forward', { grantId: 'grant-2', sequence: 1 })), true);
  assert.equal(sent.filter(command => command.kind === 'pulse' && command.key === 'w').length, 1);
  assert.equal(messages.filter(message => message.kind === 'ack').length, 2);
});

test('a stale armed state cannot acknowledge or close a newer grant', () => {
  const { transport, messages } = fixture();
  transport.send(roomMessage('offer', { grantId: 'grant-1' }));
  transport.send(roomMessage('offer', { grantId: 'grant-2' }));
  assert.equal(transport.receiveGameMessage(state('grant-1', true, 1)), true);
  assert.equal(messages.filter(message => message.kind === 'ack').length, 0);
  assert.equal(transport.receiveGameMessage(state('grant-2', true, 2)), true);
  assert.equal(messages.filter(message => message.kind === 'ack').length, 1);
  assert.equal(messages.at(-1).grantId, 'grant-2');
  assert.equal(transport.receiveGameMessage(state('grant-1', false, 3)), true);
  assert.equal(messages.some(message => message.kind === 'disconnected'), false);
  assert.equal(transport.send(roomMessage('step-forward', { grantId: 'grant-2', sequence: 1 })), true);
});

test('a failed Studio send refuses the message', () => {
  const sent = [];
  let allow = false;
  const transport = createGameOnlyRoomTransport({
    roomId: ROOM_ID,
    token: TOKEN,
    sendToGame: (kind, key) => {
      sent.push(key === undefined ? { kind } : { kind, key });
      return allow;
    },
  });
  assert.throws(() => transport.send(roomMessage('offer', { grantId: 'grant-1' })), /did not send/);
  allow = true;
  assert.equal(transport.send(roomMessage('offer', { grantId: 'grant-1' })), true);
  assert.deepEqual(sent, [
    { kind: 'grant', key: 'grant-1' }, { kind: 'grant', key: 'grant-1' },
  ]);
});

test('game disarm and explicit disconnect emit one disconnected event and close', () => {
  const { transport, sent, messages } = fixture();
  transport.send(roomMessage('offer', { grantId: 'grant-1' }));
  transport.receiveGameMessage(state('grant-1', true, 1));
  transport.receiveGameMessage(state('grant-1', false, 2));
  assert.deepEqual(messages.map(message => message.kind), ['ack', 'disconnected']);
  assert.equal(transport.receiveGameMessage(gameMessage('scene', { armed: false, sequence: 3 })), false);
  assert.throws(() => transport.send(roomMessage('revoke', { grantId: 'grant-1' })), /closed/);
  assert.equal(transport.disconnect(), false);
  assert.equal(sent.some(command => command.kind === 'revoke'), false);

  const second = fixture();
  assert.equal(second.transport.disconnect(), true);
  assert.deepEqual(second.messages.map(message => message.kind), ['disconnected']);
  assert.equal(second.transport.disconnect(), false);

  const closed = fixture();
  closed.transport.close();
  closed.transport.close();
  assert.equal(closed.messages.length, 0);
});

test('only allowed local and live-editor commands cross an acknowledged grant in order', () => {
  const { transport, sent } = fixture();
  assert.throws(() => transport.send(roomMessage('command', { grantId: 'grant-1', sequence: 1,
    command: { kind: 'pulse', key: 'w' } })), /not confirmed/);
  transport.send(roomMessage('offer', { grantId: 'grant-1' }));
  assert.throws(() => transport.send(roomMessage('command', { grantId: 'grant-1', sequence: 1,
    command: { kind: 'pulse', key: 'w' } })), /not confirmed/);
  transport.receiveGameMessage(state('grant-1', true, 1));

  const layout = { building: { x: -76, z: 600, finish: 'brick' },
    road: { x1: -32, z1: 532, x2: -58, z2: 584 } };
  const commands = [
    [{ kind: 'pulse', key: 'w' }, { kind: 'pulse', key: 'w' }],
    [{ kind: 'pulse', key: 'e' }, { kind: 'pulse', key: 'e' }],
    [{ kind: 'drive', key: 'wa' }, { kind: 'drive', key: 'wa' }],
    [{ kind: 'exit-guide-contrast', key: true }, { kind: 'exit-guide-contrast', key: true }],
    [{ kind: 'corridor-look', key: { target: 'trees', variant: 'tall' } },
      { kind: 'corridor-look', key: { target: 'trees', variant: 'tall' } }],
    [{ kind: 'corridor-layout', key: layout }, { kind: 'corridor-layout', key: layout }],
  ];
  commands.forEach(([command], index) => {
    assert.equal(transport.send(roomMessage('command', {
      grantId: 'grant-1', sequence: index + 1, command,
    })), true);
  });
  assert.throws(() => transport.send(roomMessage('command', { grantId: 'grant-1', sequence: 6,
    command: { kind: 'pulse', key: 'w' } })), /not next/);
  for (const bad of [
    { kind: 'pulse', key: 'Enter' },
    { kind: 'drive', key: 'asd' },
    { kind: 'corridor-look', key: { target: 'roads', variant: 'move' } },
    { kind: 'corridor-layout', key: { building: null } },
    { kind: 'update-checkpoint', key: 'a'.repeat(32) },
  ]) {
    assert.throws(() => transport.send(roomMessage('command', { grantId: 'grant-1', sequence: 7,
      command: bad })), /Unsupported game command/);
  }
  assert.deepEqual(sent, [{ kind: 'grant', key: 'grant-1' }, ...commands.map(([, expected]) => expected)]);

  const next = fixture();
  next.transport.send(roomMessage('offer', { grantId: 'grant-1' }));
  next.transport.receiveGameMessage(state('grant-1', true, 1));
  next.transport.send(roomMessage('command', { grantId: 'grant-1', sequence: 1,
    command: { kind: 'pulse', key: 'w' } }));
  next.transport.send(roomMessage('offer', { grantId: 'grant-2' }));
  next.transport.receiveGameMessage(state('grant-2', true, 2));
  assert.equal(next.transport.send(roomMessage('command', { grantId: 'grant-2', sequence: 1,
    command: { kind: 'pulse', key: 'a' } })), true);
});

test('PR #821 room wiring runs offer, ack, one forward step and Take Back through the transport', async t => {
  const sent = [];
  let sequence = 0;
  let transport;
  const deliver = message => transport.receiveGameMessage({ scope: STUDIO_SCOPE, token: TOKEN, ...message });
  transport = createGameOnlyRoomTransport({
    roomId: ROOM_ID,
    token: TOKEN,
    sendToGame: (kind, key) => {
      sent.push(key === undefined ? { kind } : { kind, key });
      if (kind === 'grant') {
        queueMicrotask(() => deliver({ kind: 'state', armed: true, grantId: key, sequence: ++sequence }));
      }
      if (kind === 'revoke') {
        queueMicrotask(() => deliver({ kind: 'state', armed: false, grantId: key, sequence: ++sequence }));
      }
      return true;
    },
  });
  const adapter = createDisposableRoomAdapter({
    disposable: true, roomId: ROOM_ID, token: TOKEN, transport,
  });
  let clock = 100, next = 0;
  const wiring = createGameOnlyRoomWiring({
    room: adapter,
    receiver: { clientId: 'qa-agent', proof: 'pair-7f3a' },
    authenticate: ({ clientId, roomId, proof }) =>
      clientId === 'qa-agent' && roomId === ROOM_ID && proof === 'pair-7f3a',
    verifyGameAck: ({ grantId, roomId, proof }) => transport.verifyAck({ grantId, roomId, proof }),
    createChannel: () => new MessageChannel(),
    now: () => clock,
    random: () => String(++next),
  });
  t.after(() => wiring.close());

  deliver({ kind: 'scene', armed: false, sequence: ++sequence });
  assert.equal(wiring.offerGrant(), true);
  await until(() => wiring.status().offer && wiring.status().awaitingAcknowledgement,
    'The room offer was not recorded.');
  assert.equal(wiring.approve(), true);
  await until(() => wiring.status().connected, 'The room did not become connected.');
  assert.equal(sent.filter(command => command.kind === 'grant').length, 1);

  assert.equal(wiring.stepForward(), true);
  await until(() => sent.some(command => command.kind === 'pulse' && command.key === 'w'),
    'The forward step did not reach the game.');
  assert.equal(wiring.stepForward(), false);
  assert.equal(sent.filter(command => command.kind === 'pulse').length, 1);

  assert.equal(wiring.takeBack(), true);
  await until(() => sent.some(command => command.kind === 'revoke'),
    'Take Back did not reach the game.');
  assert.equal(wiring.status().connected, false);
});
