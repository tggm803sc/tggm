/**
 * Integrated Chester controls smoke. The test save begins in a stopped car.
 * Only the approach to the court is staged; all controls and transitions are
 * driven through the standard browser Gamepad API, not debug events.
 */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {PAD} from '../src/world/game/controller.js';
import {CHESTER_COURT} from '../src/world/game/streetball-venues.js';
import {raceStarts} from '../src/world/game/chester-road-races.js';
import {skipMovingDay} from '../src/world/entry.js';
import {SAVE_KEY,createCareerSave,writeSave} from '../src/world/save.js';
import {withWorldPosition} from '../src/world/world-position.js';

const [address,out='.proof/evidence']=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.protocol,'http:');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
await mkdir(out,{recursive:true});
const ordinary='disposable sprint proof: normal career untouched';
const career=skipMovingDay(createCareerSave({
  stage:'chester',vehicleId:'performance-sedan',
  profile:{id:'chester-sprint-qa',name:'Jordan',careerId:'music-producer',cash:2600},
}).save).save;
career.world.entry.starterGaragePending=false;
career.settings={...career.settings,sound:false,touchControls:true,reducedMotion:true,displayProfile:'mobile-low'};
const start={x:19,z:11.95,heading:Math.PI/2};
const save=withWorldPosition(career,{version:1,sceneId:'scene-neighborhood',mode:'vehicle',
  player:{...start,y:0},vehicle:{...start,id:'performance-sedan'},seatId:'driver'});
const records=new Map();
assert.ok(writeSave(save,{getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const cx=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[
      {name:'tgg-world:qa:family-house:saves:v1',value:records.get(SAVE_KEY)},
      {name:'tgg-world:saves:v1',value:ordinary},
    ]}]}});
  try {
    await cx.route('**/*',route=>{
      const target=new URL(route.request().url());
      return target.origin===url.origin||['data:','blob:'].includes(target.protocol)?route.continue():route.abort();
    });
    await cx.addInitScript(()=>{
      window.__TGG_GEO__=false;
      window.chesterProbePad={id:'Standard Xbox simulated',index:0,connected:true,mapping:'standard',
        axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.chesterProbePad]});
    });
    const p=await cx.newPage(),errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    p.on('console',message=>{
      if(/THREE\.WebGLProgram|VALIDATE_STATUS|WebGL.*context lost/i.test(message.text()))errors.push(message.text());
    });
    p.setDefaultTimeout(65000);
    const state=()=>p.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState());
    const frames=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
    const pad=(index,value)=>p.evaluate(([index,value])=>Object.assign(window.chesterProbePad.buttons[index],
      {pressed:value>.5,value,touched:value>0}),[index,value]);
    const clearCenter=async phase=>{
      const intrusions=await p.evaluate(()=>{
        const selectors='.w-hud .w-prompt,.w-hud .w-tutorial,.w-hud .w-toast,.w-hud .w-subtitles,.w-arcade-road';
        return [...document.querySelectorAll(selectors)].flatMap(node=>{
          if(node.getClientRects().length===0||getComputedStyle(node).visibility==='hidden')return [];
          const a=node.getBoundingClientRect();
          return a.right>innerWidth*.3&&a.left<innerWidth*.7&&a.bottom>innerHeight*.25&&a.top<innerHeight*.72
            ? [node.className] : [];
        });
      });
      assert.deepEqual(intrusions,[],phase+' should not obstruct the play area');
    };

    await p.goto(url.href,{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
    await p.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState().canDrive);
    await p.locator('.w-touch-controls').waitFor({state:'hidden'});
    await clearCenter('Driving');
    await pad(PAD.RT,1);
    await p.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().speed>4);
    await pad(PAD.B,1);
    await p.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().exiting);
    assert.ok(Math.abs((await state()).speed)<=.05,'B must stop the car before the door opens');
    await pad(PAD.RT,0);
    await p.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
    await pad(PAD.B,0);
    await frames();
    console.log('CHESTER_SPRINT_B_SAFE_EXIT');

    const ground=await p.evaluate(({x,z})=>{const s=window.__TGG_WORLD__.session;s.debugTeleport(x,z);return s.debugDriveState().mode;},CHESTER_COURT);
    assert.equal(ground,'foot');
    await p.locator('.w-prompt-label').filter({hasText:/Chester Park Pickup/i}).waitFor();
    await clearCenter('Chester on foot');
    await pad(PAD.X,1);
    const court=p.locator('dialog.s4-chester-live[open]');
    await court.waitFor();
    await pad(PAD.X,0);
    await frames();
    await p.screenshot({path:join(out,'chester-sprint-x-to-court.png'),animations:'disabled'});
    await pad(PAD.B,1);
    await court.waitFor({state:'hidden'});
    await pad(PAD.B,0);
    await frames();
    assert.equal(await p.evaluate(()=>window.__TGG_WORLD__.hud.paused),false,'court B must not leak into Pause');
    assert.equal(await p.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),ordinary);
    assert.deepEqual(errors,[]);
    console.log('CHESTER_SPRINT_X_COURT_AND_B_RETURN');

    // Stage the two existing signed approaches to isolate input dispatch.
    // No direct race-start, gate-advance, countdown or wallet calls.
    for (const line of raceStarts()) {
      const placed=await p.evaluate(line=>window.__TGG_WORLD__.session.restoreWorldPosition({
        version:1,sceneId:'scene-neighborhood',mode:'vehicle',seatId:'driver',
        player:{x:line.x,y:0,z:line.z,heading:line.heading},
        vehicle:{x:line.x,z:line.z,heading:line.heading,id:'performance-sedan'},
      }),line);
      assert.equal(placed.restored,true,JSON.stringify(placed));
      await p.locator('.w-prompt-label').filter({hasText:line.label}).waitFor();
      assert.match(await p.locator('.w-prompt-label').textContent(),/\[X\]/);
      await pad(PAD.X,1);
      await p.waitForFunction(id=>window.__TGG_WORLD__.session.debugState.chesterRace?.id===id,line.id);
      await pad(PAD.X,0);
      await frames();
      await clearCenter(line.label);
      console.log('CHESTER_SPRINT_X_RACE_START',line.id);
    }
  } finally { await cx.close(); }
} finally { await browser.close(); }
