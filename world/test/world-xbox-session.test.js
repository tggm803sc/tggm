import assert from 'node:assert/strict';
import test from 'node:test';
import { PAD } from '../src/world/game/controller.js';
import { createXboxSessionInput, readXboxDriveActions, xboxVehiclePrompt } from '../src/world/game/session.js';

function hardware({ pressed = [], axes = [0,0,0,0], lt = 0, rt = 0, index = 0, connected = true } = {}) {
  const buttons = Array.from({ length: 17 }, (_, key) => ({
    pressed: pressed.includes(key), value: pressed.includes(key) ? 1 : 0,
  }));
  buttons[PAD.LT] = { value: lt, pressed: lt >= .5 };
  buttons[PAD.RT] = { value: rt, pressed: rt >= .5 };
  return { connected, index, id: 'Synthetic standard Xbox pad', mapping: 'standard', axes, buttons };
}

test('sticks maintain analog precision/deadzone, and Xbox triggers stay independent of steering', () => {
  const input = createXboxSessionInput();
  assert.equal(input.update(hardware()), null);
  const frame = input.update(hardware({ axes: [.5, -.13, -.44, .8], rt: .67, lt: .31 }), { mode: 'vehicle' });
  assert.deepEqual([frame.accelerate, frame.brake], [.67, .31]);
  assert.ok(frame.x > 0 && frame.x < .5 && frame.y > 0 && frame.y < .13);
  assert.ok(frame.lookX < 0 && frame.lookY > 0);
  assert.ok(Math.abs(frame.y / frame.x - .13/.5) < 1e-9);
  assert.ok(Math.abs(frame.lookX / frame.lookY - (-.44/.8)) < 1e-9);
  const tiny = input.update(hardware({axes:[.08, -.08, .05, -.05]}), {mode:'vehicle'});
  assert.deepEqual([tiny.x, tiny.y, tiny.lookX, tiny.lookY], [0,0,0,0]);
});

test('A edges interact on foot; A and RB drift in vehicles; LS sprints and RS resets only on an edge', () => {
  const input = createXboxSessionInput();
  input.update(hardware());
  const a = hardware({ pressed: [PAD.A, PAD.LS, PAD.RS] });
  const walking = input.update(a);
  assert.equal(walking.interactEdge, true);
  assert.equal(walking.sprint, true);
  assert.equal(walking.resetOrbit, true);
  assert.equal(input.update(a).interactEdge, false);
  assert.equal(input.update(a).resetOrbit, false);
  const driving = input.update(a, { mode: 'vehicle' });
  assert.equal(driving.interact, false);
  assert.equal(driving.handbrake, true);
  assert.equal(input.update(hardware({ pressed: [PAD.RB] }), { mode: 'vehicle' }).handbrake, true);
  assert.equal(input.update(hardware({ pressed: [PAD.RB] })).handbrake, false);
});

test('Y opens phone on foot, taps to request exit in vehicle, and holds to cycle exactly once', () => {
  const input = createXboxSessionInput();
  const y = hardware({ pressed: [PAD.Y] });
  const driving = { mode: 'vehicle', delta: .1 };
  input.update(hardware());
  assert.equal(input.update(y).phone, true);
  assert.equal(input.update(y, driving).camera, false);
  assert.equal(input.update(hardware(), driving).exit, false);
  assert.equal(input.update(y, driving).exit, false);
  assert.equal(input.update(hardware(), driving).exit, true);
  const held = Array.from({ length: 9 }, () => input.update(y, driving).camera);
  assert.equal(held.filter(Boolean).length, 1);
  assert.equal(input.update(hardware(), driving).exit, false);
});

