import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {GADSDEN_DEPOT as depot} from '../src/world/game/chester-gadsden-depot.js';

const [address,out]=process.argv.slice(2), url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'chester-heritage-qa',name:'Jordan QA',cash:500,careerId:'producer'}});
const base={...save,settings:{...save.settings,displayProfile:'mobile',reducedMotion:true,sound:true},world:{
  ...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false},
}};
const fixture=new Map(), regular='normal-career-isolation-sentinel';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,heading:0,y:0},vehicle:null,seatId:null,
}),{getItem:key=>fixture.get(key),setItem:(key,value)=>fixture.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:800,height:470},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:fixture.get(SAVE_KEY)},{name:SAVE_KEY,value:regular},
  ]}]}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error'&&/shader|webglprogram/i.test(message.text()))errors.push(message.text());});
const timeout={polling:120,timeout:90000};
const shot=async label=>{
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,'),'real rendered frame');
  await writeFile(out+'/'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
};
try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'attached',timeout:70000});
  await resume.dispatchEvent('click');
  console.log('Continuing disposable Chester career');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='family-home',null,timeout);
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:60000}).catch(()=>{});
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(15);
    s.enterScene('scene-neighborhood',{spawn:{x,z,y:.1,heading:-Math.PI/2}});
    s.setTimeOfDay('day');
  },depot.approach);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugWalnutRailroad?.()?.secondsIntoCycle>0,null,timeout);
  const approach=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z,-Math.PI/2);
    return s.debugWalkProbe({x,z,heading:-Math.PI/2,seconds:15.8,speed:2.5});
  },depot.approach);
  assert.ok(!approach.blocked&&approach.x<-214);
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z,-Math.PI/2);
    s.debugObserve({x:x+5,y:2.35,z:z+1.2,tx:x-3,ty:1.85,tz:z});
  },depot.entry);
  await shot('freight-shed-entry');
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,-Math.PI/2),depot.exhibit);
  await page.getByText(/Read the Gadsden freight depot exhibit/i).first().waitFor({state:'visible',timeout:18000});
  await page.keyboard.down('e');
  try {await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.045));}
  finally {await page.keyboard.up('e');}
  await page.getByText(/surviving roof core preserves hand-hewn rafters/i).first().waitFor({state:'visible',timeout:18000});
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:-227,y:1.8,z:45.7,tx:-232,ty:2.12,tz:42.8}));
  await shot('freight-shed-interior');

  const overlook=await page.evaluate(depot=>{
    const s=window.__TGG_WORLD__.session;
    const from={x:depot.overlook.x,z:43.4};
    s.debugTeleport(from.x,from.z,Math.PI);
    return s.debugWalkProbe({...from,heading:Math.PI,seconds:2.6,speed:2.4});
  },depot);
  assert.ok(!overlook.blocked&&overlook.z>36&&overlook.z<38);
  const train=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z,Math.PI);
    s.debugObserve({x:x+2,y:1.83,z:z+1.7,tx:x+7,ty:1.52,tz:32.4});
    for(let i=0;i<1100;i++){
      const state=s.debugWalnutRailroad();
      // The finite west terminal can park the mobile tail ~6m east of
      // this overlook; accept an actual visible moving unit in view.
      if(state.stage==='freight'&&state.units.some(u=>u.visible&&Math.abs(u.x-x)<10))return state;
      s.debugTick(.06);
    }
    return null;
  },depot.overlook);
  assert.ok(train?.blocked&&train.stage==='freight');
  await shot('freight-overlook');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  const knownSoftwareWarning=error=>/^THREE\.WebGLProgram: Shader Error (?:0|1282) - VALIDATE_STATUS false\s*Program Info Log:\s*$/.test(error);
  assert.deepEqual(errors.filter(error=>!knownSoftwareWarning(error)),[]);
  await writeFile(out+'/receipt.json',JSON.stringify({approach,overlook,freight:train.stage,profile:'mobile-low',regularSaveUntouched:true,errors},null,2));
} catch(error){
  console.error(await page.evaluate(()=>window.__TGG_WORLD__?.session?.debugWalnutRailroad?.()).catch(()=>null));
  console.error('Page errors:',errors);
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,900));
  throw error;
} finally {
  await browser.close();
}
