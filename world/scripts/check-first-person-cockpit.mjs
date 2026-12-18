/** Production-game sanity check. Uses staging only to reach the car, then
 * delivers a standard Xbox Y edge through the real browser pad polling. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [url,out]=process.argv.slice(2);
assert.ok(url&&out,'usage: node scripts/check-first-person-cockpit.mjs <world url> <evidence dir>');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
 ...(process.env.TGG_CHROMIUM_PATH?{executablePath:process.env.TGG_CHROMIUM_PATH}:{}),
 ignoreDefaultArgs:['--disable-dev-shm-usage'],
 args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const report=[];
try{
 for(const [label,viewport] of [['desktop',{width:1280,height:800}],['portrait',{width:390,height:844}]]){
  const phone=label==='portrait';
  const page=await browser.newPage({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.__cockpitQaY=false;
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[
    null,{connected:true,mapping:'standard',id:'Cockpit QA standard Xbox',axes:[0,0,0,0],
     buttons:Array.from({length:16},(_,index)=>({pressed:index===3&&window.__cockpitQaY,value:index===3&&window.__cockpitQaY?1:0}))},
   ]});
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const press=locator=>phone?locator.tap():locator.click();
  await press(page.getByRole('button',{name:/^start a new life/i}).first());
  await page.getByLabel('Character name').first().fill('Cockpit QA');
  const next=()=>press(page.getByRole('button',{name:/^continue$/i}).first());
  await next();await press(page.locator('.w-card-choice').first());await next();await next();
  await press(page.locator('.w-card-choice').filter({hasText:'Music Producer'}));await next();
  await press(page.getByRole('button',{name:/^start career$/i}).first());
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await press(page.locator('.w-menu-entry:not(.is-disabled)').filter({hasText:'Meridian Horizon'}).first());
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session);
  await page.evaluate(low=>{
   const session=window.__TGG_WORLD__.session;
   session.applyDisplayProfile(low?'mobile-low':'pc-high',{silent:true});
   session.enterScene('scene-corridor');
   session.debugSetHour(18);
   session.debugEnterVehicle('driver');
   session.debugDrive({x:9.8,z:192,heading:0,speed:0});
  },phone);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const setY=value=>page.evaluate(y=>{window.__cockpitQaY=y;},value);
  await setY(true);
  await page.waitForFunction(expected=>{
   const result=window.__TGG_WORLD__.session.debugCockpitMirrors();
   return result.active&&!result.faulted&&result.targets.length===expected;
  },phone?1:3,{timeout:40000});
  const snapshot=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCockpitMirrors());
  const live=await snapshot();
  assert.deepEqual(live.targets,phone?['rear']:['rear','left','right']);
  assert.equal(live.insetDraws>0,phone,'only the narrow Horizon eye uses the tiny rear inset');
  const pixels=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCockpitMirrorPixels());
  const scenePixels=await pixels();
  assert.equal(scenePixels.length,live.targets.length);
  assert.ok(scenePixels.every(({contrast})=>contrast>8),'targets have real light and shade, not blank textures');
  assert.equal(new Set(scenePixels.map(row=>row.hash)).size,scenePixels.length,'wing views are independent');
  // Tune a real World Radio station through the normal controls. Verify the
  // live head unit follows the radio program, and fall back to no fake audio.
  await page.keyboard.press('r');
  await press(page.getByRole('button',{name:/I-77 Bass/}));
  await press(page.getByRole('button',{name:'Listen live',exact:true}));
  await press(page.getByRole('button',{name:'Close World Radio',exact:true}));
  await page.waitForFunction(()=>{
   const session=window.__TGG_WORLD__.session;
   const radio=session.worldRadio(),display=session.debugCockpitRadio();
   return radio.id==='i77-bass'&&radio.audible&&display?.station==='I-77 Bass'&&display.title===radio.title&&display.status==='LIVE';
  });
  const radio=await page.evaluate(()=>window.__TGG_WORLD__.session.debugCockpitRadio());
  await page.screenshot({path:join(out,label+'-cockpit.png')});
  // Same vehicle at a new actual stretch of I-77, not a new texture asset:
  // the rear world and every active mirror should repaint to different pixels.
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugDrive({x:9.8,z:310,heading:.18,speed:0}));
  const firstRear=scenePixels.find(row=>row.side==='rear').hash;
  await page.waitForFunction(hash=>{
   const rear=window.__TGG_WORLD__.session.debugCockpitMirrorPixels().find(row=>row.side==='rear');
   return rear?.contrast>8&&rear.hash!==hash;
  },firstRear,{polling:260});
  // Releasing Y does nothing; a second new edge restores chase and releases
  // every GPU target. A held button must not toggle back on the next frame.
  await page.waitForTimeout(280);
  assert.ok((await snapshot()).active);
  await setY(false);
  await page.waitForTimeout(200);
  await setY(true);
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugCockpitMirrors().active);
  const chase=await snapshot();
  assert.deepEqual(chase.targets,[]);
  assert.deepEqual(await pixels(),[]);
  assert.deepEqual(errors,[]);
  report.push({label,viewport,live,scenePixels,radio,chase,errors});
  await page.close();
 }
 await writeFile(join(out,'cockpit-mirrors.json'),JSON.stringify(report,null,2));
 console.log('COCKPIT_MIRRORS_WEBGL',JSON.stringify(report));
}finally{await browser.close();}
