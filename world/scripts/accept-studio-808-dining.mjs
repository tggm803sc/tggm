import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { buyChesterGrocery } from '../src/world/life/chester-market.js';
import { changeRoom, PRO_ROOM_FORMAT } from '../src/world/life/furniture-room.js';

const [url,out,input='touch']=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');
assert.equal(parsed.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const touch=input==='touch';
const key='tgg-world:qa:family-house:saves:v1', sentinel='regular-save-not-touched-by-studio-meal';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Studio 808 Meal QA'}),
  backgroundId:'graft',careerId:'entrepreneur',now:10}).profile;
let seeded=completeMovingDay(createCareerSave({profile:{...profile,cash:3500},now:20}).save,'wake',21).save;
const furnished=changeRoom(seeded,{format:PRO_ROOM_FORMAT,unit:'808',items:[
 {id:'studio-din-chair',catalogId:'tgg-build-dining-chair',x:4.25,z:-4.25,rotation:90},
 {id:'studio-din-table',catalogId:'tgg-build-dining-table',x:5.25,z:-3.75,rotation:90},
]},{unit:'808'});
assert.ok(furnished.ok,furnished.reason);
const shopping=buyChesterGrocery(furnished.save,'market-sandwich',{hour:12,at:23});
assert.ok(shopping.ok,shopping.reason);
seeded=shopping.save;
const data=new Map(), store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
assert(writeSave(seeded,store).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},
 hasTouch:touch,isMobile:touch,storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[
 {name:key,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
 ]}]}});
