/** Live Chester pickup smoke with a disposable save and standard Xbox input. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { CHESTER_COURT } from '../src/world/game/streetball-venues.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address='http://127.0.0.1:42569/world.html',out='../.proof/evidence']=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Only use loopback with an isolated QA build.');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='original career stays untouched';
const store=new Map();
const original=createCareerSave({profile:{id:'chester-park-qa',name:'Jordan',careerId:'producer',cash:1000}}).save;
const raw={...original,settings:{...original.settings,sound:false,displayProfile:'mobile-low'},
  world:{...original.world,entry:{...original.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const staged=withWorldPosition(raw,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:CHESTER_COURT.x,y:.08,z:CHESTER_COURT.z,heading:0},
  vehicle:{x:49,z:13.2,id:'family-sedan',heading:0},seatId:null});
assert.equal(writeSave(staged,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}).ok,true);
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME?{executablePath:process.env.TGG_CHROME}:{}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const wait=(page,pred,arg)=>page.waitForFunction(pred,arg,{timeout:45000});
const errors=[];
try {
  const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:store.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    return target.origin===url.origin||['blob:','data:'].includes(target.protocol)?route.continue():route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(35000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
  await page.addInitScript(()=>{
    window.__TGG_GEO__=false;
    window.__courtPad={index:0,id:'Xbox compatible QA',connected:false,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))};
    window.__courtPolls=0;
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
      window.__courtPolls++;return window.__courtPad.connected?[window.__courtPad]:[null];
    }});
  });
  const press=(id,on)=>page.evaluate(([index,pressed])=>{
    Object.assign(window.__courtPad.buttons[index],{value:Number(pressed),pressed});
    return window.__courtPolls;
  },[id,on]);
  const release=async id=>{
    const before=await press(id,false);
    await wait(page,polls=>window.__courtPolls>polls+3,before);
  };
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().dispatchEvent('click');
  await wait(page,()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-neighborhood');
  await page.evaluate(()=>{
    window.__TGG_WORLD__.session.debugSetHour(13);
    window.__TGG_WORLD__.session.applyProfile('mobile-low');
  });
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.dispatchEvent('click');
  await wait(page,()=>document.querySelector('.w-prompt:not(.hidden)')?.textContent.includes('Chester Park Pickup'));
  await page.evaluate(()=>window.__courtPad.connected=true);
  await wait(page,()=>window.__TGG_WORLD__.controllerDebug?.connected);
  const outside=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  await press(2,true);
  const court=page.locator('.s4-chester-live[open]');
  await court.waitFor();
  await wait(page,()=>document.querySelector('.s4-chester-live')?.dataset.matchPhase==='live');
  await release(2);
  assert.equal(await court.getByLabel('Shot meter',{exact:true}).isVisible(),false,'tip-off X does not also charge a shot');
  const view=await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterPickup());
  assert.ok(view.camera[0]>view.hero.x+3 && view.camera[1]<view.hero.y+3.5 && view.hoop.x<view.hero.x-6);
  const centerClear=await court.evaluate(dialog=>({
    background:getComputedStyle(dialog).backgroundColor,
    middle:document.elementFromPoint(innerWidth*.5,innerHeight*.5)?.className,
    controls:getComputedStyle(dialog.querySelector('.s4-controls')).display,
    prompt:!!document.querySelector('.w-prompt:not(.hidden)'),
  }));
  assert.equal(centerClear.background,'rgba(0, 0, 0, 0)');
  assert.match(centerClear.middle,/s4-chester-live/);
  assert.equal(centerClear.controls,'none');
  assert.equal(centerClear.prompt,false);
  await page.screenshot({path:join(out,'chester-xbox-close-baseline.png')});
  await page.evaluate(()=>{window.__courtPad.axes[1]=-.68;});
  await wait(page,x=>(window.__TGG_WORLD__.session.debugChesterPickup()?.hero.x??x)<x-.42,view.hero.x);
  await page.evaluate(()=>{window.__courtPad.axes[1]=0;});
  await press(2,true);
  await court.getByLabel('Shot meter',{exact:true}).waitFor({state:'visible'});
  await release(2);
  await court.getByLabel('Shot meter',{exact:true}).waitFor({state:'hidden'});
  await press(9,true);
  await court.getByRole('button',{name:/3v3 tournament/i}).waitFor();
  await release(9);
  await court.getByRole('button',{name:/3v3 tournament/i}).dispatchEvent('click');
  await wait(page,()=>document.querySelector('.s4-chester-live')?.dataset.matchPhase==='live');
  await press(1,true);
  await court.waitFor({state:'hidden'});await release(1);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterPickup()),null);
  const after=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  assert.equal(after.scene,outside.scene);
  assert.ok(Math.hypot(after.player.x-outside.player.x,after.player.z-outside.player.z)<.3);
  assert.ok(!await page.locator('.w-photo').isVisible());
  await wait(page,()=>document.querySelector('.w-prompt:not(.hidden)')?.textContent.includes('Chester Park Pickup'));
  const wallet=async()=>page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  const beforeCash=await wallet();
  for(const [i,format] of ['1v1','3v3'].entries()){
    await press(2,true);await court.waitFor();
    await wait(page,()=>document.querySelector('.s4-chester-live')?.dataset.matchPhase==='live');
    await release(2);
    await press(9,true);
    await court.locator('[data-match-cash="'+format+'"]').waitFor();
    await release(9);
    await court.locator('[data-match-cash="'+format+'"]').dispatchEvent('click');
    await wait(page,()=>document.querySelector('.s4-chester-live')?.dataset.matchPhase==='live');
    assert.equal(await wallet(),beforeCash-25*(i+1),'only the protected QA wallet pays the confirmed game-cash entry');
    assert.equal(await court.locator('[data-chester-options]').isVisible(),false,'active cash matches do not silently switch');
    await press(1,true);await court.waitFor({state:'hidden'});await release(1);
    await wait(page,()=>document.querySelector('.w-prompt:not(.hidden)')?.textContent.includes('Chester Park Pickup'));
  }
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  console.log('CHESTER_PARK_XBOX_ONLY_TIP_OFF_COURT_LADDER_PASS',JSON.stringify({view,centerClear}));
  await context.close();
} finally {await browser.close();}
