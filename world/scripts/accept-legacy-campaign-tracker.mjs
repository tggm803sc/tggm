/** Loopback only. Seeds an isolated completed-freight career at the real Studio
 * 808 door. The actual Tracker, E-led mission entry and Maya choice play live. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { venueById } from '../src/world/venues.js';

const [entry,out] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const maya='m7-01-the-room-answers';
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='ordinary career store must stay byte-identical';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Campaign Tracker QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
save.progress.missionsCompleted=['m4-33-pier-twelve','m5-01-block-walk','m5-02-night-market','m6-01-airport-freight'];
save.world.entry={...save.world.entry,mode:'free-roam',missionId:null,suspendedMission:null,stage:'city'};
save.world.story={...save.world.story,flags:{...save.world.story?.flags,'signature-own':true}};
save.settings={...save.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
const door=venueById('studio-808').entrance;
const fixture=withWorldPosition(save,{version:1,sceneId:'scene-district',mode:'foot',
  player:{x:door.x,z:door.z+1.4,y:0,heading:Math.PI},vehicle:null,seatId:null});
const memory=new Map(), storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
assert.ok(writeSave(fixture,storage).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({viewport:{width:970,height:690},serviceWorkers:'block',
    reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qaKey,value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
    ]}]}});
  const errors=[],outside=[];
  await context.route('**/*',route=>{
    const address=new URL(route.request().url());
    if(address.origin===url.origin)return route.continue();
    outside.push(address.origin);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(65_000);
  const tracker=page.locator('[data-campaign-tracker]');
  const dialog=page.getByRole('dialog',{name:'Conversation'});
  const prompt=page.locator('.w-prompt:not(.hidden)');
  async function resume() {
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose?.());
  }
  async function showTracker() {
    await page.keyboard.press('p');
    const phone=page.getByRole('dialog',{name:'Phone',exact:true});
    await phone.waitFor();
    await phone.getByRole('button',{name:/^Missions(?:, [0-9]+ waiting)?$/}).last().click();
    const summary=tracker.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');
    const chapters=tracker.locator('[data-campaign-chapter]');
    await chapters.first().waitFor();
    assert.equal(await chapters.count(),13);
  }
  async function walk(axis,target,more=true) {
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({axis,target,more})=>{
        const v=window.__TGG_WORLD__.session.debugPose().player[axis];
        return more?v>=target:v<=target;
      },{axis,target,more},{polling:120,timeout:35_000});
    } finally { await page.keyboard.up('w'); }
  }
  const read=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await resume();
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().scene),'scene-district');
  console.log('Resumed disposable freight-complete career at Studio 808');
  await showTracker();
  await tracker.getByRole('button',{name:'Character arcs · 20',exact:true}).click();
  assert.equal(await tracker.locator('[data-campaign-character]').count(),20);
  await tracker.locator('[data-campaign-character="ivy-sloane"]').getByText('Ivy Sloane',{exact:true}).waitFor();
  console.log('Observed 13 chapter rows and 20 canonical cast cards in the actual Phone');
  await tracker.getByRole('button',{name:'Campaign chapters',exact:true}).click();
  await tracker.getByRole('button',{name:'Track next story · The Room Answers',exact:true}).click();
  await prompt.getByText(/enter Studio 808 · The Room Answers/i).waitFor();
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-studio');
  console.log('Native E entered the routed Chapter 7 Studio 808 mission');
  await walk('z',-1.35);
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugFace(Math.PI/2));
  await walk('x',2.75);
  await prompt.getByText(/talk to Maya/i).waitFor();
  await page.keyboard.press('e');
  await dialog.getByRole('button',{name:/^Continue/}).click();
  await dialog.getByRole('button',{name:/Take the session as the producer/i}).click();
  await dialog.getByRole('button',{name:/^Finish/}).click();
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),maya);
  const receipt=await read();
  assert.equal(receipt.world.story.flags['maya-terms-producer'],true);
  console.log('Completed live Maya conversation and verified producer receipt');
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const continued=await read();
  assert.deepEqual(continued.progress.missionsCompleted,receipt.progress.missionsCompleted);
  assert.equal(continued.world.story.flags['maya-terms-producer'],true);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await writeFile(out+'/legacy-campaign-tracker.json',JSON.stringify({
    visibleCanonicalChapters:13, canonicalCast:20, nativeMission:maya,
    from:'Routed from real Missions tracker to the Studio 808 entrance', nativeChoice:'terms-producer',
    ordinaryContinue:true, seeded:'Previously completed freight, facing the exterior entrance',
    untouchedRegularCareer:true,
  },null,2));
  console.log('PASS native campaign tracker, Maya mission receipt, and ordinary Continue');
} finally { await browser.close(); }
