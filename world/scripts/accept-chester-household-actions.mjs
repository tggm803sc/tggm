/** Chester-only TV, wardrobe, and bed sidecar. No product/debug action writes. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { skipMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { CHESTER_BED_REST } from '../src/world/game/home-detail-effects.js';
import { FAMILY_TV } from '../src/world/life/family-visits.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out,input='keyboard']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1','never open a production origin');
assert.ok(['keyboard','xbox'].includes(input));
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='unrelated-career-bytes-must-not-change';
const fakeName='Household Sidecar QA';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:fakeName}),
  backgroundId:'graft',careerId:'producer',now:10});
const base=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const fixture=withWorldPosition({...base,world:{...base.world,life:{...base.world.life,
  activities:{...base.world.life?.activities,stats:{energy:18,stress:29}},
}}},{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:FAMILY_TV.x,y:0,z:FAMILY_TV.z,heading:Math.PI},vehicle:null,seatId:null});
const data=new Map();
assert.ok(writeSave(fixture,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const context=await browser.newContext({viewport:{width:1024,height:720},serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:qaKey,value:data.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
if(input==='xbox')await context.addInitScript(()=>{
  const pad={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],
    buttons:Array.from({length:16},()=>({pressed:false,value:0})),vibrationActuator:null};
  window.__householdPad=pad;
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
});
const page=await context.newPage();
page.setDefaultTimeout(90000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const result=()=>page.evaluate(()=>{
  const {session,save}=window.__TGG_WORLD__;
  return {avatar:save.profile.avatar,cash:save.profile.cash,xp:save.profile.xp,entry:save.world.entry,
    energy:save.world.life?.activities?.stats?.energy,stress:save.world.life?.activities?.stats?.stress,
    sleep:save.world.life?.bodyCare?.sleep,clock:session.clock(),
    savedClock:{hour:save.world.hour,day:save.world.day},
    seat:session.debugSeating().player,details:session.debugHomeDetails(),
    physical:session.debugHomePhysicalControls()};
});
async function resume(){
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugHomePhysicalControls);
  assert.equal((await result()).avatar.name,fakeName);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
}
async function stageApproach(x,z,heading=Math.PI){
  // These are registered clear floor points, not activated furniture or an
  // opening route proof. Read the house transform from the rendered property.
  await page.evaluate(({x,z,heading})=>{
    const session=window.__TGG_WORLD__.session;
    const offset=session.debugHomePhysicalControls()?.houseOffsetZ||0;
    session.debugTeleport(x,z+offset,heading);
  },{x,z,heading});
}
async function activate(label,next,args){
  await page.getByRole('button',{name:label}).waitFor({state:'visible'});
  if(input==='xbox'){
    await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
    await page.evaluate(()=>{window.__householdPad.buttons[2].pressed=true;});
    try{await page.waitForFunction(next,args);}
    finally{await page.evaluate(()=>{window.__householdPad.buttons[2].pressed=false;});}
    // A separate queued X requires one frame with the button released.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }else{
    await page.keyboard.press('e');
    await page.waitForFunction(next,args);
  }
}
async function capture(kind){
  const state=await page.evaluate(()=>{
    const {session}=window.__TGG_WORLD__;
    return {image:session.captureFrame(),calls:session.debugRenderAudit().calls};
  });
  assert.ok(state.calls>0&&state.image?.startsWith('data:image/png;base64,'));
  const name='chester-'+kind+'-'+input+'.png';
  await writeFile(out+'/'+name,Buffer.from(state.image.split(',')[1],'base64'));
  return {name,drawCalls:state.calls};
}
try{
  assert.ok((await page.goto(url.href,{waitUntil:'domcontentloaded'}))?.ok());
  await resume();
  await page.evaluate(()=>{
    const session=window.__TGG_WORLD__.session;
    if(session.debugScene()?.sceneId!=='scene-family-home')session.enterScene('scene-family-home');
    session.skipCinematic?.();
    session.applyProfile('mobile-low');
    // Set only the initial proper evening lighting; never set time after this.
    session.debugSetHour(21);
  });
  const before=await result(),evidence={};
  assert.equal(before.energy,18);
  assert.equal(before.sleep,undefined);
  await stageApproach(FAMILY_TV.x,FAMILY_TV.z);
  await activate(/switch on the TV/i,()=>window.__TGG_WORLD__.session.debugHomeDetails().tv?.frame>2);
  evidence.television=await capture('tv-playing');
  await activate(/switch off the TV/i,()=>window.__TGG_WORLD__.session.debugHomeDetails().tv===null);
  const {wardrobe}=before.physical;
  assert.ok(wardrobe?.approach);
  await stageApproach(wardrobe.approach.x,wardrobe.approach.z,0);
  await activate(/slide open the wardrobe/i,()=>window.__TGG_WORLD__.session.debugHomePhysicalControls()?.wardrobe.open>.94);
  assert.equal((await result()).avatar.outfit,before.avatar.outfit);
  evidence.wardrobe=await capture('closet-open');
  await activate(/wear .+ and close the wardrobe/i,original=>{
    const {session,save}=window.__TGG_WORLD__;
    return save.profile.avatar.outfit!==original&&session.debugHomePhysicalControls()?.wardrobe.open===0;
  },before.avatar.outfit);
  await stageApproach(CHESTER_BED_REST.approachX,CHESTER_BED_REST.approachZ);
  const restedFrom=await result();
  await activate(/sleep in your bed/i,()=>{
    const session=window.__TGG_WORLD__.session;
    return session.debugSeating().player?.phase==='seated'&&session.debugHomeDetails().duvet?.tuck>.5;
  });
  const sitting=await result();
  assert.equal(sitting.sleep,undefined,'getting into bed does not advance the save yet');
  evidence.bed=await capture('bedding');
  await page.waitForFunction(()=>!!window.__TGG_WORLD__.save.world.life?.bodyCare?.sleep);
  const rested=await result();
  assert.equal(rested.sleep.place,'chester-family-home');
  assert.ok(rested.energy>=restedFrom.energy+35);
  assert.ok(rested.stress<=restedFrom.stress-8);
  assert.equal(rested.sleep.napMinutes,30);
  assert.equal(rested.clock.day,restedFrom.clock.day);
  assert.equal(rested.savedClock.day,rested.clock.day);
  assert.ok(rested.savedClock.hour>=rested.sleep.wakeHour);
  assert.ok(rested.clock.hour-restedFrom.clock.hour>=.5,
    'the real session adopted the half-hour rest advance');
  await activate(/get out of bed/i,()=>{
    const session=window.__TGG_WORLD__.session;
    return !session.debugSeating().player&&session.debugHomeDetails().duvet===null;
  });
  const after=await result();
  assert.equal(after.cash,before.cash);
  assert.equal(after.xp,before.xp);
  assert.deepEqual(after.entry,before.entry);
  await page.reload({waitUntil:'domcontentloaded'});
  await resume();
  const restored=await result();
  assert.equal(restored.avatar.outfit,after.avatar.outfit);
  assert.deepEqual(restored.sleep,rested.sleep);
  assert.equal(restored.clock.day,rested.clock.day);
  assert.ok(restored.clock.hour>=rested.sleep.wakeHour,'Continue did not rewind the nap');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/chester-household-'+input+'.json',JSON.stringify({
    input,visit:'Chester only',staging:'separate clear room approaches plus initial 21:00',
    televisionAnimated:true,wardrobeOutfit:restored.avatar.outfit,rest:restored.sleep,
    napMinutes:rested.sleep.napMinutes,wakeHour:rested.sleep.wakeHour,restoredClock:restored.clock,
    energyBefore:restedFrom.energy,energyAfter:rested.energy,continuePersisted:true,
    unrelatedCareerUntouched:true,evidence,
  },null,2));
  console.log('PASS Chester household TV, sliding wardrobe, and seated rest',input);
}catch(error){
  console.error('Household sidecar state',await result().catch(()=>null));
  throw error;
}finally{await browser.close();}
