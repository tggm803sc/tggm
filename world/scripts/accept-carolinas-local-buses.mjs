import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave, readSaveSlots } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CAROLINAS_LOCAL_BUSES } from '../src/world/game/carolinas-bus-routes.js';

const [address,out,only]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1','use the disposable loopback build');
await mkdir(out,{recursive:true});

const key='tgg-world:qa:family-house:saves:v1', sentinel='untouched-ordinary-carolinas-save';
const career=createCareerSave({profile:{id:'carolinas-bus-qa',name:'Jordan QA',cash:30,careerId:'producer'}}).save;
const fixture={...career,settings:{...career.settings,displayProfile:'mobile',sound:false,reducedMotion:true},
  world:{...career.world,entry:{...career.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const memory=new Map();
const seeded=withWorldPosition(fixture,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:37.8,z:18.43,y:.12,heading:Math.PI},vehicle:null,seatId:null});
assert.ok(writeSave(seeded,{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);

const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:343,height:610},deviceScaleFactor:1,reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:key,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
page.setDefaultTimeout(70000);
await page.addInitScript(()=>{
  window.busPad=[];
  window.busLook=0;
  Object.defineProperty(navigator,'getGamepads',{value:()=>[{index:0,mapping:'standard',connected:true,
    buttons:[...Array(17)].map((_,i)=>({pressed:window.busPad.includes(i),value:window.busPad.includes(i)?1:0,touched:false})),
    axes:[0,0,window.busLook,0],id:'QA Xbox',timestamp:performance.now()}]});
});
const errors=[], receipts=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/shader|webglprogram/i.test(m.text()))errors.push(m.text());});
const reader=async()=>{
  const raw=await page.evaluate(key=>localStorage.getItem(key),key);
  return readSaveSlots({getItem:k=>k===SAVE_KEY?raw:null}).saves[0];
};
const sample=()=>page.evaluate(()=>{
  const session=window.__TGG_WORLD__?.session;
  return session&&{pose:session.debugPose(),bus:session.debugLocalBus(),body:session.debugBody(),
    graphics:session.graphics().profile,prompt:document.querySelector('.w-prompt-label')?.textContent,
    serviceText:document.querySelector('.w-local-bus-status__stop')?.textContent,
    centerHidden:getComputedStyle(document.querySelector('.w-center-stack')).display==='none'};
});
const press=async index=>{
  await page.evaluate(i=>{window.busPad=[i];},index);
  await page.waitForTimeout(700);
  await page.evaluate(()=>{window.busPad=[];});
};
const step=(fn,data=null,t=100000)=>page.waitForFunction(fn,data,{polling:150,timeout:t});
try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await step(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-neighborhood');
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();});
  const routes=CAROLINAS_LOCAL_BUSES.filter(route=>!only||route.id===only);
  assert.ok(routes.length,'requested test route is unknown');
  for (const route of routes) {
    const starting=route.stops[0], next=route.stops[1];
    // QA positions the disposable career at the authored curb, not aboard.
    // From here normal controller actions drive the live transit transaction.
    await page.evaluate(({scene,curb})=>{
      const s=window.__TGG_WORLD__.session;
      s.enterScene(scene);
      s.debugSetHour(14.3);
      s.debugTeleport(curb.x,curb.z,0);
    },{scene:route.scene,curb:starting.curb});
    await step(label=>document.querySelector('.w-prompt-label')?.textContent?.includes('Board '+label),route.label,50000);
    const prior=await sample(), before=await reader();
    assert.equal(prior.pose.scene,route.scene);
    assert.match(prior.prompt,/\[X\]/);
    await press(2);
    await step(()=>window.__TGG_WORLD__?.session?.debugLocalBus()?.role==='passenger');
    assert.equal((await reader()).profile.cash,before.profile.cash-2);
    await step(()=>window.__TGG_WORLD__?.session?.debugLocalBus()?.speed>1);
    await press(1);
    await step(()=>window.__TGG_WORLD__?.session?.debugLocalBus()?.request);
    const inside=await sample();
    assert.equal(inside.graphics,'mobile-low');
    assert.equal(inside.bus.role,'passenger');
    assert.equal(inside.pose.scene,route.scene);
    assert.equal(inside.body.visible,false);
    assert.equal(inside.bus.atStop,false);
    assert.equal(inside.centerHidden,true,'keep windshield clear');
    assert.match(inside.serviceText,new RegExp('Next: '+next.name));
    await page.evaluate(()=>{window.busLook=-.65;});
    await page.waitForTimeout(500);
    await page.evaluate(()=>{window.busLook=0;});
    const png=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(png?.startsWith('data:image/png;base64,'));
    const capture=Buffer.from(png.split(',')[1],'base64');
    assert.ok(capture.length>7000);
    await writeFile(out+'/'+route.id+'.png',capture);
    await step(()=>window.__TGG_WORLD__?.session?.debugLocalBus()?.role===null,null,125000);
    const after=await sample(), checkpoint=await reader();
    assert.equal(after.pose.scene,route.scene);
    assert.equal(after.bus.stop.id,next.id);
    assert.equal(after.body.visible,true);
    assert.equal(after.centerHidden,false,'normal walking HUD returns');
    assert.ok(Math.hypot(after.pose.player.x-next.curb.x,after.pose.player.z-next.curb.z)<.5);
    assert.equal(checkpoint.profile.cash,before.profile.cash-2);
    assert.equal(checkpoint.world.position.sceneId,route.scene);
    assert.ok(Math.hypot(checkpoint.world.position.player.x-next.curb.x,checkpoint.world.position.player.z-next.curb.z)<.5);
    receipts.push({route:route.id,prior,inside,after});
    console.log('PASS',route.label,starting.name,'→',next.name,'actual Xbox X/B, $2, persisted curb');
  }
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify({receipts,errors},null,2));
} catch(error) {
  console.error(await sample().catch(()=>null),errors);
  throw error;
} finally {
  await browser.close();
}
