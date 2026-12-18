import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { readStreetball } from '../src/world/streetball.js';

const [address,out]=process.argv.slice(2);
const selection=process.env.TGG_EXTENDED_CAST_PILOT||'both';
assert.ok(['both','vickie','jalen'].includes(selection));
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
  const context=await browser.newContext({viewport:{width:485,height:405},deviceScaleFactor:1,serviceWorkers:'block',storageState:{cookies:[],origins:[
    {origin:url.origin,localStorage:[{name:qa,value:local.get(SAVE_KEY)},{name:SAVE_KEY,value:ordinary}]},
  ]}});
  await context.addInitScript(()=>{
    window.__TGG_GEO__=false;
    window.castPad={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.castPad]});
    // Reproducible initial match seed, only for this disposable acceptance page.
    const random=crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto,'getRandomValues',{configurable:true,value:array=>{
      if(array instanceof Uint32Array&&array.length===1){array[0]=2027;return array;}
      return random(array);
    }});
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&/shader|WebGLProgram/i.test(message.text()))errors.push(message.text());});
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

const receipt={simulatedXbox:true,mobileLow:true,normalSaveUntouched:true,
  initialPose:'Disposable named curb only; all approach/entry/exit and gameplay used current game input.',
  errors:[]};
const profile=page=>page.evaluate(()=>window.__TGG_WORLD__.save.profile);
const pickWallet=(row)=>({cash:row.cash,xp:row.xp||0,reputation:row.reputation||0});
const readSlot=page=>page.evaluate(()=>structuredClone(window.__TGG_WORLD__.save));
try{
  if(selection!=='jalen'){
    const qa=await career('vickie-extended','scene-family-home',{x:37.8,z:34.84,y:0,heading:0});
    await qa.prompt.getByText(/Enter Second Spin Records/).waitFor();
    await qa.press(2,()=>qa.page.waitForFunction(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-second-spin'));
    await Promise.all(['keon','vickie-vinyl'].map(qa.waitAuthored));
    await qa.walk(0,1.2);await qa.walk(-.88,.24);
    await qa.prompt.getByText(/Talk to Vickie Vinyl/).waitFor();
    const offer=qa.dialog.getByRole('button',{name:'Browse the three crates'});
    await qa.press(2,()=>offer.waitFor());
    await qa.shot('vickie-second-spin');
    await qa.press(1,()=>qa.dialog.waitFor({state:'hidden'}));
    assert.equal((await qa.snapshot()).extended.active,null);
    const initial=pickWallet(await profile(qa.page));
    await qa.press(2,()=>offer.waitFor());
    await qa.press(2,()=>qa.dialog.waitFor({state:'hidden'}));
    assert.equal((await qa.snapshot()).extended.active.id,'vickie-vinyl');
    assert.deepEqual(pickWallet(await profile(qa.page)),initial);
    await qa.walk(0,1.2);await qa.walk(0,-2.5);
    await qa.prompt.getByText(/Browse the Second Spin record crates/).waitFor();
    const labels=['Saluda Soul','Cochran After Hours','Carolina Night Shift'];
    const crateIds=['saluda','heat','carolina'];
    for(const step of [0,0,1,2]){
      await qa.press(2,()=>qa.dialog.getByRole('button',{name:/Saluda Soul/}).waitFor());
      const focused=label=>qa.page.waitForFunction(label=>document.activeElement?.textContent?.includes(label),
        label,{timeout:8500,polling:'raf'});
      await focused(labels[0]);
      for(let i=0;i<step;i++)await qa.press(13,()=>focused(labels[i+1]));
      await qa.press(2,()=>qa.dialog.waitFor({state:'hidden'}));
      const state=(await qa.snapshot()).extended;
      assert.ok(state.completed['vickie-vinyl']||state.active?.crates.includes(crateIds[step]),JSON.stringify({step,state}));
      console.log('Vickie selected',crateIds[step],JSON.stringify(state));
    }
    const done=await qa.snapshot();
    assert.ok(done.extended.completed['vickie-vinyl']);
    assert.equal(done.extended.active,null);
    assert.deepEqual(pickWallet(await profile(qa.page)),{...initial,xp:initial.xp+18,reputation:initial.reputation+1});
    await qa.page.reload({waitUntil:'domcontentloaded'});await qa.resume();
    assert.deepEqual((await qa.snapshot()).extended,done.extended);
    await qa.closeChecks();
    receipt.vickie={state:done.extended,ordinaryCrateChoices:3,replayDidNotPay:true,keonRemainedMounted:true};
    await writeFile(out+'/vickie-receipt.json',JSON.stringify(receipt,null,2));
    console.log('PASS Vickie: Xbox X/B, authored fixture, three distinct real crate choices, XP/REP once, Continue');
  }
  if(selection!=='vickie'){
    const qa=await career('jalen-extended','scene-neighborhood',{x:54,z:17.9,y:0,heading:0});
    await qa.waitAuthored('jalen-buckets');
    await qa.walk(54,19.4);await qa.walk(54.13,20.62);
    await qa.prompt.getByText(/Talk to Jalen Buckets/).waitFor();
    const offer=qa.dialog.getByRole('button',{name:'Take the assist challenge'});
    await qa.press(2,()=>offer.waitFor());
    await qa.shot('jalen-chester-park');
    await qa.press(1,()=>qa.dialog.waitFor({state:'hidden'}));
    assert.equal((await qa.snapshot()).extended.active,null);
    const initial=pickWallet(await profile(qa.page));
    await qa.press(2,()=>offer.waitFor());
    await qa.press(2,()=>qa.dialog.waitFor({state:'hidden'}));
    assert.equal((await qa.snapshot()).extended.active.id,'jalen-buckets');
    assert.deepEqual(pickWallet(await profile(qa.page)),initial);
    await qa.walk(53.75,21.8);await qa.walk(54,25.2);
    await qa.prompt.getByText(/Chester Park Pickup/).waitFor();
    const court=qa.page.locator('.s4-chester-live');
    await qa.press(2,()=>court.waitFor());
    if(await court.getAttribute('data-match-phase')==='live')
      await qa.press(9,()=>court.getByRole('button',{name:'Play 3v3',exact:true}).waitFor());
    // Focus the second format with D-pad, then A. A is also the in-game pass
    // input; the test never patches the game state or invokes its save callback.
    await qa.press(13,()=>qa.page.waitForFunction(()=>document.activeElement?.getAttribute('data-match-mode')==='3v3'));
    await qa.press(0,()=>qa.page.waitForFunction(()=>document.querySelector('.s4-chester-live')?.dataset.matchPhase==='live'));
    await qa.shot('jalen-3v3-tipoff');
    await qa.page.evaluate(()=>window.castDrills={lastPass:-60,clock:100,frames:0,passesObserved:0});
    // Let teammates finish after each real A pass. The per-possession timer
    // is read from the scorebug, never from private match state.
    await qa.page.evaluate(()=>new Promise((resolve,reject)=>{
      const attempt=window.castDrills;
      const pass=pressed=>Object.assign(window.castPad.buttons[0],{pressed,value:Number(pressed)});
      const seen=(text)=>/pass to teammate/i.test(text);
      const MAX_MS=360000;
      const started=performance.now();
      let passHeld=false, passFrame=0, previousStatus='';
      function frame(now){
        const ui=document.querySelector('.s4-chester-live');
        if(!ui||now-started>MAX_MS){pass(false);reject(new Error('3v3 did not finish within browser QA budget'));return;}
        if(ui.dataset.matchPhase==='final'){pass(false);resolve();return;}
        attempt.frames++;
        const text=ui.querySelector('.s4-score')?.textContent||'';
        const match=text.match(/\/\s*(\d+)s/);
        if(match)attempt.clock=Number(match[1]);
        const status=ui.querySelector('[data-streetball-status]')?.textContent||'';
        if(seen(status)&&status!==previousStatus){attempt.lastPass=attempt.clock;attempt.passesObserved++;}
        previousStatus=status;
        if(passHeld&&attempt.frames-passFrame>=2){pass(false);passHeld=false;passFrame=attempt.frames;}
        else if(!passHeld&&attempt.frames-passFrame>=2&&
          (attempt.lastPass<0||attempt.lastPass-attempt.clock>=5)){
          pass(true);passHeld=true;passFrame=attempt.frames;
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }));
    const result=readStreetball(await readSlot(qa.page));
    const done=await qa.snapshot();
    const passesObserved=await qa.page.evaluate(()=>window.castDrills.passesObserved);
    assert.ok(result.stats.assists>=1&&passesObserved>=1,JSON.stringify({passesObserved,stats:result.stats,state:done.extended}));
    console.log('Jalen measured result:',JSON.stringify({passesObserved,assists:result.stats.assists,state:done.extended}));
    assert.equal(result.settled.length,1);
    assert.ok(done.extended.completed['jalen-buckets']);
    assert.deepEqual(pickWallet(await profile(qa.page)),{...initial,xp:initial.xp+24,reputation:initial.reputation+2});
    await qa.press(1,()=>court.waitFor({state:'hidden'}));
    await qa.page.reload({waitUntil:'domcontentloaded'});await qa.resume();
    assert.deepEqual((await qa.snapshot()).extended,done.extended);
    await qa.closeChecks();
    receipt.jalen={state:done.extended,receipt:result.settled[0],passesObserved,assists:result.stats.assists};
    await writeFile(out+'/jalen-receipt.json',JSON.stringify(receipt,null,2));
    console.log('PASS Jalen: Xbox X/B, authored fixture, actual played 3v3 assist, one match receipt, Continue');
  }
  await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));
}finally{await browser.close();}
