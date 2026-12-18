import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleState, stepVehicle } from '../src/world/driving.js';
import { PAD, gameplayPad, installController, menuGamepadButtonHeld, sampleWorldX } from '../src/world/game/controller.js';
import { createVehiclePadExit, vehiclePadPrompt } from '../src/world/game/vehicle-pad-exit.js';
import { promptInputPresentation } from '../src/world/ui/hud-context.js';

const drive = { driving:true };
const idle = { leaveVehicle:false, vehicleCamera:false };
const leaving = { ...idle, leaveVehicle:true };

test('Xbox A and X share the on-foot ACT state; B/Y exit and right-stick click controls the car camera', () => {
  const pad = { buttons:Array.from({length:17},()=>({ pressed:false,value:0 })) };
  for (const key of [PAD.A, PAD.X]) {
    pad.buttons[key].pressed = true;
    assert.equal(gameplayPad(pad).act, true);
    assert.equal(gameplayPad(pad).interact, key === PAD.A, 'legacy in-car A interaction stays separate');
    assert.equal(gameplayPad(pad).leaveVehicle, false);
    pad.buttons[key].pressed = false;
  }
  for (const key of [PAD.B, PAD.Y]) {
    pad.buttons[key].pressed = true;
    assert.equal(gameplayPad(pad).leaveVehicle, true);
    assert.equal(gameplayPad(pad).act, false);
    pad.buttons[key].pressed = false;
  }
  pad.buttons[PAD.RS].pressed = true;
  assert.equal(gameplayPad(pad).vehicleCamera,true);
});

test('one exit edge stays queued through brake-to-stop in forward and reverse', () => {
  for (const initial of [18,-4]) {
    const exit = createVehiclePadExit();
    let car = createVehicleState({ speed:initial });
    exit.sample(leaving, drive);
    assert.equal(exit.takeAtStop(initial),false);
    assert.equal(exit.stopping,true);
    // Releasing the button allows steering while braking, not another shift.
    exit.sample(idle, drive);
    for (let i=0; Math.abs(car.speed) > 0.02 && i<300; i++) {
      const previous = car.speed;
      car = stepVehicle(car,{ throttle:0,steer:0.4,brake:Number(exit.stopping) });
      assert.ok(Math.abs(car.speed) <= Math.abs(previous));
      assert.ok(car.speed === 0 || Math.sign(car.speed) === Math.sign(initial));
    }
    assert.equal(car.speed,0);
    assert.equal(exit.takeAtStop(car.speed,{entering:true}),false);
    assert.equal(exit.takeAtStop(car.speed),true);
    assert.equal(exit.takeAtStop(car.speed),false);
  }
});

test('back, disconnection, and scene changes cannot leave a new/held exit waiting; RS is edge-only', () => {
  const exit = createVehiclePadExit();
  exit.sample(leaving,{...drive,blocked:true});
  exit.sample(leaving,drive);
  assert.equal(exit.stopping,false);
  exit.sample(idle,drive);
  exit.sample(leaving,drive);
  assert.equal(exit.takeAtStop(Infinity),false);
  exit.cancel();
  exit.sample(leaving,drive);
  assert.equal(exit.stopping,false);
  exit.sample(idle,drive);
  exit.sample(leaving,drive);
  exit.sample(null,drive);
  assert.equal(exit.stopping,false);
  const camera = {...idle,vehicleCamera:true};
  assert.equal(exit.sample(camera,drive),true);
  assert.equal(exit.sample(camera,drive),false);
  exit.sample(idle,drive);
  assert.equal(exit.sample({...camera,leaveVehicle:true},drive),false);
  assert.equal(exit.stopping,true);
});

test('pad only routes Y to photo off the car; menu B is consumed before the simulation resumes', () => {
  let animation, photomodes=0, inCar=true, paused=false;
  const pad = { index:0, connected:true, axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({ pressed:false,value:0 })) };
  const classList = { add(){},remove(){} };
  const options = { doc:{body:{classList}, querySelector(sel) {
    return sel.startsWith('.w-screen') ? paused : sel.includes('.w-touch-btn.camera') ? inCar : null;
  }},win:{navigator:{getGamepads:()=>[pad]},requestAnimationFrame(fn){animation=fn;return 1;},cancelAnimationFrame(){}},
  onPhoto:()=>{photomodes++;} };
  const controller=installController(options);
  try {
    pad.buttons[PAD.Y].pressed=true;
    animation(100);
    assert.equal(photomodes,0);
    pad.buttons[PAD.Y].pressed=false;
    animation(200);
    pad.buttons[PAD.Y].pressed=true;
    inCar=false;
    animation(300);
    assert.equal(photomodes,1);
    pad.buttons[PAD.B].pressed=true;
    paused=true;
    animation(400);
    assert.equal(menuGamepadButtonHeld(pad,PAD.B),true);
    paused=false;
    assert.equal(menuGamepadButtonHeld(pad,PAD.B),true);
    pad.buttons[PAD.B].pressed=false;
    assert.equal(menuGamepadButtonHeld(pad,PAD.B),false);
  } finally {
    controller.destroy();
  }
});

