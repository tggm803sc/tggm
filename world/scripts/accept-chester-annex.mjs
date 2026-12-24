/** Disposable localhost acceptance of the actual Chester Annex; no physical mic. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {loadStudioBrowser,describeStudioBrowser} from '../tools/tgg-browser/src/studio-runtime.mjs';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';
const [address,out]=process.argv.slice(2), url=new URL(address);
assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const seed=createCareerSave({profile:{id:'annex-qa',name:'Jordan QA',cash:950,careerId:'producer'}}).save;
const tracks=[{id:'qa-gold',title:'Gold QA',status:'released',revenue:{streams:100_000}},
  {id:'qa-plat',title:'Platinum QA',status:'released',revenue:{streams:1_000_000}}];
const career={...seed,settings:{...seed.settings,displayProfile:'mobile',reducedMotion:true,sound:false},
  world:{...seed.world,music:{tracks},entry:{...seed.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false}}};
const saved=new Map(),sentinel='ordinary-career-untouched-by-annex';
assert.ok(writeSave(withWorldPosition(career,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{x:37.8,z:18.43,y:.06,heading:0},vehicle:null,seatId:null,
}),{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}).ok);
const {chromium,launchOptions,diagnostic}=await loadStudioBrowser();
const browser=await chromium.launch({...launchOptions,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
console.log('TGG browser receipt: '+JSON.stringify(describeStudioBrowser(diagnostic,browser)));
const ctx=await browser.newContext({viewport:{width:880,height:590},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:saved.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel},
  ]}]}});
const external=[];
await ctx.route('**/*',r=>{
  const parsed=new URL(r.request().url());
  if(parsed.origin===url.origin||!['https:','http:'].includes(parsed.protocol))return r.continue();
  external.push(parsed.origin);return r.abort();
});
await ctx.addInitScript(()=>{
  const buttons=Array.from({length:16},()=>({pressed:false,touched:false,value:0}));
  window.__annexPad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__annexPad]});
  window.__annexMic=[];
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async constraints=>{
    if(!constraints.audio || constraints.video)throw new Error('unexpected capture permission');
    const c=new AudioContext(),osc=c.createOscillator(),gain=c.createGain(),dest=c.createMediaStreamDestination();
    osc.frequency.value=274;gain.gain.value=.25;osc.connect(gain);gain.connect(dest);
    await c.resume();osc.start();const track=dest.stream.getAudioTracks()[0],stop=track.stop.bind(track);
    track.stop=()=>{stop();osc.stop();void c.close();};
    window.__annexMic.push(track);return dest.stream;
  }});
});
const page=await ctx.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(65_000);
const state=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugChesterArchitecture());
const stage=p=>page.evaluate(v=>window.__TGG_WORLD__.session.debugTeleport(v.x,v.z,v.heading??Math.PI),p);
const prompt=t=>page.getByRole('button',{name:t}).waitFor({state:'visible'});
const snapshot=()=>page.evaluate(()=>({mixer:window.__TGG_WORLD__.session.debugRoomMixer(),mic:window.__annexMic.length,
  end:window.__annexMic.every(t=>t.readyState==='ended'),cash:window.__TGG_WORLD__.save.profile.cash,
  saveMusic:window.__TGG_WORLD__.save.world.music}));
const pressPad=async (index,condition)=>{
  await page.evaluate(i=>Object.assign(window.__annexPad.buttons[i],{pressed:true,touched:true,value:1}),index);
  try{await page.waitForFunction(condition);}
  finally{await page.evaluate(i=>Object.assign(window.__annexPad.buttons[i],{pressed:false,touched:false,value:0}),index);}
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
};
const pressX=condition=>pressPad(2,condition);
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugChesterArchitecture().outdoors?.studioDoor);
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.skipCinematic?.();s.applyProfile('mobile-low');});
  const street=(await state()).outdoors.studioDoor;
  await stage(street);
  await prompt(/Enter Studio 808 Chester Annex/);
  await pressX(()=>window.__TGG_WORLD__.session.debugPose().scene==='scene-chester-studio-808-annex');
  const interior=(await state()).interior;
  assert.deepEqual(interior.earnedPlaques.map(r=>r.tier),['Platinum','Gold']);
  const original=await snapshot();
  await stage(interior.activity);
  await prompt(/Open the Studio 808 console/);
  await page.keyboard.press('k');
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRoomMixer()?.gainDb===1);
  assert.notEqual((await snapshot()).mixer.travel[0],original.mixer.travel[0]);
  await stage(interior.booth);
  await prompt(/Open the vocal booth recorder/);
  await pressX(()=>!!document.querySelector('.w-console'));
  const consolePane=page.getByRole('dialog',{name:'TGG Studio console'});
  assert.equal((await snapshot()).mic,0,'the booth never starts the mic automatically');
  const record=consolePane.getByRole('button',{name:'Record a vocal take'});
  await record.click();
  await consolePane.getByText(/Recording\. Say something/).waitFor();
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugRoomMixer()?.livePeak>.01);
  await record.click();
  await consolePane.getByText(/Take recorded/).waitFor();
  await consolePane.getByRole('button',{name:'Leave the console'}).click();
  await page.waitForFunction(()=>window.__annexMic.length===1&&window.__annexMic.every(t=>t.readyState==='ended'));
  await stage(interior.beats);
  await prompt(/Play the Chester Annex beat pads/);
  await pressX(()=>!!document.querySelector('.w-sequencer'));
  const pads=page.getByRole('dialog',{name:'Annex Beat Pads session'});
  await page.locator('.w-sequencer[data-pad-ready]').waitFor();
  assert.equal(await pads.getByRole('button',{name:/ Play$/}).evaluate(el=>el===document.activeElement),true);
  await pressPad(0,()=>document.querySelector('.w-sequencer .w-seq-transport button')?.textContent.includes('Stop'));
  await pressPad(1,()=>!document.querySelector('.w-sequencer'));
  const final=await snapshot();
  assert.equal(final.cash,original.cash);assert.deepEqual(final.saveMusic,original.saveMusic);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await writeFile(out+'/annex-receipt.json',JSON.stringify({
    xboxEntrance:true,activePhysicalFaders:true,earnedPlaques:interior.earnedPlaques,
    syntheticVocal:true,micReleased:final.end,originalBeatPadTransport:true,simulatedXboxBeatPads:true,careerAndRegularSlotUntouched:true,
  },null,2));
  console.log('PASS Chester Annex: Xbox X, rendered mixer, both earned plaques, opt-in synthetic vocal take, beat pads and isolated save');
}finally{await browser.close();}
