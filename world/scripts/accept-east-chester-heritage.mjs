import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {CHESTER_KUMLER_DOOR,CHESTER_KUMLER_STORIES} from '../src/world/game/chester-kumler-hall.js';
import {CHESTER_CARMEL} from '../src/world/game/chester-carmel-church.js';

const [address,out]=process.argv.slice(2), url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const {save}=createCareerSave({profile:{id:'chester-heritage-qa',name:'Jordan QA',cash:500,careerId:'producer'}});
const base={...save,settings:{...save.settings,displayProfile:'mobile',reducedMotion:true,sound:true},world:{
  ...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false},
}};
const fixture=new Map(), regular='normal-career-isolation-sentinel';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,heading:0,y:0},vehicle:null,seatId:null,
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
page.on('console',message=>{if(message.type()==='error'&&/shader|webglprogram/i.test(message.text()))errors.push(message.text());});
const timeout={polling:120,timeout:90000};
const shot=async label=>{
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,'),'real rendered frame');
  await writeFile(out+'/'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
};
try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'attached',timeout:70000});
  await resume.dispatchEvent('click');
  console.log('Continuing disposable Chester career');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='family-home',null,timeout);
  await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:60000}).catch(()=>{});
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(15);
    s.enterScene('scene-neighborhood',{spawn:{x,z:z+2.8,y:.095,heading:Math.PI}});
    s.setTimeOfDay('day');
  },CHESTER_KUMLER_DOOR);
  async function prompt(matcher){
    return page.getByText(matcher).first().waitFor({state:'visible',timeout:18000});
  }
  async function press(){
    await page.keyboard.down('e');
    try{await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.045));}
    finally{await page.keyboard.up('e');}
  }
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugEastChester?.()?.kumlerDoor,null,timeout);
  const approach=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(x,z+8,Math.PI);
    return s.debugWalkProbe({x,z:z+8,heading:Math.PI,seconds:3.1,speed:2.4});
  },CHESTER_KUMLER_DOOR);
  assert.ok(!approach.blocked&&Math.abs(approach.z-CHESTER_KUMLER_DOOR.z)<1);
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),CHESTER_KUMLER_DOOR);
  await prompt(/Press E.*Enter Kumler Hall/i);
  await shot('kumler-porch');
  await press();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugEastChester().kumler,null,timeout);
  for(const exhibit of CHESTER_KUMLER_STORIES){
    await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),exhibit);
    await prompt(exhibit.label);
    await press();
    await prompt(exhibit.text);
  }
  await shot('kumler-dorm');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session,door=s.debugEastChester().kumler.door;
    s.debugTeleport(door.x,door.z,0);
  });
  await prompt(/Return to East Chester/i);
  await press();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugEastChester().kumlerDoor,null,timeout);
  const returned=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPosition);
  assert.ok(Math.abs(returned.z-CHESTER_KUMLER_DOOR.z)<.1);
  const church=await page.evaluate(site=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(-174.9,site.z,-Math.PI/2);
    s.debugObserve({x:-182,y:6,z:site.z+12,tx:site.x,ty:4,tz:site.z});
    return s.debugWalkProbe({x:-174.9,z:site.z,heading:-Math.PI/2,seconds:14.2,speed:2.4});
  },CHESTER_CARMEL);
  assert.ok(!church.blocked&&Math.abs(church.x-CHESTER_CARMEL.exhibit.x)<.3);
  await shot('carmel-towers');
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,-Math.PI/2),CHESTER_CARMEL.exhibit);
  await prompt(/Read the Carmel Presbyterian Church exhibit/i);
  await press();
  await prompt(/completed in 1924/i);
  await shot('carmel-interior');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  const knownSoftwareWarning=error=>/^THREE\.WebGLProgram: Shader Error (?:0|1282) - VALIDATE_STATUS false\s*Program Info Log:\s*$/.test(error);
  assert.deepEqual(errors.filter(error=>!knownSoftwareWarning(error)),[]);
  await writeFile(out+'/receipt.json',JSON.stringify({approach,returned,church,profile:'mobile-low',regularSaveUntouched:true,errors},null,2));
} catch(error){
  console.error(await page.evaluate(()=>window.__TGG_WORLD__?.session?.debugEastChester()).catch(()=>null));
  console.error('Page errors:',errors);
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,900));
  throw error;
} finally {
  await browser.close();
}