const page=await context.newPage(); const errors=[];
page.on('pageerror',error=>{errors.push(error.message);console.log('Page error:',error.message);});
page.on('requestfailed',req=>console.log('Request failed:',req.failure()?.errorText,req.url()));
page.on('console',entry=>{
 if(/WebGL.*(?:lost|fail)|CONTEXT_LOST|renderer/i.test(entry.text()))console.log('Renderer:',entry.text());
});
page.setDefaultTimeout(95000);
const save=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
async function press(label){
 const prompt=page.getByRole('button',{name:label});await prompt.waitFor({state:'visible'});
 if(touch)await prompt.tap();else await page.keyboard.press('e');
}
async function resume(){
 await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSeating?.(),null,{timeout:110000});
}
const place=(x,z)=>page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),[x,z]);
async function enterStudio(){
 await press(/enter studio 808/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='venue-studio-808');
}
async function stageStreet(){
 // Only stage the public sidewalk; use the normal door, then move to the
 // tested standing approach. No test seating, purchase, payment or meal.
 await page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session;
  s.skipCinematic?.();s.applyProfile('mobile-low');
  s.enterScene('scene-district',{spawn:{x:-124,z:-112.8,heading:Math.PI}});
  s.debugSetHour(21);
 });
}
async function placeAtDiningChair(){await place(4.25,-3.485);}
async function sit(){
 await press(/sit.*spindle-back dining chair/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
}
try{
 const loaded=await page.goto(url,{waitUntil:'load'});
 assert.ok(loaded?.ok(),'the local QA entrypoint loaded');
 console.log('Initial HTTP status:',loaded.status());
 await resume();console.log('QA Continue ready');await stageStreet();await enterStudio();
 console.log('Entered Studio 808 through normal door');
 await place(0,-4.4);
 await page.getByRole('button',{name:/cut the midnight session/i}).waitFor({state:'visible'});
 console.log('Classic recording console still offers original interaction');
 await placeAtDiningChair();
 await page.screenshot({path:out+'/studio-standing-'+input+'.png'});
 const before=await save();
 assert.equal(before.world.life.chesterGroceries['market-sandwich'],1);
 await sit();
 console.log('Player sat on the owned spindle chair');
 assert.equal((await save()).world.life.chesterGroceries['market-sandwich'],1);
 await press(/eat market sandwich/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life.chesterGroceries['market-sandwich']===undefined);
 const after=await save();
 console.log('Consumed ordinary grocery with no new charge');
 assert.equal(after.profile.cash,before.profile.cash);
 assert.equal(after.profile.xp,before.profile.xp);
 assert.deepEqual(after.world.life.family,before.world.life.family);
 assert.deepEqual(after.world.life.restaurantMeals,before.world.life.restaurantMeals);
 assert.deepEqual(after.world.venues,before.world.venues);
 assert.deepEqual(after.world.story,before.world.story);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.bite>=1,null,{timeout:110000});
 // Capture a reproducible, indoor render angle without affecting the real ACT/E interaction.
 await page.evaluate(()=>{
  window.__TGG_WORLD__.session.debugObserve({x:3.15,y:1.52,z:-2.60,tx:4.69,ty:.89,tz:-4.13});
  return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 });
 const photo=await page.evaluate(()=>({
  pixels:window.__TGG_WORLD__.session.captureFrame(),
  render:window.__TGG_WORLD__.session.debugRenderAudit(),
 }));
 assert.ok(photo.pixels?.startsWith('data:image/png;base64,'),'the meal camera renders a readable WebGL frame');
 await writeFile(out+'/studio-meal-world-'+input+'.png',Buffer.from(photo.pixels.split(',')[1],'base64'));
 console.log('Studio draw calls:',photo.render.calls);
 assert.ok(photo.render.calls>0,'a lost WebGL context does not count as a rendered meal');
 await page.screenshot({path:out+'/studio-meal-'+input+'.png'});
 const sipFrame=await page.waitForFunction(()=>{
  const {session}=window.__TGG_WORLD__;
  if (!session.debugSeating().meal?.sipping) return false;
  return session.captureFrame() || false;
 },null,{timeout:110000});
 const sipPixels=await sipFrame.jsonValue();
 assert.ok(sipPixels?.startsWith('data:image/png;base64,'),'the seated cup is captured during the sip');
 await writeFile(out+'/studio-sip-world-'+input+'.png',Buffer.from(sipPixels.split(',')[1],'base64'));
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.sipped===true,null,{timeout:110000});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.cleared===true,null,{timeout:110000});
 const receipt=await page.evaluate(k=>localStorage.getItem(k),key);
 assert.ok(receipt&&!JSON.stringify(JSON.parse(receipt)).includes('"market-sandwich":1'));
 const reload=await page.reload({waitUntil:'load'});
 assert.ok(reload?.ok(),'normal browser reload loaded the QA entrypoint');
 console.log('Reload status:',reload.status(),page.url());
 await resume();
 const restored=await save();
 assert.deepEqual(restored.world.life.chesterGroceries,after.world.life.chesterGroceries);
 assert.deepEqual(restored.world.life.studioFurniture,after.world.life.studioFurniture);
 assert.equal(restored.profile.cash,after.profile.cash);
 // Resume uses the existing supported world checkpoint, not a seated venue pose.
 await stageStreet();await enterStudio();await placeAtDiningChair();await sit();
 assert.equal(await page.getByRole('button',{name:/eat market sandwich/i}).count(),0);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);
 await writeFile(out+'/studio-meal-'+input+'.json',JSON.stringify({input,ateOwnedItem:true,cashUnchanged:true,
  seated:true,animated:true,sippedWater:true,cleared:true,continuePersisted:true,repeatUnavailable:true,regularSaveUnchanged:true,studioConsolePromptUnchanged:true,venueRewardsUnchanged:true},null,2));
 console.log('PASS Studio 808 unlocked dining',input);
}catch(error){
 console.error(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),
  seat:window.__TGG_WORLD__?.session?.debugSeating?.(),prompt:document.querySelector('.w-prompt')?.textContent,title:document.title,body:document.body?.innerText?.slice(0,750)})).catch(()=>null));
 throw error;
}finally{await browser.close();}
