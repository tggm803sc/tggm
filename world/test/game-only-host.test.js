import assert from 'node:assert/strict';
import test from 'node:test';
import { MessageChannel } from 'node:worker_threads';
import { createGameOnlyHost } from '../game-studio/src/game-only-host.js';

function fixture(t, overrides = {}) {
  const gameOffers = [], gameRevoked = [], hostOffers = [], hostRevoked = [], ready = [], steps = [];
  let position = 0, clock = 100, next = 0;
  const game = {
    offer: (...args) => gameOffers.push(args),
    stepForward: id => { assert.equal(id, gameOffers.at(-1)[0]); position++; },
    revoke: id => gameRevoked.push(id),
  };
  const host = createGameOnlyHost({
    disposable: true,
    clientId: 'qa-agent',
    roomId: 'qa-room',
    receiverProof: 'pair-7f3a',
    game,
    authenticate: ({ clientId, roomId, proof }) =>
      clientId === 'qa-agent' && roomId === 'qa-room' && proof === 'pair-7f3a',
    verifyGameAck: ({ grantId, roomId, proof }) =>
      proof === 'game-ack-' + grantId && roomId === 'qa-room',
    createChannel: () => new MessageChannel(),
    now: () => clock,
    random: () => String(++next),
    onOffer: value => hostOffers.push(value),
    onReady: value => ready.push(value),
    onRevoked: value => hostRevoked.push(value),
    onStepForwarded: value => steps.push(value),
    ...overrides,
  });
  t.after(() => host.close());
  return { host, gameOffers, gameRevoked, hostOffers, hostRevoked, ready, steps,
    position: () => position, tick: ms => { clock += ms; } };
}

const wait = () => new Promise(resolve => setTimeout(resolve, 10));
const ack = (f, grantId = f.host.status().offer.grantId) =>
  f.host.gameAcknowledged(grantId, 'qa-room', 'game-ack-' + grantId);

async function connected(t) {
  const f = fixture(t);
  f.host.offerGrant();
  await wait();
  f.host.approve();
  ack(f);
  await wait();
  assert.equal(f.host.status().connected, true);
  return f;
}

test('requires a disposable room, named receiver and out-of-band proof', () => {
  const base = {
    disposable: true, clientId: 'qa-agent', roomId: 'qa-room',
    receiverProof: 'pair-7f3a', game: { offer() {}, stepForward() {}, revoke() {} },
    authenticate: () => true, verifyGameAck: () => true,
  };
  assert.throws(() => createGameOnlyHost({ ...base, disposable: false }), /disposable room/);
  assert.throws(() => createGameOnlyHost({ ...base, clientId: '' }), /named receiver/);
  assert.throws(() => createGameOnlyHost({ ...base, authenticate: undefined }), /authentication/);
  assert.throws(() => createGameOnlyHost({ ...base, authenticate: () => false }), /authentication failed/);
  assert.throws(() => createGameOnlyHost({ ...base, receiverProof: 'wrong',
    authenticate: ({ proof }) => proof === 'pair-7f3a' }), /authentication failed/);
  assert.throws(() => createGameOnlyHost({ ...base, verifyGameAck: undefined }), /game acknowledgement/);
});

test('waits for explicit approval and a verified game acknowledgement', async t => {
  const f = fixture(t);
  assert.equal(f.host.approve(), false, 'no approval before an offer');
  assert.equal(f.host.offerGrant(), true);
  await wait();
  assert.equal(f.host.status().offer?.roomId, 'qa-room');
  assert.equal(f.hostOffers.length, 1);
  assert.equal(f.hostOffers[0].roomId, 'qa-room');
  assert.equal(f.host.status().connected, false);
  assert.equal(f.host.stepForward(), false, 'no step before approval and game acknowledgement');

  assert.equal(f.host.approve(), true);
  await wait();
  assert.equal(f.host.status().connected, false, 'receiver acceptance alone is not enough');
  assert.equal(f.host.gameAcknowledged(f.host.status().offer.grantId, 'other-room', 'x'), false);
  assert.equal(f.host.gameAcknowledged(f.host.status().offer.grantId, 'qa-room', 'wrong-proof'), false);
  assert.equal(f.host.status().connected, false);

  assert.equal(ack(f), true);
  await wait();
  assert.equal(f.host.status().connected, true);
  assert.equal(f.ready.length, 1);
  assert.equal(f.ready[0].grantId, f.host.status().offer.grantId);
  assert.equal(ack(f), false, 'duplicate acknowledgement is rejected');
});

