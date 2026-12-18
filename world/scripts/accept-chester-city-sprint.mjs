import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { sc9PointAt } from '../src/world/life/chester-sc9-route.js';
import { CHESTER_PARK_GATE } from '../src/world/game/chester-saluda-park-link.js';
import { CHESTER_STATE_PARK_SPAWN } from '../src/world/game/chester-state-park.js';

const [urlArg,out]=process.argv.slice(2);
const url=new URL(urlArg);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const base=createCareerSave({profile:{id:'chester-sprint-qa',name:'Jordan QA',cash:950,careerId:'producer'}}).save;
base.settings={...base.settings,displayProfile:'mobile',reducedMotion:true,sound:false};
base.world={...base.world,entry:{...base.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}};
const values=new Map(),sentinel='normal-career-chester-sprint-must-not-write';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,y:0,heading:0},vehicle:null,seatId:null,
}),{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:390,height:640},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:values.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
page.setDefaultTimeout(45000);
const errors=[];
page.on('pageerror',err=>{errors.push(err.message);console.error('page error:',err.message);});
page.on('console',m=>{if(m.type()==='error'&&/shader|webglprogram/i.test(m.text()))errors.push(m.text());
  if(m.type()==='error'&&/boot failed/i.test(m.text()))console.error(m.text().split('\n')[0]);});
const receipt=[];
async function capture(label){
  const sample=await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    return {scene:s.sceneName,pose:s.debugPose(),city:s.debugChesterCity(),
      graphics:s.graphics().profile,frame:s.captureFrame()};
  });
  assert.equal(sample.graphics,'mobile-low');
  const frame=sample.frame;delete sample.frame;
  if(frame?.startsWith('data:image/png;base64,'))await writeFile(out+'/'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
  else await page.screenshot({path:out+'/'+label+'.png'});
  receipt.push({label,...sample});
  console.log(label,sample.scene);
  return sample;
}
const waitPrompt=text=>page.waitForFunction(t=>document.querySelector('.w-prompt-label')?.textContent?.toLowerCase().includes(t.toLowerCase()),text,{polling:140});
const tap=()=>page.keyboard.press('e');
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  console.log('Continued the isolated Chester career');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='family-home',null,{polling:250,timeout:65000});
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.setTimeOfDay('day');s.skipCinematic?.();
  });
  await capture('00-family-threshold');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;s.enterScene('scene-neighborhood',{spawn:{x:37.8,z:18.6,heading:0}});s.debugSetHour(15);
  });
  await waitPrompt('Dig through the records');
  await capture('01-second-spin-records');
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(-203,-174,Math.PI*.68));
  await capture('02-historic-downtown');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;s.debugTeleport(848,22.65,Math.PI);s.debugSetHour(18.8);
  });
  await waitPrompt('TGG Motors Yard');
  await capture('03-commercial-bypass');
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;s.debugSetVan(759,18,0);s.debugEnterVehicle();
  });
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive,null,{polling:150});
  await waitPrompt('Diner sandwich & coffee');
  await capture('04-diner-drive-thru');
  await page.evaluate(z=>window.__TGG_WORLD__.session.debugSetVan(829,z,0),sc9PointAt(806).z+24);
  await waitPrompt('Rinse vehicle');
  await tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterCity().wash?.remaining>0);
  await capture('05-palmetto-wash');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugChesterCity().wash?.completed===1,null,{polling:160,timeout:35000});
  await page.evaluate(gate=>window.__TGG_WORLD__.session.enterScene('scene-neighborhood',{spawn:gate}),CHESTER_PARK_GATE);
  await waitPrompt('Enter Chester State Park');
  await tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='chester-state-park');
  const entered=await capture('06-park-and-trail');
  assert.ok(entered.city.park.loop>1100 && entered.city.park.joggers===1);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(0,-45,Math.PI));
  const dock=await capture('07-lakeside-dock');
  assert.equal(dock.scene,'chester-state-park');
  await page.evaluate(p=>window.__TGG_WORLD__.session.debugTeleport(p.x,p.z,0),CHESTER_STATE_PARK_SPAWN);
  await waitPrompt('Return to the Chester trailhead');
  await tap();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='neighborhood');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
  console.log('Verified Chester sights, local services, park round trip and save isolation.');
}catch(error){
  try{console.error('Current:',await page.evaluate(()=>({
    scene:window.__TGG_WORLD__?.session?.sceneName,
    title:document.title,text:document.body.innerText.slice(0,530)
  })));}catch{}
  throw error;
}finally{await browser.close();}
