import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { ACTIVE_FIT_RACES } from '../src/world/life/active-fit-races.js';

const url=new URL(process.argv[2]||'http://127.0.0.1:44118/world.html');
assert.equal(url.hostname,'127.0.0.1','This save-isolated QA supports loopback only.');
const scope='tgg-world:qa:family-house:saves:v1';
const sentinel='active-fit-regression-do-not-touch';
const course=ACTIVE_FIT_RACES[0];
const initial=withWorldPosition(createCareerSave({profile:{id:'active-fit-qa',name:'Active Fit QA',careerId:'producer'}}).save,{
  version:1,sceneId:course.sceneId,mode:'foot',player:{...course.start,y:0,heading:Math.PI/2},vehicle:null,seatId:null});
initial.settings={...initial.settings,displayProfile:'performance',reducedMotion:true};
const mem=new Map();
assert.equal(writeSave(initial,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok,true);

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
  args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage({viewport:{width:800,height:560},storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:scope,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.setDefaultTimeout(70000);
  const wait=(fn,args)=>page.waitForFunction(fn,args,{polling:200});
  const enter=async()=>{
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().evaluate(b=>b.click());
    await wait(()=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood'&&window.__TGG_WORLD__?.session?.loadingState?.stage!=='district');
    await page.evaluate(()=>window.__TGG_WORLD__.session.skipCinematic?.());
    await wait(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Chester 5K'));
  };
  await enter();
  await page.keyboard.press('e',{delay:90});
  const hud=page.getByRole('complementary',{name:'Active Fit race'});
  await hud.getByText(/Chester 5K Fun Run · Bib 1/).waitFor();
  await page.keyboard.down('w');
  await wait(()=>window.__TGG_WORLD__?.session?.debugState?.activeFit?.distance>2);
  await page.keyboard.up('w');
  await hud.getByRole('button',{name:'Pause and save'}).evaluate(b=>b.click());
  await hud.waitFor({state:'detached'});
  const cp=await page.evaluate(()=>window.__TGG_WORLD__.save.world.activeFitRaces.registration.checkpoint);
  assert.ok(cp.distance>2);
  console.log('PASS actual course marker registers a bib, physical steps advance meters, Pause writes checkpoint');
  await enter();
  await page.keyboard.press('e',{delay:90});
  await hud.getByText(/Chester 5K Fun Run · Bib 1/).waitFor();
  const resumed=await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.activeFit);
  assert.equal(resumed.bib,cp.bib);
  assert.ok(resumed.distance>=cp.distance);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  console.log('PASS Reload → Continue resumes the same bib and ordered distance, regular save untouched');
}finally{await browser.close();}
