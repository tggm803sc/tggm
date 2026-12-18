/** Chromium on the combined loopback build; use separate disposable QA saves. */
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { applyMissionResult, createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_COURTHOUSE_CYPHER } from '../src/world/chester-crew.js';

const [url,out]=process.argv.slice(2), target=new URL(url);
assert.equal(target.origin,'http://127.0.0.1:'+target.port);
assert.equal(target.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const regularSentinel='untouched-regular-career';
const qaKey='tgg-world:qa:family-house:saves:v1';
const single=process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1';
const launch=()=>chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
  ...(single?['--no-zygote','--single-process']:[]),
]});
let browser=await launch();
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester Crew QA'}),
  backgroundId:'graft',careerId:'producer',now:10}).profile;
const base=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
base.settings={...base.settings,profile:'mobile-low',displayProfile:'mobile-low',reducedMotion:true,sound:false};
const errors=[], external=[], evidence={};
let context;
async function open(save,x,z,{accelerated=false}={}){
  if(context){
    if(single){await browser.close();browser=await launch();}
    else await context.close();
  }
  const map=new Map(),storage={getItem:key=>map.get(key),setItem:(key,val)=>map.set(key,val)};
  assert(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-neighborhood',mode:'foot',
    player:{x,y:0,z,heading:0},vehicle:null,seatId:null}),storage).ok);
  context=await browser.newContext({
    viewport:{width:900,height:640},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:target.origin,localStorage:[
      {name:qaKey,value:map.get(SAVE_KEY)},{name:SAVE_KEY,value:regularSentinel}]}]},
  });
  await context.addInitScript(()=>{
    const pad={connected:true,mapping:'standard',id:'Chester QA Xbox',index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
    window.__chesterCrewTestPad=pad;
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  });
  await context.route('**/*',route=>{
    const parsed=new URL(route.request().url());
    if(!['http:','https:'].includes(parsed.protocol)||parsed.origin===target.origin)return route.continue();
    external.push(parsed.origin);
    return route.abort();
  });
  const page=await context.newPage();
  if(accelerated)await page.clock.install();
  page.setDefaultTimeout(45_000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose);
  await page.evaluate(([x,z])=>{
    const session=window.__TGG_WORLD__.session;
    session.applyProfile('mobile-low');
    session.skipCinematic();
    if(session.sceneName!=='neighborhood')session.enterScene('scene-neighborhood',{spawn:{x,z,heading:0}});
    session.debugTeleport(x,z,0);
  },[x,z]);
  return page;
}
const interact=(page,prompt)=>page.getByRole('button',{name:prompt}).first().waitFor({state:'visible'});
const preserved=page=>page.evaluate(key=>localStorage.getItem(key),SAVE_KEY);
const pad=async(page,index)=>page.evaluate(async index=>{
  const key=window.__chesterCrewTestPad.buttons[index];
  const sampled=async(count,minimum)=>{
    const start=performance.now();
    for(let frames=0;frames<count||performance.now()-start<minimum;frames++)
      await new Promise(requestAnimationFrame);
  };
  key.pressed=key.touched=true;key.value=1;
  try{await sampled(4,130);}finally{key.pressed=key.touched=false;key.value=0;}
  await sampled(4,150);
},index);

try{
  const {x,z}=CHESTER_COURTHOUSE_CYPHER;
  const duel=await open(base,x,z,{accelerated:true});
  await interact(duel,/flash cypher/i);
  await duel.screenshot({path:out+'/courthouse-flash-cypher-approach.png'});
  await pad(duel,2);
  const panel=duel.getByRole('dialog',{name:'Courthouse Flash Cypher 1v1'});
  await panel.waitFor({state:'visible'});
  await duel.waitForFunction(()=>document.activeElement?.textContent==='Lock REP and start');
  await pad(duel,0);
  // Shorten the AI-only wait on software Chromium. The player still has to
  // select and submit a real card with normal Xbox input afterwards.
  await duel.clock.fastForward(45_050);
  const card=panel.locator('.cypher-cards button:enabled').first();
  await card.waitFor({timeout:100_000});
  for(let turn=0;turn<10;turn++){
    if(await duel.evaluate(()=>document.activeElement?.matches('.cypher-cards button:enabled')))break;
    await pad(duel,13);
  }
  assert.equal(await duel.evaluate(()=>document.activeElement?.matches('.cypher-cards button:enabled')),true);
  await pad(duel,0);
  await panel.locator('.cypher-player').filter({hasText:'Jordan:'}).waitFor({state:'visible'});
  await duel.screenshot({path:out+'/courthouse-flash-cypher-card.png'});
  assert.equal(await preserved(duel),regularSentinel);
  evidence.courthouse='Real marker, synthetic Xbox X to open and A to start, AI wait accelerated, D-pad/A selected a native verse card; no full duel or settlement claimed.';
  console.log('Courthouse Xbox marker, start and verse passed.');

  const maya='maya-osei';
  const seeded=applyMissionResult(base,{missionId:'m1-02-the-room'}).save;
  const counter=await open(seeded,-6.64,20.65);
  const cash=await counter.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
  assert.equal(await counter.evaluate(contactId=>{
    const session=window.__TGG_WORLD__.session;
    session.phoneAction('call',{contactId});
    return session.phoneAction('planCrewHangout',{kind:'chester-counter',contactId});
  },maya),true);
  await interact(counter,/meet Maya at the Chester Counter booth/i);
  await pad(counter,0);
  await counter.waitForFunction(()=>window.__TGG_WORLD__.save?.world?.crewHangout?.stage==='met');
  await counter.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(-10.31,20.65,Math.PI));
  await interact(counter,/sit.*outdoor booth/i);
  await counter.waitForFunction(()=>window.__TGG_WORLD__.session.debugLiveDialogue()===null);
  await pad(counter,0);
  await counter.waitForFunction(()=>window.__TGG_WORLD__.session.debugSeating().player?.phase==='seated');
  await interact(counter,/catch up with Maya/i);
  await counter.screenshot({path:out+'/chester-counter-outdoor-booth-crew.png'});
  await pad(counter,0);
  await counter.waitForFunction(()=>window.__TGG_WORLD__.save.world.lastCrewHangout?.kind==='chester-counter');
  const receipt=await counter.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,row:window.__TGG_WORLD__.save.world.lastCrewHangout}));
  assert.equal(receipt.row.contactId,maya);
  assert.equal(receipt.cash,cash);
  assert.equal(await preserved(counter),regularSentinel);
  evidence.counter='Actual Maya arrival, the actual Chester Counter booth and Xbox A catch-up, one receipt with unchanged cash.';
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/chester-crew-cypher-receipt.json',JSON.stringify({ok:true,evidence,errors,external},null,2)+'\n');
  console.log(JSON.stringify({ok:true,evidence}));
}finally{await browser.close();}
