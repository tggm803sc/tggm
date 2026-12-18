/** Loopback-only Chester return-supper acceptance, one throwaway slot per input. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { skipMovingDay } from '../src/world/entry.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { HOME_DINING_SEATS } from '../src/world/game/furniture-seating.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out,input='keyboard']=process.argv.slice(2);
const url=new URL(entry);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
assert.ok(['keyboard','xbox','reduced'].includes(input));
const reduced=input==='reduced';
const qaKey='tgg-world:qa:family-house:saves:v1';
const sentinel='unrelated career slot must remain byte-identical';
const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester family supper QA'}),
  backgroundId:'graft',careerId:'producer',now:10});
const base=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
const chair=HOME_DINING_SEATS[2];
const at={x:chair.approachX,z:chair.approachZ,y:0,heading:chair.heading};
const fixture=withWorldPosition({...base,world:{...base.world,life:{...base.world.life,
  activities:{...base.world.life?.activities,stats:{hunger:40}},
}}},{version:1,sceneId:'scene-family-home',mode:'foot',player:at,vehicle:null,seatId:null});
const storage=new Map();
assert.ok(writeSave(fixture,{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}).ok);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
const context=await browser.newContext({viewport:{width:1024,height:720},
  reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:qaKey,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
if(input==='xbox')await context.addInitScript(()=>{
  const pad={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],
    buttons:Array.from({length:16},()=>({pressed:false,value:0})),vibrationActuator:null};
  window.__supperPad=pad;
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
});
const page=await context.newPage();
page.setDefaultTimeout(85000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const action=page.getByRole('button',{name:/sit down for a family meal/i});
const continueCareer=async()=>{
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSeating);
};
const prepare=async()=>{
  // A parked QA checkpoint and approach are staged, never the actual seated state
  // or a receipt: E/X passes through the live gameplay prompt and chair controller.
  await page.evaluate(({x,z,heading})=>{
    const session=window.__TGG_WORLD__.session;
    session.skipCinematic?.();
    session.applyProfile('mobile-low');
    session.debugTeleport(x,z,heading);
  },at);
  await action.waitFor({state:'visible'});
};
const snapshot=()=>page.evaluate(()=>{
  const {session,save}=window.__TGG_WORLD__;
  return {seat:session.debugSeating(),family:save.world.life?.family??null,
    hunger:save.world.life?.activities?.stats?.hunger,cash:save.profile.cash,
    entry:save.world.entry,pose:session.debugPose().player};
});
const started=()=>page.waitForFunction((fast)=>{
  const {session,save}=window.__TGG_WORLD__;
  return fast ? save.world.life?.family?.supper : session.debugSeating().supper?.stage==='eating';
},reduced);
const press=async()=>{
  if(input!=='xbox'){await page.keyboard.press('e');return started();}
  await page.waitForFunction(()=>document.body.classList.contains('w-controller'));
  await page.evaluate(()=>{window.__supperPad.buttons[2].pressed=true;});
  try{await started();}
  finally{await page.evaluate(()=>{window.__supperPad.buttons[2].pressed=false;});}
};
const cancel=async()=>{
  if(input==='xbox')await page.evaluate(()=>{window.__supperPad.axes[1]=-1;});
  else await page.keyboard.down('w');
  try{await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugSeating().supper);}
  finally{
    if(input==='xbox')await page.evaluate(()=>{window.__supperPad.axes[1]=0;});
    else await page.keyboard.up('w');
  }
  await page.waitForFunction(()=>!window.__TGG_WORLD__.session.debugSeating().player);
};
try{
  assert.ok((await page.goto(url.href,{waitUntil:'domcontentloaded'}))?.ok());
  await continueCareer();
  await prepare();
  const before=await snapshot();
  let rendered=false;
  if(!reduced){
    await press();
    assert.equal((await snapshot()).family?.supper,undefined);
    await cancel();
    assert.equal((await snapshot()).family?.supper,undefined);
    assert.equal((await snapshot()).hunger,before.hunger);
    await prepare();
    // Collect from the live WebGL frame, not a synthetic event or render trace.
    await page.evaluate(()=>{
      window.__supperEvidence=null;
      const {session}=window.__TGG_WORLD__;
      const started=performance.now();
      const read=()=>{
        const take=session.debugSeating();
        if(take.player?.phase==='seated'&&take.meal?.active&&take.meal.bite>=1&&take.meal.bite<=2&&take.meal.chew>.1){
          window.__supperEvidence={bite:take.meal.bite,calls:session.debugRenderAudit().calls,image:session.captureFrame()};
          return;
        }
        if(performance.now()-started<30000)requestAnimationFrame(read);
      };
      requestAnimationFrame(read);
    });
  }
  await press();
  await page.waitForFunction(()=>window.__TGG_WORLD__.save.world.life?.family?.supper);
  const result=await snapshot();
  assert.equal(result.family.supper.method,reduced?'reduced-motion':'table');
  assert.equal(result.family.mealDay,result.family.supper.day);
  assert.equal(result.hunger,Math.min(100,before.hunger+24));
  assert.equal(result.cash,before.cash);
  assert.deepEqual(result.entry,before.entry);
  assert.equal(result.seat.player.phase,'seated');
  if(!reduced){
    assert.equal(result.seat.meal.finished,true);
    assert.equal(result.seat.meal.sipped,true);
    const evidence=await page.evaluate(()=>window.__supperEvidence);
    assert.ok(evidence?.calls>0&&evidence.image.startsWith('data:image/png;base64,'));
    await writeFile(out+'/chester-family-supper-'+input+'.png',Buffer.from(evidence.image.split(',')[1],'base64'));
    rendered=true;
  }
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  assert.deepEqual((await snapshot()).family,result.family);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/chester-family-supper-'+input+'.json',JSON.stringify({
    input,staged:'disposable Chester return career and standing chair approach',
    ordinaryContinue:true,seat:result.seat.player.seat,rendered,receipt:result.family.supper,
    noCashOrStoryChange:true,unrelatedCareerUntouched:true,cancelVerified:!reduced,
  },null,2));
  console.log('PASS Chester family supper',input);
}catch(error){
  console.error('Supper QA state',await snapshot().catch(()=>null));
  throw error;
}finally{await browser.close();}
