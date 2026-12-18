/** Real game / disposable save fixture. Only actor approach and time are staged. */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readActivities } from '../src/world/life/city-activities.js';

const url=new URL(process.argv[2]);
assert.equal(url.hostname,'127.0.0.1');
const untouched='do-not-modify-ordinary-career-chester-shop';
const start=createCareerSave({profile:{id:'chester-shops-browser',name:'Jordan Shop QA',cash:1200,careerId:'producer'}}).save;
start.world.hour=12;
const checked=withWorldPosition(start,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:37.8,z:34.84,y:0,heading:0},vehicle:null,seatId:null});
const mem=new Map();
assert(writeSave(checked,{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const context=await browser.newContext({viewport:{width:810,height:520},reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:untouched}]}]}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
  await context.addInitScript(()=>{
    const buttons=Array.from({length:16},()=>({pressed:false,touched:false,value:0}));
    window.__shopPad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__shopPad]});
  });
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(75000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterWalkInShops().length===2);
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    session.skipCinematic?.();
    session.applyProfile('mobile-low');
    session.debugSetHour(12);
  });
  const read=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterWalkInShops());
  const pose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  const wallet=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const site=id=>read().then(shops=>shops.find(shop=>shop.id===id));
  const stage=(x,z)=>page.evaluate(({x,z})=>{
    const session=window.__TGG_WORLD__.session;
    session.debugSetCamera({yaw:0});
    session.debugTeleport(x,z,0);
    session.debugFace(0);
  },{x,z});
  const prompt=page.locator('.w-prompt:not(.hidden)');
  const pressPad=(index,pressed)=>page.evaluate(({index,pressed})=>{
    const button=window.__shopPad.buttons[index];
    button.pressed=pressed;button.value=Number(pressed);
  },{index,pressed});
  const waitOpen=id=>page.waitForFunction(id=>window.__TGG_WORLD__.session.debugChesterWalkInShops().find(s=>s.id===id)?.open>.94,id);
  const walk=async(key,axis,target,more)=>{
    await page.keyboard.down(key);
    try{await page.waitForFunction(({axis,target,more})=>{
      const value=window.__TGG_WORLD__.session.debugPose().player[axis];
      return more?value>=target:value<=target;
    },{axis,target,more},{polling:125,timeout:30000});}
    catch(error){throw new Error('walking '+key+' toward '+axis+' '+target+' from '+JSON.stringify(await pose()),{cause:error});}
    finally{await page.keyboard.up(key);}
  };
  const checkNoTeleport=(before,after)=>assert(Math.hypot(before.player.x-after.player.x,before.player.z-after.player.z)<.3);
  const recordsScene='scene-chester-second-spin';
  const architecture=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture());
  const face=yaw=>page.evaluate(yaw=>window.__TGG_WORLD__.session.debugFace(yaw),yaw);
  const record=(await architecture()).outdoors.recordsDoor;
  assert.equal(await site('second-spin'),undefined,'No competing same-scene Records door');
  await stage(record.x,record.z-.64);
  await prompt.getByText(/Enter Second Spin Records/).waitFor();
  const before=await pose();
  const waitScene=scene=>page.waitForFunction(scene=>window.__TGG_WORLD__.session.debugPose().scene===scene,scene);
  await pressPad(2,true);
  try{await waitScene(recordsScene);}finally{await pressPad(2,false);}
  const inside=(await architecture()).interior;
  await face(0);
  await walk('s','z',inside.activity.z+.68,false);
  await prompt.getByText(/Browse the Second Spin record crates/).waitFor();
  const old=await wallet();
  await page.keyboard.press('e');
  await page.getByRole('button',{name:/Carolina Night Shift/}).click();
  assert.equal((await wallet()).profile.cash,old.profile.cash,'Crates are free to browse');
  await walk('w','z',inside.service.z-.16,true);
  await face(-Math.PI/2);
  await walk('w','x',inside.service.x+.49,false);
  await prompt.getByText(/Check out a record at the counter/).waitFor();
  await pressPad(0,true);
  try{await page.getByRole('button',{name:'Cancel · pay nothing'}).waitFor();}finally{await pressPad(0,false);}
  await page.getByRole('button',{name:'Cancel · pay nothing'}).click();
  assert.equal((await wallet()).profile.cash,old.profile.cash);
  assert.equal(readActivities(await wallet()).count,readActivities(old).count);
  await prompt.click();
  await page.getByRole('button',{name:'Confirm · $18'}).click();
  const paid=await wallet();
  assert.equal(paid.profile.cash,old.profile.cash-18);
  assert.equal(readActivities(paid).count,readActivities(old).count+1);
  assert.equal(readActivities(paid).last.id,'record-store');
  await face(Math.PI/2);
  await walk('w','x',inside.door.x-.22,true);
  await face(0);
  await walk('w','z',inside.door.z-.40,true);
  await prompt.getByText(/Return to Chester street/).waitFor();
  await prompt.click();
  await waitScene(before.scene);
  checkNoTeleport(before,await pose());
  console.log('PASS Xbox X used the canonical Second Spin entrance; free browsing, counter Cancel, and one confirmed game charge survived its street round trip');

  const diner=await site('chester-counter');
  await stage(diner.door.x,diner.door.z-.83);
  await prompt.getByText(/Open The Chester Counter door/).waitFor();
  const dinerBefore=await pose();
  await prompt.click();
  await waitOpen(diner.id);
  checkNoTeleport(dinerBefore,await pose());
  await walk('w','z',diner.door.z+1.22,true);
  assert.equal((await pose()).scene,dinerBefore.scene);
  // Lock entry after hours without trapping the occupant already inside.
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(21));
  await walk('s','z',diner.door.z-.43,false);
  await prompt.getByText(/Closed · The Chester Counter/).waitFor();
  assert.equal(await prompt.getAttribute('data-kind'),'guide');
  console.log('PASS pointer opened the Chester Counter and a visitor could walk out after closing');

  const hardware=await site('eastside-hardware');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(12));
  await stage(hardware.door.x,hardware.door.z-.83);
  await prompt.getByText(/Open Eastside Hardware door/).waitFor();
  assert.equal((await site('eastside-hardware')).open,0);
  const hardwareBefore=await pose();
  await page.keyboard.press('e');
  await waitOpen(hardware.id);
  checkNoTeleport(hardwareBefore,await pose());
  await walk('w','z',hardware.service.z-.53,true);
  await prompt.getByText(/Pick up supplies at the hardware counter/).waitFor();
  const hardwareCash=(await wallet()).profile.cash;
  await prompt.click();
  await page.getByRole('button',{name:'Cancel · pay nothing'}).click();
  assert.equal((await wallet()).profile.cash,hardwareCash);
  await prompt.click();
  await page.getByRole('button',{name:'Confirm · $16'}).click();
  const stocked=await wallet();
  assert.equal(stocked.profile.cash,hardwareCash-16);
  assert.equal(readActivities(stocked).last.id,'hardware-store');
  assert.equal(readActivities(stocked).last.minutes,35);
  assert.equal((await pose()).scene,hardwareBefore.scene);
  console.log('PASS physical Eastside Hardware doorway, on-foot counter, zero-cost Cancel and one $16 order');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),untouched);
  assert.deepEqual(errors,[]);
  if(process.argv[3]){
    await stage(hardware.door.x,hardware.door.z-2.55);
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetCamera({pitch:.10,distance:3.0}));
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert(png?.startsWith('data:image/png;base64,'));
    await writeFile(process.argv[3],Buffer.from(png.split(',')[1],'base64'));
  }
  console.log(JSON.stringify({recordsXboxX:true,recordsPhysicalEntryAndCrate:true,Aact:true,pointerCancelAndPay:true,
    dinerPointerEntry:true,dinerAfterHoursExit:true,hardwareKeyboardEntry:true,hardwareCancelAndPay:true,regularSaveUntouched:true}));
}finally{await browser.close();}
