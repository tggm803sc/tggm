/** Inject standard Gamepad API snapshots; checks real browser surfaces, not physical hardware. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const url = new URL(process.argv[2] || 'http://127.0.0.1:41978/world.html');
assert.ok(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname));
assert.equal(process.env.VITE_TGG_FAMILY_HOUSE_QA, '1', 'Use isolated QA storage.');
const only = process.argv[3];
const browser = await chromium.launch({
  args: ['--no-sandbox', ...(process.env.TGG_XBOX_USE_SHM === '1' ? [] : ['--disable-dev-shm-usage']),
    '--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});

try {
  for (const mode of only ? [only] : ['foot','drive']) {
    const seed = createCareerSave({ profile:{ id:'xbox-couch-qa', name:'Couch QA', careerId:'music-producer', cash:3000 },
      stage:'chester', vehicleId:'family-sedan' }).save;
    seed.world.entry.starterGaragePending = false;
    seed.settings = { ...seed.settings, sound:false, displayProfile:'performance', touchControls:false };
    const pose = mode === 'foot' ? { x:-1, z:4.55, heading:Math.PI } : { x:9.8, z:192, heading:0 };
    const save = withWorldPosition(seed, { version:1, sceneId:mode === 'foot' ? 'scene-family-home' : 'scene-corridor',
      mode:mode === 'foot' ? 'foot' : 'vehicle', player:{...pose, y:0},
      vehicle:mode === 'foot' ? null : {...pose, id:'family-sedan'}, seatId:mode === 'foot' ? null : 'driver' });
    const storage = new Map();
    assert.ok(writeSave(save, { getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v) }).ok);

    const context = await browser.newContext({ viewport:{width:1280,height:740}, serviceWorkers:'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(40000);
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    await page.addInitScript(({f}) => {
      const pad = { index:0, connected:true, mapping:'standard', id:'Xbox QA standard fixture', axes:[0,0,0,0],
        buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false})),
        rumbles:[], vibrationActuator:{playEffect:(type,opts)=>{pad.rumbles.push([type,opts]);return Promise.resolve('complete');}} };
      window.__xboxQA = pad;
      window.__TGG_GEO__ = false;
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pad.connected?[pad,null]:[null,null]});
      localStorage.setItem('tgg-world:saves:v1','regular career untouched');
      if (!localStorage.getItem('tgg-world:qa:family-house:saves:v1')) localStorage.setItem('tgg-world:qa:family-house:saves:v1',f);
    }, {f:storage.get(SAVE_KEY)});
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    const patch = (id, value) => page.evaluate(([i,v])=>{
      const b=window.__xboxQA.buttons[i]; b.value=v; b.pressed=v>.15;
    },[id,value]);
    const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    async function tap(id) { await patch(id,1); await frames(); await patch(id,0); await frames(); }
    const focusLabel = () => page.evaluate(() => {
      const el = document.activeElement;
      return el?.getAttribute('aria-label') || el?.innerText || '';
    });
    async function focusWithPad(pattern, direction = 13) {
      for (let k=0;k<26;k++) {
        if (pattern.test(await focusLabel())) return;
        await tap(direction);
      }
      throw Error('Did not focus ' + pattern + '; last focus: ' + await focusLabel());
    }
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().waitFor();
    await patch(13,1);
    await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
    await patch(13,0); await frames();
    await focusWithPad(/^Continue\b/i);
    await tap(0);
    await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session));
    await page.locator('#world-loading').waitFor({state:'hidden'});
    await frames();
    console.log('XBOX_MENU_CONTINUE_PASS', mode);
    if (mode === 'foot') {
      await tap(3);
      const phone = page.getByRole('dialog',{name:'Phone'});
      await phone.waitFor();
      await tap(1); await phone.waitFor({state:'hidden'});
      await tap(9);
      const pause = page.locator('.w-pause');
      await pause.waitFor({state:'visible'});
      // The contextual Y shortcut is scoped to Pause, not roaming/court.
      await tap(3);
      const photo = page.locator('.w-photo');
      await photo.waitFor({state:'visible'});
      await frames(); await tap(1); await photo.waitFor({state:'hidden'});
      assert.ok(await page.locator('.w-game').isVisible());
      console.log('XBOX_PHONE_PAUSE_PHOTO_PASS');
    } else {
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
      await tap(15);
      const dial = page.getByRole('dialog', {name:'World Radio', exact:true});
      await dial.waitFor();
      await tap(5);
      await dial.getByRole('button', {name:/808 Velvet/i}).and(dial.locator('[aria-pressed="true"]')).waitFor();
      await tap(1);
      await dial.waitFor({state:'hidden'});
      await frames();
      console.log('XBOX_WORLD_RADIO_SHOULDERS_PASS');
      await patch(7,.42);
      await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().speed>.95);
      const initialSpeed = await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState().speed);
      const meter = page.locator('.w-drive-nitrous');
      await patch(1,1);
      await page.waitForFunction(() => document.querySelector('.w-drive-nitrous')?.dataset.active === 'true');
      await page.waitForFunction(() => window.__xboxQA.rumbles.some(([type,opts])=>type==='dual-rumble' && opts.duration===140));
      await patch(1,0);
      await page.waitForFunction(() => document.querySelector('.w-drive-nitrous')?.dataset.active === 'false');
      await patch(4,1);
      await page.waitForFunction(() => document.querySelector('.w-drive-nitrous')?.dataset.active === 'true');
      await patch(4,0);
      assert.ok(await meter.isVisible());
      console.log('XBOX_NITROUS_B_LB_AND_RUMBLE_PASS');
      await patch(7,0); await patch(6,.55);
      await page.waitForFunction(speed=>window.__TGG_WORLD__.session.debugDriveState().speed<speed-.45,initialSpeed);
      await patch(6,0);
      await page.evaluate(()=>{window.__xboxQA.connected=false;});
      await page.waitForFunction(()=>!document.body.classList.contains('w-controller'));
      console.log('XBOX_DRIVE_TRIGGERS_DISCONNECT_PASS');
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'regular career untouched');
    assert.deepEqual(errors,[]);
    await context.close();
  }
} finally { await browser.close(); }
