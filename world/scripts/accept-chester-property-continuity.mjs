import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {CHESTER_HOUSE_SETBACK} from '../src/world/life/chester-property-layout.js';
const base=process.argv[2]||'http://127.0.0.1:4299/world.html';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const out=process.argv[3]||'artifacts/chester-property-continuity';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await browser.newContext({viewport:{width:970,height:600},hasTouch:true,isMobile:true,
  storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:'tgg-world:saves:v1',value:'regular-save-sentinel'}]}]}});
const page=await ctx.newPage();
await page.emulateMedia({reducedMotion:'reduce'});
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',line=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(line.text()))errors.push(line.text());});
const shot=async(name)=>{
  const png = await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert(png?.startsWith('data:image/png;base64,'),'Missing real renderer image');
  await writeFile(out+'/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
};
try{
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Jordan');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next(); await page.locator('.w-card-choice').first().click();
  await next();await next();await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session.debugPose().scene==='scene-family-home');
  const skip=page.locator('.w-cinema:not([hidden]) .w-cinema-skip');
  if(await skip.isVisible())await skip.click();
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.debugSetHour(10.25);
    s.debugObserve({x:20,y:2.44,z:14,tx:3,ty:1.6,tz:4.7});
  });
  await page.addStyleTag({content:'.w-hud,.w-overlay-host,.w-cinema,.w-touch,.w-radar,.w-map,.w-photo-overlay,.tgg-scene-card{visibility:hidden!important}'});
  await shot('01-original-side-boundary');
  const before=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.debugObserve();
    s.debugEnterVehicle('driver');
    s.debugDrive({x:12.2,z:10.28,heading:0,speed:1.5});
    return s.debugVehicleCameraFrame();
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await page.keyboard.down('w');
  // Capture the first street frame inside Chromium, before the extra driver
  // round trips can carry the accelerating car farther across the street.
  const crossed = await page.waitForFunction(()=>{
    const s=window.__TGG_WORLD__.session;
    if(s.debugPose().scene!=='scene-neighborhood')return false;
    return {frame:s.debugVehicleCameraFrame(),door:s.debugDoorStates().find(q=>q.id==='chester-garage-overhead'),drive:s.debugDriveState()};
  });
  await page.keyboard.up('w');
  const after=await crossed.jsonValue();
  assert(after.drive.z>11.85&&after.drive.z<16.5&&after.drive.canDrive,JSON.stringify(after.drive));
  assert(after.frame.far>=300&&after.frame.fog.far>=260,JSON.stringify(after.frame));
  const setCam=async([x,y,z,tx,ty,tz])=>page.evaluate(([x,y,z,tx,ty,tz])=>window.__TGG_WORLD__.session.debugObserve({x,y,z,tx,ty,tz}),[x,y,z,tx,ty,tz]);
  await setCam([20,2.44,14-CHESTER_HOUSE_SETBACK,3,1.6,4.7-CHESTER_HOUSE_SETBACK]);
  await shot('02-chester-side-boundary');
  await setCam([8,7.2,15.5,2,1.15,-8.7]);await shot('02a-chester-front-lawn-and-driveways');
  // Isolate the eastbound test from steering around parked traffic. QA stages
  // once in-lane; the car only advances using normal accelerator and braking.
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.debugObserve();
    s.debugDrive({x:19,z:11.95,heading:Math.PI/2,speed:0});
  });
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().x>=98);
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>Math.abs(window.__TGG_WORLD__.session.debugDriveState().speed)<.6);
  await page.keyboard.up('Space');
  const away=await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
  assert(away.x>=98 && away.x<162,'away from house but still in authored Chester');
  await setCam([away.x,3.2,away.z,4,1.6,1.8-CHESTER_HOUSE_SETBACK]);await shot('03-after-real-driving-looking-back');
  await setCam([145,10,22,5,2,2-CHESTER_HOUSE_SETBACK]);await shot('03-140m-look-back');
  await setCam([177,10,29,6,2,3-CHESTER_HOUSE_SETBACK]);await shot('04-170m-look-back');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'regular-save-sentinel');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({before,after,away,checks:['actual accelerator crossed scene boundary from staged car','low profile camera distances','real eastbound drive from staged x19 past x98','staged 140m and 170m camera views','unchanged regular save'],errors},null,2));
  console.log(JSON.stringify({before,after,errors},null,2));
} finally {await browser.close();}
