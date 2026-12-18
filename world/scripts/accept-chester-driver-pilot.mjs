import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { SAVE_KEY, createCareerSave, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_DRIVER_FARE as route } from '../src/world/regional-driver-fares.js';

// Seed only a disposable curb checkpoint. Book via the actual Phone and
// drive via the production simulated Xbox input, without movement debug hooks.
const base=new URL(process.argv[2]||'http://127.0.0.1:4235/world.html');
assert.equal(base.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname),'Use an isolated loopback build.');
const originCash=2600;
const pose={x:route.from.x,z:route.from.z,heading:route.from.heading,y:.06};
let save=skipMovingDay(createCareerSave({stage:'city',vehicleId:'family-sedan',
  profile:{id:'rideshare-driver-disposable',name:'Jordan',careerId:'music-producer',cash:originCash}}).save).save;
save.world.entry.starterGaragePending=false;
Object.assign(save.world,{day:12,hour:8,timeOfDay:'day'});
Object.assign(save.settings,{displayProfile:'performance',reducedMotion:true,weatherFx:false,sound:false});
save=withWorldPosition(save,{version:1,sceneId:route.sceneId,mode:'vehicle',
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
  await context.addInitScript(()=>{
    window.__TGG_GEO__=false;
    const pad={id:'Xbox Controller',index:0,mapping:'standard',connected:true,timestamp:0,
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    window.__chesterTestPad=pad;
  });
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
    await wait(()=>window.__TGG_WORLD__?.session?.debugState?.sceneId==='scene-neighborhood'&&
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
  await page.getByRole('button',{name:'Go online',exact:true}).click();
  await page.getByRole('button',{name:'Go offline',exact:true}).waitFor();
  const offer=(await state()).ride.board.find(row=>row.fromId===route.from.id&&row.toId===route.to.id);
  assert.ok(offer,'Local dispatch must offer the full Chester Park to Counter fare');
  const card=page.locator('.w-phone-card').filter({has:page.getByText(offer.fromName,{exact:true})})
    .filter({has:page.getByText(offer.toName,{exact:true})});
  await card.getByRole('button',{name:'Accept ride',exact:true}).click();
  await wait(id=>window.__TGG_WORLD__.save.world.tggRide.active?.request.id===id,offer.id);
  assert.equal((await state()).cash,originCash);
  console.log('Accepted posted driver request through Phone',offer.fromName,'→',offer.toName);
  await page.keyboard.press('Escape');
  await wait(()=>{
    const passenger=window.__TGG_WORLD__.session.debugRidePassenger();
    return passenger?.figure===true&&passenger.visible&&['waiting','approaching','seating'].includes(passenger.phase);
  });
  console.log('Observed the authored curb passenger', (await state()).rider);
  await wait(()=>window.__TGG_WORLD__.save.world.tggRide.active?.phase==='dropoff');
  const pickup=await state();
  assert.equal(pickup.rider.phase,'seated');
  assert.equal(pickup.rider.visible,true);
  assert.equal(pickup.rider.role,'sit');
  assert.equal(pickup.cash,originCash,'No payout on pickup.');
  console.log('Same authored passenger moved to seat and stays visible');
  if(process.env.TGG_RIDE_SCREENSHOT){
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    if(png?.startsWith('data:image/png;base64,'))await writeFile(process.env.TGG_RIDE_SCREENSHOT,Buffer.from(png.split(',')[1],'base64'));
  }
  const driving=await page.evaluate(goal=>{
    const pad=window.__chesterTestPad;
    const set=(id,value)=>{pad.buttons[id]={value,pressed:value>.05,touched:value>0};};
    const proof={minBusGap:Infinity,brakeForFleet:0,seenBus:false,
      livePlayerMoved:false,afterStop:false,pose:null,egress:false};
    return new Promise((resolve,reject)=>{
      const start=performance.now();
      function step(){
        const session=window.__TGG_WORLD__.session;
        const drive=session.debugDriveState(), rider=session.debugRidePassenger();
        const world=session.debugState, active=window.__TGG_WORLD__.save.world.tggRide.active;
        proof.pose=drive;
        if(drive.x<36)proof.livePlayerMoved||=rider?.phase==='seated'&&rider?.visible&&Math.abs(rider.x-drive.x)<2;
        if(!active){
          set(7,0);set(4,0);set(6,0);
          resolve(proof);return;
        }
        if(performance.now()-start>99000){
          set(7,0);set(4,0);set(6,0);
          reject(new Error(JSON.stringify({proof,drive,rider,vehicles:world.vehicles})));return;
        }
        const bus=world.vehicles?.find(a=>a.kind==='bus');
        const front=world.vehicles?.filter(a=>drive.x>a.x&&Math.abs(a.z-drive.z)<2.35)||[];
        const clear=Math.min(Infinity,...front.map(a=>drive.x-a.x-(a.kind==='bus'?7:5)));
        if(bus&&drive.x>bus.x){proof.seenBus=true;proof.minBusGap=Math.min(proof.minBusGap,drive.x-bus.x);}
        const remain=drive.x-goal;
        const target=Math.min(7.8,Math.max(0,(clear-1.1)*.78),Math.max(0,(remain-.12)*1.43));
        const stop=remain<=.20||clear<2.1||rider?.phase!=='seated';
        if(clear<9&&remain>4)proof.brakeForFleet++;
        if(remain<1.1&&drive.speed<.36)proof.afterStop=true;
        if(['stepping-out','walking'].includes(rider?.phase))proof.egress=true;
        set(4,stop?1:0);
        set(6,!stop&&drive.speed>target+.22?.68:0);
        set(7,stop||drive.speed>target?0:Math.min(.62,Math.max(.08,(target-drive.speed)*.27)));
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  },route.to.x);
  const complete=await state();
  assert.equal(driving.seenBus,true,'Chester bus must be present on the route.');
  assert.equal(driving.livePlayerMoved,true,'The seated model should move with the sedan.');
  assert.equal(driving.afterStop,true,'The rider cannot exit a moving car.');
  assert.equal(driving.egress,true,'The same authored rider must step out and walk away.');
  assert.ok(pickup.drive.x-complete.drive.x>75,'Real Xbox controls must cover the road between curbs.');
  assert.equal(complete.ride.lastRide.fromId,route.from.id);
  assert.equal(complete.ride.lastRide.toId,route.to.id);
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
  console.log(JSON.stringify({route:'Chester Park → The Chester Counter',mode:'Chester live driver dispatch',
    drivenMetres:Math.round(pickup.drive.x-complete.drive.x),driving,cashPayout:complete.ride.lastRide.total,
    independentTrafficFines:fines,netCashChange:complete.cash-originCash,
    stars:complete.ride.lastRide.stars,satisfaction:complete.ride.lastRide.satisfaction,
    careerRating:continued.career.rating,continued:true,errors},null,2));
}finally{await browser.close();}
