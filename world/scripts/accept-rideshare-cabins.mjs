import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { SAVE_KEY, createCareerSave, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { skipMovingDay } from '../src/world/entry.js';

// Seed only the initial on-foot pose at a verified curb; the phone, NPC
// approach, controls, movement, settlement and Continue remain real gameplay.
const fixtures=Object.freeze({
  chester:{scene:'scene-neighborhood',stage:'chester',point:{x:-35,y:0,z:17.15,heading:-Math.PI/2},car:'sedan'},
  'rock-hill':{scene:'scene-corridor',stage:'corridor',
    point:{x:-37.906,y:0,z:575.698,heading:.322},car:'sedan'},
  charlotte:{scene:'scene-apartments',stage:'first-apartment',
    point:{x:-9.8,y:0,z:18.05,heading:Math.PI/2},car:'suv'},
});
const region=process.argv[3]||'chester';
assert.ok(Object.hasOwn(fixtures,region),'Use chester, rock-hill or charlotte.');
const {scene,stage,point,car}=fixtures[region];
const base=new URL(process.argv[2]||'http://127.0.0.1:4227/world.html');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname),'Use a disposable loopback preview only.');
const browser=await chromium.launch({headless:true,executablePath:process.env.TGG_CHROMIUM,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  let save=skipMovingDay(createCareerSave({stage,vehicleId:'family-sedan',
    profile:{id:'rideshare-disposable',name:'Jordan',careerId:'music-producer',cash:2600}}).save).save;
  save.world.entry.starterGaragePending=false;
  save.settings={...save.settings,sound:false,touchControls:false,reducedMotion:true,displayProfile:'performance'};
  save=withWorldPosition(save,{version:1,sceneId:scene,mode:'foot',player:point,vehicle:null});
  const records=new Map();
  assert.ok(writeSave(save,{getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)}).ok);
  const context=await browser.newContext({viewport:{width:480,height:640},deviceScaleFactor:.75,reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:base.origin,localStorage:[{name:SAVE_KEY,value:records.get(SAVE_KEY)}]}]}});
  await context.route('**/*', route=>[base.origin,'null'].includes(new URL(route.request().url()).origin)
    ?route.continue():route.abort('blockedbyclient'));
  await context.addInitScript(()=>{
    window.__TGG_GEO__=false;
    window.tggPad={id:'Xbox simulated controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.tggPad]});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(65000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error('Browser error:',e.message);});
  page.on('console',message=>{if(/THREE\.WebGLProgram|WebGL.*context lost/i.test(message.text()))errors.push(message.text());});
  const player=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugState.player);
  const ride=()=>page.evaluate(()=>window.__TGG_WORLD__.session.rideshareSnapshot());
  const ledger=()=>page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,ride:window.__TGG_WORLD__.save.world.tggRide}));
  const gamepad=async i=>{
    await page.evaluate(i=>Object.assign(window.tggPad.buttons[i],{pressed:true,touched:true,value:1}),i);
    // Hosted software rendering occasionally misses a sub-second pad press.
    // Keep the button down until the game samples it in a real rendered frame.
    const condition=i===2?()=>['boarding','aboard'].includes(window.__TGG_WORLD__.session.rideshareSnapshot()?.phase):
      ()=>{const snapshot=window.__TGG_WORLD__.session.rideshareSnapshot();
        return !snapshot||snapshot.phase==='alighting'||document.querySelector('.w-cabin-ride')?.textContent.includes('stopping');};
    try { await page.waitForFunction(condition,null,{polling:150,timeout:12000}); }
    finally { await page.evaluate(i=>Object.assign(window.tggPad.buttons[i],{pressed:false,touched:false,value:0}),i); }

  };
  async function resume(){
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    try {
      await page.waitForFunction(expectedScene=>window.__TGG_WORLD__?.session?.debugState?.sceneId===expectedScene&&!!window.__TGG_WORLD__?.session?.rideshareSnapshot,
        scene,{polling:200,timeout:45000});
      await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
    } catch(error) {
      console.error('Resume state:',await page.evaluate(()=>({scene:window.__TGG_WORLD__?.session?.debugState?.sceneId,
        body:document.body.innerText.slice(0,900),position:window.__TGG_WORLD__?.save?.world?.position})));
      throw error;
    }
    await page.locator('#world-loading').waitFor({state:'hidden'});
  }
  await page.goto(base.href,{waitUntil:'domcontentloaded'});
  await resume();
  console.log('Fixture at '+region+' curb',await player());
  const pose=await player();
  assert.ok(Math.hypot(pose.x-point.x,pose.z-point.z)<.5,'Continue must restore the region’s disposable curb, not a fallback spawn');
  const prior=await ledger();
  await page.keyboard.press('KeyP');
  await page.locator('[data-hub-app="ride"]').click();
  console.log('Opened TGG Ride');
  await page.getByRole('button',{name:'Go online',exact:true}).click();
  await page.getByRole('button',{name:'Go offline',exact:true}).waitFor();
  assert.ok((await ledger()).ride.board.length>0,'Driver mode preserved the real dispatch board');
  console.log('Driver dispatch listed NPC fares');
  const option=page.getByRole('button',{name:car==='suv'?/^XL SUV ·/i:/^Sedan ·/i}).first();
  const routeCard=await option.locator('xpath=../..').innerText();
  if(region==='rock-hill')assert.match(routeCard,/Rock Hill Fuel & Go/);
  if(region==='charlotte')assert.match(routeCard,/721 East · east parking curb/);
  await option.click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.rideshareSnapshot()?.phase==='waiting');
  assert.equal((await ledger()).cash,prior.cash,'Dispatch does not debit cash');
  await page.getByRole('button',{name:/Board TGG Ride/}).waitFor();
  const pickup=await ride();
  console.log('Taxi arrived at the marked curb',pickup.pickup);
  await gamepad(2);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.rideshareSnapshot()?.camera==='passenger-window');
  const seated=await ride();
  console.log('Xbox X boarded the passenger window seat');
  assert.equal(seated.seat,'passenger');
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.bodyVisible),false,
    'Passenger-window camera must never render Jordan’s own head');
  assert.equal((await ledger()).cash,prior.cash,'Boarding alone does not debit cash');
  if(process.env.TGG_RIDE_SCREENSHOT){
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(png?.startsWith('data:image/png;base64,'));
    const bytes=Buffer.from(png.split(',')[1],'base64');
    assert.ok(bytes.length>7000,'Passenger window renders a nonblank frame');
    await writeFile(process.env.TGG_RIDE_SCREENSHOT,bytes);
  }
  await gamepad(1);
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.rideshareSnapshot(),null,{timeout:75000});
  const arrived=await ledger();
  const receipt=arrived.ride.passenger;
  assert.equal(receipt.toName,'Requested curb stop');
  assert.equal(receipt.classId,car);
  assert.equal(receipt.toId,'dropoff:'+scene);
  assert.equal(arrived.cash,prior.cash-receipt.fare);
  assert.ok(Math.hypot((await player()).x-pickup.pickup.x,(await player()).z-pickup.pickup.z)>6,'Physical stop is away from pickup');
  assert.ok(arrived.ride.online&&arrived.ride.board.length);
  const stopped=await player();
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const continued=await ledger();
  assert.equal(continued.cash,arrived.cash);
  assert.equal(continued.ride.passenger.id,receipt.id);
  assert.equal(continued.ride.history.filter(row=>row.id===receipt.id).length,1,'Exactly one passenger receipt persisted');
  assert.equal(await ride(),null,'Continue must not revive a completed cab');
  assert.ok(Math.hypot((await player()).x-stopped.x,(await player()).z-stopped.z)<.5,'Continue kept the curb drop-off');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({region,routeCard,boarded:'Xbox X',camera:seated.camera,alighted:'Xbox B',receipt,continued:true,
    driverBoard:continued.ride.board.length,errors},null,2));
} finally { await browser.close(); }