test('modal, start, blur and disconnect require fresh neutral controls and cancel held Y', () => {
  const input = createXboxSessionInput();
  const driving = { mode: 'vehicle', delta: .1 };
  const action = hardware({ pressed: [PAD.A, PAD.X, PAD.Y], rt: .7 });
  assert.equal(input.update(action, driving), null); // Initial connection is not an edge.
  input.update(hardware(), driving);
  assert.ok(input.update(action, driving).vehicleAction);
  assert.equal(input.update(action, { ...driving, blocked: true }), null);
  assert.equal(input.update(action, driving), null);
  assert.equal(input.update(hardware(), driving), null); // No synthesized Y release/exit.
  assert.equal(input.update(hardware({ pressed: [PAD.START] }), driving), null);
  assert.equal(input.update(action, driving), null);
  input.update(hardware(), driving);
  assert.ok(input.update(action, driving).handbrake);
  input.block(); // Window blur.
  assert.equal(input.update(action, driving), null);
  assert.equal(input.update(hardware({ connected: false }), driving), null);
  assert.equal(input.update(hardware({ index: 2, pressed: [PAD.X] }), driving), null);
  input.update(hardware({ index: 2 }), driving);
  assert.equal(input.update(hardware({ index: 2, pressed: [PAD.X] }), driving).vehicleAction, true);
});

test('X entry is restricted to real drive/take/seat prompts, not a story or front-door action', () => {
  for (const prompt of ['Press E to get in your car · pack first', 'Press E to take the cargo van',
    'Press E to drive the Horizon', 'Press E to sit in the passenger seat', 'Press E to get back in the van']) {
    assert.equal(xboxVehiclePrompt(prompt), true, prompt);
  }
  for (const prompt of [null, 'Press E to enter the Chester Family House', 'Press E to get out',
    'Press E to eat something', 'Press E to load the boxes and music gear into your car']) {
    assert.equal(xboxVehiclePrompt(prompt), false, prompt);
  }
});

test('future tuning hooks read B/LB boost and X action only from a ready drive frame', () => {
  const input = createXboxSessionInput();
  const driving = { mode: 'vehicle', delta: .1 };
  input.update(hardware(), driving);
  const first = input.update(hardware({ pressed: [PAD.B, PAD.X], rt: .45 }), driving);
  assert.deepEqual(readXboxDriveActions(first), {
    accelerate: .45, brake: 0, handbrake: false, boost: true, vehicleAction: true,
  });
  assert.equal(readXboxDriveActions(first, { canDrive: false }).boost, false);
  const second = input.update(hardware({ pressed: [PAD.LB, PAD.X] }), driving);
  assert.equal(readXboxDriveActions(second).boost, true);
  assert.equal(readXboxDriveActions(second).vehicleAction, false);
});

