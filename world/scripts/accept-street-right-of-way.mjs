// A disposable Continue checkpoint; real H input and live scene actors.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { MAIN_CROSSING } from '../src/world/game/street-right-of-way.js';

const url = new URL(process.argv[2]);
assert.equal(url.origin, 'http://127.0.0.1:' + url.port, 'use an isolated loopback QA origin');
const parking = { x: -1, z: 7.6, heading: Math.PI / 2 };
const save = createCareerSave({profile:{id:'street-qa',name:'Street QA',cash:1000,careerId:'producer'}}).save;
const checkpoint = {version:1,sceneId:'scene-neighborhood',mode:'vehicle',
  player:{...parking,y:.06},vehicle:{...parking,id:'family-sedan'},seatId:'driver'};
const memory = new Map();
assert.ok(writeSave(withWorldPosition(save, checkpoint), {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const sentinel = 'street-qa-never-write-the-regular-career';
const browser = await chromium.launch({executablePath:process.env.TGG_CHROME || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:870,height:580}, storageState:{cookies:[],origins:[
    {origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},
      {name:SAVE_KEY,value:sentinel}
    ]}
  ]}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click({noWaitAfter:true,timeout:85000});
  await page.waitForFunction(()=>{
    const session=window.__TGG_WORLD__?.session;
    return session?.debugState.chesterCrossing && session.debugDriveState().canDrive;
  },null,{timeout:85000});
  await page.keyboard.press('h');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugState.chesterCrossing.reaction==='horn',
    null,{timeout:12000});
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
