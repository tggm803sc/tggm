/** Chromium proof for a real simulation stop and the on-foot ACT target.
 * Continue is loaded from a disposable local save; no stage hooks drive or exit.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { PAD } from '../src/world/game/controller.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address, output] = process.argv.slice(2);
const url = new URL(address);
assert.ok(url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname),
  'Use an isolated loopback build for the disposable career.');
if (output) await mkdir(output, { recursive:true });

const career = skipMovingDay(createCareerSave({
  profile:{ id:'xbox-exit-qa', name:'Jordan', careerId:'producer', cash:1250 },
  stage:'chester', vehicleId:'performance-sedan',
}).save).save;
career.world.entry.starterGaragePending = false;
career.settings = { ...career.settings, touchControls:false, sound:false, displayProfile:'performance' };
const start = { x:19, z:11.95, heading:Math.PI/2 };
const save = withWorldPosition(career,{ version:1, sceneId:'scene-neighborhood', mode:'vehicle',
  player:{...start,y:0}, vehicle:{...start,id:'performance-sedan'}, seatId:'driver' });
const store = new Map();
assert.ok(writeSave(save,{ getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v) }).ok);
const sentinel = 'normal career untouched';

const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? {executablePath:process.env.TGG_CHROME} : {}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const context = await browser.newContext({ viewport:{width:1280,height:720}, serviceWorkers:'block',
    storageState:{ cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:store.get(SAVE_KEY)},
      {name:'tgg-world:saves:v1',value:sentinel},
    ]}] },
  });
  await context.route('**/*', route=>{
    const target=new URL(route.request().url());
    return target.origin===url.origin || ['data:','blob:'].includes(target.protocol) ? route.continue() : route.abort();
  });
  await context.addInitScript(()=>{
    window.__TGG_GEO__ = false;
    const pad = { index:0, connected:true, mapping:'standard', id:'Xbox standard simulated',
      axes:[0,0,0,0], buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false})) };
    window.__exitQA = {pad};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('console', message=>{
    if (/THREE\.WebGLProgram|shader error|VALIDATE_STATUS|WebGL.*context lost/i.test(message.text())) errors.push(message.text());
  });
  page.setDefaultTimeout(60000);
  const wait = (fn,arg) => page.waitForFunction(fn,arg,{timeout:60000,polling:'raf'});
  const state = () => page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  const frame = (n = 3) => page.evaluate(n=>new Promise(resolve=>{
    function tick(){ if (--n <= 0) resolve(); else requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  }),n);
  const button = (key,value) => page.evaluate(([i,v])=>{
    Object.assign(window.__exitQA.pad.buttons[i],{pressed:v>0.5,value:v,touched:v>0});
  },[key,value]);
  const tap = async key => { await button(key,1); await frame(); await button(key,0); await frame(); };

  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().press('Enter');
  await wait(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive);
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  await wait(()=>document.querySelector('.w-prompt-label')?.textContent.includes('B / Y Exit'));
  assert.equal(await page.locator('.w-prompt-hint').isVisible(),false,'no stray keyboard E chip when driving');
  const initialCamera = await page.evaluate(()=>window.__TGG_WORLD__.session.debugVehicleCameraFrame().mode);
  await tap(PAD.RS);
  assert.notEqual(await page.evaluate(()=>window.__TGG_WORLD__.session.debugVehicleCameraFrame().mode),initialCamera);
  assert.equal((await state()).mode,'vehicle');

  // B closes pause even though the driver is seated and B also exits cars.
  await tap(PAD.START);
  await wait(()=>!document.querySelector('.w-pause').hidden);
  await button(PAD.B,1);
  await wait(()=>document.querySelector('.w-pause').hidden);
  await frame(5);
  assert.equal((await state()).mode,'vehicle');
  assert.equal((await state()).padStopping,false);
  await button(PAD.B,0);
  await frame();
  console.log('PASS: RS camera and paused B back, without leaving the car');

  // RT remains held until the exit animation starts; the Exit request still
  // has to coast with brake to near 0 rather than open a moving door.
  await button(PAD.RT,1);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().speed > 5);
  const moving = await page.evaluate(index=>{
    const before = window.__TGG_WORLD__.session.debugDriveState();
    Object.assign(window.__exitQA.pad.buttons[index],{pressed:true,value:1,touched:true});
    return before;
  },PAD.B);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().padStopping);
  const braking = await state();
  assert.ok(braking.speed > 0.02 && braking.speed <= moving.speed,JSON.stringify({moving,braking}));
  assert.equal(braking.exiting,false);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().exiting);
  const exit = await state();
  assert.ok(Math.abs(exit.speed) <= 0.02,JSON.stringify(exit));
  assert.ok(exit.x > moving.x + 0.1,JSON.stringify({moving,exit}));
  await button(PAD.RT,0);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
  await frame();
  assert.equal((await state()).mode,'foot');
  await button(PAD.B,0);
  await frame();
  console.log('PASS: one B press brakes a moving car to a stop while RT is held');

  await wait(()=>document.querySelector('.w-prompt-hint')?.textContent === 'X');
  assert.match(await page.locator('.w-prompt-label').textContent(), /\[X\].*(?:in|car)/i);
  await tap(PAD.X);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().seated &&
    !window.__TGG_WORLD__.session.debugDriveState().entering);
  await button(PAD.Y,1);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
  assert.equal(await page.locator('.w-photo').count(),0,'driving Y must not open Photo Mode');
  await button(PAD.Y,0);
  await frame();

  await tap(PAD.A);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().seated &&
    !window.__TGG_WORLD__.session.debugDriveState().entering);
  await tap(PAD.B);
  await wait(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
  console.log('PASS: X and A each use the on-foot enter-car action; Y also exits without opening Photo Mode');

  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),sentinel);
  assert.deepEqual(errors,[]);
  if (output) await page.screenshot({path:join(output,'xbox-chester-car-exit.png'),timeout:60000});
} finally {
  await browser.close();
}
