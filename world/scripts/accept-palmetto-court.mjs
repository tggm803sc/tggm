import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { PALMETTO_PUMP, PALMETTO_BAY } from '../src/world/game/palmetto-pump.js';
import { CHESTER_COURT } from '../src/world/game/streetball-venues.js';

const url = new URL(process.argv[2] || 'http://127.0.0.1:4186/world.html');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const marker = 'regular career unaffected';
const browser = await chromium.launch({
  ...(process.env.TGG_CHROME ? { executablePath: process.env.TGG_CHROME } : {}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
async function open(player,vehicle){
  const seed=createCareerSave({profile:{id:'palmetto-qa',name:'Jordan QA',cash:80,careerId:'producer'}}).save;
  const save={...seed,world:{...seed.world,
    entry:{...seed.world.entry,stage:'chester',starterGaragePending:false},
    garage:{...seed.world.garage,vehicles:seed.world.garage.vehicles.map(car=>({...car,fuel:55}))},
  }};
  const foot={version:1,sceneId:'scene-neighborhood',mode:'foot',player:{...player,y:.06,heading:0},vehicle:{...vehicle,id:'family-sedan',heading:Math.PI/2},seatId:null};
  const memory=new Map();
  assert.ok(writeSave(withWorldPosition(save,foot),{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)}).ok);
  const page=await browser.newPage({viewport:{width:720,height:450},reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},
      {name:SAVE_KEY,value:marker}
    ]}]}});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume(page);
  return page;
}
async function resume(page){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood',null,{timeout:65000});
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()) await skip.dispatchEvent('click');
}
async function use(page,dialog,hasText){
  const prompt = page.locator('.w-prompt-label').filter({hasText});
  await prompt.waitFor({timeout:25000});
  for(let i=0;i<4&&!await dialog.isVisible();i++){await page.keyboard.press('e',{delay:125});await page.waitForTimeout(400);}
  await dialog.waitFor({timeout:25000});
}
const balance=page=>page.evaluate(()=>{const save=window.__TGG_WORLD__.save;
  return {cash:save.profile.cash,fuel:save.world.garage.vehicles.find(car=>car.id==='family-sedan').fuel}; });
try {
  if(process.env.TGG_COURT_ONLY!=='1'){
  const pump=await open({x:PALMETTO_PUMP.x,z:PALMETTO_PUMP.z-1.15},PALMETTO_BAY);
  const dialog=pump.getByRole('dialog',{name:'Palmetto Fuel & Go'});
  const dispense=dialog.getByRole('button',{name:/Attach nozzle/});
  const pay=dialog.getByRole('button',{name:'Stop & pay'});
  const before=await balance(pump);
  await use(pump,dialog,/Palmetto/);
  await dispense.click();
  await pump.waitForFunction(()=>!document.querySelector('dialog[open] button:nth-last-of-type(2)')?.disabled);
  await dialog.getByRole('button',{name:/Cancel/}).click();
  assert.deepEqual(await balance(pump),before);
  await use(pump,dialog,/Palmetto/);
  await dispense.click();
  await pump.waitForFunction(()=>parseFloat(document.querySelector('[data-palmetto-meter]')?.textContent)>0.15);
  await pay.click();
  await dialog.getByText(/Payment complete/).waitFor();
  const after=await balance(pump);
  assert.ok(after.cash<before.cash&&after.fuel>before.fuel);
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await pump.reload({waitUntil:'domcontentloaded'});await resume(pump);
  assert.deepEqual(await balance(pump),after);
  assert.equal(await pump.evaluate(key=>localStorage.getItem(key),SAVE_KEY),marker);
  await pump.close();
  console.log('Palmetto: real world prompt, live meter, cancel with no debit, single payment + Continue.');
  }
  if(process.env.TGG_PUMP_ONLY==='1')process.exitCode=0;
  else {
  const court=await open({x:CHESTER_COURT.x,z:CHESTER_COURT.z},{x:PALMETTO_BAY.x,z:PALMETTO_BAY.z});
  await court.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(13));
  const panel=court.getByRole('dialog',{name:CHESTER_COURT.label});
  for(let i=0;i<7&&!await panel.isVisible();i++){await court.keyboard.press('e',{delay:100});await court.waitForTimeout(650);}
  if(!await panel.isVisible())console.log('Court position',await court.evaluate(()=>window.__TGG_WORLD__.session.debugPose()));
  await panel.waitFor({timeout:16000});
  await panel.getByRole('button',{name:'Play 3v3'}).dispatchEvent('click');
  const board=panel.getByRole('img',{name:'Overhead pickup court'});
  await board.focus();await court.keyboard.press('j',{delay:140});await court.keyboard.press('u',{delay:120});
  await panel.getByText(/Crossover → step-back/).waitFor({timeout:12000});
  await court.keyboard.down('Space');
  try {await panel.getByText('Release in the green zone').waitFor({timeout:5000});}
  finally {await court.keyboard.up('Space');}
  await panel.getByRole('button',{name:'Boombox: off'}).click();
  await panel.getByRole('button',{name:'Boombox: on'}).waitFor();
  await panel.getByRole('button',{name:'Leave court'}).click();
  await panel.waitFor({state:'hidden'});console.log('Chester court: 3v3 inputs, timing feedback and opt-in boombox.');
  }
} finally { await browser.close(); }
