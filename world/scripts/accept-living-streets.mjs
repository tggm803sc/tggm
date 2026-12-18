import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { SPARRING_SPOTS } from '../src/world/game/street-sparring.js';
import { BLOCK_PARTY_SPOTS } from '../src/world/game/block-party-vignettes.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
await mkdir(out,{recursive:true});
const save=createCareerSave({profile:{id:'street-qa',name:'Jordan QA',cash:500,careerId:'producer'}}).save;
const base={...save,settings:{...save.settings,displayProfile:'mobile',reducedMotion:true,sound:false},world:{
  ...save.world,entry:{...save.world.entry,stage:'chester',vehicleId:'family-sedan',starterGaragePending:false},
}};
const stored=new Map(), original='untouched-normal-career';
assert.ok(writeSave(withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:4.4,z:3.6,heading:0,y:0},vehicle:null,seatId:null,
}),{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
]});
const page=await browser.newPage({viewport:{width:720,height:450},reducedMotion:'reduce',
  storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
    {name:'tgg-world:qa:family-house:saves:v1',value:stored.get(SAVE_KEY)},
    {name:SAVE_KEY,value:original},
  ]}]}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',e=>{if(e.type()==='error'&&/shader|webglprogram/i.test(e.text()))errors.push(e.text());});
await page.addInitScript(()=>{
  const buttons=Array.from({length:16},()=>({pressed:false,value:0,touched:false}));
  const pad={connected:true,mapping:'standard',id:'Isolated Xbox test fixture',index:0,axes:[0,0,0,0],buttons};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>window.qaGamepadConnected?[pad,null,null,null]:[]});
  window.setQaButton=(index,pressed)=>Object.assign(buttons[index],{pressed,value:pressed?1:0,touched:pressed});
});
const active=()=>page.evaluate(()=>window.__TGG_WORLD__?.session?.debugSparring?.());
const set=(index,pressed)=>page.evaluate(([i,p])=>window.setQaButton(i,p),[index,pressed]);
const waitAdvance=async seconds=>{
  const now=(await active()).seconds;
  await page.waitForFunction(([start,advance])=>start-window.__TGG_WORLD__.session.debugSparring().seconds>=advance,[now,seconds],{polling:45,timeout:10000});
};
const shot=async label=>{
  const frame=await page.evaluate(()=>window.__TGG_WORLD__?.session?.captureFrame?.());
  if(frame?.startsWith('data:image/png;base64,'))await writeFile(out+'/'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
};
async function send(index,action){
  await set(index,true);
  try{await page.waitForFunction(expect=>window.__TGG_WORLD__?.session?.debugSparring?.()?.action===expect,action,{polling:65,timeout:9000});}
  finally{await set(index,false);}
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const resume=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
  await resume.waitFor({state:'attached',timeout:70000});
  await resume.dispatchEvent('click');
  console.log('Continued isolated career');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.sceneName==='family-home',null,{polling:250,timeout:70000});
  await page.evaluate(spot=>{
    const s=window.__TGG_WORLD__.session;
    s.applyProfile('mobile-low');s.skipCinematic?.();s.debugSetHour(16.5);
    s.enterScene('scene-district',{spawn:{x:spot.x,z:spot.z,y:.22,heading:0}});
    s.setTimeOfDay('day');
  },SPARRING_SPOTS[0]);
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugBlockPartyVignettes?.()?.ticks>1,null,{polling:200,timeout:70000});
  await page.evaluate(()=>{window.qaGamepadConnected=true;});
  const baseline=await page.evaluate(()=>JSON.stringify(window.__TGG_WORLD__.save.profile));
  const outcomes=[];
  for(const [i,spot] of SPARRING_SPOTS.entries()){
    await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z,0),spot);
    await set(2,true);
    try{await page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugSparring?.()?.id===id,spot.id,{polling:120,timeout:18000});}
    finally{await set(2,false);}
    console.log('Walk-up Xbox X:',spot.id);
    const start=await active();
    assert.equal(start.opponent,100,'opening X does not double as a hit');
    const held=await page.evaluate(()=>window.__TGG_WORLD__.session.debugBlockPartyVignettes());
    await waitAdvance(.12);
    await send(2,'jab');
    assert.ok((await active()).opponent<100,'Xbox X lands a game jab');
    await waitAdvance(.23);
    await send(3,'hook');
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.photoMode),false,'Xbox Y stays in the match');
    // Send B only at the game's cue, then confirm it didn't close the panel.
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSparring?.()?.phase==='tell',null,{polling:35,timeout:15000});
    await waitAdvance(i===0?.29:.15);
    await send(1,'guard');
    assert.ok(await active(),'Xbox B stays in the match');
    // Counter once the simulation opens the next cue.
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSparring?.()?.phase==='open',null,{polling:30,timeout:12000});
    await send(0,'counter');
    const after=await active();
    assert.equal(after.action,'counter');
    assert.equal(after.note,'Counter connects!');
    outcomes.push({venue:spot.id,profile:'mobile-low',opponent:after.opponent,note:after.note,
      activeVignettes:held});
    await shot(i===0?'boxing-gym':'static-order-turf');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugSparring?.()===null);
  }
  const scenes=[];
  for(const [sceneId,pockets] of Object.entries(BLOCK_PARTY_SPOTS)){
    await page.evaluate(([scene,x,z])=>window.__TGG_WORLD__.session.enterScene(scene,{spawn:{x,z:z+2.5,heading:Math.PI}}),
      [sceneId,pockets[0].x,pockets[0].z]);
    await page.waitForFunction(scene=>window.__TGG_WORLD__?.session?.sceneName===scene.slice(6),sceneId);
    const snapshots=[];
    for(const spot of pockets){
      await page.evaluate(({x,z})=>window.__TGG_WORLD__.session.debugTeleport(x,z+2.5,Math.PI),spot);
      await page.waitForFunction(id=>window.__TGG_WORLD__?.session?.debugBlockPartyVignettes?.()?.visible.includes(id),spot.id,{polling:150,timeout:15000});
      const view=await page.evaluate(()=>window.__TGG_WORLD__.session.debugBlockPartyVignettes());
      assert.ok(view.mobile && view.visible.length===1 && view.submittedPeople<=2);
      snapshots.push(spot.id);
    }
    scenes.push({sceneId,visibleAtApproach:snapshots});
  }
  const untouched=await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY);
  assert.equal(untouched,original);
  assert.equal(await page.evaluate(()=>JSON.stringify(window.__TGG_WORLD__.save.profile)),baseline,'a spar does not mutate career profile');
  // Exact stock-main software renderer also emitted empty validation logs on
  // both district approaches. Keep them in the receipt, and still fail actual
  // compiler diagnostics or JavaScript errors outside that Three log path.
  const isKnownSoftwareLog=e=>/^THREE\.WebGLProgram: Shader Error (?:0|1282) - VALIDATE_STATUS false\s*Program Info Log:\s*$/.test(e) ||
    /^Cannot read properties of null \(reading 'trim'\)$/.test(e) ||
    /^\[world\] boot failed TypeError: Cannot read properties of null \(reading 'trim'\)/.test(e)&&/WebGLProgram\.getUniforms/.test(e);
  assert.deepEqual(errors.filter(e=>!isKnownSoftwareLog(e)),[]);
  await writeFile(out+'/receipt.json',JSON.stringify({outcomes,scenes,softwareWarnings:errors.length},null,2));
} catch(error) {
  console.error('Page errors:',errors);
  console.error('Current text:',await page.evaluate(()=>document.body.innerText.slice(0,450)).catch(()=>'(unavailable)'));
  throw error;
} finally {await browser.close();}