test('game acknowledgement before approval still waits for approval', async t => {
  const f = fixture(t);
  f.host.offerGrant();
  await wait();
  assert.equal(ack(f), true);
  await wait();
  assert.equal(f.host.status().connected, false);
  assert.equal(f.host.stepForward(), false);
  assert.equal(f.host.approve(), true);
  await wait();
  assert.equal(f.host.status().connected, true);
  assert.equal(f.ready.length, 1);
  assert.equal(f.host.stepForward(), true);
  await wait();
  assert.equal(f.position(), 1);
});

test('one forward step, then Take Back rejects a second movement request', async t => {
  const f = await connected(t);
  const grantId = f.host.status().offer.grantId;
  assert.equal(f.host.stepForward(), true);
  await wait();
  assert.equal(f.position(), 1);
  assert.equal(f.steps.length, 1);
  assert.equal(f.steps[0].grantId, grantId);
  assert.equal(f.host.stepForward(), false, 'second step is rejected while the grant is spent');

  assert.equal(f.host.takeBack(), true);
  await wait();
  assert.equal(f.host.status().connected, false);
  assert.equal(f.host.stepForward(), false, 'movement after Take Back is rejected');
  assert.equal(f.position(), 1);
  assert.deepEqual(f.gameRevoked, [grantId]);
  assert.equal(f.hostRevoked.length, 1);
});

test('an offer alone does not approve or move the game', async t => {
  const f = fixture(t);
  f.host.offerGrant();
  await wait();
  assert.equal(f.host.status().approved, false);
  assert.equal(f.host.stepForward(), false);
  assert.equal(f.position(), 0);
});

test('a new offer replaces and revokes the old grant', async t => {
  const f = await connected(t);
  const oldId = f.host.status().offer.grantId;
  assert.equal(f.host.offerGrant(), true);
  await wait();
  assert.notEqual(f.host.status().offer.grantId, oldId);
  assert.equal(f.host.status().connected, false);
  assert.deepEqual(f.gameRevoked, [oldId]);
  assert.equal(f.host.stepForward(), false);
  assert.equal(f.position(), 0);
});

test('feed refresh keeps the grant; feed loss revokes it', async t => {
  const f = await connected(t);
  const grantId = f.host.status().offer.grantId;
  f.tick(1000);
  assert.equal(f.host.roomFeed(), true);
  f.tick(1000);
  assert.equal(f.host.status().connected, true);
  f.tick(1900);
  assert.equal(f.host.status().connected, false);
  assert.equal(f.host.approve(), false);
  assert.equal(ack(f, grantId), false);
  assert.equal(f.host.stepForward(), false);
});

test('a throwing game acknowledgement check fails closed', async t => {
  const f = fixture(t, { verifyGameAck: () => { throw new Error('bad proof'); } });
  f.host.offerGrant();
  await wait();
  f.host.approve();
  await wait();
  assert.equal(f.host.gameAcknowledged(f.host.status().offer.grantId, 'qa-room', 'x'), false);
  assert.equal(f.host.status().connected, false);
  assert.equal(f.host.stepForward(), false);
});

test('Take Back before an offer is a no-op and close is idempotent', t => {
  const f = fixture(t);
  assert.equal(f.host.takeBack(), false);
  f.host.close();
  f.host.close();
  assert.equal(f.host.status().closed, true);
  assert.equal(f.host.status().connected, false);
  assert.equal(f.host.offerGrant(), false);
});
