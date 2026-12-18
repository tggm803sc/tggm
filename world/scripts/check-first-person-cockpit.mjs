/** Production-game sanity check. Uses staging only to reach the car, then
 * delivers a standard Xbox Y edge through the real browser pad polling. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [url,out]=process.argv.slice(2);
assert.ok(url&&out,'usage: node scripts/check-first-person-cockpit.mjs <world url> <evidence dir>');
const entry=new URL(url);
assert.ok(entry.protocol==='http:'&&['127.0.0.1','localhost'].includes(entry.hostname),'Use a disposable loopback game.');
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
  // Boot into a disposable, legal I-77 Continue checkpoint. Loading the
  // whole Chester opening first doesn't exercise mirrors and needlessly
  // holds two city scenes in the browser process during this proof.
  const career=createCareerSave({profile:{id:'cockpit-proof',name:'Cockpit QA',careerId:'music-producer',cash:3000},stage:'chester',vehicleId:'family-sedan'}).save;
  career.world.entry.starterGaragePending=false;
  career.settings={...career.settings, sound:true, displayProfile:'performance'};
  const pose={x:9.8,z:192,heading:0};
  const starting=withWorldPosition(career,{version:1,sceneId:'scene-corridor',mode:'vehicle',player:{...pose,y:0},vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
  const data=new Map();
  assert.ok(writeSave(starting,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
  const raw=data.get(SAVE_KEY);
  assert.equal(typeof raw,'string');
  const context=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:1,serviceWorkers:'block',
   storageState:{cookies:[],origins:[{origin:entry.origin,localStorage:[
    {name:'tgg-world:saves:v1',value:raw},{name:'tgg-world:qa:family-house:saves:v1',value:raw},
   ]}]}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.__TGG_GEO__=false;
   window.__cockpitQaY=false;
   window.__cockpitQaYPolls=0;
   const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
   Object.defineProperty(buttons[3],'pressed',{get(){
    window.__cockpitQaYPolls++;
    return window.__cockpitQaY;
   }});
   Object.defineProperty(buttons[3],'value',{get(){return window.__cockpitQaY?1:0;}});
   const pad={connected:true,index:1,mapping:'standard',id:'Cockpit QA standard Xbox',axes:[0,0,0,0],buttons};
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[null,pad]});
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const press=locator=>phone?locator.tap():locator.click();
  const menuContinue=page.getByRole('button',{name:/^continue(?:\s|$)/i}).first();
  try { await press(menuContinue); }
  catch (error) {
   console.error('COCKPIT_MENU_FAILED',label,await page.locator('body').innerText().catch(()=>''),errors);
   throw error;
  }
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session);
  await page.locator('#world-loading').waitFor({state:'detached'});
  await page.evaluate(low=>{
   const session=window.__TGG_WORLD__.session;
   session.applyDisplayProfile(low?'mobile-low':'pc-high',{silent:true});
   session.debugSetHour(18);
  },phone);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  const setY=async value=>{
   const previous=await page.evaluate(y=>{window.__cockpitQaY=y;return window.__cockpitQaYPolls;},value);
   // Wait for the controller to sample that state, not for a fixed-duration
   // tap that a slow software renderer can entirely miss.
   await page.waitForFunction(count=>window.__cockpitQaYPolls>count,previous,{timeout:15000});
  };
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
  if(process.env.TGG_QA_SKIP_SCREENSHOTS!=='1') await page.screenshot({path:join(out,label+'-cockpit.png')});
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
  await setY(true);
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugCockpitMirrors().active);
  const chase=await snapshot();
  assert.deepEqual(chase.targets,[]);
  assert.deepEqual(await pixels(),[]);
  assert.deepEqual(errors,[]);
  report.push({label,viewport,live,scenePixels,radio,chase,errors});
  console.log('COCKPIT_PASS',label,JSON.stringify({live,scenePixels,radio,chase}));
  await context.close();
 }
 await writeFile(join(out,'cockpit-mirrors.json'),JSON.stringify(report,null,2));
 console.log('COCKPIT_MIRRORS_WEBGL',JSON.stringify(report));
}finally{await browser.close();}
