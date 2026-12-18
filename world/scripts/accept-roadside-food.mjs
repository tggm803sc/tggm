import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { completeMovingDay } from '../src/world/entry.js';
import { sc9PointAt, SC9_ENTRY_X } from '../src/world/life/chester-sc9-route.js';
import { DINER_DRIVE_LANE } from '../src/world/life/roadside-food.js';

const [url,out,input='keyboard']=process.argv.slice(2);
const parsed=new URL(url);
assert.equal(parsed.protocol,'http:');
assert.equal(parsed.hostname,'127.0.0.1');
assert(out,'output folder needed');
await mkdir(out,{recursive:true});
const touch=input==='touch';
const key='tgg-world:qa:family-house:saves:v1', sentinel='regular-save-not-touched-by-roadside-food';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Roadside Food QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const seeded=completeMovingDay(createCareerSave({profile,now:20}).save,'wake',21).save;
seeded.profile.cash=100;
seeded.world.life={...seeded.world.life,activities:{stats:{hunger:36,energy:36}}};
const data=new Map(), store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
assert(writeSave(seeded,store).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},
  hasTouch:touch,isMobile:touch,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:parsed.origin,localStorage:[
    {name:key,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(45000);
const save=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
const need=(s,key)=>s.world.life.activities.stats[key];
async function press(label) {
  const prompt=page.getByRole('button',{name:label});
  await prompt.waitFor({state:'visible'});
  if(touch)await prompt.tap();else await page.keyboard.press('e');
}
async function continueCareer() {
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click({noWaitAfter:true,timeout:85000});
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState?.());
}
async function purchase({label,price,hunger,energy,screenshot,hold=false}) {
  const before=await save();
  if(hold && !touch){
    await page.getByRole('button',{name:label}).waitFor({state:'visible'});
    await page.keyboard.down('e');
    try {
      await page.waitForFunction(cash=>window.__TGG_WORLD__.save.profile.cash===cash,before.profile.cash-price);
      await page.keyboard.down('e'); // OS-style repeated keydown, with no release
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    } finally { await page.keyboard.up('e'); }
  } else await press(label);
  await page.waitForFunction(cash=>window.__TGG_WORLD__.save.profile.cash===cash,before.profile.cash-price);
  const after=await save();
  assert.equal(after.profile.cash,before.profile.cash-price);
  assert(need(after,'hunger')>=Math.min(100,need(before,'hunger')+hunger)-1);
  assert(need(after,'energy')>=Math.min(100,need(before,'energy')+energy)-1);
  if(screenshot)await page.screenshot({path:out+'/'+screenshot+'-'+input+'.png'});
  console.log('Paid',price,label.toString(),'cash remaining',after.profile.cash);
  return after;
}
try {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await continueCareer();
  const {x,z}=DINER_DRIVE_LANE.pickup;
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.skipCinematic?.();s.applyProfile('mobile-low');
    s.enterScene('scene-district',{spawn:{x:x-1.35,z,heading:Math.PI}});
    s.debugSetVan(x,z,Math.PI);
    s.debugEnterVehicle('driver');
  },{x,z});
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetVehicleCamera('cockpit'));
  await purchase({label:/buy Diner sandwich & coffee.*\$9/i,price:9,hunger:28,energy:15,screenshot:'meridian-pickup',hold:true});

  const p=sc9PointAt(SC9_ENTRY_X+612);
  await page.evaluate(({x,z})=>{
    const s=window.__TGG_WORLD__.session;
    s.enterScene('scene-neighborhood',{spawn:{x:x-2,z:z+22.63,heading:0}});
  },p);
  await purchase({label:/buy Trail mix.*\$4/i,price:4,hunger:19,energy:5,screenshot:'palmetto-snack'});
  await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x+2,z+22.63,0),p);
  const last=await purchase({label:/buy Iced coffee.*\$3/i,price:3,hunger:5,energy:17});
  assert.equal(last.profile.cash,84);
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  const resumed=await save();
  assert.equal(resumed.profile.cash,last.profile.cash);
  for(const name of ['hunger','energy'])assert(Math.abs(need(resumed,name)-need(last,name))<2);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/roadside-food-'+input+'.json',JSON.stringify({input,
    dinerPaid:9,palmettoSnackPaid:4,palmettoDrinkPaid:3,cashRestored:84,
    needsRestored:true,regularSaveUnchanged:true,heldKeyOnlyChargedOnce:!touch},null,2));
  console.log('PASS roadside food purchases and Continue',input);
} catch(error){
  console.error(error);
  console.error(await page.evaluate(()=>({pose:window.__TGG_WORLD__?.session?.debugPose?.(),
    prompt:document.querySelector('.w-prompt')?.textContent})).catch(()=>null));
  throw error;
} finally { await browser.close(); }
