import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { CHESTER_COURT } from '../src/world/game/streetball-venues.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { proAmNextFixture, readProAmLeague } from '../src/world/pro-am-league.js';

const url=new URL(process.argv[2]);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
const qaKey='tgg-world:qa:family-house:saves:v1';
const {save}=createCareerSave({profile:{id:'pro-am-qa',name:'Jordan',careerId:'producer',cash:1000},stage:'chester'});
save.world.entry.starterGaragePending=false;
save.settings={...save.settings,sound:false,displayProfile:'performance',reducedMotion:true};
const staged=withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:CHESTER_COURT.x,y:.08,z:CHESTER_COURT.z,heading:0},vehicle:{x:49,z:13.2,id:'family-sedan',heading:0},seatId:null});
const map=new Map();
assert.ok(writeSave(staged,{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}).ok);
const initial=proAmNextFixture(staged);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
try{
  const context=await browser.newContext({viewport:{width:1120,height:720},deviceScaleFactor:.75,serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:map.get(SAVE_KEY)},{name:SAVE_KEY,value:'ordinary-save-sentinel'}]}]}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  await context.addInitScript(()=>{window.__TGG_GEO__=false;});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGLProgram|VALIDATE_STATUS|context lost/i.test(m.text()))errors.push(m.text());});
  page.setDefaultTimeout(65000);
  const resume=async()=>{
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
    await page.locator('.w-prompt:not(.hidden)').filter({hasText:'Chester Park Pickup'}).waitFor();
    await page.keyboard.press('e',{delay:100});
    const court=page.locator('.s4-chester-live[open]');
    await court.waitFor();
    return court;
  };
  let court=await resume();
  const play=court.getByRole('button',{name:'Pro-Am 3v3 vs '+initial.opponent,exact:true});
  await play.click();
  await page.waitForFunction(()=>document.querySelector('.s4-chester-live')?.dataset.matchPhase==='live'
    && window.__TGG_WORLD__.session.debugChesterPickup()?.hero!=null);
  console.log('Pro-Am 3v3 tipped off in the real Chester court');
  // Real match rules and elapsed frames only. Give Jordan a recorded shot or
  // pass before the CPU teams finish the fixture; no debug settlement.
  for(let i=0;i<4;i++){
    await page.keyboard.press('k',{delay:120});
    await page.keyboard.press('Space',{delay:640});
  }
  await court.getByRole('status').filter({hasText:'Pro-Am standings updated'}).waitFor({timeout:180000});
  const durable=await page.evaluate(()=>window.__TGG_WORLD__.save);
  assert.equal(durable.profile.cash,1000);
  assert.equal(readProAmLeague(durable).history.length,1);
  const next=proAmNextFixture(durable);
  assert.equal(next.courtId,'west-end');
  court=await resume();
  assert.ok(await court.getByRole('button',{name:'Pro-Am 3v3 vs '+next.opponent,exact:true}).isDisabled());
  assert.match(await court.locator('[data-proam-status]').textContent(),/West End/);
  assert.deepEqual(readProAmLeague(await page.evaluate(()=>window.__TGG_WORLD__.save)),readProAmLeague(durable));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),'ordinary-save-sentinel');
  assert.deepEqual(errors,[]);
  console.log('PASS: live fixture result saves once, Reload/Continue retains the record, West End is required for Game 2, no cash or ordinary-save change');
}finally{await browser.close();}
