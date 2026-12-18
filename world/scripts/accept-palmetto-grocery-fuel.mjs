/** Disposable loopback proof using normal HUD interactions and Continue. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { sc9PointAt,SC9_ENTRY_X } from '../src/world/life/chester-sc9-route.js';
import { palmettoFuelBay } from '../src/world/life/chester-fuel-bay.js';

const [addr,out]=process.argv.slice(2),url=new URL(addr);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const p=sc9PointAt(SC9_ENTRY_X+612),bay=palmettoFuelBay(p.x,p.z+15.90);
const id='family-sedan',start={x:bay.x,z:bay.z,heading:Math.PI/2};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Palmetto QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed=skipMovingDay(createCareerSave({profile:{...profile,cash:630},now:20}).save,21).save;
seed.settings={...seed.settings,sound:false,reducedMotion:true,profile:'mobile-low',displayProfile:'mobile'};
seed.world.hour=10;
seed.world.entry={...seed.world.entry,stage:'chester',vehicleId:id,starterGaragePending:false};
seed.world.garage={...seed.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG 14',fuel:36,condition:100}]};
const staged=withWorldPosition(seed,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:p.x+4.9,z:p.z+22.63,y:.095,heading:0},vehicle:null,seatId:null});
const mem=new Map(),normal='untouched-regular-palmetto-save';
assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const page=await browser.newPage({viewport:{width:880,height:530},storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:normal}
  ]}]}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(50000);
  async function resume(){
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click({force:true,timeout:80000});
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugDriveState?.(),null,{timeout:85000});
    await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:60000});
  }
  async function interact(){
    await page.keyboard.down('e');
    try{await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.045));}
    finally{await page.keyboard.up('e');}
  }
  const state=()=>page.evaluate(id=>{
    const s=window.__TGG_WORLD__.save;
    return {cash:s.profile.cash,fuel:s.world.garage.vehicles.find(v=>v.id===id)?.fuel,
      groceries:s.world.life?.chesterGroceries?.['market-grocery-bag']||0};
  },id);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  console.log('Continue opened',await page.evaluate(()=>window.__TGG_WORLD__.session.sceneName));
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.playerIdentity?.status!=='loading');
  console.log('Seat setup',await page.evaluate(({x,z,heading})=>{
    const s=window.__TGG_WORLD__.session;
    if(s.sceneName!=='neighborhood')s.enterScene('scene-neighborhood',{spawn:{x,z,heading}});
    s.skipCinematic?.();if(!s.debugVehicle().inScene)s.debugSetVehicleType('family-sedan');s.debugSetVan(x,z,heading);const enter=s.debugEnterVehicle('driver');
    for(let i=0;i<72;i++)s.debugTick(1/60);
    return {enter,drive:s.debugDriveState(),identity:s.playerIdentity?.status};
  },start));
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  console.log('Driver ready',await page.evaluate(()=>window.__TGG_WORLD__.session.chesterFuelContext()));
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.debugSetHour(10);s.setTimeOfDay('day');
  });
  const before=await state();assert.equal(before.fuel,36);
  const dialog=page.getByRole('dialog',{name:'Palmetto Fuel & Go',exact:true});
  const fuelPrompt=page.getByText(/Outdoor fuel · \$/i).first();
  try{await fuelPrompt.waitFor({timeout:18000});}
  catch(e){
    console.error(await page.evaluate(()=>({state:window.__TGG_WORLD__.session.chesterFuelContext(),prompt:document.querySelector('.w-prompt-label')?.textContent})));
    throw e;
  }
  console.log('Palmetto fueling prompt available');
  await interact();
  await dialog.waitFor();
  const pay=dialog.getByRole('button',{name:/Fill tank · \$\d+/i});
  const quote=Number((await pay.innerText()).match(/\$(\d+)/)?.[1]);
  assert.ok(quote>0);
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(await state(),before);
  console.log('Fuel cancellation did not charge');
  await fuelPrompt.waitFor();
  await interact();
  await pay.click();
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.garage.vehicles.find(v=>v.id===id)?.fuel===100,id);
  assert.deepEqual(await state(),{...before,cash:before.cash-quote,fuel:100});
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugObserve({x:x+15,y:5,z:z+6,tx:x,ty:2,tz:z+18});
  },p);
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  await writeFile(out+'/palmetto-forecourt.png',Buffer.from(frame.split(',')[1],'base64'));
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-neighborhood',{spawn:{x:x+4.9,z:z+22.63,heading:0}});
    s.debugSetHour(10);
  },p);
  await page.getByText(/buy Bag of groceries \(\$22\)/i).first().waitFor();
  await interact();
  console.log('Grocery checkout available');
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.chesterGroceries?.['market-grocery-bag']===1);
  const bought={cash:before.cash-quote-22,fuel:100,groceries:1};
  assert.deepEqual(await state(),bought);
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  assert.deepEqual(await state(),bought);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),normal);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({before,quote,bought,regularSaveUntouched:true,errors},null,2));
}catch(error){console.error(error);throw error;}finally{await browser.close();}
