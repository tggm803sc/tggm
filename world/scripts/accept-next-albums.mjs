/** Disposable browser replay of the Chapter 2 entry and a persistent Hook choice.
 * Chapter 1 success receipts are fixture prerequisites; this is not that playthrough. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { MAYA_INTRO_MISSION_ID } from '../src/world/maya-story.js';
import { DARK_DAYS } from '../src/world/story/dark-days.js';
import { nextAlbumsScene } from '../src/world/story/next-albums-chapters.js';

const [entry,out='next-albums-proof']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Music Chapter QA'}),backgroundId:'graft',
  careerId:'artist',now:10});
const career=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
career.world.day=2;career.world.hour=22;
career.progress.missionsCompleted=[MAYA_INTRO_MISSION_ID];
career.settings={...career.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
career.world.darkDays={receipts:Object.fromEntries(DARK_DAYS.missions.map((mission,i)=>[mission.id,
  {missionId:mission.id,choice:Object.keys(mission.branches)[0],at:100+i}])),nextAct:'record-first'};
const staged=withWorldPosition(career,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:-124,y:0,z:-113.2,heading:Math.PI},vehicle:null,seatId:null});
const cache=new Map();
assert.equal(writeSave(staged,{getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)}).ok,true);
const regular='tgg-world:saves:v1', sentinel='never overwritten by continuation QA';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const context=await browser.newContext({viewport:{width:865,height:540},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:cache.get(SAVE_KEY)},{name:regular,value:sentinel},
    ]}]}});
  const errors=[],other=[];
  await context.route('**/*',route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return route.continue();
    other.push(dest.origin);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(50000);
  const btn=(name,where=page)=>where.getByRole('button',{name,exact:typeof name==='string'}).first();
  const phone=page.getByRole('dialog',{name:'Phone'});
  const scene=page.getByRole('dialog',{name:'Dark Spirits'});
  const state=()=>page.evaluate(()=>window.__TGG_WORLD__?.save);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await btn(/^Continue(?:\s|$)/i).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='district');
  await page.keyboard.press('p');
  await btn('Phone home',phone).click();
  await btn(/^Missions(?:\b|\s)/i,phone).click();
  await btn(/^Track Dark Spirits$/,phone.getByRole('region',{name:'Dark Spirits and Superstar Status'})).click();
  await page.locator('.w-prompt-label').filter({hasText:/(enter Studio 808|Cut the hook at Studio 808)/i}).waitFor();
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='venue-studio-808');
  const prompt=page.locator('.w-prompt-label').filter({hasText:/Dark Spirits: verse/i});
  await page.keyboard.down('w');
  try{await prompt.waitFor();}finally{await page.keyboard.up('w');}
  assert.ok(await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player.z<0));
  await page.keyboard.press('e');
  await scene.waitFor();
  await btn(/Mark the opening idea/i,scene).click();
  await page.waitForFunction(()=>document.querySelector('.w-prompt-label')?.textContent?.includes('Dark Spirits: hook'));
  await page.keyboard.press('e');
  await btn(/Keep the raw take/i,scene).click();
  assert.equal(nextAlbumsScene(await state())?.step,'consequence');
  assert.equal(nextAlbumsScene(await state())?.place,'studio-booth');
  const before=nextAlbumsScene(await state());
  await page.reload({waitUntil:'domcontentloaded'});
  await btn(/^Continue(?:\s|$)/i).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.save);
  const after=nextAlbumsScene(await state());
  assert.equal(after?.step,before.step);assert.equal(after?.place,before.place);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regular),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(other,[]);
  await writeFile(out+'/chapter2-hook.json',JSON.stringify({chapter1Fixture:true,realStudioDoor:true,
    physicalWalkToDesk:true,keptHookAfterOrdinaryContinue:true,placedObjective:after.place,regularSaveUntouched:true,errors,other},null,2));
  console.log('PASS Dark Spirits · authored Studio walk, Verse, Hook choice and ordinary Continue');
}finally{await browser.close();}
