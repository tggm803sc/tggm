/** Local browser proof: real Phone + Continue; QA checkpoints stage the four
 * long-distance approaches, not the vault transactions themselves. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { recordStarterGarageDeparture } from '../src/world/entry.js';
import { purchaseVehicle } from '../src/world/dealership.js';
import { collectKeys, signLease } from '../src/world/life/apartments.js';
import { applyStorefrontAction, UPTOWN_PENTHOUSE } from '../src/world/storefront-empire.js';
import { valetStation } from '../src/world/game/valet-bay.js';
import { VALET_SITES } from '../src/world/garage-valet.js';

const [url,out,mode='desktop']=process.argv.slice(2);
const pageUrl=new URL(url);
assert.equal(pageUrl.protocol,'http:');
assert.equal(pageUrl.hostname,'127.0.0.1');
assert(out,'output folder required');
await mkdir(out,{recursive:true});
const mobile=mode==='mobile';
const Horizon='family-sedan',Coupe='sports-coupe';
const proofKey='tgg-world:qa:family-house:saves:v1';
const footprint=(_site,vehicle=null,centre=false)=>({
  version:1, sceneId:_site.sceneId, mode:'foot',seatId:null,
  player:{
    x:_site.bay.x + (centre?0:(_site.sceneId==='scene-district'?3.85:2.65)*Math.cos(_site.sceneId==='scene-district'?0:_site.bay.heading)),
    z:_site.bay.z - (centre?0:(_site.sceneId==='scene-district'?0:2.65)*Math.sin(_site.bay.heading)),
    heading:Math.PI,y:_site.id==='chester-driveway'?.065:_site.id==='uptown-valet'?.25:0,
  },
  vehicle:vehicle?{..._site.bay,id:vehicle}:null,
});
const time={now:20,day:3};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Valet Browser QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
profile.cash=95000;
const player=recordStarterGarageDeparture(createCareerSave({profile,now:11}).save,12).save;
const leased=collectKeys(signLease(player,{unitId:'2b',firstKey:true,day:3,at:13}).save,14).save;
const {id,price}=UPTOWN_PENTHOUSE;
const residence=applyStorefrontAction(leased,'purchase',{id,business:'residence',total:price,confirm:true},time).save;
const save=purchaseVehicle(residence,Coupe,21).save;
save.world.position=footprint(VALET_SITES[0],Horizon);
save.settings.profile=mobile?'mobile':'pc';
save.settings.displayProfile=mobile?'mobile-low':'pc-high';
const data=new Map(),storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
assert(writeSave(save,storage).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1170,height:760},
  isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:pageUrl.origin,localStorage:[
    {name:proofKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:'unrelated-save-not-touched-by-valet'},
  ]}]}});
const page=await context.newPage(),errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(30000);
const phone=page.getByRole('dialog',{name:'Phone',exact:true});
const click=node=>mobile?node.tap():node.click();
const carCard=id=>phone.locator(`[data-garage-vehicle="${id}"]`);
const checkpoint=()=>page.evaluate(()=>window.__TGG_WORLD__?.session?.worldPosition());
const ledger=()=>page.evaluate(()=>window.__TGG_WORLD__?.save?.world?.garage?.valet);
const fromStorage=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),proofKey);

async function openGarage() {
  if (!await phone.isVisible()) await click(page.locator('button[title="Phone (P)"]'));
  if (!await phone.locator('.w-phone-shell[data-app="garage"]').isVisible()) {
    const tab=phone.locator('[data-hub-app="garage"]');
    if(!await tab.isVisible()) await click(phone.getByRole('button',{name:'Phone home',exact:true}));
    await click(tab);
  }
  await carCard(Horizon).waitFor();
}
async function continueCareer() {
  await click(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.worldPosition?.());
  await page.locator('#world-loading').waitFor({state:'detached'});
}
async function act(id,pattern) {
  await click(carCard(id).getByRole('button',{name:pattern}));
}
async function stage(site,vehicle=null,centre=false) {
  if (await phone.isVisible()) await click(phone.getByRole('button',{name:'Close phone',exact:true}));
  const result=await page.evaluate(position=>window.__TGG_WORLD__.session.restoreWorldPosition(position),footprint(site,vehicle,centre));
  assert.equal(result.restored,true,`valid authored checkpoint ${site.label}: ${JSON.stringify(result)}`);
  await page.locator('#world-loading').waitFor({state:'detached'});
  await openGarage();
}
async function receipt(pattern) {
  await phone.locator('[data-valet-receipt]').filter({hasText:pattern}).waitFor();
}
try {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await continueCareer();
  await openGarage();
  await act(Horizon,/Store at Chester Driveway/);
  await receipt(/stored · Chester Driveway/);
  assert.equal((await checkpoint()).vehicle,null);
  assert.equal((await ledger()).stored[Horizon],'chester-driveway');
  await phone.getByLabel('Browse garage location').selectOption('chester-driveway');
  assert.equal(await carCard(Coupe).isVisible(),false);
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  assert.equal((await checkpoint()).vehicle,null);
  assert.equal((await ledger()).stored[Horizon],'chester-driveway');
  await openGarage();
  await receipt(/stored · Chester Driveway/);
  console.log(mode,'Chester store, filter and Reload → Continue');

  await stage(VALET_SITES[1],null,true);
  const original=await ledger();
  await act(Coupe,/Call to Apartment 2B Garage/);
  assert.deepEqual(await ledger(),original);
  assert.equal((await checkpoint()).vehicle,null);
  await stage(VALET_SITES[1]);
  await act(Coupe,/Call to Apartment 2B Garage/);
  await receipt(/ready · Apartment 2B Garage/);
  assert.equal((await checkpoint()).vehicle.id,Coupe);
  assert.equal(await carCard(Horizon).getByRole('button',{name:/Call to Apartment 2B Garage/}).isDisabled(),true);
  await act(Coupe,/Store at Apartment 2B Garage/);
  await receipt(/stored · Apartment 2B Garage/);
  console.log(mode,'Apartment blocked-body rejection, call and store');

  await stage(VALET_SITES[2]);
  await act(Horizon,/Call to Uptown Penthouse Valet/);
  await receipt(/ready · Uptown Penthouse Valet · from Chester Driveway/);
  assert.equal((await checkpoint()).vehicle.id,Horizon);
  await act(Horizon,/Store at Uptown Penthouse Valet/);
  await receipt(/stored · Uptown Penthouse Valet/);
  console.log(mode,'Uptown remote call and store');

  await stage(VALET_SITES[3]);
  await act(Coupe,/Call to TGG Motors Yard/);
  await receipt(/ready · TGG Motors Yard · from Apartment 2B Garage/);
  assert.equal((await checkpoint()).vehicle.id,Coupe);
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  assert.equal((await checkpoint()).vehicle.id,Coupe);
  await openGarage();
  await receipt(/ready · TGG Motors Yard · from Apartment 2B Garage/);
  assert.equal((await ledger()).stored[Horizon],'uptown-valet');
  const live=await page.evaluate(()=>window.__TGG_WORLD__.save);
  assert.equal(live.profile.cash,save.profile.cash);
  assert.deepEqual(live.world.garage.vehicles,save.world.garage.vehicles);
  assert(await fromStorage());
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),'unrelated-save-not-touched-by-valet');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:`${out}/${mode}-valet.png`});
  console.log(mode,'Motors Yard remote call and Reload → Continue; unchanged collection/cash; zero page errors');
} catch(error) {
  console.log('LATEST',mode,JSON.stringify({position:await checkpoint().catch(()=>null),ledger:await ledger().catch(()=>null),errors}));
  await page.screenshot({path:`${out}/${mode}-valet-failure.png`}).catch(()=>{});
  throw error;
} finally { await browser.close(); }
