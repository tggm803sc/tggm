import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { furnitureSlots } from '../src/world/life/furniture-room.js';

// Stage scene entry only to isolate the furniture loop. Verify the real
// office/keys action, build UI, transaction, analog walking, seat, and Continue.
const url = process.argv[2] || 'http://127.0.0.1:4299/world.html';
const out = resolve(process.env.TGG_EVIDENCE_DIR || 'artifacts/first-furnishing');
await mkdir(out,{recursive:true});
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 page.setDefaultTimeout(55000);
 const cdp=await page.context().newCDPSession(page);
 const button=name=>page.getByRole('button',{name}).first();
 const tap=name=>button(name).tap();
 const screenshot=name=>page.screenshot({path:resolve(out,name+'.png')});
 const stage=(x,z)=>page.evaluate(([x,z])=>{
  window.__TGG_WORLD__.session.enterScene('scene-apartments',{spawn:{x,z,heading:0}});
  window.__TGG_WORLD__.session.debugSetHour(12);
 },[x,z]);
 const act=async regex=>{
  await page.waitForFunction(source=>new RegExp(source,'i').test(document.querySelector('.w-prompt-label')?.textContent),regex.source);
  await page.locator('.w-touch-btn.interact').tap();
 };
 const state=()=>page.evaluate(()=>{
  const {save,session}=window.__TGG_WORLD__;
  const {keys,lease,furnitureRoom}=save.world.life?.apartment || {};
  return {cash:save.profile.cash,keys,lease:lease?.unitId,room:furnitureRoom||null,pose:session.debugPose()};
 });
 const camera=on=>page.evaluate(on=>window.__TGG_WORLD__.session.debugObserve(on?{x:10.7,y:1.72,z:4.08,tx:12.42,ty:.50,tz:6.85}:{}),on);
 const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 async function walkTo(x,z){
  const end=Date.now()+55000;
  let down=false;
  try{
   while(Date.now()<end){
    const {pose:{player}}=await state();
    const dx=x-player.x,dz=z-player.z,distance=Math.hypot(dx,dz);
    if(distance<.16)return;
    const heading=player.yaw+player.orbitYaw, box=await page.locator('.w-stick').boundingBox();
    const reach=box.width*.38*Math.min(.70,Math.max(.34,distance*.55))/distance;
    const px=box.x+box.width/2+(-dx*Math.cos(heading)+dz*Math.sin(heading))*reach;
    const py=box.y+box.height/2-(dx*Math.sin(heading)+dz*Math.cos(heading))*reach;
    await cdp.send('Input.dispatchTouchEvent',{type:down?'touchMove':'touchStart',touchPoints:[{id:1,x:px,y:py}]});
    down=true;
    await paint();
   }
   throw new Error('Unable to walk to purchased stool: '+JSON.stringify((await state()).pose));
  }finally{if(down)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 }

 await page.goto(url,{waitUntil:'domcontentloaded'});
 await tap(/^start a new life/i);
 await page.getByLabel('Character name').first().fill('2B Furnishing QA');
 await tap(/^continue$/i);await page.locator('.w-card-choice').first().tap();
 await tap(/^continue$/i);await tap(/^continue$/i);
 await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).tap();
 await tap(/^continue$/i);await tap(/^start career$/i);
 await page.locator('.w-menu-entry:not(.is-disabled)').first().tap({noWaitAfter:true});
 await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__),null,{timeout:90000});
 console.log('Fresh career ready');
 await stage(5.2,-9.9);
 await act(/speak to the leasing office/);
 await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.apartment?.keys);
 assert.equal((await state()).lease,'2b');
 await stage(12.5,5.2);
 await camera(true);await paint();await screenshot('2b-before');await camera(false);
 const before=await state();
 assert.equal(before.room?.items?.length||0,0);

 await act(/build \/ buy/);
 const dialog=page.getByRole('dialog',{name:'Apartment 2B Build and Buy'});
 await dialog.waitFor();
 assert.equal(await button('Apply layout').isEnabled(),false);
 await tap('Browse prebuilt furniture');
 const catalog=dialog.getByRole('region',{name:'Expandable furniture catalog'});
 await catalog.getByRole('searchbox',{name:'Search furniture'}).fill('side-table');
 const card=catalog.getByRole('button',{name:'Side table · $65',exact:true});
 assert.equal(await card.locator('svg[data-furniture-form="table"]').count(),1);
 await card.tap();
 assert.equal(await dialog.getByRole('heading',{name:'2B floor plan'}).evaluate(n=>document.activeElement===n),true);
 await dialog.getByRole('button',{name:'Grid 12.25, 7',exact:true}).tap();
 await tap('Place / move');
 await dialog.getByText(/Layout cost \$65/).waitFor();
 assert.equal((await state()).cash,before.cash);
 assert.equal((await state()).room?.items?.length||0,0);
 await screenshot('2b-catalog-placement');
 await tap('Cancel');await dialog.waitFor({state:'hidden'});
 await act(/build \/ buy/);
 await tap('Preview Recording corner');
 await dialog.getByText(/Layout cost \$120/).waitFor();
 assert.equal((await state()).cash,before.cash);
 assert.equal((await state()).room?.items?.length||0,0);
 const smart=dialog.getByRole('region',{name:'Smart furniture previews'});
 await smart.getByText(/Studio stool.*Sit.*Clear approach/i).waitFor();
 await screenshot('2b-touch-checkout');
 await tap('Cancel');await dialog.waitFor({state:'hidden'});
 assert.equal((await state()).cash,before.cash);
 assert.equal((await state()).room?.items?.length||0,0);
 await act(/build \/ buy/);
 await tap('Preview Recording corner');
 await tap('Apply layout');
 await dialog.waitFor({state:'hidden'});
 const bought=await state();
 assert.equal(bought.cash,before.cash-120);
 assert.deepEqual(bought.room.items.map(i=>i.catalogId).sort(),['side-table','studio-stool']);
 console.log('Recording corner staged, cancel verified, and layout purchased once');
 await camera(true);await paint();await screenshot('2b-after');await camera(false);
 const [seat]=furnitureSlots(bought.room);
 await walkTo(seat.approachX,seat.approachZ);
 await act(/sit on the studio stool/);
 await page.waitForFunction(()=>/stand up/i.test(document.querySelector('.w-prompt-label')?.textContent));
 await page.waitForTimeout(1200);
 await screenshot('2b-sitting');
 await act(/press e to stand up/);
 await page.waitForFunction(()=>!/standing up|press e to stand up/i.test(document.querySelector('.w-prompt-label')?.textContent));

 await page.reload({waitUntil:'domcontentloaded'});
 await tap(/^continue(?:\s|$)/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.life?.apartment?.furnitureRoom?.items?.length===2,null,{timeout:90000});
 const continued=await state();
 assert.equal(continued.cash,bought.cash);
 assert.deepEqual(continued.room,bought.room);
 assert.equal(continued.lease,'2b');
 assert.equal(continued.keys,true);
 // Keep the just-restored room and add one real fridge through the touch UI.
 await stage(12.5,5.2);
 await act(/build \/ buy/);
 await tap('Browse prebuilt furniture');
 await catalog.getByRole('searchbox',{name:'Search furniture'}).fill('tgg-compact-fridge');
 await catalog.getByRole('button',{name:'TGG compact fridge · $145',exact:true}).tap();
 await tap('Rotate 90°');
 let chosen=null;
 for(const label of ['Grid 13.25, 6.25','Grid 13.5, 6.5','Grid 11.75, 6.5','Grid 12, 6.25','Grid 12.75, 6.25','Grid 13.5, 7.25']){
  await dialog.getByRole('button',{name:label,exact:true}).tap();
  if(await dialog.getByText(/TGG compact fridge fits here/).count()){chosen=label;break;}
 }
 assert.ok(chosen,'Find a valid fridge tile without blocking existing furniture');
 await tap('Place / move');
 await dialog.getByText(/Layout cost \$145/).waitFor();
 assert.equal((await state()).cash,continued.cash);
 await tap('Apply layout');
 await dialog.waitFor({state:'hidden'});
 const withFridge=await state();
 const fridge=withFridge.room.items.find(i=>i.catalogId==='tgg-compact-fridge');
 assert.ok(fridge);
 assert.equal(fridge.rotation,270);
 assert.equal(withFridge.cash,continued.cash-145);
 const modelCount=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugHide({name:'tgg-generated-fridge',visible:true}));
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugHide({name:'tgg-generated-fridge',visible:true})===1);
 assert.equal(await modelCount(),1);
 await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugObserve({x:x+.74,y:1.23,z:z-.7,tx:x,ty:.45,tz:z}),fridge);
 await paint();await screenshot('2b-real-fridge');await camera(false);
 await page.reload({waitUntil:'domcontentloaded'});
 await tap(/^continue(?:\s|$)/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.life?.apartment?.furnitureRoom?.items?.length===3,null,{timeout:90000});
 const restored=await state();
 assert.deepEqual(restored.room,withFridge.room);
 assert.equal(restored.cash,withFridge.cash);
 assert.equal(restored.lease,'2b');
 assert.equal(restored.keys,true);
 console.log('PASS: real fridge model mounted, rotated 270 degrees, charged exactly $145, and survived Continue.');

 if(process.env.TGG_TEST_APARTMENT_SNACK==='1'){
  const life=()=>page.evaluate(()=>{
   const s=window.__TGG_WORLD__.save,a=s.world.life.activities||{};
   return {hunger:a.stats?.hunger??75,snackHour:a.apartmentSnackHour,cash:s.profile.cash,apartment:s.world.life.apartment};
  });
  await stage(fridge.x-.77,fridge.z);
  const prior=await life();
  assert.ok(prior.hunger<100,'Disposable player has room for a snack');
  await act(/grab a snack/);
  await page.waitForFunction(()=>Number.isFinite(window.__TGG_WORLD__?.save?.world?.life?.activities?.apartmentSnackHour));
  const ate=await life();
  assert.ok(ate.hunger>prior.hunger);
  assert.equal(ate.cash,prior.cash);assert.deepEqual(ate.apartment,prior.apartment);
  await act(/grab a snack/);
  assert.equal((await life()).snackHour,ate.snackHour);
  await page.reload({waitUntil:'domcontentloaded'});
  await tap(/^continue(?:\s|$)/i);
  await page.waitForFunction(()=>Number.isFinite(window.__TGG_WORLD__?.save?.world?.life?.activities?.apartmentSnackHour),null,{timeout:90000});
  const saved=await life();
  assert.equal(saved.snackHour,ate.snackHour);assert.equal(saved.cash,ate.cash);assert.deepEqual(saved.apartment,ate.apartment);
  assert.ok(saved.hunger>prior.hunger);
  console.log('PASS: 2B fridge snack increased fullness, changed no cash or lease, and survived Continue.');
 }
 console.log(JSON.stringify({result:'PASS',input:'emulated Android touch',staged:['leasing-office','2B build point'],transaction:{cost:120,cash:continued.cash},mountedItems:continued.room.items,seatUsed:true,continuePreserved:true}));
} finally { await browser.close(); }
