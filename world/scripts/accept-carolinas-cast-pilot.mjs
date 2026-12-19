import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CAROLINAS_CAST_PILOT as pilot } from '../src/world/game/carolinas-cast-pilot.js';
import { readChesterRehearsal } from '../src/world/life/chester-rehearsal.js';

const [address,out]=process.argv.slice(2);
const selection=process.env.TGG_CAST_PILOT||'both';
assert.ok(['both','coach','keon'].includes(selection));
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.protocol,'http:');
await mkdir(out,{recursive:true});
const ordinary='cast-pilot-normal-save-unmodified';
const qa='tgg-world:qa:family-house:saves:v1';
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
async function career(id,sceneId,player){
  const {save}=createCareerSave({profile:{id,name:'Jordan Cast QA',cash:1400,careerId:'producer'}});
  save.world.hour=12;save.world.timeOfDay='day';
  save.world.entry={...save.world.entry,stage:'chester',starterGaragePending:false};
  save.settings={...save.settings,displayProfile:'mobile-low',sound:false};
  const local=new Map();
  assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId,mode:'foot',player,vehicle:null,seatId:null}),
    {getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)}).ok);
  const context=await browser.newContext({viewport:{width:880,height:520},storageState:{cookies:[],origins:[
    {origin:url.origin,localStorage:[{name:qa,value:local.get(SAVE_KEY)},{name:SAVE_KEY,value:ordinary}]},
  ]}});
  await context.addInitScript(()=>{
    window.castPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.castPad]});
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(65000);
  const resume=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
    await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugCarolinasCast),undefined,{timeout:90000,polling:120});
    await page.locator('.w-loadscreen').waitFor({state:'hidden',timeout:65000});
    const profile=await page.evaluate(()=>{
      const s=window.__TGG_WORLD__.session;
      s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(12);s.debugSetCamera({yaw:0});
      return s.graphics().profile;
    });
    assert.equal(profile,'mobile-low');
  };
  await page.goto(address,{waitUntil:'domcontentloaded'});await resume();
  const prompt=page.locator('.w-prompt:not(.hidden)');
  const dialog=page.locator('.w-dialogue[data-pad-choice]');
  const snapshot=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCarolinasCast());
  // Require rendered frames on release so the two controller pollers see
  // separate edges under software rendering instead of one held button.
  const settlePad=()=>page.evaluate(()=>new Promise(resolve=>{
    let frames=3;
    const step=()=>--frames?requestAnimationFrame(step):resolve();
    requestAnimationFrame(step);
  }));
  const press=async(index,until)=>{
    const set=on=>page.evaluate(([k,pressed])=>Object.assign(window.castPad.buttons[k],{pressed,value:Number(pressed)}),[index,on]);
    // Cast modal confirms are valid only after the game's controller loop
    // itself has acknowledged a release, not after an arbitrary wall delay.
    if((index===0||index===2)&&await dialog.isVisible())
      await page.locator('.w-dialogue[data-pad-choice][data-pad-ready]').waitFor({timeout:17000});
    await set(true);
    try{if(until)await until();else await settlePad();}
    finally{await set(false);await settlePad();}
  };
  // Fixed-step simulated LEFT STICK through the real walking solver. Only the
  // camera yaw is QA-set so world coordinates define a deterministic path.
  const walk=async(x,z)=>{
    const sample=async()=>page.evaluate(({x,z})=>{
      const s=window.__TGG_WORLD__.session;
      for(let i=0;i<26;i++){
        const p=s.debugPose().player,gap=Math.hypot(x-p.x,z-p.z);
        if(gap<.22)break;
        s.debugFace(Math.atan2(x-p.x,z-p.z));
        window.castPad.axes[1]=gap<.7?-.54:-1;
        s.debugTick(.045);
      }
      window.castPad.axes[1]=0;s.debugTick(.045);
      return {pos:s.debugPose().player,overlay:[...document.querySelectorAll('.w-overlay:not([hidden])')].map(v=>v.className)};
    },{x,z});
    let observed;
    for(let call=0;call<10;call++){
      observed=await sample();
      if(Math.hypot(observed.pos.x-x,observed.pos.z-z)<.3)return;
      await settlePad();
    }
    assert.fail(JSON.stringify({x,z,...observed}));
  };
  const shot=async(name)=>{
    const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
    assert.ok(frame?.startsWith('data:image/png;base64,')&&frame.length>6000);
    await writeFile(out+'/'+name+'.png',Buffer.from(frame.split(',')[1],'base64'));
  };
  const waitAuthored=id=>page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugCarolinasCast().actors.some(a=>a.id===id&&a.authored),
    id,{timeout:65000,polling:120});
  const closeChecks=async()=>{
    assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),ordinary);
    await context.close();
  };
  return {page,resume,prompt,dialog,snapshot,press,walk,shot,waitAuthored,closeChecks};
}

