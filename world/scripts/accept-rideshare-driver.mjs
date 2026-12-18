import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { SAVE_KEY, createCareerSave, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { setOnline } from '../src/world/tgg-ride.js';

// Meridian's eastbound 8th Street has a continuous paved line between the
// two licensed venue fronts. Seed the driver at the curb and the published
// dispatch at a deterministic hour, never an accepted or completed fare.
const base=new URL(process.argv[2]||'http://127.0.0.1:4235/world.html');
assert.equal(base.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname),'Use an isolated loopback build.');
const originCash=2600;
const pose={x:-42,z:-12.9,heading:Math.PI/2,y:.06};
let save=skipMovingDay(createCareerSave({stage:'city',vehicleId:'family-sedan',
  profile:{id:'rideshare-driver-disposable',name:'Jordan',careerId:'music-producer',cash:originCash}}).save).save;
save.world.entry.starterGaragePending=false;
Object.assign(save.world,{day:12,hour:8,timeOfDay:'day'});
save=setOnline(save,true,{day:12,hour:8}).save;
Object.assign(save.settings,{displayProfile:'performance',reducedMotion:true,weatherFx:false,sound:false});
save=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'vehicle',
  player:pose,vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
const records=new Map();
assert.ok(writeSave(save,{getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)}).ok);
const browser=await chromium.launch({headless:true,executablePath:process.env.TGG_CHROMIUM,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:{width:700,height:420},deviceScaleFactor:.75,reducedMotion:'reduce',
    serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:SAVE_KEY,value:records.get(SAVE_KEY)}]}]}});
  await context.route('**/*',route=>[base.origin,'null'].includes(new URL(route.request().url()).origin)
    ?route.continue():route.abort('blockedbyclient'));
  await context.addInitScript(()=>{window.__TGG_GEO__=false;});
  const page=await context.newPage();
  page.setDefaultTimeout(65000);
  const errors=[];
  page.on('pageerror',error=>{errors.push(error.message);console.error('Page error:',error.message);});
  page.on('console',message=>{if(/THREE\.WebGLProgram|WebGL.*context lost/i.test(message.text()))errors.push(message.text());});
  const state=()=>page.evaluate(()=>({
    scene:window.__TGG_WORLD__?.session?.debugState?.sceneId,
    drive:window.__TGG_WORLD__?.session?.debugDriveState(),
    rider:window.__TGG_WORLD__?.session?.debugRidePassenger(),
    cash:window.__TGG_WORLD__?.save?.profile?.cash,
    ride:window.__TGG_WORLD__?.save?.world?.tggRide,
    career:window.__TGG_WORLD__?.save?.world?.transport,
    fines:window.__TGG_WORLD__?.save?.world?.phone?.alerts?.filter(row=>row.kind==='fine')||[],
    toast:document.querySelector('.w-toast')?.textContent,
  }));
  const wait=async (predicate,value,timeout=65000)=>{
    try {await page.waitForFunction(predicate,value,{polling:160,timeout});}
    catch (error){console.error('Last game state',JSON.stringify(await state().catch(()=>null)));throw error;}
  };
  async function resume() {
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().evaluate(button=>button.click());
    await wait(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-district'&&
      window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive);
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
    await page.locator('#world-loading').waitFor({state:'hidden'});
  }
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  await resume();
  const initial=await state();
  assert.ok(Math.hypot(initial.drive.x-pose.x,initial.drive.z-pose.z)<.85,'Expected the legal curb checkpoint, not a fallback spawn');
  assert.equal(initial.ride?.active??null,null,'Fixture must not preselect a fare.');
  await page.keyboard.press('KeyP');
  await page.locator('[data-hub-app="ride"]').click();
  await page.getByRole('button',{name:'Go offline',exact:true}).waitFor();
  const offer=(await state()).ride.board.find(row=>row.fromId==='the-vault'&&row.toId==='vega-casting');
  assert.ok(offer,'Seeded dispatch post must contain the regular Vault to Vega request');
  const card=page.locator('.w-phone-card').filter({has:page.getByText(offer.fromName,{exact:true})})
    .filter({has:page.getByText(offer.toName,{exact:true})});
  await card.getByRole('button',{name:'Accept ride',exact:true}).click();
  await wait(id=>window.__TGG_WORLD__.save.world.tggRide.active?.request.id===id,offer.id);
  assert.equal((await state()).cash,originCash);
  console.log('Accepted posted driver request through Phone',offer.fromName,'→',offer.toName);
  await page.keyboard.press('Escape');
  await wait(()=>{
    const passenger=window.__TGG_WORLD__.session.debugRidePassenger();
    return passenger?.figure===true&&passenger.visible&&['waiting','boarding'].includes(passenger.phase);
  });
  console.log('Observed the authored curb passenger', (await state()).rider);
  await wait(()=>window.__TGG_WORLD__.save.world.tggRide.active?.phase==='dropoff');
  const pickup=await state();
  assert.equal(pickup.rider.phase,'seated');
  assert.equal(pickup.cash,originCash,'No payout on pickup.');
  console.log('Passenger boarded at the actual pickup; will now drive with keyboard');
  if(process.env.TGG_RIDE_SCREENSHOT){
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    if(png?.startsWith('data:image/png;base64,'))await writeFile(process.env.TGG_RIDE_SCREENSHOT,Buffer.from(png.split(',')[1],'base64'));
  }
  const forwardTo=async x=>{
    await page.keyboard.down('KeyW');
    try {await wait(target=>window.__TGG_WORLD__.session.debugDriveState().x>=target,x,75000);}
    finally {await page.keyboard.up('KeyW');}
  };
  const brake=async()=>{
    await page.keyboard.down('Space');
    try {await wait(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.6,null,14000);}
    finally {await page.keyboard.up('Space');}
  };
  await forwardTo(27);
  await brake();
  if((await state()).drive.x<34.8){await forwardTo(36);await brake();}
  await wait(()=>{
    const active=window.__TGG_WORLD__.save.world.tggRide;
    return !active.active&&active.lastRide?.toId==='vega-casting';
  });
  const complete=await state();
  assert.ok(complete.drive.x-pickup.drive.x>65,'Real live driver controls must cover the road between venues.');
  assert.equal(complete.ride.lastRide.fromId,'the-vault');
  assert.equal(complete.career.rides,1);
  assert.equal(complete.ride.history.filter(row=>row.mode==='ride').length,1);
  // The live city can also post an independent speeding/red-light fine.
  // Reconcile the separately saved notices rather than disabling traffic law.
  const priorFineIds=new Set(initial.fines.map(row=>row.id));
  const fines=complete.fines.filter(row=>!priorFineIds.has(row.id)).map(row=>{
    const amount=Number(/^Fined \$([0-9]+)\./.exec(row.body)?.[1]);
    assert.ok(amount>0,'Expected a recorded traffic-fine amount');
    return amount;
  });
  const fineTotal=fines.reduce((total,amount)=>total+amount,0);
  assert.equal(complete.cash-originCash,complete.ride.lastRide.total-fineTotal);
  assert.equal(complete.career.earnings,complete.ride.lastRide.total);
  assert.ok(complete.ride.lastRide.stars>=1&&complete.ride.lastRide.stars<=5);
  assert.ok(complete.ride.lastRide.satisfaction>=40);
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const continued=await state();
  assert.equal(continued.cash,complete.cash);
  assert.equal(continued.career.rides,1);
  assert.equal(continued.ride.active,null);
  assert.equal(continued.ride.history.filter(row=>row.id===complete.ride.lastRide.id).length,1);
  assert.equal(continued.career.rating,complete.career.rating);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({route:'The Vault → Vega Casting',mode:'regular driver dispatch',
    drivenMetres:Math.round(complete.drive.x-pickup.drive.x),cashPayout:complete.ride.lastRide.total,
    independentTrafficFines:fines,netCashChange:complete.cash-originCash,
    stars:complete.ride.lastRide.stars,satisfaction:complete.ride.lastRide.satisfaction,
    careerRating:continued.career.rating,continued:true,errors},null,2));
}finally{await browser.close();}
