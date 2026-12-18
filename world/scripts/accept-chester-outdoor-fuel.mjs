/** Loopback-only Chester outdoor fuel proof. A disposable Continue checkpoint
 * puts the sedan in a Main Street lane. After Continue, only native keyboard
 * and synthetic standard Xbox controls steer, stop, cancel and purchase. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_FUEL_BAY } from '../src/world/life/chester-fuel-bay.js';
import { CHESTER_BLOCK,STREETS } from '../src/world/life/neighborhood.js';

const [entry,out]=process.argv.slice(2);
assert.ok(entry&&out,'Usage: node scripts/accept-chester-outdoor-fuel.mjs http://127.0.0.1:PORT/world.html OUT');
const url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
assert.equal(url.pathname.endsWith('/world.html'),true);
assert.equal(url.search,'','Use the ordinary World entry, not a debug route');
await mkdir(out,{recursive:true});

const bay=CHESTER_FUEL_BAY,roadEdge=CHESTER_BLOCK.mainZ+STREETS.find(row=>row.id==='main').width/2;
const vehicle='family-sedan';
const start={x:bay.x+.55,z:CHESTER_BLOCK.mainZ+.85,heading:.17};
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Fuel QA'}),
  backgroundId:'graft',careerId:'artist',now:10}).profile;
const seed=skipMovingDay(createCareerSave({profile:{...profile,cash:630},now:20}).save,21).save;
seed.settings={...seed.settings,sound:false,reducedMotion:true,profile:'mobile-low'};
seed.world.hour=9;
seed.world.garage={...seed.world.garage,activeVehicleId:vehicle,vehicles:[
  {id:vehicle,name:'Meridian Horizon',plate:'TGG 14',fuel:36,condition:100},
]};
const staged=withWorldPosition(seed,{version:1,sceneId:'scene-neighborhood',mode:'vehicle',
  player:{...start,y:0},vehicle:{...start,id:vehicle},seatId:'driver'});
const memory=new Map();
assert.ok(writeSave(staged,{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)}).ok);
const isolated='tgg-world:qa:family-house:saves:v1';
const sentinel='ordinary careers must be left alone';
assert.notEqual(SAVE_KEY,isolated,'Run browser driver from Node, not bundled in the game');

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const ctx=await browser.newContext({viewport:{width:880,height:640},serviceWorkers:'block',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:isolated,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  // Drive via the same standard gamepad surface Xbox uses. Input injection
  // only; there are no teleports, pose mutations, accelerated debug ticks, or
  // direct save edits after a normal Continue.
  await ctx.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,touched:false,value:0}));
    const pad={connected:true,mapping:'standard',id:'Disposable Xbox fixture',axes:[0,0,0,0],
      index:0,buttons};
    window.__chesterFuelTestPad=pad;
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
  });
  const offOrigin=[],errors=[];
  await ctx.route('**/*',route=>{
    const target=new URL(route.request().url());
    if(target.origin===url.origin||['blob:','data:'].includes(target.protocol))return route.continue();
    offOrigin.push(target.origin);return route.abort();
  });
  let page=await ctx.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(52000);
  const scene=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  const state=()=>page.evaluate(id=>{
    const saved=window.__TGG_WORLD__.save;
    return {cash:saved.profile.cash,fuel:saved.world.garage.vehicles.find(row=>row.id===id)?.fuel,
      revision:saved.revision,position:saved.world.position};
  },vehicle);
  const dialog=page.getByRole('dialog',{name:'Main Street Garage · Outdoor Fuel',exact:true});
  const text=page.locator('.w-prompt-label');
  const continueGame=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood'&&
      window.__TGG_WORLD__.session.debugDriveState()?.canDrive);
  };
  const button=async (index,focusName=null)=>page.evaluate(async ({n,focusName})=>{
    const key=window.__chesterFuelTestPad.buttons[n];
    const sample=async(count,minimum)=>{
      const began=performance.now();
      for(let frame=0;frame<count||performance.now()-began<minimum;frame++)
        await new Promise(requestAnimationFrame);
    };
    key.pressed=key.touched=true;key.value=1;
    try{
      if(focusName){
        const deadline=performance.now()+5000;
        while(document.activeElement?.textContent?.trim()!==focusName&&performance.now()<deadline)
          await new Promise(requestAnimationFrame);
      }else await sample(4,140);
    }
    finally{key.pressed=key.touched=false;key.value=0;}
    await sample(4,150);
  },{n:index,focusName});
  const chooseWithA=async name=>{
    for(let step=0;step<2;step++){
      if(!await dialog.isVisible())break;
      await page.waitForFunction(expected=>document.activeElement?.textContent?.trim()===expected,name);
      // A poll can deliberately consume an A held while a modal opens. Keep
      // the modal and intended focus stable across an idle polling interval.
      await page.evaluate(async()=>{
        const began=performance.now();
        for(let i=0;i<4||performance.now()-began<240;i++)await new Promise(requestAnimationFrame);
      });
      if(!await dialog.isVisible())break;
      await button(0);
    }
    await dialog.waitFor({state:'hidden'});
  };

  assert.ok((await page.goto(url.href,{waitUntil:'domcontentloaded'}))?.ok());
  await continueGame();
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  const origin=await scene(),before=await state();
  assert.equal(origin.seat,'driver');assert.equal(before.cash,staged.profile.cash);
  assert.equal(before.fuel,36);assert.ok(origin.z<roadEdge&&Math.abs(origin.x-start.x)<1.25,
    'Continue must resume the staged street approach, not a fallback spawn: '+JSON.stringify(origin));

  const result=await page.evaluate(async({target,edge})=>{
    const session=window.__TGG_WORLD__.session,pad=window.__chesterFuelTestPad;
    const set=(i,value)=>{const b=pad.buttons[i];b.value=value;b.pressed=value>.015;};
    const clamp=(v,max)=>Math.max(-max,Math.min(max,v));
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    let usedSteer=false,usedBrake=false,enteredOffRoad=false,maxSpeed=0;
    const deadline=performance.now()+52000;
    try{
      while(performance.now()<deadline){
        const pose=session.debugDriveState();
        if(!pose.canDrive||session.sceneName!=='neighborhood')throw Error('Lost the native driver position: '+JSON.stringify(pose));
        const left=target.z-pose.z;
        const desired=clamp(Math.atan2(target.x-pose.x,Math.max(2.5,left)),.24);
        const steer=wrap(pose.heading-desired)*4.0;
        const aim=Math.abs(steer)>.165?clamp(steer,.63):0;
        pad.axes[0]=aim;
        usedSteer||=!!aim;
        enteredOffRoad||=pose.z>edge+3;
        maxSpeed=Math.max(pose.speed,maxSpeed);
        const parked=left<.87 && left> -1.10 && Math.abs(pose.x-target.x)<.8 && Math.abs(pose.speed)<.24;
        if(parked)return {pose,usedSteer,usedBrake,enteredOffRoad,maxSpeed};
        // Creep through the last two meters, then brake inside the stripe.
        // A full early brake under slow render timing can stop at the lip.
        const targetSpeed=left>4?3.1:left>2?1.65:.85;
        const atStripe=left<.55;
        const braking=atStripe || pose.speed>targetSpeed;
        set(7,braking?0:left>4?.43:left>2?.32:.24);
        set(6,braking?(atStripe?.85:.12):0);
        usedBrake||=braking;
        await new Promise(requestAnimationFrame);
      }
      throw Error('Vehicle did not stop inside the marked bay: '+JSON.stringify(session.debugDriveState()));
    }finally{pad.axes[0]=0;set(7,0);set(6,0);}
  },{target:{x:bay.x,z:bay.z},edge:roadEdge});
  assert.ok(result.usedSteer&&result.usedBrake&&result.enteredOffRoad&&result.maxSpeed>1,result);
  await text.filter({hasText:/Outdoor fuel · \$/i}).waitFor();
  console.log('Real Xbox RT/LT and steering moved from Main to the marked outdoor bay');
  const parked=await state();assert.equal(parked.cash,before.cash);

  // X takes the ordinary World interaction edge; A chooses the focused
  // Cancel/Pay button, and the D-pad changes selection. No DOM clicks in the
  // payment flow.
  await button(2);
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute('aria-modal'),'true');
  const headline=await dialog.locator('.w-dialogue-copy').innerText();
  const quote=Number(headline.match(/\$(\d+)/)?.[1]);
  assert.ok(quote>0,headline);
  const cancel=dialog.getByRole('button',{name:'Cancel',exact:true});
  const pay=dialog.getByRole('button',{name:'Fill tank · $'+quote,exact:true});
  await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Cancel');
  await chooseWithA('Cancel');
  assert.equal(await cancel.count(),0);
  const cancelled=await state();
  assert.equal(cancelled.cash,parked.cash);
  assert.equal(cancelled.fuel,parked.fuel);
  console.log('Native Xbox checkout opened with Cancel focused and closed without a charge.');

  // Keyboard E also opens the same ordinary prompt.
  await page.keyboard.press('e');
  await dialog.waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Cancel');
  await button(13,'Fill tank · $'+quote);
  await page.waitForFunction(expected=>document.activeElement?.textContent?.trim()===expected,'Fill tank · $'+quote);
  await pay.waitFor();
  await chooseWithA('Fill tank · $'+quote);
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.world.garage.vehicles.find(row=>row.id===id)?.fuel===100,vehicle);
  const filled=await state();
  assert.equal(filled.cash,parked.cash-quote);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  console.log('D-pad selected Pay; native Xbox A filled the tank and charged the quote once.');
  // Reopen in the same browser profile. Closing the first page releases its
  // software renderer; the new page must use the persisted career, not RAM.
  await page.close();
  page=await ctx.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(52000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await continueGame();
  const resumed=await state();
  assert.equal(resumed.fuel,100);
  assert.equal(resumed.cash,filled.cash);
  assert.equal(resumed.position.sceneId,'scene-neighborhood');
  assert.ok(Math.hypot((await scene()).x-bay.x,(await scene()).z-bay.z)<1.8);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(offOrigin,[]);
  await writeFile(out+'/chester-outdoor-fuel.json',JSON.stringify({
    stagedContinueOnly:true,terrain:'ordinary Main Street to dedicated outdoor fuel bay',fullGarageInterior:false,
    actualRenderedWorld:true,standardGamepadInjected:true,rtThrottle:true,ltBrake:true,dpadAndXboxA:true,
    xboxXAndKeyboardInteraction:true,normalFrameOnly:true,quote,cancelNoCharge:true,singlePurchase:true,
    ordinaryContinueRestored:true,regularSaveUntouched:true,parked:result.pose,errors,offOrigin,
  },null,2));
  console.log('PASS Main Street Xbox drive, outdoor fuel cancel/pay, and ordinary Continue');
  await page.screenshot({path:out+'/chester-outdoor-fuel.png'});
}finally{await browser.close();}
