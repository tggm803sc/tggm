import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCOPE, PULSE_MS, DRIVE_PULSE_MS, liveVehicleReadout, installBetaRoom, validBetaId, betaCommand } from '../src/world/game/beta-room-bridge.js';

const host = { parent: {}, origin: 'http://127.0.0.1:41858', token: 'a'.repeat(32) };
const event = (payload, outside = {}) => ({
  source: host.parent, origin: host.origin,
  data: { scope: SCOPE, token: host.token, ...payload }, ...outside,
});

function mountBridge(t, session) {
  const parent = { postMessage() {} };
  const win = Object.assign(new EventTarget(), { parent });
  const doc = Object.assign(new EventTarget(), { hidden: false, querySelector: () => null });
  t.mock.method(Date, 'now', () => 0);
  const globals = { window: win, document: doc, location: { origin: host.origin, search: '?beta-room=' + host.token } };
  const restore = [];
  for (const [key, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    restore.push(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key]);
  }
  const dispose = installBetaRoom(session);
  t.after(() => { try { dispose(); } finally { restore.forEach(fn => fn()); } });
  const send = (kind, key) => {
    const message = new Event('message');
    Object.assign(message, event({ kind, key }, { source: parent }));
    win.dispatchEvent(message);
  };
  return { win, doc, send };
}

test('accepts only the scoped parent and matching session', () => {
  assert.ok(validBetaId(host.token));
  assert.equal(validBetaId('nothing'), false);
  assert.deepEqual(betaCommand(event({ kind: 'grant', key: 'grant-1' }), host),
    { kind: 'grant', grantId: 'grant-1' });
  assert.equal(betaCommand(event({ kind: 'grant' }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant', key: 'bad key' }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant', key: 'grant-1', token: 'b'.repeat(32) }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant', key: 'grant-1' }, { origin: 'https://outside.example' }), host), null);
  assert.equal(betaCommand(event({ kind: 'grant', key: 'grant-1' }, { source: {} }), host), null);
});

test('controls are only short movement, brake and interaction commands', () => {
  for (const key of ['w','a','s','d','e',' ']) assert.deepEqual(betaCommand(event({ kind: 'pulse', key }), host), { kind: 'pulse', key });
  for (const key of ['Alt+F4', 'Enter', 'Escape', 'any shell command']) assert.equal(betaCommand(event({ kind: 'pulse', key }), host), null);
  assert.equal(betaCommand(event({ kind: 'run', key: 'w' }), host), null);
  assert.deepEqual(betaCommand(event({ kind: 'revoke', key: 'grant-1' }), host), { kind: 'revoke', grantId: 'grant-1' });
  assert.equal(PULSE_MS, 220);
  assert.equal(DRIVE_PULSE_MS, 900);
  assert.deepEqual(betaCommand(event({ kind: 'drive', key: 'wa' }), host), { kind: 'drive', key: 'wa' });
  assert.equal(betaCommand(event({ kind: 'drive', key: 'asd' }), host), null);
});

test('handoff has no countdown but revoke, hide and teardown stop input', t => {
  let moves = 0, stops = 0, mode = 'foot';
  const inputs = [];
  const { win, doc, send } = mountBridge(t, {
    betaReadout: () => ({ mode }),
    betaMove: (key, ms) => { moves++; inputs.push([key, ms]); return () => { stops++; }; },
  });
  send('pulse', 'w'); assert.equal(moves, 0);
  send('grant', 'g1');
  Date.now.mock.mockImplementation(() => 25 * 60 * 60 * 1000);
  send('pulse', 'w'); assert.equal(moves, 1);
  send('revoke', 'g1'); assert.equal(stops, 1);
  send('pulse', 'w'); assert.equal(moves, 1);
  send('grant', 'g2'); send('pulse', 'w');
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  doc.hidden = false; send('pulse', 'w'); assert.equal(moves, 2);
  send('grant', 'g3'); send('pulse', 'w');
  win.dispatchEvent(new Event('pagehide'));
  send('pulse', 'w'); assert.equal(moves, 3); assert.equal(stops, 3);
  send('grant', 'g4'); send('drive', 'wa'); assert.equal(moves, 3);
  mode = 'vehicle'; send('drive', 'wa');
  assert.deepEqual(inputs.slice(-2), [['w', 900], ['a', 900]]);
  send('revoke', 'g4'); assert.equal(moves, 5); assert.equal(stops, 5);
});

test('live editor waits for an armed grant and a stale revoke cannot disarm a newer grant', t => {
  const looks = [], layouts = [], contrasts = [], moves = [];
  const { send } = mountBridge(t, {
    betaReadout: () => ({ mode: 'foot' }),
    betaMove: (key, ms) => { moves.push([key, ms]); return () => {}; },
    betaSetCorridorLook: (target, variant) => { looks.push([target, variant]); return true; },
    betaApplyCorridorLayout: layout => { layouts.push(layout); return layout; },
    betaSetExitGuideContrast: enabled => { contrasts.push(enabled); return true; },
  });
  const layout = { building: { x: -76, z: 600, finish: 'brick' },
    road: { x1: -32, z1: 532, x2: -58, z2: 584 } };
  const liveEdit = () => {
    send('corridor-look', { target: 'trees', variant: 'tall' });
    send('corridor-layout', layout);
    send('exit-guide-contrast', true);
  };

  liveEdit();
  assert.deepEqual([looks.length, layouts.length, contrasts.length], [0, 0, 0],
    'live editor waits for a grant');
  send('grant', 'grant-1');
  liveEdit();
  assert.deepEqual(looks, [['trees', 'tall']]);
  assert.deepEqual(layouts, [layout]);
  assert.deepEqual(contrasts, [true]);
  send('revoke', 'grant-1');
  liveEdit();
  assert.deepEqual([looks.length, layouts.length, contrasts.length], [1, 1, 1],
    'live editor stops after Take Back');

  send('grant', 'grant-2');
  send('revoke', 'grant-1');
  send('pulse', 'w');
  assert.equal(moves.length, 1, 'a stale revoke does not disarm the newer grant');
  send('revoke', 'grant-2');
  send('pulse', 'w');
  assert.equal(moves.length, 1, 'the matching revoke disarms the grant');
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
