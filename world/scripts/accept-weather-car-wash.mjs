/** Real World, disposable forecast/career, real drive inputs and bay action.
 * Run against a loopback VITE_TGG_FAMILY_HOUSE_QA=1 production build. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { PALMETTO_DETAIL_PRICE } from '../src/world/garage.js';
import { PALMETTO_CAR_WASH } from '../src/world/game/palmetto-car-wash.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { weatherAt } from '../src/world/weather.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address,out='artifacts/palmetto-car-wash',only]=process.argv.slice(2);
const lightRenderer=process.env.TGG_QA_LIGHT_RENDERER==='1';
const captureScreens=process.env.TGG_QA_SKIP_SCREENSHOTS!=='1';
const url=new URL(address);
assert.equal(url.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
await mkdir(out,{recursive:true});
const seed=17, hour=2.4;
const day=Array.from({length:99},(_,i)=>i+1).find(day=>{
  const sample=weatherAt({day,hour,seed});return sample.rain>.56&&sample.wetness>.50;
});
assert.ok(day,'the world forecast has a rainy, wet interval');
const key='tgg-world:qa:family-house:saves:v1',sentinel='real-career-do-not-touch';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME || undefined,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});

async function run(touch,id) {
  const mode=touch?'portrait':'desktop', spec=vehicleConfig(id);
  const parking={x:PALMETTO_CAR_WASH.x,z:PALMETTO_CAR_WASH.z-11,heading:0};
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Palmetto QA'}),
    backgroundId:'graft',careerId:'producer',now:10}).profile;
  const save=createCareerSave({profile,stage:'chester',vehicleId:id,now:20}).save;
  save.profile.cash=120;
  save.world.day=day;save.world.hour=hour;save.world.weatherSeed=seed;
  save.world.entry.starterGaragePending=false;
  save.world.garage.vehicles=[{id,name:spec.garageDefaults.name,plate:'QA 14',fuel:84,condition:57,
    paint:'#125a9a',finish:{dust:.74,scratches:.56}}];
  save.settings={...save.settings,profile:touch?'mobile-low':'pc-high',displayProfile:touch||lightRenderer?'performance':'desktop',
    realisticLighting:!touch,touchControls:touch,reducedMotion:touch};
  const checkpoint={version:1,sceneId:'scene-neighborhood',mode:'vehicle',player:{...parking,y:.06},
    vehicle:{...parking,id},seatId:'driver'};
  const mem=new Map();
  assert.ok(writeSave(withWorldPosition(save,checkpoint),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok);
  const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:820,height:530},
    deviceScaleFactor:1,hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:touch?'reduce':'no-preference',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:key,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
  // Keep optional remote OSM preloads out of the disposable renderer proof.
  // The authored Chester roads, weather, cockpit, and Palmetto are unchanged.
  await context.addInitScript(() => { window.__TGG_GEO__ = false; });
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(46000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(message.text()))errors.push(message.text());});
  const enter=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.()?.canDrive,null,{timeout:85000});
    await page.locator('#world-loading').waitFor({state:'detached',timeout:115000});
    console.log('PALMETTO_CAREER_READY',mode);
  };
  const read=()=>page.evaluate(()=>{
    const {session,save}=window.__TGG_WORLD__;
    return { drive:session.debugDriveState(), weather:session.debugVehicleWeather(),
      cash:save.profile.cash, vehicle:save.world.garage.vehicles[0] };
  });
  const pointer=touch?await context.newCDPSession(page):null;
  async function hold(button,keyName,until) {
    if(!touch){
      await page.keyboard.down(keyName);
      try{await until();}finally{await page.keyboard.up(keyName);}
      return;
    }
    const pedal=page.getByRole('button',{name:button,exact:true});
    await pedal.waitFor({state:'visible'});
    const rect=await pedal.boundingBox();
    await pointer.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    try{await until();}finally{await pointer.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  try {
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await enter();
    await page.evaluate(({day,hour,touch,lightRenderer})=>{
      const s=window.__TGG_WORLD__.session;
      s.applyDisplayProfile(touch||lightRenderer?'mobile-low':'pc-high',{silent:true});
      s.debugSetDay(day);s.debugSetHour(hour);s.debugSetVehicleCamera('cockpit');
    },{day,hour,touch,lightRenderer});
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugVehicleWeather()?.wipers?.blades[0]>.38);
    const wet=await read();
    assert.equal(wet.drive.mode,'vehicle');assert.equal(wet.drive.seat,'driver');
    assert.ok(wet.weather.weather.wetness>.50);
    assert.ok(wet.weather.weather.rain>.56);
    assert.equal(wet.weather.wipers.active,true);
    if(captureScreens) await page.screenshot({path:out+'/'+mode+'-rain-cockpit.png',timeout:15000});
    console.log('PALMETTO_WIPERS',mode,id,wet.weather.wipers.blades);
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetVehicleCamera('chase'));
    await hold('Hold to accelerate','w',()=>page.waitForFunction(z=>window.__TGG_WORLD__.session.debugDriveState().z>=z,
      PALMETTO_CAR_WASH.z-2.6,{polling:'raf',timeout:45000}));
    await hold('BRAKE','Space',()=>page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<=.28,
      null,{polling:'raf',timeout:45000}));
    const prompt=page.getByRole('button',{name:/wash & detail at Palmetto.*\$24/i});
    await prompt.waitFor({state:'visible'});
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugVehicleWeather().wipers?.active===false);
    const parked=await read();
    assert.equal(parked.weather.weather.wetness,0);
    assert.equal(parked.weather.weather.rain,0);
    assert.equal(parked.weather.wipers.active,false);
    if(captureScreens) await page.screenshot({path:out+'/'+mode+'-bay.png',timeout:15000});
    if(touch)await prompt.tap();else await page.keyboard.press('e');
    await page.waitForFunction(cash=>window.__TGG_WORLD__.save.profile.cash===cash,parked.cash-PALMETTO_DETAIL_PRICE);
    const restored=await read();
    assert.deepEqual(restored.vehicle.finish,{dust:0,scratches:0});
    assert.ok(restored.weather.clearcoat>parked.weather.clearcoat);
    assert.notEqual(restored.weather.painted,parked.weather.painted);
    assert.equal(restored.vehicle.condition,57);
    await page.reload({waitUntil:'domcontentloaded'});
    await enter();
    const resumed=await read();
    assert.equal(resumed.cash,120-PALMETTO_DETAIL_PRICE);
    assert.deepEqual(resumed.vehicle.finish,{dust:0,scratches:0});
    assert.deepEqual(resumed.weather.finish,{dust:0,scratches:0});
    assert.equal(resumed.drive.mode,'vehicle');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
    assert.deepEqual(errors,[]);
    const receipt={mode,id,lightRenderer:touch||lightRenderer,driver:resumed.drive,weather:{wetness:wet.weather.weather.wetness,parked:parked.weather.weather.wetness},
      dirty:parked.weather.finish,clean:resumed.weather.finish,paid:PALMETTO_DETAIL_PRICE,condition:resumed.vehicle.condition,
      originalSaveUnchanged:true,errors};
    await writeFile(out+'/'+mode+'.json',JSON.stringify(receipt,null,2));
    console.log('PALMETTO_PASS',JSON.stringify(receipt));
  }catch(error){
    console.error('PALMETTO_FAILURE',mode,errors,await read().catch(e=>String(e)),await page.locator('.w-prompt').allTextContents().catch(()=>[]));
    if(captureScreens) await page.screenshot({path:out+'/'+mode+'-failure.png',timeout:15000}).catch(()=>{});
    throw error;
  }finally{await context.close();}
}
try {
  if(!only||only==='desktop')await run(false,'family-sedan');
  if(!only||only==='portrait')await run(true,'cargo-van');
} finally {await browser.close();}