test('car prompts retain directions, replace old E-to-exit copy, and show stopping', () => {
  assert.equal(vehiclePadPrompt('Head north · E to get out'),'Head north · B / Y Exit · RS Camera');
  assert.equal(vehiclePadPrompt('Press E to get out · P for missions'),'P for missions · B / Y Exit · RS Camera');
  assert.equal(vehiclePadPrompt('Hold E to unload crate 808'),'Hold E to unload crate 808 · B / Y Exit · RS Camera');
  assert.equal(vehiclePadPrompt(null),'B / Y Exit · RS Camera');
  assert.equal(vehiclePadPrompt('Head north',true),'Stopping to exit');
});

test('prompt chips use X for on-foot interactions but keep actual guidance unbound', () => {
  assert.deepEqual(promptInputPresentation('Press E to open the door',null,{controller:'foot'}),
    {kind:'action',label:'Press [X] to open the door',hint:'X'});
  assert.deepEqual(promptInputPresentation('Hold E to unload crate 808',0.4,{controller:'vehicle'}),
    {kind:'hold',label:'Hold [A] to unload crate 808',hint:'HOLD A'});
  assert.deepEqual(promptInputPresentation('Head north · B / Y Exit · RS Camera',null,{controller:'vehicle'}),
    {kind:'action',label:'Head north · B / Y Exit · RS Camera',hint:''});
  assert.deepEqual(promptInputPresentation('Find the garage 32 m ahead',null,{controller:'foot'}),
    {kind:'guide',label:'Find the garage 32 m ahead',hint:''});
  assert.deepEqual(promptInputPresentation('Press E to open the door',null),
    {kind:'action',label:'Press E to open the door',hint:'E'});
  assert.deepEqual(promptInputPresentation('Press E to open the door',null,{touch:true}),
    {kind:'action',label:'Press E to open the door',hint:'ACT'});
});


test('brief on-foot X taps are buffered across slower simulation frames without double ACT', () => {
  let animation, fallback=0;
  const pad={index:0,connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  const controller=installController({
    doc:{body:{classList:{add(){},remove(){}}},querySelector(sel){return sel==='.w-hud';}},
    win:{navigator:{getGamepads:()=>[pad]},requestAnimationFrame(fn){animation=fn;return 1;},cancelAnimationFrame(){}},
    onInteract(){fallback++;}
  });
  try {
    // Render loop misses a complete press/release. The faster menu loop
    // buffers the edge for the session instead of running a second action.
    pad.buttons[PAD.X].pressed=true; animation(100);
    pad.buttons[PAD.X].pressed=false; animation(200);
    assert.equal(sampleWorldX(pad,{accept:true}),true);
    assert.equal(sampleWorldX(pad,{accept:true}),false);
    // Simulation saw this press first: controller poll must not duplicate it.
    pad.buttons[PAD.X].pressed=true;
    assert.equal(sampleWorldX(pad,{accept:true}),true);
    animation(300);
    assert.equal(sampleWorldX(pad,{accept:true}),false);
    pad.buttons[PAD.X].pressed=false;
    animation(400);
    assert.equal(sampleWorldX(pad,{accept:true}),false);
    assert.equal(fallback,0);
  } finally { controller.destroy(); }
});

test('Chester court keeps X/B/Y/Start while open and does not leak held buttons on close', () => {
  let animation, owned=true, photomodes=0;
  const pad={index:0,connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  const controller=installController({
    doc:{body:{classList:{add(){},remove(){}}},querySelector(sel){
      return sel.includes('dialog.s4-chester-live')?owned:sel==='.w-hud';
    }},
    win:{navigator:{getGamepads:()=>[pad]},requestAnimationFrame(fn){animation=fn;return 1;},cancelAnimationFrame(){}},
    onPhoto(){photomodes++;}
  });
  try {
    for(const index of [PAD.B,PAD.X,PAD.Y,PAD.START])pad.buttons[index].pressed=true;
    animation(100);
    assert.equal(photomodes,0);
    assert.equal(menuGamepadButtonHeld(pad,PAD.B),true);
    assert.equal(sampleWorldX(pad,{accept:false}),false);
    owned=false;
    animation(200);
    assert.equal(photomodes,0);
    assert.equal(sampleWorldX(pad,{accept:true,consumed:menuGamepadButtonHeld(pad,PAD.X)}),false);
    for(const index of [PAD.B,PAD.X,PAD.Y,PAD.START])pad.buttons[index].pressed=false;
    animation(300);
    sampleWorldX(pad);
    pad.buttons[PAD.Y].pressed=true;
    animation(400);
    assert.equal(photomodes,1);
  } finally { controller.destroy(); }
});
