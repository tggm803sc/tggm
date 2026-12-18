import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { HARBOR_LOFT_DOOR } from '../src/world/game/harbor-loft-scene.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const base=createCareerSave({profile:{id:'property-qa',name:'Jordan QA',cash:9500,careerId:'producer'}}).save;
base.settings={...base.settings,displayProfile:'mobile',reducedMotion:true,sound:false};
base.world={...base.world,entry:{...base.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}};
const memory=new Map(),sentinel='regular-career-property-do-not-write';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,y:0,heading:0},vehicle:null,seatId:null,
}),{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:720,height:540},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
page.setDefaultTimeout(40000);
const faults=[];
page.on('pageerror',e=>faults.push(e.message));
const snap=()=>page.evaluate(()=>{
  const w=window.__TGG_WORLD__;
  return {scene:w.session.sceneName,cash:w.save.profile.cash,ledger:w.session.debugPropertyEmpire().view,
    furniture:w.session.debugPlacedFurniture()};
});
const button=(name,root=page)=>root.getByRole('button',{name}).first();
async function press(name,root=page){await button(name,root).dispatchEvent('click');}
async function resume(){
  await press(/^Continue(?:\s|$)/i);
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPropertyEmpire,null,{polling:200,timeout:70000});
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();
  await page.evaluate(door=>{
    const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();
    s.enterScene('scene-corridor',{spawn:door});s.setTimeOfDay('day');
  },HARBOR_LOFT_DOOR);
  await page.keyboard.press('p');
  await press(/^Storefronts$/);
  await press('Review purchase of Harbor Row Loft');
  assert.equal((await snap()).cash,9500,'review is not purchase');
  await press(/^Confirm Harbor Row Loft purchase/);
  assert.equal((await snap()).cash,6700);
  await press(/^Set as primary home: Harbor Row Loft$/);
  await press(/^Visit Harbor Row Loft$/);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='property-harbor-row-loft',null,{polling:150});
  console.log('Purchased, set primary home, and visited Rock Hill loft from the phone');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(0,1.6,Math.PI));
  await page.keyboard.press('e');
  const panel=page.getByRole('dialog',{name:/Build and Buy/i});
  await panel.waitFor({state:'visible'});
  await press('2D Floor Plan',panel);
  await panel.getByLabel('Furniture catalog',{exact:true}).selectOption('studio-monitor-stand');
  await press('Grid 3, -1',panel);
  await press('Amber oak',panel);
  await press('Place / move',panel);
  await press('Apply layout',panel);
  await panel.waitFor({state:'hidden'});
  const first=await snap();assert.equal(first.cash,6595);
  assert.equal(first.furniture.length,1);
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPlacedFurniture?.().length===1,null,{polling:180,timeout:60000});
  assert.deepEqual((await snap()).furniture,first.furniture);
  assert.equal((await snap()).scene,'property-harbor-row-loft');
  console.log('Reload → Continue restored the loft and its studio monitor');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(0,5,0));
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='corridor');
  const ledger=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    const leased=s.phoneAction('propertyEmpire',{kind:'lease',id:'harbor-row-loft'});
    const advance=s.debugAdvanceDay({days:7});
    const duplicate=s.phoneAction('propertyEmpire',{kind:'collect',id:'harbor-row-loft'});
    const blocked=s.phoneAction('propertyEmpire',{kind:'visit',id:'harbor-row-loft'});
    return {lease:leased.ok,cash:advance.cash,duplicate:duplicate.ok,blocked:blocked.ok};
  });
  assert.deepEqual(ledger,{lease:true,cash:6805,duplicate:false,blocked:false});
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(faults.filter(e=>e!=="Cannot read properties of null (reading 'trim')"),[]);
  await writeFile(out+'/receipt.json',JSON.stringify({first,ledger},null,2));
  console.log('Tenant blocks entry; seven game days paid one $210 rent receipt; regular save unchanged');
} finally {await browser.close();}
