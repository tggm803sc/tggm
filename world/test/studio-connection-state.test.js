import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptStudioMessage, canUseStudioInput, connectionState, confirmsGameControl, confirmsPendingGrant, currentStudioDeadline, freshStudioTimestamp } from '../game-studio/src/studio-connection-state.js';
const flags = { open: true, fresh: true, lost: false, requested: false, confirmed: false, viewing: false };
const state = changes => connectionState({ ...flags, ...changes }).id;
test('reachability, view-only and confirmed control are separate', () => {
  assert.equal(state({ open: false }), 'idle');
  assert.equal(state({ fresh: false }), 'waiting');
  assert.equal(state({}), 'ready');
  assert.equal(state({ viewing: true }), 'view');
  assert.equal(state({ requested: true }), 'request');
  assert.equal(state({ requested: true, confirmed: true }), 'control');
  assert.equal(state({ confirmed: true }), 'ready');
});
test('lost feed wins over cached control and reconnect starts unarmed', () => {
  assert.equal(state({ fresh: false, lost: true, requested: true, confirmed: true, viewing: true }), 'lost');
  assert.equal(state({ fresh: true, lost: false }), 'ready');
});
test('only a matching explicit acknowledgement is proof of control', () => {
  const id = 'a'.repeat(32);
  const ack = { kind: 'state', armed: true, grantId: id };
  assert.equal(confirmsGameControl(ack, id), true);
  for (const candidate of [{ ...ack, kind: 'scene' }, { ...ack, armed: false },
    { ...ack, grantId: 'b'.repeat(32) }, { kind: 'state', armed: true }])
    assert.equal(confirmsGameControl(candidate, id), false);
  assert.equal(confirmsGameControl(ack, ''), false);
});

const now=1_000_000, instance='c'.repeat(32), grant='d'.repeat(32);
const context={expectedInstance:instance,lastSequence:10,now};
const message={kind:'scene',instance,sequence:11,sentAt:now};
test('only an attested current document may report a scene',()=>{
  assert.equal(acceptStudioMessage(message,context),true);
  assert.equal(acceptStudioMessage({...message,instance:'a'.repeat(32)},context),false);
  assert.equal(acceptStudioMessage(message,{...context,expectedInstance:''}),false);
});
test('duplicate sequence never refreshes scene deadline',()=>{
  assert.equal(acceptStudioMessage({...message,sequence:10},context),false);
});
test('out-of-order sequence remains rejected on same-document reconnect',()=>{
  assert.equal(acceptStudioMessage({...message,sequence:9},context),false);
  assert.equal(acceptStudioMessage({...message,sequence:12},context),true);
});
test('future-dated and expired packets are never fresh',()=>{
  assert.equal(freshStudioTimestamp(now+251,now),false);
  assert.equal(freshStudioTimestamp(now-3500,now),false);
  assert.equal(freshStudioTimestamp(now-3499,now),true);
});
test('unbounded or invalid sequence and timestamp values fail closed',()=>{
  for(const sequence of [Infinity,NaN,11.5,'11',2**55])assert.equal(acceptStudioMessage({...message,sequence},context),false);
  for(const sentAt of [null,NaN,Infinity,String(now)])assert.equal(acceptStudioMessage({...message,sentAt},context),false);
});
test('an old scene timer cannot tear down a newly refreshed feed',()=>{
  assert.equal(currentStudioDeadline({expectedRoom:'a',expectedEpoch:1,room:'a',epoch:2}),false);
});
test('scheduled loss from an old room cannot alter a new or closed room',()=>{
  assert.equal(currentStudioDeadline({expectedRoom:'a',expectedEpoch:1,room:'b',epoch:1}),false);
  assert.equal(currentStudioDeadline({expectedRoom:'',expectedEpoch:1,room:'',epoch:1}),false);
  assert.equal(currentStudioDeadline({expectedRoom:'a',expectedEpoch:1,room:'a',epoch:1}),true);
});
test('input is limited to the currently granted short-lived game authority',()=>{
  const currentGrant=grant;
  assert.equal(canUseStudioInput({currentGrant,message:{grantId:grant,sentAt:now-499},now}),true);
  assert.equal(canUseStudioInput({currentGrant,message:{grantId:grant,sentAt:now-500},now}),false);
  assert.equal(canUseStudioInput({currentGrant,message:{grantId:'e'.repeat(32),sentAt:now},now}),false);
  assert.equal(canUseStudioInput({currentGrant:'',message:{grantId:'',sentAt:now},now}),false);
});
test('new document only accepts its own instance even when a former sequence is larger',()=>{
  const expectedInstance='e'.repeat(32);
  assert.equal(acceptStudioMessage({...message,sequence:99},{...context,expectedInstance,lastSequence:0}),false);
  assert.equal(acceptStudioMessage({...message,sequence:1,instance:expectedInstance},{...context,expectedInstance,lastSequence:0}),true);
});

test('matching acknowledgement at or after the absolute deadline is never accepted',()=>{
 const ack={kind:'state',armed:true,grantId:grant};
 assert.equal(confirmsPendingGrant(ack,{grantId:grant,expiresAt:now,now}),false);
 assert.equal(confirmsPendingGrant(ack,{grantId:grant,expiresAt:now-1,now}),false);
 assert.equal(confirmsPendingGrant(ack,{grantId:grant,expiresAt:now+1,now}),true);
});
