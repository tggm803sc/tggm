import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { FIRST_NIGHT_CLOSE_ANCHOR } from '../src/world/life/apartment-first-night.js';
import { apartmentBedRest } from '../src/world/game/furniture-seating.js';

// Stage entry to the leasing office and bedroom only; every interaction and
// the short walk to the bed use the real touch HUD and standing solver.
const url = process.argv[2] || 'http://127.0.0.1:4299/world.html';
const out = resolve(process.env.TGG_EVIDENCE_DIR || 'artifacts/apartment-bed-rest');
await mkdir(out,{recursive:true});
const browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const reduced=process.env.TGG_BED_REDUCED==='1';
 await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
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
  const {keys,lease,furnitureRoom,movedIn}=save.world.life?.apartment || {};
  return {cash:save.profile.cash,keys,lease:lease?.unitId,room:furnitureRoom||null,movedIn,pose:session.debugPose(),body:session.debugBody()};
 });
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
   throw new Error('Unable to walk to bedside: '+JSON.stringify((await state()).pose));
  }finally{if(down)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 }

 await page.goto(url,{waitUntil:'domcontentloaded'});
 await tap(/^start a new life/i);
 await page.getByLabel('Character name').first().fill('2B Bed Rest QA');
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
 const unlocked=await state();
 assert.equal(unlocked.movedIn.includes('bed'),false);
 await stage(15.4,-6.8);
 await act(/open the door to 2b/);
 const arrival=page.locator('.w-toast:not(.hidden)').filter({hasText:'First night in 2B.'});
 await arrival.waitFor();
 assert.match(await arrival.textContent(),/recording corner/);
 assert.match(await arrival.textContent(),/bed/);
 await screenshot('2b-first-night-arrival');
 const anchor=apartmentBedRest({world:{life:{apartment:{lease:{unitId:'2b'},keys:true,movedIn:['bed']}}}});
 await stage(13.05,3.65);
 await walkTo(anchor.approachX,anchor.approachZ);
 await act(/set up the bed/);
 await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.life?.apartment?.movedIn?.includes('bed'));
 const pre=await state();
 assert.equal(pre.movedIn.includes('bed'),true);
 const floor=pre.pose.player;
 await screenshot('2b-bed-before-rest');
 await act(/sleep in your bed/);
 await page.waitForFunction(()=>{
  const b=window.__TGG_WORLD__?.session?.debugBody();
  return b?.visible && b.visibleSkinnedMeshes>0 && b.rx < -1.5 &&
   /get out of bed/i.test(document.querySelector('.w-prompt-label')?.textContent);
 });
 const rest=await state();
 assert.ok(Math.hypot(rest.pose.player.x-floor.x,rest.pose.player.z-floor.z)<.02,'sleep must not move standing capsule');
 assert.ok(Math.abs(rest.body.bounds.min[1]-anchor.y)<.08,'body rests on bedding');
 assert.ok(rest.body.bounds.min[0]>14.43 && rest.body.bounds.max[0]<16.35,'body clears bedside furniture');
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:13.30,y:2.0,z:3.28,tx:15.38,ty:0.87,tz:4.58}));
 await paint();
 await screenshot('2b-bed-resting');
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 await act(/get out of bed/);
 await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__?.session?.debugBody()?.rx)<.05 &&
  /sleep in your bed/i.test(document.querySelector('.w-prompt-label')?.textContent));
 const up=await state();
 assert.ok(Math.hypot(up.body.x-floor.x,up.body.z-floor.z)<.05,'wake returns the actor to clear floor');
 assert.equal(up.cash,pre.cash);
 assert.equal(up.cash,unlocked.cash);
 assert.ok(up.movedIn.includes('boxes') && up.movedIn.includes('bed'));
 assert.equal(up.movedIn.includes('studio'),false,'the recording corner is optional on the rest path');
 assert.deepEqual(up.room,pre.room);
 await screenshot('2b-bed-get-up');
 await stage(FIRST_NIGHT_CLOSE_ANCHOR.x,FIRST_NIGHT_CLOSE_ANCHOR.z);
 await act(/finish moving day for tonight/);
 await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.entry?.movingDay?.firstNightClosed === true);
 await page.reload({waitUntil:'domcontentloaded'});
 await tap(/^continue(?:\s|$)/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.life?.apartment?.movedIn?.includes('bed'),null,{timeout:90000});
 const persisted=await state();
 assert.ok(persisted.keys && persisted.lease==='2b');
 assert.deepEqual(persisted.room,pre.room);
 assert.deepEqual(persisted.movedIn,up.movedIn);
 assert.equal(persisted.cash,pre.cash);
 assert.equal(await page.evaluate(()=>window.__TGG_WORLD__?.save?.world?.entry?.movingDay?.firstNightClosed),true);
 await arrival.waitFor({state:'hidden'});
 assert.equal(await page.getByRole('heading',{name:/chapter complete/i}).count(),0,'no forced chapter completion');
 console.log(JSON.stringify({result:'PASS',input:'emulated Android touch',reduced,staged:['leasing-office','2B door','bedroom entry','2B closing point'],firstNight:{arrival:true,bed:true,studioRequired:false,charged:false,replayed:false,closedExplicitly:true},rest:rest.body,capsule:rest.pose.player,continuePreserved:true}));
} finally { await browser.close(); }
