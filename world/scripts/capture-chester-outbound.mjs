/** Browser smoke for the real Chester → SC‑9 → I‑77 handoff.
 * Uses a staged Continue spot but only real accelerator input thereafter. */
import { SC9_ENTRY_X, sc9PointAt } from '../src/world/life/chester-sc9-route.js';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';

const [address='http://127.0.0.1:4173/world.html',out='artifacts/chester-outbound']=process.argv.slice(2);
const url=new URL(address);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Use an isolated loopback test build');
await mkdir(out,{recursive:true});
const save=createCareerSave({profile:{id:'chester-outbound-qa',name:'Jordan QA',cash:1000,careerId:'producer'}}).save;
const record={...save,world:{...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const parking={x:TOWN_EXIT.triggerX-17,z:TOWN_EXIT.from.z-2.45,heading:Math.PI/2};
const checkpoint={version:1,sceneId:'scene-neighborhood',mode:'vehicle',player:{...parking,y:.06},vehicle:{...parking,id:'family-sedan'},seatId:'driver'};
const memory=new Map();
assert.ok(writeSave(withWorldPosition(record,checkpoint),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const sentinel='fake-regular-career-do-not-change';
const browser=await chromium.launch({
  ...(process.env.TGG_CHROME ? {executablePath:process.env.TGG_CHROME} : {}),
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  const page=await browser.newPage({viewport:{width:860,height:530},reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)}, {name:SAVE_KEY,value:sentinel},
  ]}]}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log('Browser error:',e.message);});
  page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  const read=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {scene:s.debugPose().scene,vehicle:s.debugDriveState()};});
  await page.waitForFunction(()=>{const s=window.__TGG_WORLD__?.session;return s?.debugPose().scene==='scene-neighborhood'&&s.debugDriveState().canDrive;},null,{timeout:65000});
  const start=await read();
  assert.ok(Math.abs(start.vehicle.x-parking.x)<.1,'restored the outbound checkpoint');
  const mark=async(name,[x,y,z,tx,ty,tz])=>{
    await page.evaluate(p=>{const s=window.__TGG_WORLD__.session;s.debugSetHour(10.7);s.debugObserve(p);},{x,y,z,tx,ty,tz});
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    const src=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(src?.startsWith('data:image/png;base64,'));
    await writeFile(join(out,name+'.png'),Buffer.from(src.split(',')[1],'base64'));
    console.log('Captured '+name);
  };
  await mark('01-read-bus-stop-and-Chester-billboard',[-4.5,2.08,9.48,7.15,3.35,19.2]);
  await mark('02-outbound-Chester-approach',[133.5,2.4,9.9,197,2.5,11.5]);
  const {x:roadX,z:roadZ}=sc9PointAt(SC9_ENTRY_X+475);
  await mark('02b-rural-Lancaster-Highway',[roadX-11,3.6,roadZ-3,roadX+24,2,roadZ+5]);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-corridor',null,{timeout:65000});
  }finally{await page.keyboard.up('w');}
  const handoff=await read();assert.equal(handoff.vehicle.mode,'vehicle');
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible()) await skip.click();
  await mark('03-SC9-roadside-continuation', [2.5,2.7,5.9,2.1,1.3,46]);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().z>=79,null,{timeout:100000});
  } finally {await page.keyboard.up('w');}
  const ramp=await read();
  assert.equal(ramp.scene,'scene-corridor');
  assert.ok(ramp.vehicle.x>=-2.6 && ramp.vehicle.x<=13.8,'vehicle is on the paved northbound apron');
  console.log('Real accelerator input crossed Chester, SC‑9 and entered the I‑77 ramp');
  await mark('04-I77-ramp-on-paved-apron', [2.6,3.3,75,9.1,1.25,117]);
  await mark('05-Exit-65-gantry',[1.9,2.5,50,1.2,4.6,73]);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'receipt.json'),JSON.stringify({start,handoff,ramp,unchangedRegularSave:true,errors},null,2));
}finally{await browser.close();}
