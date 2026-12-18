/** Disposable browser proof. Staged after prior Maya story; no debug teleports.
 * The route test enters the rendered Studio via its usual street door and
 * drives all decisions with normal game input rather than dispatching saves. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { MAYA_INTRO_MISSION_ID } from '../src/world/maya-story.js';

const [entry,out='dark-days-proof']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Dark Days QA'}),backgroundId:'graft',
  careerId:'artist',now:10});
const career=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
career.world.day=2;career.world.hour=22;
career.progress.missionsCompleted=[MAYA_INTRO_MISSION_ID];
career.settings={...career.settings,reducedMotion:true,sound:false,profile:'mobile-low'};
const saved=withWorldPosition(career,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:-124,y:0,z:-113.2,heading:Math.PI},vehicle:null,seatId:null});
const map=new Map();
assert.equal(writeSave(saved,{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}).ok,true);
const regular='tgg-world:saves:v1',sentinel='must stay isolated';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try{
  const context=await browser.newContext({viewport:{width:860,height:540},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:map.get(SAVE_KEY)},{name:regular,value:sentinel},
    ]}]}});
  const errors=[],other=[];
  await context.route('**/*',r=>{
    const dest=new URL(r.request().url());
    if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return r.continue();
    other.push(dest.origin);return r.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(45000);
  const btn=(name,within=page)=>within.getByRole('button',{name,exact:typeof name==='string'}).first();
  const overlay=page.getByRole('dialog',{name:'Digital Mindset (432 Hz)'});
  const live=()=>page.evaluate(()=>({scene:window.__TGG_WORLD__.session.sceneName,
    pose:window.__TGG_WORLD__.session.debugPose().player,story:window.__TGG_WORLD__.save.world.darkDays,errors:null}));
  const phone=page.getByRole('dialog',{name:'Phone'});
  async function board(){
    await page.keyboard.press('p');
    await btn('Phone home',phone).click();
    await btn(/^Missions(?:\b|\s)/i,phone).click();
    return phone.getByRole('region',{name:'The Dark Days'});
  }
  async function resume(){
    await btn(/^Continue(?:\s|$)/i).click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='district');
    await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  await btn(/^Track Digital Mindset/,await board()).click();
  await page.locator('.w-prompt-label').filter({hasText:/(enter Studio 808|Cut the hook at Studio 808)/i}).waitFor();
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='venue-studio-808');
  console.log('entered real Studio 808 door');
  const near=page.locator('.w-prompt-label').filter({hasText:/The Dark Days: verse/i});
  await page.keyboard.down('w');
  try{await near.waitFor();}finally{await page.keyboard.up('w');}
  assert.ok((await live()).pose.z<0,'walking moved player through the real Studio room');
  await page.keyboard.press('e');
  await overlay.waitFor();
  await page.screenshot({path:out+'/digital-mindset-verse.png'});
  await overlay.getByRole('button',{name:/keep the room in the mix/i}).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.darkDays.step==='hook');
  await page.keyboard.press('e');
  await overlay.getByRole('button',{name:/put your name on your own door/i}).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.darkDays.step==='consequence');
  await page.keyboard.press('e');
  await overlay.getByRole('button',{name:/finish and save/i}).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.darkDays.receipts?.['digital-mindset']);
  const receipt=(await live()).story.receipts['digital-mindset'];
  assert.equal(receipt.choice,'own-door');
  assert.equal(receipt.take.title,'Dark Days QA · Digital Mindset');
  assert.equal(receipt.branch.gig,'Uptown Label A&R Call');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regular),sentinel);
  await page.reload({waitUntil:'domcontentloaded'});
  await btn(/^Continue(?:\s|$)/i).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.world?.darkDays?.receipts?.['digital-mindset']);
  assert.deepEqual((await live()).story.receipts['digital-mindset'],receipt);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regular),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(other,[]);
  await writeFile(out+'/dark-days-digital-mindset.json',JSON.stringify({physicalStudioDoor:true,walkedToDesk:true,priorMayaStoryStaged:true,
    choice:receipt.choice,nextGig:receipt.branch.gig,keptAcrossOrdinaryContinue:true,regularSaveUnchanged:true,errors,other},null,2));
  console.log('PASS Digital Mindset physical Studio entry, Verse/Hook/Consequence and ordinary Continue');
}catch(error){console.error(error);throw error;}
finally{await browser.close();}
