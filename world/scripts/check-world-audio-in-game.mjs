/** Exercise the real [R] panel across visible world sources with a QA save. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const url=new URL(process.argv[2]);
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const context=await browser.newContext({viewport:{width:960,height:680},serviceWorkers:'block',reducedMotion:'reduce'});
  const a=createCareerSave({profile:{id:'audio-world-qa',name:'Audio QA',careerId:'music-producer',cash:3200},stage:'chester'}).save;
  a.world.entry.starterGaragePending=false;
  a.settings={...a.settings,displayProfile:'performance',sound:true};
  const save=withWorldPosition(a,{version:1,sceneId:'scene-family-home',mode:'foot',
    player:{x:-1.95,z:5.1,y:.05,heading:Math.PI},vehicle:null,seatId:null});
  const data=new Map();
  assert.ok(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
  await context.addInitScript(record=>{
    window.__TGG_GEO__=false;
    localStorage.setItem('tgg-world:saves:v1','ordinary slot untouched');
    if(!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))localStorage.setItem('tgg-world:qa:family-house:saves:v1',record);
  },data.get(SAVE_KEY));
  const page=await context.newPage();page.setDefaultTimeout(85000);
  const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.worldRadio?.().zone==='house');
  await page.keyboard.press('r');
  const dial=page.getByRole('dialog',{name:'World Radio',exact:true});
  await dial.waitFor();
  await dial.getByRole('button',{name:/808 Velvet/i}).click();
  await dial.getByRole('button',{name:'Listen live',exact:true}).click();
  const audible=zone=>page.waitForFunction(z=>{const s=window.__TGG_WORLD__.session.worldRadio();
    return s.id==='808-velvet'&&s.zone===z&&s.audible&&s.audioState==='running';},zone);
  await audible('house');
  await dial.getByRole('button',{name:'Close World Radio',exact:true}).click();
  const start=await page.evaluate(()=>window.__TGG_WORLD__.session.worldRadio().elapsed);
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;s.enterScene('scene-corridor');
    s.debugEnterVehicle('driver');
  });
  await audible('car');
  assert.ok(await page.evaluate(()=>window.__TGG_WORLD__.session.worldRadio().elapsed)>=start);
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-neighborhood',{spawn:{x:55.7,z:23.3,heading:0}});
  });
  await audible('court');
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.settings.worldRadioStation),'808-velvet');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary slot untouched');
  assert.deepEqual(errors,[]);
  console.log('WORLD_AUDIO_IN_GAME_PASS','R, saved Velvet, house -> driver -> Chester court, one continuous receiver');
}finally{await browser.close();}
