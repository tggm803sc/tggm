import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {CHESTER_SPRINGSTEEN as village} from '../src/world/game/chester-springsteen-village.js';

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
    s.enterScene('scene-neighborhood',{spawn:{x,z,y:.1,heading:-Math.PI/2}});
    s.setTimeOfDay('day');
  },village.sidewalk);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugEastChester?.()?.places.some(p=>p.id==='springsteen-mill-village'),null,timeout);
  const approach=await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    return s.debugWalkProbe({x,z,heading:-Math.PI/2,seconds:39.5,speed:2.5});
  },village.sidewalk);
  assert.ok(!approach.blocked&&approach.x<-272);
  async function readAt(point,action,line){
    await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),point);
    await page.getByText(action).first().waitFor({state:'visible',timeout:18000});
    await page.keyboard.down('e');
    try{await page.evaluate(()=>window.__TGG_WORLD__.session.debugTick(.045));}
    finally{await page.keyboard.up('e');}
    await page.getByText(line).first().waitFor({state:'visible',timeout:18000});
  }
  await readAt(village.marker,/Read the Springsteen Mill Village marker/i,/grew most rapidly between 1910/i);
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugObserve({x:x+5,y:7,z:z+10,tx:x-12,ty:1,tz:z-9}),village.marker);
  await shot('mill-village-cottages');
  const home=await page.evaluate(({entry})=>{
    const s=window.__TGG_WORLD__.session;
    s.debugTeleport(entry.x,entry.z,Math.PI);
    return s.debugWalkProbe({x:entry.x,z:entry.z,heading:Math.PI,seconds:3,speed:2.4});
  },village.house);
  assert.ok(!home.blocked&&home.z<61.5);
  await readAt(village.house.exhibit,/Read the Springsteen cottage exhibit/i,/not a reconstruction of an individual residence/i);
  await shot('mill-cottage-interior');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),regular);
  const knownSoftwareWarning=error=>/^THREE\.WebGLProgram: Shader Error (?:0|1282) - VALIDATE_STATUS false\s*Program Info Log:\s*$/.test(error);
  assert.deepEqual(errors.filter(error=>!knownSoftwareWarning(error)),[]);
  await writeFile(out+'/receipt.json',JSON.stringify({approach,home,profile:'mobile-low',regularSaveUntouched:true,errors},null,2));
} catch(error){
  console.error(await page.evaluate(()=>window.__TGG_WORLD__?.session?.debugEastChester?.()).catch(()=>null));
  console.error('Page errors:',errors);
  console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,900));
  throw error;
} finally {
  await browser.close();
}