test('connected Xbox input drives the actual session from walking and phone to the car and back', async () => {
  const { installDom } = await import('./fixtures/headless-dom.js');
  const { createHeadlessSession } = await import('./fixtures/world-session.js');
  const { createCareerSave } = await import('../src/world/save.js');
  const { createPlayerProfile, defaultAvatarConfig } = await import('../src/world/avatar-config.js');
  const dom = installDom();
  let pad = hardware();
  navigator.getGamepads = () => [null, pad];
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Pad QA' }), backgroundId: 'graft', careerId: 'dj',
  }).profile;
  const { session, prompts, hud } = createHeadlessSession({ dom, save: createCareerSave({ profile }).save });
  hud.togglePhone = open => { hud.phoneOpen = !!open; };
  const tick = (next = hardware(), n = 1) => {
    pad = next;
    for (let i = 0; i < n; i += 1) session.debugTick(1 / 60);
  };
  try {
    session.start('free-roam');
    session.enterScene('scene-airport');
    session.debugSetVan(-38, -96.5, Math.PI / 2);
    session.debugTeleport(-38, -89, Math.PI);
    tick();
    const start = session.debugPose().player;
    tick(hardware({ axes: [0, -.5, 0, 0] }), 20);
    let moved = session.debugPose().player;
    assert.ok(moved.speed > 0 && moved.speed < 3.5 && moved.z < start.z - .3);
    tick(hardware({ axes: [0, 0, .6, -.3] }), 10);
    assert.ok(session.debugPose().player.orbitYaw < -.1);
    tick(hardware({ pressed: [PAD.RS] }));
    assert.equal(session.debugPose().player.orbitYaw, 0);
    tick(hardware({ pressed: [PAD.A] }), 8);
    assert.ok(session.debugPose().player.y > .15, 'free-space A jumps through the real capsule');
    tick(hardware(), 30);
    assert.equal(session.debugPose().player.y, 0);

    tick(hardware({ pressed: [PAD.Y] }));
    assert.equal(hud.phoneOpen, true);
    const phonePosition = session.debugPose().player;
    const modalHold = hardware({ pressed: [PAD.A, PAD.X], axes: [0, -1, 0, 0] });
    tick(modalHold, 20);
    hud.togglePhone(false);
    tick(modalHold, 20);
    assert.deepEqual(session.debugPose().player, phonePosition, 'held menu inputs cannot move or jump after close');

    session.debugTeleport(-38, -93.5, Math.PI);
    tick();
    assert.match(prompts.at(-1), /get in/i);
    tick(hardware({ pressed: [PAD.X] }));
    assert.equal(session.debugState.entering, true);
    tick(hardware(), 35);
    assert.equal(session.debugDriveState().canDrive, true);
    tick(hardware({ rt: .6, axes: [.55, 0, 0, 0] }), 28);
    assert.ok(session.debugState.van.speed > 1 && session.debugState.van.steer < 0);
    const beforeBrake = session.debugState.van.speed;
    tick(hardware({ lt: .8 }), 3);
    assert.equal(session.debugState.instruments.brake, true);
    assert.ok(session.debugState.van.speed < beforeBrake);
    tick(hardware({ pressed: [PAD.Y] }), 38);
    assert.notEqual(session.debugState.camera.mode, 'chase');
    tick(hardware(), 50);
    assert.equal(session.debugState.mode, 'vehicle', 'camera hold cannot exit as its button is released');
    for (let i = 0; i < 160 && Math.abs(session.debugState.van.speed) >= 1.45; i += 1) tick();
    assert.match(prompts.at(-1), /get out/i);
    tick(hardware({ pressed: [PAD.Y] }));
    tick();
    assert.equal(session.debugState.exiting, true, 'a stopped tap starts the real seat exit slide');
    tick(hardware(), 34);
    assert.equal(session.debugState.mode, 'foot');
  } finally {
    session.destroy();
    dom.restore();
  }
});

test('keyboard H and Xbox X both alert nearby Charlotte walkers through the live traffic session', async () => {
  const { installDom } = await import('./fixtures/headless-dom.js');
  const { createHeadlessSession } = await import('./fixtures/world-session.js');
  const { createCareerSave } = await import('../src/world/save.js');
  const { createPlayerProfile, defaultAvatarConfig } = await import('../src/world/avatar-config.js');
  const dom=installDom(), listeners=new Map();
  window.addEventListener=(type,fn)=>listeners.set(type,fn);
  let pad=hardware();
  navigator.getGamepads=()=>[pad];
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Street Horn QA'}),
    backgroundId:'graft',careerId:'dj'}).profile;
  const { session,audio }=createHeadlessSession({dom,save:createCareerSave({profile}).save});
  const cues=[];
  audio.cue=kind=>cues.push(kind);
  const tick=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  const alerted=()=>session.debugState.pedestrians.some(walker=>walker.driverReaction==='horn');
  try {
    session.enterScene('scene-district');
    session.debugSetVan(10.5,29,0);
    session.debugEnterVehicle('driver');
    tick(85);
    assert.equal(session.debugDriveState().canDrive,true);
    assert.equal(alerted(),false);
    listeners.get('keydown')({key:'h',repeat:false,preventDefault(){}});
    tick();
    assert.equal(cues.filter(cue=>cue==='horn').length,1);
    assert.equal(alerted(),true,'keyboard H reaches Charlotte traffic, not just the audio bus');
    tick(95);
    assert.equal(alerted(),false);
    pad=hardware({pressed:[PAD.X]});
    tick();
    assert.equal(cues.filter(cue=>cue==='horn').length,2);
    assert.equal(alerted(),true,'Xbox X forwards the same pulse to the surrounding walkers');
    tick(110);
    assert.equal(cues.filter(cue=>cue==='horn').length,2,'held X never spams the horn');
  }finally{session.destroy();dom.restore();}
});
