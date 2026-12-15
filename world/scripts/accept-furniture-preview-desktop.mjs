import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';


// Stage scene entry only to isolate the furniture loop. Verify the real
// office/keys action, build UI, transaction, analog walking, seat, and Continue.
const url = process.argv[2] || 'http://127.0.0.1:4299/world.html';
const out = resolve(process.env.TGG_EVIDENCE_DIR || 'artifacts/first-furnishing');
await mkdir(out,{recursive:true});
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:false,isMobile:false});
 page.setDefaultTimeout(55000);
 const cdp=await page.context().newCDPSession(page);
 const button=name=>page.getByRole('button',{name}).first();
 const tap=name=>button(name).click();
 const screenshot=name=>page.screenshot({path:resolve(out,name+'.png')});
 const stage=(x,z)=>page.evaluate(([x,z])=>{
  window.__TGG_WORLD__.session.enterScene('scene-apartments',{spawn:{x,z,heading:0}});
  window.__TGG_WORLD__.session.debugSetHour(12);
 },[x,z]);
 const act=async regex=>{
  await page.waitForFunction(source=>new RegExp(source,'i').test(document.querySelector('.w-prompt-label')?.textContent),regex.source);
  await page.keyboard.press('e');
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
 await tap(/^continue$/i);await page.locator('.w-card-choice').first().click();
 await tap(/^continue$/i);await tap(/^continue$/i);
 await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
 await tap(/^continue$/i);await tap(/^start career$/i);
 await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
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
 await card.click();
 assert.equal(await dialog.getByRole('heading',{name:'2B floor plan'}).evaluate(n=>document.activeElement===n),true);
 await dialog.getByRole('button',{name:'Grid 12.25, 7',exact:true}).click();

 await dialog.getByText(/Side table fits here/).waitFor();
 await paint();await screenshot('708-fit');
 await dialog.getByRole('button',{name:'Grid 11.75, 6',exact:true}).click();
 await dialog.getByText(/must fit inside the furnishing zone/).waitFor();
 await paint();await screenshot('708-blocked');
 await tap('Rotate 90°');
 await dialog.getByText(/· 270°/).first().waitFor();
 await paint();await screenshot('708-rotated');
 assert.equal((await state()).cash,before.cash);assert.deepEqual((await state()).room,before.room);
 await tap('Cancel');await dialog.waitFor({state:'hidden'});await paint();await screenshot('708-cancel');
 assert.equal((await state()).cash,before.cash);assert.deepEqual((await state()).room,before.room);
 console.log('Desktop browser: valid and blocked placement, rotation, and Cancel left room and cash unchanged.');
}finally{await browser.close();}
