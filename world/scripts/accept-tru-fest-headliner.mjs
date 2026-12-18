/** Rendered local Tru Go Getta Fest acceptance. Start an isolated QA bundle with
 * VITE_TGG_FAMILY_HOUSE_QA=1; use a loopback URL, never a live career. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {applyMissionResult,createCareerSave,writeSave,SAVE_KEY} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {publishConsoleMaster} from '../src/world/releases.js';
import {withWorldPosition} from '../src/world/world-position.js';
import {TRU_FEST_CHECK_IN,TRU_FEST_MIC} from '../src/world/tru-fest-headliner.js';

const [entry,out,input='keyboard',route='street']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
assert.ok(['keyboard','touch'].includes(input));assert.ok(['street','staged-room'].includes(route));
const stagedRoom=route==='staged-room';
const resumedScene=stagedRoom?'scene-family-home':'scene-district';
const street={x:-48,y:0,z:160.8,heading:Math.PI};
const touch=input==='touch', sentinel='fest-qa-must-not-write-regular-career';
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Fest QA'}),
  backgroundId:'graft',careerId:'entrepreneur',now:10}).profile;
let save=skipMovingDay(createCareerSave({profile:{...profile,cash:6500},now:20}).save,21).save;
for(const [missionId,flag] of [
  ['m3-04-signature','signature-own'],['m4-04-meridian-festival','festival-open'],
  ['m4-26-owner-block','owner-ade-partnership'],['m4-28-last-twenty',null],['m4-33-pier-twelve','catalog-masters'],
])save=applyMissionResult(save,{missionId,rewards:{flags:flag?[flag]:[]},at:22}).save;
for(const [i,title] of ['Light off Tryon','Room Door Open','First Light Home'].entries()){
  const released=publishConsoleMaster(save,{title,signature:'fest-qa-'+i,channel:'independent',day:i+1,at:23+i});
  assert.ok(released.ok,released.reason);save=released.save;
}
save=withWorldPosition({...save,settings:{...save.settings,profile:'mobile-low',displayProfile:'mobile'},
  world:{...save.world,hour:19}},{version:1,sceneId:resumedScene,mode:'foot',
  player:stagedRoom?{x:-5.6,y:0,z:-3,heading:Math.PI/2}:street,vehicle:null,seatId:null});
const memory=new Map();
assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:960,height:640},
  hasTouch:touch,isMobile:touch,serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,
    localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
const page=await ctx.newPage(),errors=[];
page.setDefaultTimeout(100000);
page.on('pageerror',error=>errors.push(error.message));
page.on('crash',()=>console.error('Chrome page crashed'));
page.on('console',entry=>{if(entry.type()==='error')console.warn('Browser:',entry.text().slice(0,160));});
const pose=({x,z})=>page.evaluate(([x,z])=>window.__TGG_WORLD__.session.debugTeleport(x,z,Math.PI),[x,z]);
async function act(name){
  const prompt=page.getByRole('button',{name});
  await prompt.waitFor({state:'visible'});
  if(touch)await prompt.tap();else await page.keyboard.press('e');
}
async function continued(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugTruFest);
}
const state=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugTruFest());
const receipt=()=>page.evaluate(()=>window.__TGG_WORLD__.save.world.life?.truFestHeadliner);
try{
  assert.ok((await page.goto(url.href,{waitUntil:'load'}))?.ok());
  await continued();
  console.log('Disposable QA Continue booted');
  await page.evaluate(()=>{
    const {session}=window.__TGG_WORLD__;
    session.skipCinematic?.();session.applyProfile('mobile-low');
    session.debugSetHour(19);
  });
  // Only stage starting approach positions, never the venue handoff, actions,
  // timing, receipts or Continue. The headless session regression also walks.
  if(stagedRoom){
    // A separately labeled lean renderer fixture if loading the outdoor city
    // is impractical. The standard default still uses the ordinary street door.
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugEnterVenue('meridian-festival'));
  }else{
    await pose(street);
    await act(/enter Meridian Festival/i);
  }
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugScene()?.sceneId==='scene-venue-meridian-festival');
  console.log('Arrived in rendered Meridian Festival room:',route);
  const cash=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  await pose(TRU_FEST_CHECK_IN);
  await act(/check in for Tru Go Getta Fest/i);
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugTruFest().phase==='checked-in');
  assert.equal(await receipt(),undefined);
  console.log('Check-in confirmed the three owned masters');
  await pose(TRU_FEST_MIC);
  await act(/start the three-song set/i);
  for(let i=0;i<3;i++){
    await page.waitForFunction(index=>window.__TGG_WORLD__.session.debugTruFest().cue===index,i);
    await act(/hit the drop/i);
    await page.waitForFunction(index=>window.__TGG_WORLD__.session.debugTruFest().hit[index],i);
    console.log('Live timed drop '+(i+1)+'/3');
  }
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugTruFest().phase==='played');
  assert.deepEqual((await state()).hit,[true,true,true]);
  assert.equal(await receipt(),undefined);
  const frame=await page.evaluate(async()=>{
    const {session}=window.__TGG_WORLD__;
    session.debugObserve({x:0,y:2.23,z:.92,tx:0,ty:2.05,tz:-4.2});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {png:session.captureFrame(),draws:session.debugRenderAudit().calls};
  });
  assert.ok(frame.png?.startsWith('data:image/png;base64,')&&frame.draws>0);
  await writeFile(out+'/tru-fest-'+input+'.png',Buffer.from(frame.png.split(',')[1],'base64'));
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  await act(/finish the headline set/i);
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.truFestHeadliner?.cues===3);
  const earned=await receipt();
  assert.equal(earned.ownership,'player');assert.equal(earned.tracks.length,3);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),cash);
  await page.reload({waitUntil:'load'});await continued();
  assert.deepEqual(await receipt(),earned);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.world.position?.sceneId),resumedScene);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/tru-fest-'+input+'.json',JSON.stringify({
    input,route,venueDoor:!stagedRoom,stagedApproaches:true,drops:3,receipt:earned,draws:frame.draws,cashUnchanged:true,
    continuedScene:resumedScene,ordinarySaveUnchanged:true,
  },null,2));
  console.log('PASS Tru Go Getta Fest '+input+' | exact owned-master set → Continue');
}catch(error){
  console.error(await page.evaluate(()=>({scene:window.__TGG_WORLD__?.session?.debugScene?.().sceneId,
    show:window.__TGG_WORLD__?.session?.debugTruFest?.(),prompt:document.querySelector('.w-prompt')?.textContent})).catch(()=>null));
  throw error;
}finally{await browser.close();}
