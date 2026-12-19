// Disposable local Studio 808 QA career; advance progress only with gameplay input.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [address,out]=process.argv.slice(2),url=new URL(address);
assert.equal(url.origin,`http://127.0.0.1:${url.port}`);
await mkdir(out,{recursive:true});
const marker='ordinary-career-untouched-pachino-master-print';
const qa='tgg-world:qa:family-house:saves:v1';
const {save}=createCareerSave({profile:{id:'pachino-master-print-qa',name:'Jordan',nickname:'Local',cash:1400,careerId:'producer'}});
save.world.hour=12;save.world.timeOfDay='day';
save.world.entry={...save.world.entry,stage:'chester',starterGaragePending:false};
save.settings={...save.settings,displayProfile:'mobile-low',sound:true,reducedMotion:true};
const storage=new Map();
assert.ok(writeSave(withWorldPosition(save,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:37.8,y:0,z:34.84,heading:0},vehicle:null,seatId:null}),
{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
const context=await browser.newContext({viewport:{width:880,height:520},storageState:{cookies:[],origins:[
  {origin:url.origin,localStorage:[{name:qa,value:storage.get(SAVE_KEY)},{name:SAVE_KEY,value:marker}]},
]}});
await context.addInitScript(()=>{
  window.pachinoAudioStarts=0;
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){
    if(document.querySelector('.w-sequencer'))window.pachinoAudioStarts++;
    return start.apply(this,args);
  };
  window.pachinoPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.pachinoPad]});
});
const page=await context.newPage();page.setDefaultTimeout(60_000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const snapshot=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress);
// The menu poll is throttled to 70 ms even on a 60 Hz display.
const frames=()=>page.evaluate(()=>new Promise(resolve=>{const start=performance.now();const frame=t=>t-start<100?requestAnimationFrame(frame):resolve();requestAnimationFrame(frame);}));
const dialog=page.locator('.w-dialogue[data-pad-choice]');
async function press(index,until){
  if((index===2||index===0)&&await dialog.isVisible())
    await page.locator('.w-dialogue[data-pad-choice][data-pad-ready]').waitFor();
  const set=pressed=>page.evaluate(([n,on])=>Object.assign(window.pachinoPad.buttons[n],{pressed:on,value:Number(on)}),[index,pressed]);
  await set(true);try{if(until)await until();else await frames();}finally{await set(false);await frames();}
}
async function resume(){
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().dispatchEvent('click');
  await page.waitForFunction(()=>!!window.__TGG_WORLD__?.session?.debugPose().scene);
  await page.locator('.w-loadscreen').waitFor({state:'hidden'});
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.skipCinematic?.();});
}
async function walk(x,z){
  for(let attempt=0;attempt<12;attempt++){
    const pose=await page.evaluate(({x,z})=>{
      const s=window.__TGG_WORLD__.session;
      for(let i=0;i<24;i++){
        const p=s.debugPose().player,gap=Math.hypot(x-p.x,z-p.z);
        if(gap<.21)break;
        s.debugFace(Math.atan2(x-p.x,z-p.z));
        window.pachinoPad.axes[1]=gap<.7?-.54:-1;s.debugTick(.042);
      }
      window.pachinoPad.axes[1]=0;s.debugTick(.042);
      return s.debugPose();
    },{x,z});
    assert.equal(pose.scene,'scene-chester-second-spin');
    if(Math.hypot(pose.player.x-x,pose.player.z-z)<.29)return;
    await frames();
  }
  assert.fail('Jordan could not walk to '+x+','+z);
}
const open=label=>press(2,()=>dialog.getByRole('button',{name:label,exact:true}).waitFor());
const close=()=>dialog.waitFor({state:'hidden'});
async function choose(label){
  const option=dialog.getByRole('button',{name:label,exact:true});
  for(let i=0;i<6;i++){
    if(await option.evaluate(el=>el===document.activeElement)){await press(2,close);return;}
    const current=await page.evaluate(()=>document.activeElement.textContent.trim());
    await press(13,()=>page.waitForFunction(text=>document.activeElement.textContent.trim()!==text,current));
  }
  assert.fail('Xbox focus did not reach: '+label);
}
async function enterRecords(){
  await page.locator('.w-prompt:not(.hidden)').getByText(/Enter Second Spin Records/).waitFor();
  await press(2,()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-second-spin'));
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().actors.some(a=>a.id==='pachino'&&a.authored));
}
const deskMark=async()=>{await walk(1.1,2.5);await walk(3.12,2.5);await walk(3.12,1.65);};
const actorMark=async()=>{await walk(3.12,2.5);await walk(1.1,2.5);await walk(1.1,1.25);};
const prompt=page.locator('.w-prompt:not(.hidden)');
const waitStep=n=>page.waitForFunction(n=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.active?.step===n,n);
const ordinaryMusic=()=>page.evaluate(()=>({music:window.__TGG_WORLD__.save.world.music,releases:window.__TGG_WORLD__.save.releases}));
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});await resume();await enterRecords();
  await walk(1.1,1.25);
  await open('Start Star Carolina Master Print');await press(1,close);
  assert.equal((await snapshot()).active,null);
  await open('Start Star Carolina Master Print');await choose('Start Star Carolina Master Print');
  await waitStep(0);
  const before=await ordinaryMusic();
  await deskMark();
  async function desk(letter,bass){
    await prompt.getByText(new RegExp('Audition Reference '+letter)).waitFor();
    const panel=page.getByRole('dialog',{name:new RegExp('Reference '+letter+'.*session')});
    await press(2,()=>panel.waitFor());
    await page.locator('.w-sequencer[data-pad-ready]').waitFor();
    const mix=panel.getByRole('combobox',{name:'Practice mix'});
    assert.ok(await mix.isDisabled());
    await panel.getByText(new RegExp('Bass '+bass+'%')).waitFor({state:'attached'});
    const confirm=panel.getByRole('button',{name:'Confirm audition',exact:true});
    assert.ok(await confirm.isDisabled());
    return {panel,confirm};
  }
  const cancelled=await desk('A',100);
  await press(1,()=>cancelled.panel.waitFor({state:'hidden'}));await waitStep(0);
  async function complete(letter,bass,step){
    const beforeSounds=await page.evaluate(()=>window.pachinoAudioStarts);
    const {panel,confirm}=await desk(letter,bass);
    await press(0,()=>panel.getByRole('button',{name:/ Stop$/}).waitFor());
    await panel.getByText('Full reference loop auditioned. Confirm to continue.',{exact:true}).waitFor();
    assert.ok(await page.evaluate(n=>window.pachinoAudioStarts>n,beforeSounds),'the reference played no synth voices');
    await press(13,()=>page.waitForFunction(()=>document.activeElement?.textContent.trim()==='Confirm audition'));
    assert.ok(await confirm.evaluate(el=>el===document.activeElement));
    await press(2,()=>panel.waitFor({state:'hidden'}));await waitStep(step);
  }
  await complete('A',100,1);await complete('B',55,2);
  await actorMark();
  await open('Choose Reference A · Bass 100%');await choose('Choose Reference A · Bass 100%');await waitStep(2);
  await open('Choose Reference B · Bass 55%');await choose('Choose Reference B · Bass 55%');await waitStep(3);
  await deskMark();
  await prompt.getByText(/Print private master cue card/).waitFor();
  await press(2,()=>page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCarolinasCast().progress.redeemed['tgg-cast-1086:pachino']===true));
  const progress=await snapshot();
  await page.reload({waitUntil:'domcontentloaded'});await resume();
  assert.deepEqual(await snapshot(),progress);
  await enterRecords();await walk(1.1,1.25);
  await open('Read your private master cue card');
  assert.deepEqual(await ordinaryMusic(),before);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),marker);
  assert.deepEqual(errors,[]);
  const frame=await page.evaluate(()=>window.__TGG_WORLD__.session.captureFrame());
  assert.ok(frame?.startsWith('data:image/png;base64,')&&frame.length>6000);
  await writeFile(out+'/star-carolina-master-print.png',Buffer.from(frame.split(',')[1],'base64'));
  await writeFile(out+'/receipt.json',JSON.stringify({progress,actualSynthAuditions:2,privatePrintOnly:true,inputs:'simulated Xbox X/A/B/D-pad and stick',regularSlotUntouched:true,errors},null,2));
  console.log('PASS Pachino: Xbox desk cancel, two original synth references, wrong/right trim, physical private print, Continue');
}finally{await browser.close();}
