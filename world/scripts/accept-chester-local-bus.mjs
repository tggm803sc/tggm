import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave, readSaveSlots } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_BUS_STOPS } from '../src/world/game/chester-bus-service.js';

const [address, out] = process.argv.slice(2);
const url = new URL(address);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1','use a disposable loopback preview');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1', sentinel='ordinary save must not be written';
const initial = createCareerSave({ profile:{id:'chester-bus-qa',name:'Jordan QA',cash:22,careerId:'producer'} }).save;
const career={...initial,settings:{...initial.settings,displayProfile:'mobile',reducedMotion:true,sound:false},
  world:{...initial.world,entry:{...initial.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const saved=new Map();
const write=writeSave(withWorldPosition(career,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:37.8,z:18.43,y:.06,heading:Math.PI},vehicle:null,seatId:null,
}),{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)});
assert.equal(write.ok,true);
const cashBefore=write.save.profile.cash;
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:343,height:610},deviceScaleFactor:1,reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:qaKey,value:saved.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
page.setDefaultTimeout(65000);
await page.addInitScript(()=>{
  window.testPadButtons = [];
  const buttons = () => [...Array(17)].map((_,i)=>({
    pressed:window.testPadButtons.includes(i),value:window.testPadButtons.includes(i)?1:0,touched:false,
  }));
  Object.defineProperty(navigator,'getGamepads',{value:()=>[{index:0,mapping:'standard',connected:true,
    buttons:buttons(),axes:[0,0,0,0],id:'QA Xbox',timestamp:performance.now()}]});
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/shader|webglprogram/i.test(m.text()))errors.push(m.text());});
const readCash=async()=>{
  const raw=await page.evaluate(key=>localStorage.getItem(key),qaKey);
  const value=readSaveSlots({getItem:k=>k===SAVE_KEY?raw:null});
  return value.saves[0]?.profile?.cash;
};
const sample=()=>page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session;
  return { bus:s.debugChesterBus(), pose:s.debugPose(), graphics:s.graphics().profile,
    body:s.debugBody(), prompt:document.querySelector('.w-prompt-label')?.textContent,
    stopLine:document.querySelector('.w-local-bus-status__stop')?.textContent };
});
const pressUntil=async(index,observed)=>{
  await page.evaluate(button=>{window.testPadButtons=[button];},index);
  try { await page.waitForFunction(observed,null,{polling:125,timeout:25000}); }
  finally { await page.evaluate(()=>{window.testPadButtons=[];}); }
};
try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.atStop,null,{polling:160,timeout:45000});
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');
    s.skipCinematic?.();
    // Stage on the actual sidewalk in a newly attached free-roam scene so
    // shader compilation at Continue cannot consume the first dwell window.
    s.enterScene('scene-neighborhood',{spawn:{x,z,heading:Math.PI}});
    s.debugTeleport(x,z,Math.PI);
  },CHESTER_BUS_STOPS[0].curb);
  await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Board Chester Local') &&
    window.__TGG_WORLD__?.session?.debugChesterBus()?.dwell>3,null,{polling:130,timeout:45000});
  const before=await sample();
  console.log('Reached physical Main & 7th curb:',before.prompt);
  assert.equal(before.pose.scene,'scene-neighborhood');
  assert.match(before.prompt,/X/);
  await pressUntil(2,()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.role==='passenger');
  assert.equal(await readCash(),cashBefore-2);
  console.log('Boarded with Xbox X and paid $2');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.speed>1,null,{polling:130,timeout:45000});
  await pressUntil(1,()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.request);
  const aboard=await sample();
  assert.equal(aboard.bus.role,'passenger');
  assert.equal(aboard.pose.scene,before.pose.scene);
  assert.match(aboard.stopLine,/Next: Chester Counter/);
  assert.equal(aboard.body.visible,false);
  assert.equal(aboard.graphics,'mobile-low');
  assert.notEqual(aboard.bus.x,before.bus.x);
  const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(png?.startsWith('data:image/png;base64,'));
  const buffer=Buffer.from(png.split(',')[1],'base64');
  assert.ok(buffer.length>7000,'interior must produce a nonblank canvas');
  await writeFile(out+'/chester-local-window.png',buffer);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.role===null,null,{polling:160,timeout:85000});
  const landed=await sample();
  console.log('Xbox B unloaded at',landed.bus.stop.name);
  assert.equal(landed.pose.scene,'scene-neighborhood');
  assert.equal(landed.bus.stop.id,'chester-counter');
  assert.equal(landed.body.visible,true);
  assert.ok(Math.hypot(landed.pose.player.x-landed.bus.curb.x,landed.pose.player.z-landed.bus.curb.z)<.6);
  assert.equal(await readCash(),cashBefore-2);
  // Use the keyboard at the second physical stop to start a paid job. B
  // while moving queues an exit instead of putting the player on Main St.
  await page.keyboard.press('g');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.role==='driver',null,{polling:150,timeout:18000});
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.speed>1,null,{polling:150,timeout:20000});
  await pressUntil(1,()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.request);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterBus()?.role===null,null,{polling:150,timeout:85000});
  await page.keyboard.up('w');
  const driver=await sample();
  assert.equal(driver.bus.stop.id,'west-main');
  assert.equal(await readCash(),cashBefore-2+12);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  await writeFile(out+'/receipt.json',JSON.stringify({before,aboard,landed,driver,errors},null,2));
  console.log('PASS: Xbox X/B passenger boarding and curb exit; fare persisted once; physical guided driver stop and pay');
} catch (error) {
  console.error('Last visible state:',await sample().catch(()=>null),errors);
  throw error;
} finally {
  await browser.close();
}
