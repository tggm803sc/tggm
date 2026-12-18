import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { signLease, collectKeys } from '../src/world/life/apartments.js';
import { withWorldPosition } from '../src/world/world-position.js';
const url=process.argv[2], out=process.argv[3];
assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname),'Only run against disposable loopback QA builds');
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='existing-regular-career-not-a-fixture';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let context,page;
const failures=[];
const log=async (label,s)=>{const x={label,...s};console.log(JSON.stringify(x));return x;};
const position=(sceneId,x,z)=>({version:1,sceneId,mode:'foot',player:{x,z,y:0,heading:Math.PI},vehicle:null,seatId:null});
const state=()=>page.evaluate(()=>{const w=window.__TGG_WORLD__;return {save:structuredClone(w.save),scene:w.session.debugPose().scene,pose:w.session.debugPose().player};});
const button=()=>page.getByRole('button',{name:'Decorate House: Build / Buy',exact:true});
async function resume(){
 await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().tap();
 await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
}
async function open(save,pose){
 await context?.close();
 const mem=new Map();assert.equal(writeSave(withWorldPosition(save,pose),{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)}).ok,true);
 context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(url).origin,localStorage:[{name:qaKey,value:mem.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 page=await context.newPage();page.setDefaultTimeout(35000);
 page.on('pageerror',e=>failures.push(String(e)));
 page.on('console',m=>{if(/THREE.WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))failures.push(m.text());});
 await page.goto(url,{waitUntil:'domcontentloaded'}); await resume();
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
}
async function apply(name,catalogId,coords,swatch,rotation){
 await button().tap();
 const d=page.getByRole('dialog',{name:name+' Build and Buy'});
 await d.waitFor(); 
 if(name.startsWith('Chester')){
  await d.getByRole('button',{name:'Walls & Floors',exact:true}).tap();
  await d.getByLabel('Wall finish',{exact:true}).selectOption('sage');
  await d.getByLabel('Floor finish',{exact:true}).selectOption('oak');
  await d.getByRole('button',{name:'Electronics & Studio 808',exact:true}).tap();
  await d.locator('[data-catalog-id="flat-screen-tv"]').waitFor({state:'visible'});
 }
 await d.getByRole('button',{name:'2D Floor Plan',exact:true}).tap();
 await d.getByLabel('Furniture catalog',{exact:true}).selectOption(catalogId);
 await d.getByRole('button',{name:swatch,exact:true}).tap();
 if(rotation)await d.getByRole('button',{name:'Rotate 90°',exact:true}).tap();
 await d.getByRole('button',{name:'Grid '+coords,exact:true}).tap();
 await d.getByRole('button',{name:'Place / move',exact:true}).tap();
 await page.screenshot({path:out+'/'+catalogId+'-editor.png'});
 await d.getByRole('button',{name:/^Apply layout/}).tap();
 await d.waitFor({state:'hidden'});
 return state();
}
async function reload(){
 await page.reload();await resume();return state();
}
try{
 const base=createCareerSave({profile:{id:'build-buy-qa',name:'Build Buy QA',cash:4000,careerId:'producer'}}).save;
 const familyPosition=position('scene-family-home',-1.0,4.55);
 await open(base,familyPosition);
 await button().waitFor();
 await page.screenshot({path:out+'/family-hud-entry.png'});
 const joined=await state();
 await page.keyboard.press('b');
 const familyDialog=page.getByRole('dialog',{name:'Chester Family House · Living room Build and Buy'});
 await familyDialog.waitFor();
 await familyDialog.getByLabel('Furniture catalog',{exact:true}).selectOption('flat-screen-tv');
 await page.keyboard.press('Escape');await familyDialog.waitFor({state:'hidden'});
 assert.equal((await state()).save.profile.cash,joined.save.profile.cash);
 assert.equal((await state()).save.world.life?.familyFurniture,undefined);
 const placed=await apply('Chester Family House · Living room','flat-screen-tv','-2.25, 6.25','Amber oak',true);
 assert.equal(placed.save.profile.cash,joined.save.profile.cash-170);
 const family=placed.save.world.life.familyFurniture.room.items;
 assert.deepEqual(placed.save.world.life.familyFurniture.room.finishes,{wall:'sage',floor:'oak'});
 assert.deepEqual(family.map(({catalogId,x,z,rotation,swatch})=>({catalogId,x,z,rotation,swatch})),[{catalogId:'flat-screen-tv',x:-2.25,z:6.25,rotation:270,swatch:'amber-oak'}]);
 const restored=await reload();assert.deepEqual(restored.save.world.life.familyFurniture.room.items,family);
 await page.screenshot({path:out+'/family-after-continue.png'});
 await log('family-save-reload',{scene:restored.scene,catalogId:family[0].catalogId,cash:restored.save.profile.cash});
 const apartmentPosition=position('scene-apartments',12.5,5.15);
 await open(restored.save,apartmentPosition);await page.waitForTimeout(200);
 assert.equal(await button().isVisible(),false);
 const signed=signLease(restored.save,{unitId:'2b',firstKey:true});assert.ok(signed.ok,signed.reason);
 const leased=collectKeys(signed.save);assert.ok(leased.ok,leased.reason);
 await open(leased.save,apartmentPosition);await button().waitFor();
 await page.screenshot({path:out+'/2b-hud-entry.png'});
 const apartment=await apply('Apartment 2B','warm-floor-lamp','12.25, 7','Meridian teal',false);
 assert.equal(apartment.save.profile.cash,leased.save.profile.cash-64);
 assert.deepEqual(apartment.save.world.life.familyFurniture.room.items,family);
 const lamp=apartment.save.world.life.apartment.furnitureRoom.items;
 assert.equal(lamp[0].catalogId,'warm-floor-lamp');assert.equal(lamp[0].swatch,'meridian-teal');
 const after=await reload();
 assert.deepEqual(after.save.world.life.familyFurniture.room.finishes,{wall:'sage',floor:'oak'});
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
 assert.deepEqual(after.save.world.life.apartment.furnitureRoom.items,lamp);
 assert.deepEqual(after.save.world.life.familyFurniture.room.items,family);
 assert.equal(after.save.profile.cash,apartment.save.profile.cash);
 await page.screenshot({path:out+'/2b-after-continue.png'});
 await log('apartment-save-reload',{scene:after.scene,catalogId:lamp[0].catalogId,cash:after.save.profile.cash,isolated:true});
 assert.deepEqual(failures,[]);
 await writeFile(out+'/pass.json',JSON.stringify({family:true,apartment:true,actualHudTouch:true,keyboardB:true,wallAndFloorPersistence:true,escapeNoCharge:true,saveAndContinue:true,closedLeaseHidden:true,independentRooms:true,viewport:[390,844],emulatedOnly:true},null,2));
} catch(error) {console.error(error); if(page) await page.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{}); process.exitCode=1;}
finally{await browser.close();}
