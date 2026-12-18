import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';

const [url,out,input='keyboard']=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');
assert.equal(parsed.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const touch=input==='touch';
const key='tgg-world:qa:family-house:saves:v1', sentinel='regular-save-not-touched-by-crown-meal';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Crown Royal Box QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const seeded=completeMovingDay(createCareerSave({profile:{...profile,cash:3500},now:20}).save,'wake',21).save;
const data=new Map(), store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
assert(writeSave(seeded,store).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},
  hasTouch:touch,isMobile:touch,storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[
    {name:key,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const page=await context.newPage();
const failures=[];
page.on('pageerror',error=>failures.push(error.message));
page.setDefaultTimeout(95000);
const save=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
const seat=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugSeating());
const place=(x,z)=>page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),[x,z]);
async function press(label) {
  const prompt=page.getByRole('button',{name:label});
  await prompt.waitFor({state:'visible'});
  if(touch)await prompt.tap();else await page.keyboard.press('e');
}
async function continueCareer() {
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSeating?.(),null,{timeout:110000});
}
try {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await continueCareer();
  // Stage the exterior test origin, then use the real entrance and real E/ACT
  // interactions; no debug save, diner entry, seating or payment.
  await page.evaluate(()=>{
    const s=window.__TGG_WORLD__.session;
    s.skipCinematic?.();s.applyProfile('mobile-low');
    s.enterScene('scene-district',{spawn:{x:20,z:182.8,heading:Math.PI}});
    s.debugSetHour(21);
  });
  await press(/enter the crown/i);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='venue-the-crown');
  console.log('Entered The Crown through its street door');
  const before=await save();
  if(touch){
    await place(-13.30,2.67);
    await press(/sit at the dining table/i);
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
    assert.equal((await save()).profile.cash,before.profile.cash);
  }else await place(-13.2,2.4);
  await press(/order the royal box supper.*\$24/i);
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.restaurantMeals?.['crown-royal-box-supper']?.paid===24);
  const after=await save();
  assert.equal(after.profile.cash,before.profile.cash-24);
  assert.equal(after.profile.xp,before.profile.xp);
  assert.deepEqual(after.world.life?.family,before.world.life?.family);
  assert.equal(after.world.position.sceneId,'scene-district');
  assert.equal((await seat()).player?.seat,'crown-royal-box-dining-chair');
  console.log('One paid order settled only at the actual chair');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.bite>=1,null,{timeout:110000});
  await page.screenshot({path:out+'/crown-meal-'+input+'.png'});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.sipped===true,null,{timeout:110000});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().meal?.cleared===true,null,{timeout:110000});
  console.log('Observed eating motion and plate cleanup');
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='district');
  assert.deepEqual((await save()).world.life.restaurantMeals,after.world.life.restaurantMeals);
  assert.equal((await save()).profile.cash,after.profile.cash);
  // Reenter and check a real second affordance rather than calling a reducer.
  await press(/enter the crown/i);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.sceneName==='venue-the-crown');
  await place(-13.2,2.4);
  await page.getByRole('button',{name:/already had a plate here today/i}).waitFor({state:'visible'});
  assert.equal((await save()).profile.cash,after.profile.cash);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(failures,[]);
  await writeFile(out+'/crown-meal-'+input+'.json',JSON.stringify({input,paid:24,sippedWater:true,mealCleared:true,returnedToStreet:true,repeatBlocked:true,regularSaveUnchanged:true},null,2));
  console.log('PASS Crown Royal Box meal',input);
} catch(error){
  console.error(error);
  console.error(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),prompt:document.querySelector('.w-prompt')?.textContent})).catch(()=>null));
  throw error;
} finally { await browser.close(); }
