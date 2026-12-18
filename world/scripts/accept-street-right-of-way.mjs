// A disposable career, staged at the curb; real H input and live scene actors.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { MAIN_CROSSING } from '../src/world/game/street-right-of-way.js';

const url = new URL(process.argv[2]);
assert.equal(url.origin, 'http://127.0.0.1:' + url.port, 'use an isolated loopback QA origin');
const parking = { x: -1, z: 7.6, heading: Math.PI / 2 };
const profile = createPlayerProfile({avatar:defaultAvatarConfig({name:'Street QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const record = completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
const memory = new Map();
assert.ok(writeSave(record, {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const sentinel = 'street-qa-never-write-the-regular-career';
const browser = await chromium.launch({executablePath:process.env.TGG_CHROME || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:870,height:580}, reducedMotion:'reduce', storageState:{cookies:[],origins:[
    {origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},
      {name:SAVE_KEY,value:sentinel}
    ]}
  ]}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click({noWaitAfter:true,timeout:85000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.(),null,{timeout:85000});
  await page.evaluate(({x,z,heading})=>{
    const s=window.__TGG_WORLD__.session;
    s.skipCinematic?.();
    s.applyProfile('mobile-low');
    s.enterScene('scene-neighborhood',{spawn:{x:x-1.35,z,heading}});
    s.debugSetVan(x,z,heading);
    s.debugEnterVehicle('driver');
  },parking);
  await page.waitForFunction(()=>{
    const session=window.__TGG_WORLD__?.session;
    return session?.debugState.chesterCrossing && session.debugDriveState().canDrive;
  },null,{timeout:85000});
  console.log('Continued into Chester with a driveable vehicle');
  await page.keyboard.press('h');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.chesterCrossing.reaction==='horn',
    null,{timeout:12000});
  console.log('Live crossing pedestrian reacted to H');
  const onZebra = await page.waitForFunction(({x,nearZ,farZ})=>{
    const p=window.__TGG_WORLD__.session.debugState.chesterCrossing;
    return p && Math.abs(p.x-x)<.01 && p.z>nearZ+.35 && p.z<farZ-.35 && p.request && p;
  },MAIN_CROSSING,{timeout:95000});
  assert.equal((await onZebra.jsonValue()).phase,'crossing');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  console.log('PASS Chester: Continue into driver seat, H causes a pedestrian reaction, walker uses marked zebra, regular save untouched');
} finally {
  await browser.close();
}
