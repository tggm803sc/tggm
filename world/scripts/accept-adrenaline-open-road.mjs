/** Actual Chromium World fixture. Approach is staged; race controls are not. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { OPEN_ROAD_PULLS, OPEN_ROAD_STUNTS, pullPoint } from '../src/world/adrenaline-open-road.js';

const address=new URL(process.argv[2]);
assert.ok(address.protocol==='http:'&&['127.0.0.1','localhost'].includes(address.hostname));
const out=process.argv[3]||'../.proof/evidence';
const mode=process.argv[4]||'race';
assert.ok(['race','stunt','heat'].includes(mode));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const interstate=OPEN_ROAD_PULLS.find(r=>r.id==='i77');
  const stunt=OPEN_ROAD_STUNTS.find(s=>s.scene==='scene-district');
  const start=mode==='race'?pullPoint(interstate,0):mode==='heat'?{x:-128,z:-98,heading:Math.PI/2}:{...stunt.ramp,x:stunt.ramp.x-5};
  const scene=mode==='race'?interstate.scene:stunt.scene;
  const raw=createCareerSave({profile:{id:'adrenaline-browser-qa',name:'Jordan',careerId:'producer',cash:400},
    stage:'chester',vehicleId:'performance-sedan'}).save;
  raw.world.entry.starterGaragePending=false;
  raw.settings={...raw.settings,displayProfile:'performance',touchControls:false,sound:false,trafficLaws:true};
  const save=withWorldPosition(raw,{version:1,sceneId:scene,mode:'vehicle',player:{...start,y:0},
    vehicle:{...start,id:'performance-sedan'},seatId:'driver'});
  const data=new Map();
  assert.ok(writeSave(save,{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}).ok);
  const context=await browser.newContext({viewport:{width:1120,height:720},serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:address.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:data.get(SAVE_KEY)},
      {name:'tgg-world:saves:v1',value:'ordinary slot untouched'},
    ]}]}});
  await context.route('**/*', route=>{
    const u = new URL(route.request().url());
    return u.origin===address.origin||['data:','blob:'].includes(u.protocol)?route.continue():route.abort();
  });
  await context.addInitScript(()=>{
    window.__TGG_GEO__=false;
    const events=[];
    const pad={index:0,connected:true,mapping:'standard',id:'Xbox world race QA',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false})),vibrationActuator:{playEffect:(kind,o)=>{
        events.push({kind,...o});return Promise.resolve('complete');
      }}};
    window.__adrenalineQA={pad,events};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
  page.setDefaultTimeout(65000);
  const wait=(callback,args)=>page.waitForFunction(callback,args,{timeout:60000,polling:100}).catch(async error=>{
    console.error('Last world state:',await page.evaluate(()=>({
      drive:window.__TGG_WORLD__?.session?.debugDriveState?.(),
      arcade:window.__TGG_WORLD__?.session?.debugAdrenaline?.(),
      hud:document.querySelector('.w-adrenaline')?.textContent,
    })).catch(()=>null));
    throw error;
  });
  const buttons=changes=>page.evaluate(rows=>{
    for(const [i,v] of rows)Object.assign(window.__adrenalineQA.pad.buttons[i],{pressed:v>.5,value:v,touched:v>0});
  },changes);
  await page.goto(address.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().press('Enter');
  await wait(()=>window.__TGG_WORLD__?.session?.debugDriveState?.().canDrive);
  console.log('ARCADE_DRIVER_READY',await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState()));
  await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
  await wait(()=>document.querySelector('.w-hud--road-corners'));
  if(mode==='race'){
    // The disposable fixture may inherit a safe recovery pose if an ambient
    // vehicle occupies the bay. Stage the approach before the player input.
    await page.evaluate(p=>window.__TGG_WORLD__.session.debugDrive({...p,speed:0}),start);
    await wait(()=>document.querySelector('.w-road-tl .w-adrenaline-detail')?.textContent.includes('$25 game cash'));
    console.log('ARCADE_OFFER_PRESENT');
    const before=await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash);
    await buttons([[2,1]]);
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().pull?.phase==='countdown');
    await buttons([[2,0]]);
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),before-25);
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState().mode),'vehicle');
    console.log('I77_X_COUNTDOWN_AND_STAKE_PASS');
    await page.screenshot({path:join(out,'i77-heads-up-corner.png')});
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().pull?.phase==='running');
    await buttons([[7,.88]]);
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().pull?.gate>=1);
    const state=await page.evaluate(()=>({drive:window.__TGG_WORLD__.session.debugDriveState(),
      arcade:window.__TGG_WORLD__.session.debugAdrenaline(),
      haptics:window.__adrenalineQA.events.length,
      center:document.querySelector('.w-center-stack').getBoundingClientRect().width}));
    assert.ok(state.drive.speed>1&&state.haptics>=2&&state.center===0);
    console.log('I77_REAL_XBOX_GATE_CLEAR_CENTER_PASS',JSON.stringify({gate:state.arcade.pull.gate,speed:state.drive.speed,haptics:state.haptics}));
    await page.screenshot({path:join(out,'i77-live-race-clear-windshield.png')});
    await buttons([[7,0]]);
  }else if(mode==='heat'){
    // Stage once at the start of a wide fictional Studio Row segment.
    // Ordinary RT driving then raises both Heat tiers on live ticks.
    await page.evaluate(args=>window.__TGG_WORLD__.session.debugDrive(args),{...start,speed:22});
    await buttons([[7,.91]]);
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().chase.tier>=2);
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().chase.vehicles.some(v=>v.kind==='patrol'));
    const state=await page.evaluate(()=>window.__TGG_WORLD__.session.debugAdrenaline().chase);
    assert.equal(state.state,'pursuit');
    await page.screenshot({path:join(out,'uptown-active-heat-pursuit.png')});
    console.log('UPTOWN_XBOX_HEAT_AND_PATROL_PASS',JSON.stringify(state));
    await buttons([[7,0]]);
  }else{
    // Stage entry speed next to the authored ramp. The trigger, lift, break
    // and landing are all real simulated driving frames with Xbox RT held.
    await page.evaluate(args=>window.__TGG_WORLD__.session.debugDrive(args),{...start,speed:21});
    await buttons([[7,.85]]);
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().stunts.height>.22);
    await wait(()=>window.__TGG_WORLD__.session.debugAdrenaline().stunts.broken);
    await page.screenshot({path:join(out,'uptown-ramp-and-breakaway.png')});
    console.log('UPTOWN_XBOX_HOP_AND_BILLBOARD_PASS');
    await buttons([[7,0]]);
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary slot untouched');
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