const receipt={simulatedXbox:true,mobileLow:true,regularSaveUntouched:true,errors:[]};
try{
 if(selection!=='keon'){
  const coach=await career('coach-cyclone','scene-neighborhood',{x:784.8,y:.093,z:116.7,heading:0});
  await coach.waitAuthored('coach-darnell');
  await coach.walk(784.8,121.5);await coach.walk(788.2,121.5);
  await coach.prompt.getByText(/Talk to Coach Darnell/).waitFor();
  await coach.press(2,()=>coach.dialog.getByText('Coach Darnell',{exact:true}).waitFor());
  await coach.shot('coach-darnell-cyclone-field');
  await coach.press(1,()=>coach.dialog.waitFor({state:'hidden'}));
  assert.equal((await coach.snapshot()).progress.active,null,'Xbox B closes without progress');
  await coach.press(2,()=>coach.dialog.getByRole('button',{name:'Run the warm-up'}).waitFor());
  await coach.press(2,()=>coach.dialog.waitFor({state:'hidden'}));
  assert.equal((await coach.snapshot()).progress.active?.step,0);
  for(const marker of pilot[0].markers)await coach.walk(marker.x,marker.z);
  const coachDone=await coach.snapshot();
  assert.equal(coachDone.progress.redeemed['tgg-cast-1086:coach-darnell'],true);
  console.log('Coach X/B and sideline completion verified; reloading to check the saved plan.');
  await coach.page.reload({waitUntil:'domcontentloaded'});await coach.resume();
  assert.deepEqual((await coach.snapshot()).progress,coachDone.progress);
  const coachResume=await coach.page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  assert.equal(coachResume.scene,'scene-neighborhood');
  assert.ok(Math.hypot(coachResume.player.x-788,coachResume.player.z-133)<1,JSON.stringify(coachResume));
  await coach.walk(788,131.5); // Continue re-enables actual grounded pad movement.
  await coach.closeChecks();
  receipt.coach=coachDone;receipt.coachResume=coachResume;
  await writeFile(out+'/coach-receipt.json',JSON.stringify({...receipt},null,2));
  console.log('PASS Coach Darnell: authored rig, Xbox X/B/X, both walked markers, field plan persists through Continue');
 }
 if(selection!=='coach'){
  const keon=await career('keon-records','scene-family-home',{x:37.8,z:34.84,y:0,heading:0});
  async function enterRecords(){
    await keon.prompt.getByText(/Enter Second Spin Records/).waitFor();
    await keon.press(2,()=>keon.page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-second-spin'));
    await keon.waitAuthored('keon');
  }
  await enterRecords();
  await keon.walk(1.1,3.48);
  await keon.press(2,()=>keon.dialog.getByRole('button',{name:'Run a listening comparison'}).waitFor());
  await keon.shot('keon-second-spin-records');
  await keon.press(1,()=>keon.dialog.waitFor({state:'hidden'}));
  assert.equal((await keon.snapshot()).progress.active,null);
  await keon.press(2,()=>keon.dialog.getByRole('button',{name:'Run a listening comparison'}).waitFor());
  await keon.press(2,()=>keon.dialog.waitFor({state:'hidden',timeout:25000}));
  await keon.walk(1.1,2.50);await keon.walk(3.12,2.50);await keon.walk(3.12,1.68);
  await keon.prompt.getByText(/Second Spin Practice Desk/).waitFor();
  const deck=keon.page.getByRole('dialog',{name:'Second Spin Practice Desk session'});
  await keon.press(2,()=>deck.waitFor());
  const focusWithPad = async (target) => {
    for (let i=0;i<42;i++) {
      if (await target.evaluate(el=>document.activeElement===el)) return;
      await keon.press(13);
      assert.equal(await deck.evaluate(el=>el.contains(document.activeElement)),true,'D-pad focus escaped the desk');
    }
    assert.fail('D-pad did not reach '+await target.getAttribute('aria-label'));
  };
  const ready = () => deck.locator(':scope[data-pad-ready]').waitFor();
  const kick = deck.getByRole('button',{name:'Kick step 2',exact:true});
  const keep = deck.getByRole('button',{name:'Keep practice take'});
  const readTake = () => keon.page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save)).then(readChesterRehearsal);
  const beforeCancel = await readTake();
  await ready();
  assert.ok(await keep.isDisabled());
  await focusWithPad(kick);
  const original=await kick.getAttribute('aria-pressed');
  await keon.press(0,()=>kick.locator(':scope:not([aria-pressed="'+original+'"])').waitFor());
  await keon.press(1,()=>deck.waitFor({state:'hidden'}));
  assert.deepEqual(await readTake(),beforeCancel,'B cancel persisted a take');
  await keon.press(2,()=>deck.waitFor());
  await ready();
  await focusWithPad(kick);
  const fresh=await kick.getAttribute('aria-pressed');
  await keon.press(2,()=>kick.locator(':scope:not([aria-pressed="'+fresh+'"])').waitFor());
  await focusWithPad(deck.getByRole('button',{name:/ Play$/}));
  await keon.press(0,()=>deck.getByRole('button',{name:/Stop/}).waitFor());
  await deck.getByText('Full loop auditioned. Your private take is ready.').waitFor();
  await focusWithPad(keep);
  await keon.press(0,()=>deck.waitFor({state:'hidden'}));
  assert.equal((await keon.snapshot()).progress.active?.step,1);
  console.log('Keon X/B and a genuinely auditioned take verified; marking the first kick.');
  const saved=await keon.page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const first=readChesterRehearsal(saved).last.pattern.kick.findIndex(Boolean);
  assert.ok(first>=0);
  await keon.walk(3.12,2.5);await keon.walk(1.1,2.5);await keon.walk(1.1,3.48);
  await keon.press(2,()=>keon.dialog.getByRole('button',{name:'Step '+(first+1),exact:true}).waitFor());
  const options=[first,(first+2)%8,(first+5)%8].sort((a,b)=>a-b);
  for(let i=0;i<options.indexOf(first);i++)await keon.press(13);
  await keon.press(2,()=>keon.dialog.waitFor({state:'hidden'}));
  const keonDone=await keon.snapshot();
  assert.equal(keonDone.progress.redeemed['tgg-cast-1086:keon'],true);
  await keon.page.reload({waitUntil:'domcontentloaded'});await keon.resume();
  assert.deepEqual((await keon.snapshot()).progress,keonDone.progress);
  const kept=await keon.page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  assert.equal(readChesterRehearsal(kept).last?.id,readChesterRehearsal(saved).last?.id);
  await keon.closeChecks();
  receipt.keon=keonDone;receipt.sequencer='simulated Xbox X/A/B and D-pad';
  await writeFile(out+'/keon-receipt.json',JSON.stringify({...receipt},null,2));
  console.log('PASS Keon: authored rig, Xbox X/B, validated practice and first kick selection, cue marker persists through Continue');
 }
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
}finally{await browser.close();}
