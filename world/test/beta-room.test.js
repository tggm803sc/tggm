import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCOPE, PULSE_MS, DRIVE_PULSE_MS, liveVehicleReadout, installBetaRoom, validBetaId, betaCommand } from '../src/world/game/beta-room-bridge.js';

const host = { parent: {}, origin: 'http://127.0.0.1:41858', token: 'a'.repeat(32) };
const event = (payload, outside = {}) => ({
  source: host.parent, origin: host.origin,
  data: { scope: SCOPE, token: host.token, ...payload }, ...outside,
});
test('accepts only the scoped parent and matching session', () => {
  assert.ok(validBetaId(host.token));
  assert.equal(validBetaId('nothing'), false);
  assert.deepEqual(betaCommand(event({ kind: 'grant' }), host), { kind: 'grant' });
  assert.equal(betaCommand(event({ kind: 'grant', token: 'b'.repeat(32) }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant' }, { origin: 'https://outside.example' }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant' }, { source: {} }), host), null);
});
test('controls are only short movement, brake and interaction commands', () => {
  for (const key of ['w','a','s','d','e',' ']) assert.deepEqual(betaCommand(event({ kind: 'pulse', key }), host), { kind: 'pulse', key });
  for (const key of ['Alt+F4', 'Enter', 'Escape', 'any shell command']) assert.equal(betaCommand(event({ kind: 'pulse', key }), host), null);
  assert.equal(betaCommand(event({ kind: 'run', key: 'w' }), host), null);
  assert.equal(PULSE_MS, 220);
  assert.equal(DRIVE_PULSE_MS, 900);
  assert.deepEqual(betaCommand(event({ kind: 'drive', key: 'wa' }), host), { kind: 'drive', key: 'wa' });
  assert.equal(betaCommand(event({ kind: 'drive', key: 'asd' }), host), null);
  assert.deepEqual(betaCommand(event({ kind: 'revoke' }), host), { kind: 'revoke' });
});

test('handoff has no countdown but revoke, hide and teardown stop input', t => {
  const outgoing=[];
  const parent={postMessage(value){outgoing.push(value);}};
  const win = Object.assign(new EventTarget(), { parent });
  const doc=Object.assign(new EventTarget(),{documentElement:{dataset:{}},hidden:false,querySelector:()=>null});
  t.mock.method(Date, 'now', () => 0);
  const globals = { window: win, document: doc, location: { origin: host.origin, search: '?beta-room=' + host.token } };
  const restore = [];
  for (const [key, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    restore.push(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key]);
  }
  let moves = 0, stops = 0, mode = 'foot';
  const inputs = [];
  const dispose = installBetaRoom({
    betaReadout: () => ({ mode }),
    betaMove: (key, ms) => { moves++; inputs.push([key, ms]); return () => { stops++; }; },
  });
  t.after(() => { try { dispose(); } finally { restore.forEach(fn => fn()); } });
  assert.ok(validBetaId(doc.documentElement.dataset.tggBetaRoomInstance));
  const send = (kind, key, fields={}) => {
    const message = new Event('message');
    Object.assign(message, event({kind,key,...fields},{source:parent}));
    win.dispatchEvent(message);
  };
  send('pulse', 'w'); assert.equal(moves, 0);
  send('grant');
  Date.now.mock.mockImplementation(() => 25 * 60 * 60 * 1000);
  send('pulse', 'w'); assert.equal(moves, 1);
  send('revoke'); assert.equal(stops, 1);
  send('pulse', 'w'); assert.equal(moves, 1);
  send('grant'); send('pulse', 'w');
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  doc.hidden = false; send('pulse', 'w'); assert.equal(moves, 2);
  send('grant'); send('pulse', 'w');
  win.dispatchEvent(new Event('pagehide'));
  send('pulse', 'w'); assert.equal(moves, 3); assert.equal(stops, 3);
  send('grant'); send('drive', 'wa'); assert.equal(moves, 3);
  mode = 'vehicle'; send('drive', 'wa');
  assert.deepEqual(inputs.slice(-2), [['w', 900], ['a', 900]]);
  send('revoke'); assert.equal(moves, 5); assert.equal(stops, 5);
  const grantId='d'.repeat(32),instance=doc.documentElement.dataset.tggBetaRoomInstance;
  send('grant',undefined,{grantId,instance,sentAt:Date.now()-3500});
  send('pulse','w',{grantId,instance,sentAt:Date.now()});assert.equal(moves,5,'expired grant denied');
  send('grant',undefined,{grantId,instance:'f'.repeat(32),sentAt:Date.now()});
  send('pulse','w',{grantId,instance,sentAt:Date.now()});assert.equal(moves,5,'scoped grant cannot arm a different document');
  send('grant',undefined,{grantId,instance,sentAt:Date.now()});
  const ack=outgoing.at(-1);
  assert.equal(ack.grantId,grantId);assert.equal(ack.instance,doc.documentElement.dataset.tggBetaRoomInstance);
  assert.ok(ack.sequence>1&&Number.isSafeInteger(ack.sentAt));
  send('pulse','w');send('pulse','w',{grantId,instance,sentAt:Date.now()-500});
  send('pulse','w',{grantId:'e'.repeat(32),instance,sentAt:Date.now()});assert.equal(moves,5,'old or missing authority denied');
  send('pulse','w',{grantId,instance:'f'.repeat(32),sentAt:Date.now()});
  assert.equal(moves,5,'scoped pulse cannot affect a different document');
  Date.now.mock.mockImplementation(()=>26*60*60*1000);
  send('pulse','w',{grantId,instance,sentAt:Date.now()});assert.equal(moves,6,'healthy granted session still accepts fresh input');
  dispose();dispose();
  assert.equal(doc.documentElement.dataset.tggBetaRoomInstance,undefined,'teardown clears only its document marker');
  send('grant',undefined,{grantId,instance,sentAt:Date.now()});send('pulse','w',{grantId,instance,sentAt:Date.now()});
  assert.equal(moves,6);assert.equal(stops,6);
});

test('live truck readout only includes finite game coordinates, heading and speed', () => {
  assert.deepEqual(liveVehicleReadout({ x: 13.26, z: 17.34, heading: -Math.PI / 2, speed: -1.16, name: 'private' }),
    { x: 13.3, z: 17.3, heading: 270, speed: -1.2 });
  assert.equal(liveVehicleReadout({ x: NaN, z: 17, heading: 0, speed: 0 }), null);
  assert.equal(liveVehicleReadout(null), null);
});

test('graphics bridge accepts only boolean Exit 82 contrast from the room', () => {
  assert.deepEqual(betaCommand(event({ kind: 'exit-guide-contrast', key: false }), host), { kind: 'exit-guide-contrast', key: false });
  assert.equal(betaCommand(event({ kind: 'exit-guide-contrast', key: 'false' }), host), null);
  assert.equal(betaCommand(event({ kind: 'exit-guide-contrast', key: true }, { source: {} }), host), null);
});

test('live editor only accepts game-scoped corridor presets', () => {
  const message = (target, variant) => event({ kind: 'corridor-look', key: { target, variant } });
  assert.deepEqual(betaCommand(message('trees','tall'), host), { kind: 'corridor-look', target: 'trees', variant: 'tall' });
  assert.equal(betaCommand(message('roads','move'), host), null);
  assert.equal(betaCommand(message('lamps',1000), host), null);
  assert.equal(betaCommand({...message('store','brick'), origin:'https://outside.example'}, host), null);
});

test('preview checkpoint requests require the matching room and a valid nonce', () => {
  const nonce = 'b'.repeat(32);
  assert.deepEqual(betaCommand(event({kind:'update-checkpoint', key:nonce}),host), {kind:'update-checkpoint',nonce});
  assert.equal(betaCommand(event({kind:'update-checkpoint', key:'guess'}),host),null);
  assert.equal(betaCommand(event({kind:'update-checkpoint', key:nonce},{source:{}}),host),null);
});
