/** Local-only Chromium acceptance for the crew night lots and road relay. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [address, mode, out = '../.proof/evidence'] = process.argv.slice(2);
const url = new URL(address);
assert.ok(url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname));
assert.ok(['meet','convoy'].includes(mode));
await mkdir(out,{recursive:true});
const car = 'family-sedan';
const fixture = createCareerSave({profile:{id:'crew-qa',name:'Jordan',careerId:'music-producer',cash:2600},
  stage:'chester',vehicleId:car}).save;
fixture.world.entry.starterGaragePending=false;
fixture.settings={...fixture.settings,sound:false,touchControls:false,displayProfile:'mobile-low'};
const pose=mode==='meet'?{x:23,z:55,heading:0}:{x:6.6,z:124,heading:0};
const save=withWorldPosition(fixture,{version:1,sceneId:mode==='meet'?'scene-neighborhood':'scene-corridor',
  mode:mode==='meet'?'foot':'vehicle',player:{...pose,y:0},vehicle:{...pose,id:car},
  ...(mode==='meet'?{}:{seatId:'driver'})});
const store=new Map();
assert.ok(writeSave(save,{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:{width:1100,height:650},serviceWorkers:'block'});
  await context.addInitScript(data=>{
    window.__TGG_GEO__=false;
    const key='tgg-world:qa:family-house:saves:v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,data);
    localStorage.setItem('tgg-world:saves:v1','untouched');
    const pad={index:0,connected:true,mapping:'standard',id:'Xbox crew fixture',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))};
    window.qaPad=(i,value)=>Object.assign(pad.buttons[i],{value,pressed:value>.5,touched:value>0});
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  },store.get(SAVE_KEY));
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(65000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState());
  await page.evaluate(()=>{const s=window.__TGG_WORLD__.session;s.applyProfile('mobile-low');s.debugSetHour(22);});
  if(mode==='meet'){
    // Restore a walkable position before pressing real keyboard E.
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugTeleport(23,55,0));
    await page.getByText(/Press .+Chester Yard Night Meet/).waitFor();
    await page.keyboard.press('e',{delay:180});
    const panel=page.getByRole('dialog',{name:'Chester Yard'});
    await panel.waitFor();
    const cards=panel.locator('.meet-rival strong');
    const initial=await cards.allTextContents();
    assert.equal(initial.length,3);
    await panel.getByRole('button',{name:'Next rivals'}).click();
    assert.notDeepEqual(await cards.allTextContents(),initial);
    await page.screenshot({path:join(out,'chester-night-meet.png')});
    await panel.getByRole('button',{name:'Review exact stake'}).click();
    await panel.getByRole('button',{name:'Start exhibition'}).click();
    await panel.locator('canvas').waitFor();
    await page.evaluate(()=>window.qaPad(7,1));
    const receipt=panel.locator('[data-receipt]');
    await receipt.waitFor({state:'visible',timeout:95000});
    assert.match(await receipt.innerText(),/^Round (won|lost|tied)\.$/i);
    await page.evaluate(()=>window.qaPad(7,0));
    await panel.getByRole('button',{name:'Back to the meet'}).click();
    await panel.getByRole('button',{name:'Next rivals'}).waitFor();
    await panel.locator('summary').click();
    await panel.locator('[data-board] li').filter({hasText:/won|lost|tied/i}).first().waitFor();
    console.log('CHESTER_NIGHT_MEET_XBOX_EXHIBITION_FINISH');
  }else{
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive);
    await page.getByText(/Press .+Crew Convoy with Tariq/).waitFor();
    await page.keyboard.press('e',{delay:180});
    await page.getByRole('button',{name:'Signal Run · I-77 North'}).click();
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCrewConvoy().run?.routeId==='i77-north');
    await page.evaluate(()=>window.qaPad(7,.72));
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugCrewConvoy().run?.next>=1);
    await page.evaluate(()=>window.qaPad(7,0));
    await page.screenshot({path:join(out,'i77-crew-convoy-real-gate.png')});
    console.log('I77_CREW_CONVOY_XBOX_GATE_PASS');
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'untouched');
  assert.deepEqual(errors,[]);
  await context.close();
} finally {await browser.close();}
