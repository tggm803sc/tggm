import assert from 'node:assert/strict';
import test from 'node:test';
import { createBetaRoomHandoff, STUDIO_RECEIVER_ID } from '../game-studio/src/beta-room-handoff.js';

const STUDIO_SCOPE = 'tgg-beta-room-v1';
const TOKEN = 'a'.repeat(32);
const ROOM_ID = 'room-qa';
const PROOF = 'p'.repeat(32);
const wait = () => new Promise(resolve => setTimeout(resolve, 10));
const until = async (check, message) => {
  const limit = Date.now() + 1000;
  while (!check()) {
    if (Date.now() > limit) throw new Error(message);
    await wait();
  }
};

function fixture(t) {
  const sent = [];
  const events = { offers: 0, ready: 0, revoked: [] };
  let sequence = 0;
  let now = 100;
  let next = 0;
  let handoff;
  const gameMessage = (kind, details = {}) => ({
    scope: STUDIO_SCOPE, token: TOKEN, kind, ...details,
  });
  handoff = createBetaRoomHandoff({
    roomId: ROOM_ID,
    token: TOKEN,
    proof: PROOF,
    now: () => now,
    random: () => 'g' + String(++next),
    sendToGame: (kind, key) => {
      sent.push(key === undefined ? { kind } : { kind, key });
      if (kind === 'grant') {
        queueMicrotask(() => handoff.receiveGameMessage(
          gameMessage('state', { armed: true, grantId: key, sequence: ++sequence })));
      }
      if (kind === 'revoke') {
        queueMicrotask(() => handoff.receiveGameMessage(
          gameMessage('state', { armed: false, grantId: key, sequence: ++sequence })));
      }
      return true;
    },
    onOffer: () => { events.offers++; },
    onReady: () => { events.ready++; },
    onRevoked: value => { events.revoked.push(value); },
  });
  t.after(() => handoff.close());
  const feed = () => handoff.receiveGameMessage(
    gameMessage('scene', { armed: events.ready > 0, sequence: ++sequence }));
  const tick = ms => { now += ms; };
  const nextSequence = () => ++sequence;
  return { handoff, sent, events, feed, tick, nextSequence, gameMessage };
}

async function connect(handoff, feed) {
  feed();
  assert.equal(handoff.offerGrant(), true);
  await until(() => handoff.status().offer && handoff.status().awaitingAcknowledgement,
    'The room offer was not recorded.');
  assert.equal(handoff.approve(), true);
  await until(() => handoff.status().connected, 'The handoff did not connect.');
}

test('Shared Test Room handoff uses the #821 wiring and stays active while fed', async t => {
  const f = fixture(t);
  await connect(f.handoff, f.feed);
  await until(() => f.events.ready > 0, 'The ready callback did not fire.');

  assert.equal(f.events.offers, 1);
  const status = f.handoff.status();
  assert.equal(status.roomId, ROOM_ID);
  assert.equal(status.receiver, STUDIO_RECEIVER_ID);
  assert.equal(JSON.stringify(status).includes(TOKEN), false);
  assert.equal(JSON.stringify(status).includes(PROOF), false);

  assert.equal(f.handoff.command('pulse', 'w'), true);
  await until(() => f.sent.some(command => command.kind === 'pulse' && command.key === 'w'),
    'The forward command did not reach the game.');
  assert.equal(f.handoff.stepForward, undefined, 'the room uses only the command path');

  for (let second = 0; second < 8; second++) {
    f.tick(1000);
    f.feed();
  }
  assert.equal(f.handoff.status().connected, true);
  assert.equal(f.handoff.status().closed, false);

  assert.equal(f.handoff.takeBack(), true);
  await until(() => f.sent.some(command => command.kind === 'revoke'), 'Take Back did not reach the game.');
  assert.equal(f.handoff.status().connected, false);
  assert.equal(f.handoff.status().closed, false);

  f.feed();
  assert.equal(f.handoff.offerGrant(), true);
  await until(() => f.handoff.status().offer && f.handoff.status().awaitingAcknowledgement,
    'The second offer was not recorded.');
  assert.equal(f.handoff.approve(), true);
  await until(() => f.handoff.status().connected, 'The second handoff did not connect.');
  assert.equal(f.sent.filter(command => command.kind === 'grant').length, 2);
  assert.equal(f.handoff.command('pulse', 'w'), true);
  await until(() => f.sent.filter(command => command.kind === 'pulse' && command.key === 'w').length === 2,
    'The second forward command did not reach the game.');
});

test('Shared Test Room sends pad, drive and live-editor commands through the #821 layers', async t => {
  const f = fixture(t);
  assert.equal(f.handoff.command('pulse', 'w'), false, 'no command before connection');
  await connect(f.handoff, f.feed);
  const layout = { building: { x: -76, z: 600, finish: 'brick' },
    road: { x1: -32, z1: 532, x2: -58, z2: 584 } };
  const expected = [
    ['pulse', 'w'], ['pulse', ' '], ['pulse', 'e'], ['drive', 'wa'],
    ['exit-guide-contrast', true],
    ['corridor-look', { target: 'trees', variant: 'tall' }],
    ['corridor-layout', layout],
  ];
  for (const [kind, key] of expected) assert.equal(f.handoff.command(kind, key), true);
  await until(() => f.sent.length === 1 + expected.length,
    'The commands did not reach the game.');
  assert.deepEqual(f.sent.slice(1), expected.map(([kind, key]) => ({ kind, key })));

  const before = f.sent.length;
  assert.equal(f.handoff.command('pulse', 'Enter'), false);
  assert.equal(f.handoff.command('drive', 'asd'), false);
  assert.equal(f.handoff.command('corridor-look', { target: 'roads', variant: 'move' }), false);
  assert.equal(f.handoff.command('update-checkpoint', 'a'.repeat(32)), false);
  assert.equal(f.sent.length, before, 'Rejected commands must not reach the game.');

  assert.equal(f.handoff.takeBack(), true);
  await until(() => f.sent.some(command => command.kind === 'revoke'), 'Take Back did not reach the game.');
  assert.equal(f.handoff.command('pulse', 'w'), false, 'no command after Take Back');
});

test('game disarm closes the Shared Test Room handoff through #821 disconnect handling', async t => {
  const f = fixture(t);
  await connect(f.handoff, f.feed);
  const grantId = f.handoff.status().offer.grantId;

  f.handoff.receiveGameMessage(f.gameMessage('state', {
    armed: false, grantId, sequence: f.nextSequence(),
  }));
  await until(() => f.handoff.status().closed, 'The handoff did not close after game disarm.');
  assert.equal(f.handoff.status().connected, false);
  assert.equal(f.handoff.offerGrant(), false);
  assert.equal(f.handoff.command('pulse', 'w'), false);
  f.handoff.close();
});
