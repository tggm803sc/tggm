import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { collectKeys, signLease } from '../src/world/life/apartments.js';
import { buyChesterGrocery } from '../src/world/life/chester-market.js';
import { changeRoom, ROOM_FORMAT } from '../src/world/life/furniture-room.js';

const [url,out,input='touch']=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');
assert.equal(parsed.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const touch=input==='touch';
const key='tgg-world:qa:family-house:saves:v1', sentinel='regular-save-not-touched-by-apartment-meal';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Apartment Meal QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
let seeded=completeMovingDay(createCareerSave({profile:{...profile,cash:3500},now:20}).save,'wake',21).save;
const signed=signLease(seeded,{unitId:'2b',firstKey:true,at:22});
assert.ok(signed.ok,signed.line||signed.reason);
const furnished=changeRoom(collectKeys(signed.save,22).save,{format:ROOM_FORMAT,unit:'2b',items:[
 {id:'din-chair',catalogId:'tgg-build-dining-chair',x:12.25,z:6.75,rotation:90},
 {id:'din-table',catalogId:'tgg-build-dining-table',x:13.25,z:6.75,rotation:90},
]});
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
page.on('pageerror',error=>errors.push(error.message));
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
async function stageApartment(){
 // Only stage the collision-clear standing approach; no test seating/meal.
 await page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session;
  s.skipCinematic?.();s.applyProfile('mobile-low');
  s.enterScene('scene-apartments',{spawn:{x:12.25,z:5.985,heading:0}});
  s.debugSetHour(12);
 });
}
async function sit(){
 await press(/sit.*spindle-back dining chair/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
}
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});await resume();await stageApartment();
 const before=await save();
 assert.equal(before.world.life.chesterGroceries['market-sandwich'],1);
 await sit();
 assert.equal((await save()).world.life.chesterGroceries['market-sandwich'],1);
 await press(/eat market sandwich/i);
 await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life.chesterGroceries['market-sandwich']===undefined);
 const after=await save();
 assert.equal(after.profile.cash,before.profile.cash);
 assert.equal(after.profile.xp,before.profile.xp);
 assert.deepEqual(after.world.life.family,before.world.life.family);
 assert.deepEqual(after.world.life.restaurantMeals,before.world.life.restaurantMeals);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.bite>=1,null,{timeout:110000});
 await page.screenshot({path:out+'/apartment-meal-'+input+'.png'});
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.cleared===true,null,{timeout:110000});
 await page.reload({waitUntil:'domcontentloaded'});await resume();
 const restored=await save();
 assert.deepEqual(restored.world.life.chesterGroceries,after.world.life.chesterGroceries);
 assert.deepEqual(restored.world.life.apartment.furnitureRoom,after.world.life.apartment.furnitureRoom);
 assert.equal(restored.profile.cash,after.profile.cash);
 await stageApartment();await sit();
 assert.equal(await page.getByRole('button',{name:/eat market sandwich/i}).count(),0);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);
 await writeFile(out+'/apartment-meal-'+input+'.json',JSON.stringify({input,ateOwnedItem:true,cashUnchanged:true,
  seated:true,animated:true,cleared:true,continuePersisted:true,repeatUnavailable:true,regularSaveUnchanged:true},null,2));
 console.log('PASS Apartment 2B dining',input);
}catch(error){
 console.error(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),
  seat:window.__TGG_WORLD__?.session?.debugSeating?.(),prompt:document.querySelector('.w-prompt')?.textContent,errors:[]})).catch(()=>null));
 throw error;
}finally{await browser.close();}
