// Real in-game phone and world interaction, isolated QA save. Earlier story
// chapters are fixture prerequisites, not claimed by this browser proof.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { MAYA_INTRO_MISSION_ID } from '../src/world/maya-story.js';
import { applyNextAlbums, nextAlbumsBoard, nextAlbumsScene, NEXT_ALBUMS_DARK_DAYS_IDS } from '../src/world/story/next-albums-chapters.js';

const [entry, out='release-arcs-proof'] = process.argv.slice(2);
const url = new URL(entry);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{ recursive:true });
const {profile}=createPlayerProfile({ avatar:defaultAvatarConfig({ name:'Release Arc QA' }),
  backgroundId:'graft', careerId:'artist', now:10 });
let career=skipMovingDay(createCareerSave({ profile,now:20 }).save,21).save;
career.world.day=2;career.world.hour=22;
career.progress.missionsCompleted=[MAYA_INTRO_MISSION_ID];
career.settings={ ...career.settings, reducedMotion:true, sound:false, profile:'mobile-low' };
career.world.darkDays={ receipts:Object.fromEntries(NEXT_ALBUMS_DARK_DAYS_IDS.map(missionId=>[missionId,{missionId}])) };
const baseContext={ inMission:false, onFoot:true, reachable:true };
for (const {id} of nextAlbumsBoard(career).rows) {
  let result=applyNextAlbums(career,'track',{id},baseContext,30);
  assert.equal(result.ok,true,result.reason);career=result.save;
  let beat;
  while ((beat=nextAlbumsScene(career))) {
    result=applyNextAlbums(career,'select',{id:beat.options[0].id},{...baseContext,sceneId:beat.target.sceneId},31);
    assert.equal(result.ok,true,result.reason);career=result.save;
  }
}
const staged=withWorldPosition(career,{ version:1,sceneId:'scene-family-home',mode:'foot',
  player:{ x:7.2,y:0,z:3,heading:Math.PI },vehicle:null,seatId:null });
const cache=new Map();
assert.equal(writeSave(staged,{ getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v) }).ok,true);
const regular='tgg-world:saves:v1', qa='tgg-world:qa:family-house:saves:v1';
const sentinel='regular-career-must-not-change-from-release-qa';
const browser=await chromium.launch({ executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const context=await browser.newContext({ viewport:{width:1100,height:710},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{ cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:qa,value:cache.get(SAVE_KEY)}, {name:regular,value:sentinel},
    ]}] },
  });
  const errors=[], external=[];
  await context.route('**/*', route=>{
    const dest=new URL(route.request().url());
    if(dest.origin===url.origin||['data:','blob:'].includes(dest.protocol))return route.continue();
    external.push(dest.href);return route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(35_000);
  const byButton=(name,where=page)=>where.getByRole('button',{name,exact:typeof name==='string'}).first();
  const phone=page.getByRole('dialog',{name:'Phone'});
  const arc=page.getByRole('dialog',{name:'Demon House'});
  const prompt=page.locator('.w-prompt-label');
  const state=()=>page.evaluate(()=>window.__TGG_WORLD__?.save);
  const snapshots=[];
  const log = info => { snapshots.push(info); console.log(info); };
  async function continueGame() {
    await byButton(/^Continue(?:\s|$)/i).click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home');
  }
  async function openLibrary() {
    await page.keyboard.press('p');
    await byButton('Phone home',phone).click();
    await byButton(/^Missions(?:\b|\s)/i,phone).click();
    const index=phone.locator('details').filter({hasText:'Yung Superstar · 21-release library'});
    if(!await index.evaluate(el=>el.open))await index.locator('summary').click();
    return index;
  }
  async function cue(step,answer) {
    await prompt.filter({hasText:new RegExp('Demon House: '+step,'i')}).waitFor();
    await page.keyboard.press('e');
    await arc.waitFor();
    await byButton(answer,arc).click();
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await continueGame();
  log('Continued into the family house on the disposable save');
  const before=await state();
  const library=await openLibrary();
  log('Opened release index');
  assert.equal(await library.locator('section .w-mission-row').count(),21);
  assert.match(await library.getByText('Existing story · Music Chapter 3',{exact:true}).first().textContent(),/Existing story/);
  await byButton('Track Demon House',library).click();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.releaseArcs?.active==='demon-house');
  log('21-release library and tracked release saved');
  await cue('verse','Sketch the room and mark the reflection');
  await cue('hook','Tune the home room');
  await cue('consequence','Mark a soft corner for the microphone');
  log('Completed the first consequence task');
  assert.equal((await state()).world.releaseArcs.task,1);
  assert.equal((await state()).profile.cash,before.profile.cash);
  await page.reload({waitUntil:'domcontentloaded'});
  await continueGame();
  assert.equal((await state()).world.releaseArcs.task,1);
  await cue('consequence','Log the furniture position and room noise');
  const done=await state();
  assert.equal(done.world.releaseArcs.receipts['demon-house'].effect,'Home acoustic map');
  assert.equal(done.profile.cash,before.profile.cash);
  assert.equal(done.profile.reputation,before.profile.reputation+3);
  assert.deepEqual(done.world.nextAlbums,before.world.nextAlbums);
  await page.reload({waitUntil:'domcontentloaded'});
  await continueGame();
  assert.equal((await state()).profile.reputation,done.profile.reputation);
  assert.equal((await state()).world.releaseArcs.receipts['demon-house'].effect,'Home acoustic map');
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),regular),sentinel);
  const afterLibrary=await openLibrary();
  assert.equal(await byButton('Track Demon House',afterLibrary).count(),0);
  assert.equal(await afterLibrary.getByText('Home acoustic map',{exact:true}).count(),1);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  snapshots.push('played at family table', 'continued mid-branch', 'one REP settlement and receipt survived a second Continue');
  await writeFile(out+'/release-arcs.json',JSON.stringify({
    prerequisiteChapters:'fixture', executed:['Demon House / Tune the home room'],
    snapshots, regularSaveUntouched:true, errors, external,
  },null,2));
  console.log('PASS release arcs · complete in-game Demon House route, mid-arc reload, permanent credit, and regular-save isolation');
} finally { await browser.close(); }
