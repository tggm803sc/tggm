import test from 'node:test';
import assert from 'node:assert/strict';
import { connectedGamepad, filterXboxStick, gameplayPad, PAD, playXboxRumble } from '../src/world/game/controller.js';

function fixture(data = {}) {
  return { index: 1, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({length: 17}, () => ({ pressed:false, value:0 })), ...data };
}
test('the 0.15 deadzone suppresses drift, is radial, preserves direction and saturates at one', () => {
  assert.deepEqual(filterXboxStick(.15, 0), [0, 0]);
  assert.deepEqual(filterXboxStick(.08, .08), [0, 0]);
  const [x, y] = filterXboxStick(.3, -.4);
  assert.ok(x > 0 && y < 0 && Math.abs(x / y + .75) < 1e-10);
  assert.ok(filterXboxStick(.151, 0)[0] < .002);
  const full = filterXboxStick(1, 1);
  assert.ok(Math.abs(Math.hypot(...full) - 1) < 1e-10);
  assert.deepEqual(filterXboxStick(NaN, Infinity), [0, 0]);
});
test('recognizes sparse standard slots and fails closed if the browser blocks Gamepad API', () => {
  const pad = fixture();
  assert.equal(connectedGamepad({getGamepads: () => [null, pad]}), pad);
  assert.equal(connectedGamepad({getGamepads: () => { throw Error('policy'); }}), null);
  assert.equal(connectedGamepad({getGamepads: () => [fixture({mapping:'', id:'USB wheel'})]}), null);
  assert.ok(connectedGamepad({getGamepads: () => [fixture({mapping:'', id:'Xbox Wireless Controller'})]}));
});
test('fixed ABXY mapping preserves independent analog triggers and distinguishes handbrake and boost requests', () => {
  const pad = fixture({axes:[.5, -.7, .4, -.9]});
  pad.buttons[PAD.RT] = { value:.38, pressed:true };
  pad.buttons[PAD.LT] = { value:.67, pressed:true };
  pad.buttons[PAD.A].pressed = true;
  pad.buttons[PAD.LB].pressed = true;
  const input = gameplayPad(pad);
  assert.equal(input.accelerate, .38);
  assert.equal(input.brake, .67);
  assert.ok(input.x > 0 && input.y > 0 && input.lookX > 0 && input.lookY < 0);
  assert.ok(input.interact && input.handbrake && input.boost);
  assert.equal(input.vehicleAction, false);
  assert.equal(gameplayPad(null).active, false);
});
test('asynchronous rumble failures are harmless, and pulses are rate-limited', async () => {
  const attempted = [];
  const pad = fixture({ vibrationActuator: { playEffect(type, effect) {
    attempted.push([type, effect]);
    return Promise.reject(Error('Controller disconnected'));
  } } });
  assert.ok(playXboxRumble('impact', pad, 100));
  assert.equal(playXboxRumble('drift', pad, 120), false);
  assert.ok(playXboxRumble('rim', pad, 600));
  assert.equal(playXboxRumble('rim', fixture(), 100), false);
  await Promise.resolve();
  assert.equal(attempted.length, 2);
  assert.equal(attempted[0][0], 'dual-rumble');
  assert.ok(attempted.every(([, effect]) => effect.strongMagnitude <= .4 && effect.duration < 200));
});

test('the couch keyboard preserves the field limit and deletes a whole symbol', async () => {
  const {xboxTextValue} = await import('../src/world/game/xbox-text-entry.js');
  assert.equal(xboxTextValue('Jorda','N',6), 'JordaN');
  assert.equal(xboxTextValue('Jordan','X',6), 'Jordan');
  assert.equal(xboxTextValue('Jordan 🎧','Delete'), 'Jordan ');
  assert.equal(xboxTextValue('TGG','Space'), 'TGG ');
  assert.equal(xboxTextValue('TGG','Clear'), '');
});
