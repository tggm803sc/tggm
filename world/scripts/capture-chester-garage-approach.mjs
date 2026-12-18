/** Render the Chester garage approach from a disposable Continue fixture.
 * This is a composition check, not a normal-control drive or a real save. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { familyToChester } from '../src/world/life/chester-property-layout.js';
import { FAMILY_GARAGE_START } from '../src/world/game/family-driveway-link.js';

const [address='http://127.0.0.1:4173/world.html',out='artifacts/garage-approach']=process.argv.slice(2);
const url=new URL(address);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Only a disposable loopback preview is allowed');
assert.ok(out);
await mkdir(out,{recursive:true});
const sentinel='fake-regular-career-must-not-change';
const save=createCareerSave({profile:{id:'garage-approach-qa',name:'Jordan QA',cash:5000,careerId:'producer'}}).save;
const fixture={...save,world:{...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const parked=familyToChester({...FAMILY_GARAGE_START,id:'family-sedan'});
const player=familyToChester({x:12.15,z:10.1,y:.065,heading:Math.PI});
const checkpoint={version:1,sceneId:'scene-neighborhood',mode:'foot',player,vehicle:parked,seatId:null};
const memory=new Map();
assert.ok(writeSave(withWorldPosition(fixture,checkpoint),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME ? {executablePath:process.env.TGG_CHROME} : {}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  const page=await browser.newPage({viewport:{width:760,height:475},reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)}, {name:SAVE_KEY,value:sentinel},
  ]}]}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log('Browser error:',e.message);});
  page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugPose().scene==='scene-neighborhood',null,{timeout:60000});
  // The normal proximity sensor opens the real door. No forced animation.
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDoorStates().some(d=>
    d.id==='chester-garage-overhead'&&d.auto&&d.open>=.97&&d.clearance>2.3&&!d.solid),null,{timeout:55000});
  const state=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {scene:s.debugPose().scene,car:s.debugVehicle().id,pose:s.debugDriveState(),door:s.debugDoorStates().find(d=>d.id==='chester-garage-overhead')};
  });
  assert.equal(state.car,'family-sedan');
  assert.ok(Math.abs(state.pose.x-parked.x)<.1 && Math.abs(state.pose.z-parked.z)<.1,'Horizon must remain parked in the bay');
  console.log('Actual Continue, parked Horizon and live overhead sensor passed');
  await page.setViewportSize({width:1360,height:850});
  await page.addStyleTag({content:'.w-hud,.w-overlay-host,.w-cinema,.w-touch,.w-radar,.w-map,.w-photo-overlay,.tgg-scene-card{visibility:hidden!important}'});
  const photos=[
    ['01-garage-driveway-and-hoop',[6.7,2.45,1.7,11.53,1.41,-10.95],10.5],
    ['02-open-garage-horizon-and-tools',[12.45,1.76,-7.78,12.10,1.51,-15.29],18.55],
    ['03-plant-free-Chester-Park-court',[42,11.6,45.5,54,.18,30],10.5],
  ];
  for(const [file,camera,hour] of photos){
    await page.evaluate(([x,y,z,tx,ty,tz,h])=>{
      const s=window.__TGG_WORLD__.session;s.debugSetHour(h);s.debugObserve({x,y,z,tx,ty,tz});
    },[...camera,hour]);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(png?.startsWith('data:image/png;base64,'));
    await writeFile(join(out,file+'.png'),Buffer.from(png.split(',')[1],'base64'));
    console.log('Captured',file);
  }
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'receipt.json'),JSON.stringify({state,regularSaveUnchanged:true,stagedCamera:true,errors},null,2));
}finally{await browser.close();}
