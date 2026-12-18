import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { applyWorldTour, CLT_SCENE, HUB_SCENE, TOUR_SPOTS } from '../src/world/world-tour.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { AFTERLINE_MENU,LONDON_SOUTHBANK_MENU } from '../src/world/life/restaurant-meals.js';

const [url,out,where='afterline',input='touch']=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');assert.equal(parsed.hostname,'127.0.0.1');
assert.ok(['afterline','london'].includes(where));assert.ok(['touch','keyboard'].includes(input));
await mkdir(out,{recursive:true});
const london=where==='london',touch=input==='touch';
const offer=(london?LONDON_SOUTHBANK_MENU:AFTERLINE_MENU)[0];
const key='tgg-world:qa:family-house:saves:v1', sentinel='regular-save-not-touched-by-public-dining';
const receiptKey=london?`london:${offer.venueId}:${offer.id}`:offer.id;
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Public Dining QA'}),
  backgroundId:'graft',careerId:'entrepreneur',now:10}).profile;
let seeded=completeMovingDay(createCareerSave({profile:{...profile,cash:3500},now:20}).save,'wake',21).save;
if(london){
  const home={version:1,sceneId:'scene-family-home',mode:'foot',player:{x:0,y:0,z:0,heading:Math.PI}};
  for(const [action,payload,context] of [
    ['book',{hub:'london',flight:'commercial'},{scene:home.sceneId,position:home}],
    ['ride-clt',{},{}],
    ['interact',{},{scene:CLT_SCENE,player:TOUR_SPOTS.cltDoors}],
    ['interact',{},{scene:CLT_SCENE,player:TOUR_SPOTS.checkIn}],
  ]){
    const step=applyWorldTour(seeded,action,payload,{mode:'foot',...context});
    assert.ok(step.ok,step.reason);seeded=step.position?withWorldPosition(step.save,step.position):step.save;
  }
  assert.equal(seeded.world.tour.stage,'clt-gate');
}else{
  seeded=withWorldPosition(seeded,{version:1,sceneId:'scene-district',mode:'foot',vehicle:null,
    player:{x:-40,y:0,z:-109.8,heading:Math.PI}});
}
const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
assert.ok(writeSave(seeded,store).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
 '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},
 hasTouch:touch,isMobile:touch,storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[
 {name:key,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
 ]}]}});
const page=await context.newPage();const errors=[];
await page.emulateMedia({reducedMotion:'no-preference'});
page.on('pageerror',error=>errors.push(error.message));
page.on('console',entry=>{if(/CONTEXT_LOST|Three.WebGLRenderer.*lost/i.test(entry.text()))console.log(entry.text());});
page.setDefaultTimeout(55000);
const place=(x,z)=>page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),[x,z]);
const save=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
const scene=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugPose()?.scene===id,id);
const stage=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.save?.world?.tour?.stage===id,id);
async function press(label){
 const prompt=page.getByRole('button',{name:label});await prompt.waitFor({state:'visible'});
 if(touch)await prompt.tap();else await page.keyboard.press('e');
}
async function resume(){
 await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSeating?.());
}
async function enterAfterline(){
 // Place Jordan on the real outdoor pavement. Existing venue E/ACT handles the door.
 await page.evaluate(()=>{
  const s=window.__TGG_WORLD__.session;s.skipCinematic?.();s.applyProfile('mobile-low');
  s.enterScene('scene-district',{spawn:{x:-40,z:-109.8,heading:Math.PI}});
  s.debugSetHour(23);
 });
 await press(/enter afterline/i);await scene('scene-venue-afterline');
}
try{
 assert.ok((await page.goto(url,{waitUntil:'load'}))?.ok());
 await resume();
 if(london){
  await scene(CLT_SCENE);
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  await place(TOUR_SPOTS.commercialGate.x,TOUR_SPOTS.commercialGate.z);
  await press(/board the outbound flight/i);await scene(HUB_SCENE);await stage('hub-curb');
  // Public food is not offered on the same room template before physical check-in.
  await place(-4.65,1.75);
  await page.waitForFunction(()=>/follow.*check in at the tour venue/i.test(document.querySelector('.w-prompt-label')?.textContent));
  await place(TOUR_SPOTS.venue.x,TOUR_SPOTS.venue.z);
  await press(/check in at the tour venue/i);await stage('hub-venue');
 }else{
  await enterAfterline();
  await place(4.45,2.45);
  await page.getByRole('button',{name:/talk residency with lena cross/i}).waitFor({state:'visible'});
 }
 const tableX=london?-4.65:-6.35, tableZ=london?-.45:2.4;
 const before=await save();
 if(touch){
  await place(tableX,tableZ+1.60);
  await press(/sit at the dining table/i);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
  assert.equal((await save()).profile.cash,before.profile.cash);
 }else await place(tableX,tableZ+2.20);
 await press(new RegExp(`order the .+\\(\\$${offer.price}\\)`,'i'));
 await page.waitForFunction(({key,price})=>window.__TGG_WORLD__.save.world.life?.restaurantMeals?.[key]?.paid===price,
  {key:receiptKey,price:offer.price});
 const after=await save();
 assert.equal(after.profile.cash,before.profile.cash-offer.price);
 assert.equal(after.profile.xp,before.profile.xp);
 assert.deepEqual(after.world.venues,before.world.venues);
 assert.deepEqual(after.world.tour,before.world.tour);
 if(london)assert.equal(after.world.life.restaurantMeals[receiptKey].hub,'london');
 console.log('Paid once in actual seat, all show/tour progress unchanged',where,input);
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.bite>=1);
 console.log('Bite animation advanced',where,input);
 const frame=await page.evaluate(([x,z])=>{
  const s=window.__TGG_WORLD__.session;
  s.debugObserve({x:x+1.8,y:1.45,z:z+1.7,tx:x,ty:.80,tz:z+.45});
  return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    resolve({calls:s.debugRenderAudit().calls});
  })));
 },[tableX,tableZ]);
 assert.ok(frame.calls>0,'the venue drew the seated animation');
 await page.screenshot({path:out+'/'+where+'-'+input+'.png'});
 await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
 await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.cleared===true);
 assert.ok((await page.reload({waitUntil:'load'}))?.ok());await resume();
 const persisted=await save();
 assert.deepEqual(persisted.world.life.restaurantMeals,after.world.life.restaurantMeals);
 assert.equal(persisted.profile.cash,after.profile.cash);
 if(london){
  await scene(HUB_SCENE);await stage('hub-venue');
 }else{
  await scene('scene-district');
  await enterAfterline();
 }
 await place(tableX,tableZ+2.20);
 await page.getByRole('button',{name:/already had a plate here today/i}).waitFor({state:'visible'});
 assert.equal((await save()).profile.cash,after.profile.cash);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 assert.deepEqual(errors,[]);
 await writeFile(out+'/'+where+'-'+input+'.json',JSON.stringify({where,input,paid:offer.price,receiptKey,
  captured:true,mealCleared:true,noRepeat:true,continuePersisted:true,regularSaveUnchanged:true,originalVenuePrompts:true},null,2));
 console.log('PASS public dining',where,input,frame.calls);
}catch(error){
 console.error(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),
  prompt:document.querySelector('.w-prompt')?.textContent,seat:window.__TGG_WORLD__?.session?.debugSeating?.()})).catch(()=>null));
 throw error;
}finally{await browser.close();}
