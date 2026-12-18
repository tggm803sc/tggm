/** Actual game door, normal walking, synthetic practice desk and isolated Continue. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readChesterRehearsal } from '../src/world/life/chester-rehearsal.js';

const url=new URL(process.argv[2]);assert.equal(url.hostname,'127.0.0.1');
const ordinary='ordinary-save-untouched-by-second-spin';
const start=createCareerSave({profile:{id:'local-practice',name:'Jordan Practice',cash:1400,careerId:'producer'}}).save;
start.world.hour=12;
const seeded=withWorldPosition(start,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:37.8,z:34.84,y:0,heading:0},vehicle:null,seatId:null});
const records=new Map();
assert(writeSave(seeded,{getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
  const context=await browser.newContext({viewport:{width:810,height:520},reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:records.get(SAVE_KEY)},{name:SAVE_KEY,value:ordinary}]}]}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
  await context.addInitScript(()=>{
    const buttons=Array.from({length:16},()=>({pressed:false,touched:false,value:0}));
    window.__practicePad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__practicePad]});
    window.__practiceMediaRequests=0;
    navigator.mediaDevices?.addEventListener?.('devicechange',()=>{});
    if(navigator.mediaDevices){
      navigator.mediaDevices.getUserMedia=()=>{window.__practiceMediaRequests++;throw Error('Unexpected mic or camera request');};
    }
  });
  const page=await context.newPage();page.setDefaultTimeout(75000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const continueCareer=async()=>{
    await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterArchitecture().outdoors?.recordsDoor);
    await page.evaluate(()=>{
      const session=window.__TGG_WORLD__.session;
      session.skipCinematic?.();session.applyProfile('mobile-low');
    });
  };
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await continueCareer();
  const readSave=()=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
  const readPose=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugPose());
  const readVisual=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterRehearsal());
  const prompt=page.locator('.w-prompt:not(.hidden)');
  const button=(i,pressed)=>page.evaluate(({i,pressed})=>{
    Object.assign(window.__practicePad.buttons[i],{pressed,value:Number(pressed)});
  },{i,pressed});
  const architecture=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture());
  const enter=async()=>{
    const at=(await architecture()).outdoors.recordsDoor;
    await page.evaluate(({x,z})=>{
      const s=window.__TGG_WORLD__.session;
      s.debugSetHour(12);s.debugSetCamera({yaw:0});s.debugTeleport(x,z-.65,0);s.debugFace(0);
    },at);
    await prompt.getByText(/Enter Second Spin Records/).waitFor();
    await button(2,true);
    try{await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-second-spin');}
    finally{await button(2,false);}
  };
  const move=async(key,axis,target,increase,heading)=>{
    await page.evaluate(yaw=>window.__TGG_WORLD__.session.debugFace(yaw),heading);
    await page.keyboard.down(key);
    try{await page.waitForFunction(([axis,target,increase])=>{
      const value=window.__TGG_WORLD__.session.debugPose().player[axis];
      return increase?value>=target:value<=target;
    },[axis,target,increase],{polling:100,timeout:35000});}
    finally{await page.keyboard.up(key);}
  };
  await enter();
  const practice=(await architecture()).interior.practice;
  await move('s','z',2.30,false,0);
  await move('w','x',practice.x-.1,true,Math.PI/2);
  await move('s','z',practice.z+.20,false,0);
  await prompt.getByText(/Second Spin Practice Desk/).waitFor();
  assert.equal((await readPose()).scene,'scene-chester-second-spin');
  assert.equal((await readVisual()).plaque,false);
  const base=await readSave();
  const panel=page.getByRole('dialog',{name:'Second Spin Practice Desk session'});
  await button(0,true);
  try{await panel.waitFor();}finally{await button(0,false);}
  await panel.getByRole('button',{name:'Close session',exact:true}).click();
  assert.equal(readChesterRehearsal(await readSave()).takes.length,0,'Cancel cannot record or award');
  await prompt.click();
  const keep=panel.getByRole('button',{name:'Keep practice take'});
  assert(await keep.isDisabled());
  await panel.getByRole('button',{name:'Kick step 2',exact:true}).click();
  await panel.getByRole('combobox',{name:'Practice mix'}).selectOption('warm-keys');
  await panel.getByRole('textbox',{name:'Session title'}).fill('Jordan · Chester First Loop');
  await panel.getByRole('button',{name:/ Play$/}).click();
  await panel.getByText('Full loop auditioned. Your private take is ready.').waitFor();
  if(process.argv[3]) await page.screenshot({path:process.argv[3]});
  await keep.click();
  await panel.waitFor({state:'hidden'});
  const saved=await readSave(),first=readChesterRehearsal(saved);
  assert.equal(first.takes.length,1);
  assert.equal(first.last.pattern.kick[1],true);
  assert.equal(first.last.mixId,'warm-keys');
  assert.equal(saved.profile.cash,base.profile.cash);
  assert.deepEqual(saved.releases,base.releases);
  assert.equal((await readVisual()).plaque,true);
  console.log('PASS actual Second Spin door and walk-in, simulated X/A, Cancel, custom audible-mode loop audition, one local practice receipt and physical plaque');
  const revision=saved.revision;
  await prompt.click();
  await panel.getByRole('button',{name:/ Play$/}).click();
  await panel.getByText('Full loop auditioned. Your private take is ready.').waitFor();
  await keep.click();await panel.waitFor({state:'hidden'});
  assert.equal((await readSave()).revision,revision,'duplicate take must not write a new revision');
  assert.equal(readChesterRehearsal(await readSave()).takes.length,1);
  await page.reload({waitUntil:'domcontentloaded'});
  await continueCareer();
  const restored=await readSave();
  assert.deepEqual(readChesterRehearsal(restored).last,first.last);
  await enter();
  assert.equal((await readVisual()).plaque,true);
  assert.equal((await readVisual()).open,false);
  assert.equal(restored.profile.cash,base.profile.cash);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),ordinary);
  assert.equal(await page.evaluate(()=>window.__practiceMediaRequests),0);
  assert.deepEqual(errors,[]);
  console.log('PASS no duplicate write, normal Continue restores exact mix and pattern, no cash/release/mic, and ordinary save untouched');
}finally{await browser.close();}
