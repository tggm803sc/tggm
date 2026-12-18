import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_PARK_GATE } from '../src/world/game/chester-saluda-park-link.js';
import { CHESTER_STATE_PARK_SPAWN } from '../src/world/game/chester-state-park.js';
import { CHESTER_ARCH_RECORDS,CHESTER_ARCH_STUDIO } from '../src/world/game/chester-architecture-interiors.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const before=createCareerSave({profile:{id:'architecture-qa',name:'Jordan QA',cash:950,careerId:'producer'}}).save;
const career={...before,settings:{...before.settings,displayProfile:'mobile',reducedMotion:true,sound:false},
  world:{...before.world,entry:{...before.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const saved=new Map(),sentinel='fake-regular-career-chester-architecture-untouched';
assert.ok(writeSave(withWorldPosition(career,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:37.8,z:18.43,y:.06,heading:0},vehicle:null,seatId:null,
}),{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:390,height:640},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:saved.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const errors=[],receipts=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/shader|webglprogram/i.test(m.text()))errors.push(m.text());});
page.setDefaultTimeout(55000);
const ready=(id)=>page.waitForFunction(x=>window.__TGG_WORLD__?.session?.debugPose().scene===x,id,{polling:180,timeout:70000});
const waitPrompt=t=>page.waitForFunction(x=>document.querySelector('.w-prompt-label')?.textContent?.toLowerCase().includes(x.toLowerCase()),t,{polling:130});
const move=p=>page.evaluate(v=>window.__TGG_WORLD__.session.debugTeleport(v.x,v.z,v.heading??0),p);
const interact=()=>page.keyboard.press('e');
async function capture(label){
  const data=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {pose:s.debugPose(),profile:s.graphics().profile,architecture:s.debugChesterArchitecture(),
      park:s.debugChesterCity().park,frame:s.captureFrame()};
  });
  assert.equal(data.profile,'mobile-low');
  assert.ok(data.frame?.startsWith('data:image/png;base64,'),'live renderer must produce a real frame');
  const buf=Buffer.from(data.frame.split(',')[1],'base64');
  assert.ok(buf.length>9000,'refuse a blank / HUD-only frame');
  delete data.frame;await writeFile(out+'/'+label+'.png',buf);
  receipts.push({label,...data});console.log(label,data.pose.scene,buf.length);
  return data;
}
async function walkIn(label,id,point){
  await move(point);
  await waitPrompt('Enter '+label);
  await interact();
  await ready(id);
  const current=await capture(label.toLowerCase().replace(/[^a-z0-9]+/g,'-'));
  const room=current.architecture.interior;
  assert.ok(room);
  await move(room.activity);
  await waitPrompt(room.id==='studio'?'Studio 808 console':'Browse the Second Spin');
  if(room.id==='records'){
    await interact();
    const crate=page.getByRole('button',{name:/Carolina Night Shift/i});
    await crate.click();
  }
  await move(room.door);
  await waitPrompt('Return to Chester street');
  await interact();
  await ready('scene-neighborhood');
  const back=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player);
  assert.ok(Math.hypot(back.x-point.x,back.z-point.z)<.4);
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  console.log('Resuming disposable QA career');
  await ready('scene-neighborhood');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(14.3);
  });
  const data=await capture('01-second-spin-and-main');
  const {recordsDoor,studioDoor,downtown,bypass,residential}=data.architecture.outdoors;
  assert.ok(downtown.storefronts>=8&&downtown.parked>=4);
  assert.equal(bypass.garageBays,3);
  assert.ok(residential.lots>=8);
  await walkIn('Second Spin Records',CHESTER_ARCH_RECORDS,recordsDoor);
  // A signed facade is physically reached at its grounded street anchor.
  await move(studioDoor);await capture('02-gadsden-studio-frontage');
  await walkIn('Studio 808 Chester Annex',CHESTER_ARCH_STUDIO,studioDoor);
  await move({x:848,z:22.65,heading:Math.PI});
  await waitPrompt('TGG Motors Yard');
  await capture('03-cochran-bypass');
  await move({x:-64,z:35.6,heading:Math.PI*.85});
  await capture('04-saluda-west-end');
  await move(CHESTER_PARK_GATE);
  await waitPrompt('Enter Chester State Park');await interact();
  await ready('scene-chester-state-park');
  const park=await capture('05-park-trailhead');
  assert.ok(park.park.lakeshoreTrees>=35&&park.park.loop>1100);
  await move({x:0,z:-45,heading:Math.PI});
  await capture('06-lakeside-dock');
  await move(CHESTER_STATE_PARK_SPAWN);
  await waitPrompt('Return to the Chester trailhead');await interact();
  await ready('scene-neighborhood');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);await writeFile(out+'/receipt.json',JSON.stringify(receipts,null,2));
  console.log('PASS: Chester architecture, both walk-in rooms and isolated save');
}catch(e){console.error('Chester QA errors',errors.slice(0,10));throw e;}
finally{await browser.close();}
