/** Local-only authored Chester night meet, with a disposable save slot. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { CHESTER_MOTORS_YARD } from '../src/world/life/chester-motors-yard-layout.js';

const [address,out='../.proof/evidence']=process.argv.slice(2);
const url=new URL(address);
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname));
await mkdir(out,{recursive:true});
const car='family-sedan';
const fixture=createCareerSave({profile:{id:'chester-night-qa',name:'Jordan',careerId:'music-producer',cash:2600},
  stage:'chester',vehicleId:car}).save;
fixture.world.entry.starterGaragePending=false;
fixture.settings={...fixture.settings,sound:false,touchControls:false,displayProfile:'mobile-low'};
const pose={...CHESTER_MOTORS_YARD.meet,heading:0};
const save=withWorldPosition(fixture,{version:1,sceneId:'scene-neighborhood',mode:'foot',
  player:{...pose,y:0},vehicle:null});
const storage=new Map();
assert.ok(writeSave(save,{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:{width:1100,height:650},serviceWorkers:'block'});
  await context.addInitScript(data=>{
    window.__TGG_GEO__=false;
    const key='tgg-world:qa:family-house:saves:v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,data);
    localStorage.setItem('tgg-world:saves:v1','untouched');
    const pad={index:0,connected:true,mapping:'standard',id:'Xbox night fixture',axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false,touched:false}))};
    window.qaPad=(i,value)=>Object.assign(pad.buttons[i],{value,pressed:value>.5,touched:value>0});
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  },storage.get(SAVE_KEY));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(55000);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState());
  await page.evaluate(()=>window.__TGG_WORLD__.session.debugSetHour(22));
  await page.locator('.w-prompt:not(.hidden)').filter({hasText:/Night Meet/}).waitFor();
  const xbox=process.env.TGG_YARD_INPUT==='xbox';
  if(xbox)await page.evaluate(()=>window.qaPad(2,1));
  else await page.keyboard.press('e',{delay:180});
  const panel=page.getByRole('dialog',{name:'Chester Motors Yard',exact:true});
  await panel.waitFor({timeout:12000});
  if(xbox)await page.evaluate(()=>window.qaPad(2,0));
  const cards=panel.locator('.meet-rival strong'), initial=await cards.allTextContents();
  assert.equal(initial.length,3);
  await panel.getByRole('button',{name:'Next rivals'}).click();
  assert.notDeepEqual(await cards.allTextContents(),initial);
  await page.screenshot({path:join(out,'chester-us321-night-meet.png')});
  await panel.getByRole('button',{name:'Review exact stake'}).click();
  await panel.getByRole('button',{name:'Start exhibition'}).click();
  await panel.locator('canvas').waitFor();
  await page.evaluate(()=>window.qaPad(7,1));
  const receipt=panel.locator('[data-receipt]');
  await receipt.waitFor({state:'visible',timeout:105000});
  assert.match(await receipt.innerText(),/^Round (won|lost|tied)\.$/i);
  await page.evaluate(()=>window.qaPad(7,0));
  assert.equal(await panel.locator('[data-controls]').isVisible(),false);
  await panel.getByRole('button',{name:'Back to the meet'}).click();
  await panel.locator('summary').click();
  await panel.locator('[data-board] li').filter({hasText:/won|lost|tied/i}).first().waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'untouched');
  assert.deepEqual(errors,[]);
  console.log('CHESTER_US321_NIGHT_MEET_PASS: '+(xbox?'Xbox X':'keyboard E')+' opens, Xbox RT finishes, no touch controls, saved result board.');
} finally {await browser.close();}
