import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {railStopsIn} from '../src/world/game/passenger-rail.js';

const url=new URL(process.argv[2]),out=process.argv[3];
assert.equal(url.origin,'http://127.0.0.1:'+url.port,'Use a disposable loopback build');
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'passenger-rail-qa',name:'Rail Tester',cash:500,careerId:'producer'}});
const start=railStopsIn('scene-neighborhood')[0].pad;
const base={...save,settings:{...save.settings,displayProfile:'mobile',reducedMotion:true},world:{
  ...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false},
}};
const fixture=new Map(), regular='normal-career-isolation-sentinel';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{...start,x:start.x-3.15},vehicle:null,seatId:null,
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
const timeout={polling:120,timeout:95000};
const snap=()=>page.evaluate(()=>{const s=window.__TGG_WORLD__.session;return {rail:s.passengerRailState(),scene:s.sceneName,position:s.debugPosition,checkpoint:s.worldPosition()};});
const shot=async label=>{
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,'),'real rendered frame');
  await writeFile(out+'/'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
};
async function press(button) {
  await page.evaluate(idx=>{window.railButtons[idx]=1;window.__TGG_WORLD__.session.debugTick(.03);},button);
  await page.evaluate(idx=>{window.railButtons[idx]=0;window.__TGG_WORLD__.session.debugTick(.03);},button);
}
async function walkOffPlatform() {
  const walk=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session, p=s.debugPosition;
    return s.debugWalkProbe({x:p.x,z:p.z,heading:-Math.PI/2,seconds:1.25,speed:2.4});
  });
  assert.ok(!walk.blocked&&walk.x<(await snap()).position.x-2.8,JSON.stringify(walk));
  return walk;
}
async function phase(name) {
  await page.waitForFunction(name=>window.__TGG_WORLD__?.session?.passengerRailState().ride?.phase===name,name,timeout);
}
try {
  await page.addInitScript(()=>{
    window.railButtons=Array(17).fill(0);
    window.railPad=false;
    Object.defineProperty(navigator,'getGamepads',{value:()=>window.railPad?[{
      id:'Xbox rail QA',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:window.railButtons.map(value=>({value,pressed:!!value,touched:!!value})),
    }]:[]});
    window.__TGG_GEO__=false;
  });
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'attached',timeout:70000});
  await resume.dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood',null,timeout);
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:60000});
  console.log('Continued isolated Chester career');
  const platform=(await snap()).rail.stops[0].pad;
  const approach=await page.evaluate(p=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(13);
    s.debugTeleport(p.x-3,p.z,Math.PI/2);
    return s.debugWalkProbe({x:p.x-3,z:p.z,heading:Math.PI/2,seconds:1.3,speed:2.4});
  },platform);
  assert.ok(!approach.blocked&&Math.abs(approach.x-platform.x)<1,'walk from depot into boarding area');
  await page.evaluate(p=>window.__TGG_WORLD__.session.debugTeleport(p.x,p.z,Math.PI/2),platform);
  await page.getByText(/Board train/).first().waitFor({state:'visible'});
  await shot('chester-platform');
  await page.keyboard.down('e');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.03));
  await page.keyboard.up('e');
  await phase('moving');
  console.log('Boarded Chester with keyboard E and started moving');
  const before=(await snap()).rail.ride;
  await page.waitForFunction(m=>window.__TGG_WORLD__.session.passengerRailState().ride?.metres>m+1,before.metres,timeout);
  await shot('carolina-link-interior');
  await page.evaluate(()=>{window.railPad=true;});
  await press(1);
  const queued=await snap();
  assert.equal(queued.rail.ride.exitQueued,true);
  assert.equal(queued.scene,'neighborhood');
  assert.equal(queued.checkpoint.sceneId,'scene-neighborhood');
  assert.ok(Math.abs(queued.checkpoint.player.z-platform.z)<.02);
  // Accelerate ONLY the remaining timetable to keep this check fast under
  // SwiftShader; the seat view and movement were observed on real frames.
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<300&&s.passengerRailState().ride;i++) s.debugTick(.1);
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='corridor',null,timeout);
  const exits=[];
  let arrived=await snap();
  assert.equal(arrived.rail.ride,null);
  assert.ok(Math.abs(arrived.position.z-railStopsIn('scene-corridor')[0].pad.z)<.2);
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;for(let n=0;n<25;n++)s.debugTick(.1);});
  await page.getByText(/Board train/).first().waitFor({state:'visible'});
  exits.push(await walkOffPlatform());
  console.log('Released at Rock Hill on solid walkable ground');
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session,p=s.debugPosition;s.debugObserve({x:p.x-5,y:3,z:p.z-3,tx:p.x+1,ty:1.35,tz:p.z});});
  await shot('rock-hill-platform');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await press(2);
  await phase('moving');
  assert.equal((await snap()).rail.ride.to,2);
  await press(1);
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<350&&s.passengerRailState().ride;i++) s.debugTick(.1);
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='district',null,timeout);
  arrived=await snap();
  assert.equal(arrived.rail.ride,null);
  assert.ok(Math.abs(arrived.position.z-railStopsIn('scene-district')[0].pad.z)<.2);
  exits.push(await walkOffPlatform());
  console.log('Released at Charlotte South End on solid walkable ground');
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;for(let n=0;n<25;n++)s.debugTick(.1);});
  await press(2);
  await phase('moving');
  assert.equal((await snap()).rail.ride.to,3);
  assert.match(await page.locator('.w-passenger-rail-status').innerText(),/City Lynx/);
  await shot('city-lynx-interior');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    for(let i=0;i<235&&s.passengerRailState().ride;i++) s.debugTick(.1);
  });
  const uptown=await snap();
  assert.equal(uptown.rail.ride,null);
  assert.ok(Math.abs(uptown.position.z-railStopsIn('scene-district')[1].pad.z)<.2);
  exits.push(await walkOffPlatform());
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session,p=s.debugPosition;s.debugObserve({x:p.x-5,y:3,z:p.z-3,tx:p.x+1,ty:1.35,tz:p.z});});
  await shot('charlotte-uptown-platform');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({approach,exits,queued,uptown,errors,regularSaveUntouched:true},null,2));
  console.log('Keyboard E and Xbox X/B verified from Chester through Rock Hill, South End and Uptown');
} catch(error) {
  console.error(await snap().catch(()=>null));
  console.error('Page errors:',errors);
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,1800));
  throw error;
} finally {
  await browser.close();
}
