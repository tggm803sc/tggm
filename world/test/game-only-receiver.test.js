import assert from 'node:assert/strict';
import test from 'node:test';
import { MessageChannel } from 'node:worker_threads';
import { createGameReceiver } from '../game-studio/src/game-only-receiver.js';

const SCOPE = 'tgg-disposable-game-control-v1';
function fixture(t) {
  const {port1,port2} = new MessageChannel();
  const offered = [], revoked = [], inbox = [], actions = [];
  let position = 0, clock = 100, next = 0;
  const game = { offer:(...args) => offered.push(args),
    stepForward: id => { assert.equal(id, offered.at(-1)[0]); position++; },
    command: (id, command) => { assert.equal(id, offered.at(-1)[0]); actions.push(command); },
    revoke: id => revoked.push(id) };
  const receiver = createGameReceiver({disposable:true, clientId:'qa-agent', port:port1,
    game, now:()=>clock, random:()=>String(++next)});
  // Same-port barrier proves a preceding denied command was processed.
  let sync;
  port1.addEventListener('message', e => {if (e.data.barrier) sync?.();});
  port2.on('message', d => inbox.push(d));
  t.after(() => {receiver.close(); port2.close();});
  receiver.roomFeed('qa-room');
  const send = (kind, extra = {}) => {
    const [grantId,roomId] = offered.at(-1) ?? [];
    port2.postMessage({scope:SCOPE, clientId:'qa-agent', grantId, roomId, kind, ...extra});
    return new Promise(resolve=>{sync=resolve;port2.postMessage({barrier:true});});
  };
  return {receiver, offered, revoked, inbox, send, position:()=>position, actions:()=>actions,
    tick: ms => {clock += ms;}, approve: async () => {
      receiver.offer();
      receiver.confirmGame(...offered.at(-1));
      await send('accept');
    }};
}

test('a non-disposable session cannot bind', () => {
  assert.throws(()=>createGameReceiver({disposable:false}), /disposable game/);
});
test('both parties must acknowledge the exact room and named receiver', async t=>{
  const f=fixture(t); assert.equal(f.receiver.offer(),true);
  assert.equal(f.receiver.confirmGame(f.offered[0][0],'other-room'),false);
  assert.equal(f.receiver.confirmGame(...f.offered[0]),true);
  await f.send('accept',{clientId:'other-agent'});
  await f.send('step-forward',{sequence:1});
  assert.equal(f.position(),0);
  assert.equal(f.receiver.status().connected,false);
  await f.send('accept');
  assert.equal(f.receiver.status().connected,true);
});
test('receiver acceptance alone does not grant control', async t=>{
  const f=fixture(t); f.receiver.offer(); await f.send('accept');
  await f.send('step-forward',{sequence:1});
  assert.equal(f.receiver.status().connected,false); assert.equal(f.position(),0);
});
test('one forward step only; rejects wrong sequence, replay and other actions', async t=>{
  const f=fixture(t); await f.approve();
  await f.send('step-forward',{sequence:2}); await f.send('shell',{sequence:1});
  assert.equal(f.position(),0);
  await f.send('step-forward',{sequence:1});
  await f.send('step-forward',{sequence:1});
  assert.equal(f.position(),1);
});
test('Take Back prevents further steps and a stale acknowledgement cannot re-arm', async t=>{
  const f=fixture(t); await f.approve();
  await f.send('step-forward',{sequence:1});
  const old=f.offered[0][0];
  assert.equal(f.receiver.takeBack(),true);
  await f.send('step-forward',{sequence:1});
  assert.deepEqual(f.revoked,[old]); assert.equal(f.position(),1);
  f.receiver.offer(); f.receiver.confirmGame(...f.offered.at(-1));
  await f.send('accept',{grantId:old}); await f.send('step-forward',{sequence:1});
  assert.equal(f.receiver.status().connected,false); assert.equal(f.position(),1);
});
test('commands require a connected grant, strict sequence and an allowlisted action', async t=>{
  const f=fixture(t); f.receiver.offer(); f.receiver.confirmGame(...f.offered.at(-1));
  await f.send('command',{sequence:1, command:{kind:'pulse', key:'w'}});
  assert.equal(f.actions().length,0, 'no command before receiver acceptance');
  await f.send('accept');
  await f.send('command',{sequence:1, command:{kind:'pulse', key:'w'}});
  await f.send('command',{sequence:1, command:{kind:'pulse', key:'w'}});
  await f.send('command',{sequence:3, command:{kind:'pulse', key:'a'}});
  await f.send('command',{sequence:2, command:{kind:'pulse', key:'Enter'}});
  await f.send('command',{sequence:2, command:{kind:'drive', key:'wa'}});
  await f.send('command',{sequence:3, command:{kind:'corridor-layout',
    key:{building:{x:-76,z:600,finish:'brick'}, road:{x1:-32,z1:532,x2:-58,z2:584}}}});
  assert.deepEqual(f.actions(), [
    {kind:'pulse', key:'w'},
    {kind:'drive', key:'wa'},
    {kind:'corridor-layout', key:{building:{x:-76,z:600,finish:'brick'}, road:{x1:-32,z1:532,x2:-58,z2:584}}},
  ]);
  f.receiver.takeBack();
  await f.send('command',{sequence:4, command:{kind:'pulse', key:'s'}});
  assert.equal(f.actions().length,3);
});
test('feed loss and reopening do not restore an old grant', async t=>{
  const f=fixture(t); await f.approve(); f.tick(1900);
  await f.send('step-forward',{sequence:1});
  f.receiver.roomFeed('qa-room');
  assert.equal(f.receiver.status().connected,false);
  assert.equal(f.position(),0); assert.equal(f.revoked.length,1);
});
test('lease expires despite fresh room heartbeats', async t=>{
  const f=fixture(t); await f.approve();
  for(let i=0;i<5;i++){f.tick(1000);f.receiver.roomFeed('qa-room');}
  await f.send('step-forward',{sequence:1});
  assert.equal(f.receiver.status().connected,false); assert.equal(f.position(),0);
});
test('changing rooms or closing the session revokes authorization', async t=>{
  const f=fixture(t); await f.approve(); f.receiver.roomFeed('new-room');
  assert.equal(f.receiver.status().connected,false);
  await f.approve(); f.receiver.close();
  assert.equal(f.receiver.status().connected,false);
  assert.equal(f.revoked.length,2);
});

