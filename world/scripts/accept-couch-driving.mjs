import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address),profileId='couch-driving-solo-sentinel';
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='untouched-couch-driving-regular-slot';
let save=skipMovingDay(createCareerSave({profile:{id:profileId,name:'Driving Couch QA',careerId:'producer',cash:137}}).save).save;
save.settings={...save.settings,sound:false,profile:'mobile-low',reducedMotion:true};
save=withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:2.85,z:8.95,y:0,heading:0},vehicle:null,seatId:null});
const store=new Map();
assert.ok(writeSave(save,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}).ok);
const envelope=store.get(SAVE_KEY);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const ctx=await browser.newContext({viewport:{width:1080,height:675},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:envelope},{name:SAVE_KEY,value:sentinel}]}]}});
  const errors=[],external=[],roomRequests=[];
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.pathname.startsWith('/__tgg/coop'))roomRequests.push(u.pathname);
    if(u.origin===url.origin||['blob:','data:'].includes(u.protocol))return r.continue();
    external.push(u.origin);return r.abort();
  });
  await ctx.addInitScript(()=>{
    window.practicePad={index:0,id:'Couch driving Xbox fixture',mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.practicePad.connected?window.practicePad:null]});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(38000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGLProgram: Shader Error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
  const room=page.getByRole('region',{name:'Couch Crew',exact:true});
  const state=()=>room.evaluate(el=>el.couchSnapshot().driving);
  const button=(i,value)=>page.evaluate(([i,value])=>{
    window.practicePad.buttons[i]={pressed:value>0,value,touched:value>0};
  },[i,value]);
  const moveSeat=(index,predicateName,x)=>page.waitForFunction(({index,predicateName,x})=>{
    const row=document.querySelector('.w-couch').couchSnapshot().driving[index];
    if(predicateName==='faster')return row.speed>x;
    if(predicateName==='slower')return row.speed<x;
    if(predicateName==='atRest')return Math.abs(row.speed)<.015;
  },{index,predicateName,x});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Game Modes/}).press('Enter');
  await page.getByRole('button',{name:'Couch Crew',exact:true}).press('Enter');
  await room.getByLabel('Mode').selectOption('driving');
  await room.getByRole('button',{name:'Start Couch Crew'}).press('Enter');
  await page.waitForFunction(()=>document.querySelector('.w-couch-canvas')?.dataset.renderedSeats==='2',null,{timeout:90_000});
  await page.waitForFunction(()=>document.querySelector('.w-couch').couchSnapshot().passes>0&&
    document.querySelector('.w-couch').couchSnapshot().driving.every(row=>row.armed));
  await room.getByText(/Two practice lanes/).waitFor();
  assert.equal(await room.locator('canvas').count(),1);
  const canvasHandle=await room.locator('canvas').elementHandle();
  const initial=await state();
  assert.deepEqual(initial.map(row=>row.model),['family-sedan','suv']);
  assert.equal(new Set(initial.map(row=>row.mesh)).size,2);
  assert.equal(new Set(initial.map(row=>row.view)).size,2);
  assert.equal(initial[0].brakeDiscs.filter(name=>name==='horizon-vented-brake-rotor').length,4);
  assert.equal(initial[1].brakeDiscs.filter(name=>name.endsWith('-disc')).length,4);

  await page.keyboard.down('w');
  await button(7,1);
  await page.waitForFunction(previous=>document.querySelector('.w-couch').couchSnapshot().driving.every((row,index)=>
    row.x>previous[index].x+.9&&row.speed>1&&row.wheelSpin>0),initial);
  const forward=await state();
  assert.ok(Math.abs(forward[0].z-initial[0].z)<.12&&Math.abs(forward[1].z-initial[1].z)<.12);
  await page.screenshot({path:out+'/couch-native-horizon-summit.png'});
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await moveSeat(0,'atRest',0);
  assert.equal((await state())[0].brake,1);
  assert.ok((await state())[1].speed>1,'P1 service brake must not stop P2');
  await page.keyboard.up('Space');
  console.log('PASS two native chassis and cameras: keyboard Horizon + controller Summit moved together, spun wheels, independent brake');

  await page.evaluate(()=>{window.practicePad.connected=false;});
  await room.getByText('Reconnect original controller',{exact:true}).waitFor();
  await moveSeat(1,'atRest',0);
  const disconnected=await state();
  assert.equal(disconnected[1].brake,1);
  await page.evaluate(()=>{window.practicePad.connected=true;}); // RT deliberately still held
  await room.getByText('Release controls to resume',{exact:true}).waitFor();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  let resumed=await state();
  assert.equal(resumed[1].armed,false);
  assert.ok(Math.abs(resumed[1].x-disconnected[1].x)<.05);
  assert.equal(resumed[1].speed,0);
  await button(7,0);
  await page.waitForFunction(()=>document.querySelector('.w-couch').couchSnapshot().driving[1].armed);
  await page.keyboard.down('s');
  await button(6,1);
  const reverseFrom=await state();
  await page.waitForFunction(previous=>document.querySelector('.w-couch').couchSnapshot().driving.every((row,index)=>
    row.x<previous[index].x-.5&&row.speed<-.5),reverseFrom);
  await page.keyboard.up('s');
  await button(6,0);
  console.log('PASS controller loss stops its car, reconnect stays stopped until neutral, both cars reverse independently');

  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().waitFor();
  assert.equal(await room.count(),0);
  assert.equal(await canvasHandle.evaluate(node=>node.isConnected),false);
  assert.deepEqual(await page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),[SAVE_KEY,qaKey]),[sentinel,envelope]);
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
  await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__.session?.playerIdentity?.status==='licensed',
    profileId,{timeout:95_000});
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),137);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(roomRequests,[]);
  await writeFile(out+'/couch-driving-proof.json',JSON.stringify({
    modes:['separate local Chester practice lanes'],oneCanvas:true,twoActualNativeCameras:true,
    ownedOnlyInSession:['family-sedan','suv'],visibleDiscs:initial.map(row=>row.brakeDiscs.length),
    simultaneousIndependentKeyboardAndXbox:true,independentBrake:true,disconnectBrakedOnlyOriginalSeat:true,
    stuckThrottleRejectedUntilNeutral:true,simultaneousReverse:true,couchCanvasDestroyed:true,
    byteExactSaveEnvelopesBeforeContinue:true,ordinarySoloContinue:true,external,roomRequests,errors
  },null,2));
  console.log('PASS destroyed practice renderer, both save envelopes unchanged, ordinary Continue restored solo');
}finally{await browser.close();}
