import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { applyCareerActivity } from '../src/world/career-loops.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry, out, profileType='keyboard'] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
const touch = profileType === 'touch';
assert.ok(['keyboard','touch'].includes(profileType));
await mkdir(out,{recursive:true});

const { profile } = createPlayerProfile({avatar:defaultAvatarConfig({name:'Career Hub QA'}),
  backgroundId:'graft',careerId:'artist',now:20});
const life = skipMovingDay(createCareerSave({profile,now:21}).save,22).save;
const earned = applyCareerActivity(life,{venueId:'neon-room',action:'set',day:1,at:23}).save;
const pose = {x:28,y:0,z:20,heading:Math.PI};
const seed = withWorldPosition(earned,{version:1,sceneId:'scene-district',mode:'foot',player:pose,vehicle:null,seatId:null});
const slot = seed.slot;
const mainKey = 'tgg-world:saves:v1', isolatedKey = 'tgg-world:qa:family-house:saves:v1';
const sentinel = 'Career Hub never touches an ordinary career';
const memory = new Map();
assert.ok(writeSave(seed,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
});
const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:800,height:500},
  hasTouch:touch,isMobile:touch,storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:mainKey,value:sentinel},{name:isolatedKey,value:memory.get(SAVE_KEY)},
  ]}]}});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(90000);
const press=loc=>touch?loc.tap():loc.click();
const snapshot=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
const waitCareer=id=>page.waitForFunction(wanted=>window.__TGG_WORLD__?.save?.profile?.careerId===wanted,id);
async function resume() {
  await press(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName === 'district');
  await page.evaluate(()=>{
    const {session}=window.__TGG_WORLD__;
    session.skipCinematic?.();
    session.applyProfile('mobile-low');
  });
}
async function openHub() {
  if(touch)await press(page.getByRole('button',{name:'Phone',exact:true}));
  else await page.keyboard.press('p');
  const homeApp=page.getByRole('button',{name:'Career Hub',exact:true});
  const app=page.getByRole('region',{name:'Career Hub'});
  await Promise.race([homeApp.waitFor({state:'visible'}),app.waitFor({state:'visible'})]);
  if(await homeApp.isVisible())await press(homeApp);
  await app.waitFor({state:'visible'});
  return app;
}
try {
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded'});
  assert.ok(response?.ok());
  await resume();
  console.log('Disposable career loaded');
  const before=await snapshot();
  assert.equal(before.slot,slot);
  const app=await openHub();
  assert.equal(await app.locator('summary').count(),7);
  console.log('Seven standard phone paths visible');
  const actor=app.locator('details').filter({hasText:/Vega Casting/}).filter({hasText:/Actor/});
  await press(actor.locator('summary'));
  await press(actor.getByRole('button',{name:/set .*actor.* as primary/i}));
  await waitCareer('actor');
  const after=await snapshot();
  assert.equal(after.slot,slot);
  assert.equal(after.profile.cash,before.profile.cash);
  assert.deepEqual(after.progress,before.progress);
  assert.deepEqual(after.world.entry,before.world.entry);
  assert.deepEqual(after.world.careers.artist.completedGigs,before.world.career.completedGigs);
  await page.screenshot({path:`${out}/career-hub-${profileType}.png`});
  console.log('Primary switch retained the Artist gig and lifetime progress');
  await press(app.getByRole('button',{name:'Route to Vega Casting'}));
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().navigation.target==='venue:vega-casting');
  console.log('Vega Casting pinned through the real map');
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  await waitCareer('actor');
  const restored=await snapshot();
  assert.equal(restored.slot,slot);
  assert.deepEqual(restored.world.careers.artist.completedGigs,after.world.careers.artist.completedGigs);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),mainKey),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(`${out}/career-hub-${profileType}.json`,JSON.stringify({
    mode:profileType,sevenVisible:true,sameSlot:slot,primary:'actor',route:'venue:vega-casting',
    artistGigPreserved:true,ordinarySaveUntouched:true,continueRestored:true,
  },null,2));
  console.log('PASS Career Hub',profileType);
} finally {
  await browser.close();
}
