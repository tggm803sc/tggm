/** Exact localhost Act 4 authored scene replay. Never reads or uses a real career. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { ACT4_CAREER_CHAPTERS } from '../src/world/act4-festival.js';
import { ACT4_ENDING_MISSION_ID } from '../src/world/act4-offer.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { day4Mission } from '../src/world/day4-missions.js';
import { missionById } from '../src/world/data/story.js';
import { skipMovingDay } from '../src/world/entry.js';
import { missionAvailable, orderedMissions } from '../src/world/progression.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { venueById } from '../src/world/venues.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out,scenario='pier']=process.argv.slice(2);
const launch=new URL(entry);
assert.equal(launch.protocol,'http:');
assert.equal(launch.hostname,'127.0.0.1');
const examples={
  voss:{id:'m4-02-the-better-version'},
  hearing:{id:'m4-08-three-minutes'},
  festival:{id:'m4-04-meridian-festival'},
  diner:{id:'m4-10-sunday-run',afterFestival:true},
  pier:{id:ACT4_ENDING_MISSION_ID,afterFestival:true,choose:{'a45-pier-sentence':'catalog-masters'}},
};
const setting=examples[scenario];
const capture=process.env.TGG_CAPTURE_EVIDENCE==='1';
assert.ok(setting,'expected voss, hearing, festival, diner or pier');
const definition=day4Mission(setting.id), venue=venueById(definition.venueId);
assert.ok(venue);
assert.ok(definition.beats.every(beat=>beat.kind==='talk'),'this staged acceptance only owns talk/choice beats');

const sentinel='Act 4 QA must not read or change this unrelated career key.';
const profile=createPlayerProfile({backgroundId:'graft',careerId:'artist',now:10,
  avatar:defaultAvatarConfig({name:'Staged Act 4 QA'})}).profile;
const base=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const order=orderedMissions(), index=order.findIndex(row=>row.id===setting.id);
assert.ok(index>0);
const alt=new Set(ACT4_CAREER_CHAPTERS.filter(row=>row.careerId!=='artist').map(row=>row.missionId));
const prior=order.slice(0,index).filter(row=>!alt.has(row.id)&&row.chapterId!=='ch-a4-04').map(row=>row.id);
const seed=withWorldPosition({...base,progress:{...base.progress,missionsCompleted:prior},
  world:{...base.world,day:4,hour:scenario==='diner'?1:19,
    story:{...base.world.story,decisions:{},flags:{'signature-own':true,
      ...(setting.afterFestival?{'festival-open':true,'festival-independent':true,'festival-stake':true}:{})}}}},
{version:1,mode:'foot',sceneId:'scene-district',player:{x:venue.entrance.x,z:venue.entrance.z,y:0,heading:0},
  vehicle:null,seatId:null});
assert.ok(missionAvailable(seed,missionById(setting.id)).available,'otherwise the fixture does not have the authored prerequisites');
const storage=new Map();
assert.ok(writeSave(seed,{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const context=await browser.newContext({viewport:{width:960,height:690},serviceWorkers:'block',storageState:{
  cookies:[],origins:[{origin:launch.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:storage.get(SAVE_KEY)},
    {name:SAVE_KEY,value:sentinel},
  ]}],
}});
const page=await context.newPage();
page.setDefaultTimeout(65000);
const faults=[];
page.on('pageerror',error=>faults.push(error.message));
const modal=page.getByRole('dialog',{name:'Conversation'});
const prompt=label=>page.getByRole('button',{name:label});
const view=()=>page.evaluate(()=>{
  const {session,save}=window.__TGG_WORLD__;
  return {scene:session.debugScene(),pose:session.debugPose().player,clock:session.clock(),
    flags:save.world.story.flags,decisions:save.world.story.decisions,completed:save.progress.missionsCompleted,
    cash:save.profile.cash,xp:save.profile.xp,rep:save.profile.reputation};
});

async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugNpcs);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.avatar.name),'Staged Act 4 QA');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
}
async function enterDialogue(beat){
  // Stage individual clear speaking approaches in the native room. This is
  // not a claim of walking the intervening path, or full Act 1–4 traversal.
  const target=beat.point?.startsWith('npc:')?beat.point.slice(4):definition.giverId;
  await page.evaluate(id=>{
    const session=window.__TGG_WORLD__.session;
    const npc=session.debugNpcs().find(row=>row.id===id);
    if(!npc)throw new Error('No rendered actor: '+id);
    session.debugTeleport(npc.x,npc.z+1.10,Math.PI);
  },target);
  await prompt(beat.prompt.replace(/^Press E to /,'')).waitFor({state:'visible',timeout:10000});
  await page.keyboard.press('e');
  await modal.waitFor({state:'visible'});
}
try{
  assert.ok((await page.goto(launch.href,{waitUntil:'domcontentloaded'}))?.ok());
  await resume();
  assert.equal((await view()).scene.sceneId,'scene-district');
  await page.evaluate(()=>{const {session}=window.__TGG_WORLD__;session.skipCinematic?.();session.applyProfile('mobile-low');});
  await page.keyboard.press('p');
  const phone=page.getByRole('dialog',{name:'Phone'});
  await phone.waitFor({state:'visible'});
  const missions=phone.getByRole('tab',{name:/missions/i});
  if(await missions.count())await missions.click();
  else await phone.getByRole('button',{name:/^Missions(?:, [0-9]+ waiting)?$/}).last().click();
  const row=phone.locator('.w-mission-row').filter({has:page.getByText(definition.title,{exact:true})});
  await row.getByRole('button',{name:'Play',exact:true}).click();
  await phone.waitFor({state:'hidden'});
  await prompt(new RegExp(`enter ${venue.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}`,'i')).waitFor({state:'visible'});
  await page.keyboard.press('e');
  await page.waitForFunction(id=>window.__TGG_WORLD__.session.debugScene().venue===id,venue.id);
  let pierTimberContact=null;
  if(venue.id==='pier-12'){
    await page.waitForFunction(()=>{
      const session=window.__TGG_WORLD__.session;
      const pose=session.debugPose().player;
      const floor=session.debugGroundAt(pose.x,pose.z);
      return !!floor&&Math.abs(floor.top-.11)<.001&&Math.abs(pose.y-floor.top)<.01;
    },null,{timeout:12000});
    pierTimberContact=(await view()).pose.y;
  }
  console.log('Act 4 actual door entered:',venue.id);
  const evidence=[];
  for(const beat of definition.beats){
    await enterDialogue(beat);
    for(let i=0;i<40&&await modal.isVisible();i++){
      const next=modal.getByRole('button',{name:/^Continue/i});
      if(!await next.isVisible())break;
      await next.click();
    }
    if(!beat.branch){
      await modal.waitFor({state:'hidden'});
      evidence.push({beat:beat.objectiveId,speaker:beat.speakerId});
      continue;
    }
    const option=beat.branch.options.find(item=>item.id===setting.choose?.[beat.objectiveId])??beat.branch.options[0];
    const optionLocator=modal.getByRole('button').filter({has:page.getByText(option.label,{exact:true})});
    await optionLocator.waitFor({state:'visible'});
    const before=await view();
    await page.keyboard.press('Enter');
    assert.ok(await optionLocator.isVisible(),'Enter cannot skip the real choice');
    assert.deepEqual((await view()).decisions,before.decisions);
    assert.ok(!(await view()).completed.includes(setting.id));
    if(capture)await page.screenshot({path:out+`/act4-${scenario}-${beat.objectiveId}.png`,timeout:12000});
    await optionLocator.click();
    await modal.getByRole('button',{name:/^Finish/i}).click();
    await modal.waitFor({state:'hidden'});
    const key=option.effects?.decisionKey?`${setting.id}#${option.effects.decisionKey}`:setting.id;
    await page.waitForFunction(([id,choice])=>window.__TGG_WORLD__.save.world.story.decisions?.[id]?.choiceId===choice,[key,option.id]);
    evidence.push({beat:beat.objectiveId,speaker:beat.speakerId,choice:option.id,key,
      flags:option.effects.flags||[option.effects.flag].filter(Boolean)});
  }
  await page.waitForFunction(id=>window.__TGG_WORLD__.save.progress.missionsCompleted.includes(id),setting.id);
  const final=await view();
  for(const {key,choice,flags=[]} of evidence){
    if(key)assert.equal(final.decisions[key]?.choiceId,choice);
    for(const flag of flags)assert.equal(final.flags[flag],true);
  }
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const continued=await view();
  assert.equal(continued.completed.filter(id=>id===setting.id).length,1);
  for(const {key} of evidence)if(key)assert.deepEqual(continued.decisions[key],final.decisions[key]);
  assert.deepEqual([continued.cash,continued.xp,continued.rep],[final.cash,final.xp,final.rep]);
  assert.deepEqual(faults,[]);
  await writeFile(out+`/act4-${scenario}.json`,JSON.stringify({missionId:setting.id,venue:venue.id,evidence,
    scope:'disposable earned-prerequisite fixture; staged outside door and inside talk approaches; no free-road or full campaign proof',
    actualPhoneMission:true,actualDoorEntry:true,explicitChoices:true,ordinaryContinue:true,unrelatedSlotUntouched:true,
    actualChoiceFramesCaptured:capture,stagedHour:seed.world.hour,pierTimberContact},null,2));
  console.log('PASS native Act 4 scene + Continue',scenario);
}catch(error){
  console.error('Act 4 browser state',await view().catch(()=>null),
    await page.locator('.w-prompt').first().textContent().catch(()=>null));
  throw error;
}finally{await browser.close();}
