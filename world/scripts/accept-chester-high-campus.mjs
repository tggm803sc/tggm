import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_HIGH_CAMPUS as campus } from '../src/world/game/chester-high-campus.js';

const [address,out] = process.argv.slice(2);
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'chester-high-qa',name:'Jordan QA',careerId:'producer'}});
const base={...save,settings:{...save.settings,displayProfile:'mobile',sound:false},world:{
  ...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}
}};
const fixture=new Map(), regular='chester-high-normal-save-sentinel';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{...campus.approach,y:.06,heading:0},vehicle:null,seatId:null,
}),{getItem:k=>fixture.get(k),setItem:(k,v)=>fixture.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:880,height:500},storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:fixture.get(SAVE_KEY)},{name:SAVE_KEY,value:regular}
  ]}
]}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function shot(name){
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,'));
  await writeFile(out+'/'+name+'.png',Buffer.from(frame.split(',')[1],'base64'));
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'attached',timeout:70000});
  await resume.dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='neighborhood',null,{timeout:90000,polling:100});
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:65000});
  const initial=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(15);s.setTimeOfDay('day');
    return s.debugState.player;
  });
  assert.ok(Math.hypot(initial.x-campus.approach.x,initial.z-campus.approach.z)<.3,JSON.stringify(initial));
  const route=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    return {
      lobby:s.debugWalkProbe({x,z,heading:0,seconds:9.35,speed:2.6}),
      sideline:s.debugWalkProbe({x:794.7,z:100,heading:0,seconds:6.38,speed:2.6}),
      field:s.debugWalkProbe({x:784.8,z:116.7,heading:0,seconds:5.2,speed:2.6})
    };
  },campus.approach);
  assert.ok(route.lobby.z>102&&!route.lobby.blocked&&Math.abs(route.lobby.y-.14)<.022,JSON.stringify(route.lobby));
  assert.ok(route.sideline.z>115.6&&!route.sideline.blocked,JSON.stringify(route.sideline));
  assert.ok(route.field.z>129&&!route.field.blocked,JSON.stringify(route.field));
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),campus.exhibit);
  const board=page.getByText(/Read the Chester High campus board/i).first();
  await board.waitFor({state:'visible',timeout:22000});
  await page.keyboard.down('e');
  try{await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.045));}
  finally{await page.keyboard.up('e');}
  await page.getByText(/The Cyclone Field walkway branches right/i).first().waitFor({state:'visible',timeout:16000});
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:782,y:4.7,z:88.5,tx:783.6,ty:2.3,tz:101}));
  await shot('chester-high-visitor-drive-and-bus');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:787,y:3.8,z:88.4,tx:792,ty:1.5,tz:92.5}));
  await shot('chester-high-school-bus');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:790,y:9.7,z:115.7,tx:782,ty:1.8,tz:146}));
  await shot('cyclone-field-and-bleachers');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),regular);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({initial,route,regularSaveUntouched:true,errors},null,2));
}finally{await browser.close();}
