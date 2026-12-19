// Normal gameplay controls after loading one marked, disposable starting save.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {skipMovingDay} from '../src/world/entry.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {CHARLOTTE_TOWN_PLAZA as site} from '../src/world/game/charlotte-town-plaza.js';

const [addr,out]=process.argv.slice(2),url=new URL(addr);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
url.hash='debug';
await mkdir(out,{recursive:true});
const id='family-sedan',start={x:96.6,z:163,heading:Math.PI/2,y:.04};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Town Plaza QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const seed=skipMovingDay(createCareerSave({profile:{...profile,cash:630},now:20}).save,21).save;
seed.settings={...seed.settings,sound:false,reducedMotion:true,displayProfile:'mobile'};
seed.world.hour=10;
seed.world.entry={...seed.world.entry,stage:'chester',vehicleId:id,starterGaragePending:false,movingDay:{...seed.world.entry.movingDay,firstNightClosed:true}};
seed.world.garage={...seed.world.garage,activeVehicleId:id,vehicles:[{id,name:'Meridian Horizon',plate:'TGG 14',fuel:36,condition:100}]};
const staged=withWorldPosition(seed,{version:1,sceneId:'scene-district',mode:'vehicle',player:start,vehicle:{...start,id},seatId:'driver'});
const mem=new Map(),regular='untouched-regular-town-plaza-save';
assert.ok(writeSave(staged,{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
const page=await browser.newPage({viewport:{width:860,height:510},serviceWorkers:'block',storageState:{cookies:[],origins:[{
  origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:regular}],
}]}});
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(35000);
async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click({force:true,timeout:80000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose()?.scene==='scene-district',null,{timeout:95000,polling:250});
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:70000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.playerIdentity?.status &&
    window.__TGG_WORLD__.session.playerIdentity.status!=='loading',null,{timeout:85000,polling:250});
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(10);});
}
const drivePose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
const account=()=>page.evaluate(id=>{
  const s=window.__TGG_WORLD__.save;
  return {cash:s.profile.cash,fuel:s.world.garage.vehicles.find(v=>v.id===id)?.fuel,groceries:s.world.life?.chesterGroceries?.['market-grocery-bag']||0};
},id);
async function input(key,n){
  await page.keyboard.down(key);
  try{await page.evaluate(n=>{const s=window.__TGG_WORLD__.session;for(let i=0;i<n;i++)s.debugTick(1/60);},n);}
  finally{await page.keyboard.up(key);}
}
async function shot(name,view){
  const frame=await page.evaluate(view=>{const s=window.__TGG_WORLD__.session;s.debugObserve(view);return s.captureFrame();},view);
  assert.ok(frame?.startsWith('data:image/png;base64,'));
  await writeFile(out+'/'+name+'.png',Buffer.from(frame.split(',')[1],'base64'));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
}
async function moveCar(key,goal,direction){
  for(let j=0;j<110;j++){
    const p=await drivePose();
    assert.ok(p.canDrive&&Math.abs(p.z-163)<.50,JSON.stringify(p));
    if(direction*(p.x-goal)>=-.13){await input('Space',60);return drivePose();}
    await input(key,Math.abs(p.x-goal)<1.6?8:14);
    const now=await drivePose();
    if(Math.abs(now.speed)>2.15) await input('Space',7);
  }
  throw Error('Car did not reach '+goal+': '+JSON.stringify(await drivePose()));
}
async function walk(key,axis,goal,sign){
  await page.keyboard.down(key);
  try{return await page.evaluate(({axis,goal,sign})=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<500;i++){const p=s.debugPose().player;if(sign*(p[axis]-goal)>=0)return p;s.debugTick(1/60);}
    throw Error('Walk blocked: '+JSON.stringify({goal,pose:s.debugPose()}));
  },{axis,goal,sign});}
  finally{await page.keyboard.up(key);}
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:25000,polling:250});
  const origin=await drivePose();assert.ok(Math.abs(origin.x-start.x)<.7,JSON.stringify(origin));
  const parked=await moveCar('w',site.parking.x,1);
  assert.ok(Math.abs(parked.x-site.parking.x)<.72,JSON.stringify(parked));
  console.log('parked',parked);
  await shot('frontage',{x:106,y:5.5,z:158.8,tx:126,ty:2.05,tz:171});
  await input('e',3);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().mode==='foot',null,{timeout:18000,polling:250});
  const outside=await pose();
  console.log('outside',outside.player);
  assert.ok(outside.player.z>parked.z,JSON.stringify(outside));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugCamera({yaw:-Math.PI/2}));
  const atCounter=await walk('w','z',site.counter.z-.10,1);
  assert.ok(Math.abs(atCounter.x-site.counter.x)<.75&&Math.abs(atCounter.y-.179)<.035,JSON.stringify(atCounter));
  const initial=await account();
  console.log("at grocery counter",atCounter,initial);
  await page.getByText(/buy Bag of groceries \(\$22\)/i).first().waitFor();
  await input('e',3);
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.chesterGroceries?.['market-grocery-bag']===1,null,{polling:250});
  assert.deepEqual(await account(),{...initial,cash:initial.cash-22,groceries:1});
  console.log('groceries purchased',await account());
  await shot('market',{x:120,y:2.40,z:169.4,tx:120,ty:1.22,tz:179.3});
  await walk('s','z',outside.player.z+.12,-1);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugCamera({yaw:0}));
  await walk('w','x',parked.x+.56,1);
  await page.getByText(/get in your car|drive the meridian horizon/i).first().waitFor();
  await input('e',3);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:22000,polling:250});
  const atBay=await moveCar('w',site.bay.x,1);
  console.log('at fuel bay',atBay);
  assert.ok(Math.abs(atBay.x-site.bay.x)<.72,JSON.stringify(atBay));
  const before=await account();
  const prompt=page.getByText(/Outdoor fuel · \$/i).first();
  await prompt.waitFor();
  const dialog=page.getByRole('dialog',{name:'Town Center Fuel',exact:true});
  await input('e',3);await dialog.waitFor();
  const pay=dialog.getByRole('button',{name:/Fill tank · \$\d+/i});
  const cost=Number((await pay.innerText()).match(/\$(\d+)/)?.[1]);assert.ok(cost>0);
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(await account(),before);
  await prompt.waitFor();await input('e',3);await pay.click();
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.garage.vehicles.find(v=>v.id===id)?.fuel===100,id,{polling:250});
  const receipt={cash:initial.cash-22-cost,fuel:100,groceries:1};
  assert.deepEqual(await account(),receipt);
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  assert.deepEqual(await account(),receipt);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{timeout:25000,polling:250});
  const returned=await moveCar('s',start.x,-1);
  assert.ok(Math.hypot(returned.x-start.x,returned.z-start.z)<.90,JSON.stringify(returned));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  console.log('CHARLOTTE_TOWN_PLAZA_PASSED',JSON.stringify({origin,parked,atCounter,atBay,cost,receipt,returned,regularSaveUntouched:true,errors}));
 }catch(error){
  console.error(await page.evaluate(()=>{
    const s=window.__TGG_WORLD__?.session;
    return {pose:s?.debugPose?.(),drive:s?.debugDriveState?.(),fuel:s?.chesterFuelContext?.(),
      menu:s?.roadsideFoodContext?.(),prompt:document.querySelector('.w-prompt-label')?.textContent};
  }).catch(()=>null));
  throw error;
}finally{await browser.close();}
