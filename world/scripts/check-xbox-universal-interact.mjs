/** Real Chromium, disposable Chester save, standard Gamepad API fixture. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { defaultAvatarConfig, createPlayerProfile } from '../src/world/avatar-config.js';
import { CHAPTER_ONE_KIT, completeMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { FAMILY_GARAGE_START } from '../src/world/game/family-driveway-link.js';

const url = new URL(process.argv[2]);
const scenario = process.argv[3] || 'all';
assert.ok(['all','home','car'].includes(scenario));
assert.equal(url.protocol, 'http:');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Run only on a disposable local build.');
const qaKey = 'tgg-world:qa:family-house:saves:v1';
const regularKey = 'tgg-world:saves:v1';
const sentinel = 'leave the ordinary career untouched';
const profile = createPlayerProfile({ avatar: defaultAvatarConfig({name:'Chester Xbox QA'}),
  backgroundId:'graft', careerId:'producer', now:10 }).profile;
const save = completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
save.settings = {...save.settings,displayProfile:'performance',profile:'mobile-low',touchControls:false,sound:false};
const pose = { version:1, sceneId:'scene-family-home', mode:'foot',
  player:{x:4.4,y:0,z:3.6,heading:0}, vehicle:{...FAMILY_GARAGE_START,id:'family-sedan'}, seatId:null };
const storage = new Map();
assert.ok(writeSave(withWorldPosition(save,pose),{
  getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,v),
}).ok);

const browser = await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const context = await browser.newContext({viewport:{width:1000,height:740},serviceWorkers:'block',
    reducedMotion:'no-preference',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:storage.get(SAVE_KEY)},{name:regularKey,value:sentinel},
    ]}]}});
  await context.addInitScript(()=>{
    const pad = {index:1, connected:false, mapping:'standard', id:'Xbox QA standard fixture',
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))};
    window.__xboxInteractQA=pad;
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[null,pad.connected?pad:null]});
  });
  const page = await context.newPage();
  page.setDefaultTimeout(75000);
  const errors = [];
  page.on('pageerror', error=>{errors.push(error.message); console.error(error.message);});
  const wait = (fn,arg) => page.waitForFunction(fn,arg,{timeout:75000,polling:100});
  const connect = state=>page.evaluate(connected=>{window.__xboxInteractQA.connected=connected;},state);
  const button = (index, pressed)=>page.evaluate(([i,p])=>{
    Object.assign(window.__xboxInteractQA.buttons[i],{pressed:p,touched:p,value:Number(p)});
  },[index,pressed]);
  const frames = (count=3)=>page.evaluate(n=>new Promise(resolve=>{
    const next = ()=>{if (--n <= 0) resolve(); else requestAnimationFrame(next);};
    requestAnimationFrame(next);
  }),count);
  async function press(index) {
    await button(index,true);
    await frames();
    await button(index,false);
    await frames();
  }
  async function stage(x,z) {
    await page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),[x,z]);
  }
  const badge = expected=>wait(value=>{
    const prompt=document.querySelector('.w-prompt:not(.hidden)');
    return prompt?.querySelector('.w-prompt-hint')?.textContent===value &&
      (value!=='[X]' || !/\bpress e\b|\bhold e\b|\[E\]|\bE to\b/i.test(prompt.getAttribute('aria-label')));
  },expected).catch(async error=>{
    console.error('Expected badge', expected, await page.evaluate(()=>({
      pose:window.__TGG_WORLD__?.session?.debugPose?.(),
      prompt:document.querySelector('.w-prompt')?.outerHTML,
      pad:window.__xboxInteractQA?.connected,
    })));
    throw error;
  });

  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().press('Enter');
  await wait(()=>window.__TGG_WORLD__?.session?.debugPose?.().scene==='scene-family-home');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.skipCinematic?.();
  });
  // QA stages positions only. Every action below goes through the gamepad or
  // keyboard, the live interaction resolver, and the normal career handlers.
  if (scenario !== 'car') {
    await stage(pose.player.x,pose.player.z);
    const mom = page.getByRole('button',{name:/talk to your mother/i});
    await mom.waitFor({state:'visible'});
    await badge('E');
    await connect(true);
    await badge('[X]');
    console.log('Connection updated the existing Mom prompt');
    await press(2);
    await wait(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('family'));
    console.log('Xbox X talks to Mom');

    // Real left stick dismisses the conversation before staging the shelf.
    await page.evaluate(()=>{window.__xboxInteractQA.axes[0]=.45;});
    await wait(()=>!window.__TGG_WORLD__.session.debugLiveDialogue?.());
    await page.evaluate(()=>{window.__xboxInteractQA.axes[0]=0;});
    await stage(CHAPTER_ONE_KIT.x,CHAPTER_ONE_KIT.z);
    const kit = page.getByRole('button',{name:/pick up your studio notebook and car keys/i});
    await kit.waitFor({state:'visible'});
    await badge('[X]');
    await press(0);
    await wait(()=>window.__TGG_WORLD__.save.world.entry.chapterOneKit===true);
    await wait(()=>!window.__TGG_WORLD__.session.debugItemMotion().pickup.active);
    console.log('Xbox A collects the physical notebook and keys');

    await stage(5.30,3.27);
    const breakfast = page.getByRole('button',{name:/eat something/i});
    await breakfast.waitFor({state:'visible'});
    // Hold X across multiple frames: the kitchen receives one press and a held
    // state, not repeated menu taps or a subsequent stand action.
    await button(2,true);
    await wait(()=>window.__TGG_WORLD__.session.inputState.held);
    await wait(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.includes('breakfast'));
    await button(2,false);
    await wait(()=>!window.__TGG_WORLD__.session.inputState.held);
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.world.entry.movingDay.done.filter(x=>x==='breakfast').length),1);
    await page.evaluate(()=>{window.__xboxInteractQA.axes[1]=-.55;});
    await wait(()=>window.__TGG_WORLD__.session.debugSeating().player===null);
    await page.evaluate(()=>{window.__xboxInteractQA.axes[1]=0;});
    console.log('Holding X starts the real breakfast once and releases correctly');
  }

  if (scenario !== 'home') {
    await connect(true);
    const car = await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
    assert.ok(Math.hypot(car.x-FAMILY_GARAGE_START.x,car.z-FAMILY_GARAGE_START.z)<.1,'Starter sedan restored in the garage');
    await stage(car.x-1.45, car.z);
    await page.getByRole('button',{name:/get in your car|drive the/i}).first().waitFor({state:'visible'});
    await badge('[X]');
    await press(2);
    await wait(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
    await connect(false);
    await badge('E');
    await page.keyboard.press('e');
    await wait(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
    console.log('Xbox X boards the car; disconnect restores keyboard E and E exits');
  }

  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regularKey),sentinel);
  assert.deepEqual(errors,[]);
  console.log('XBOX_UNIVERSAL_INTERACT_PASS');
} finally {
  await browser.close();
}
