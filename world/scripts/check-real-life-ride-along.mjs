/** Real world rendering, E boarding, lane handoffs, and parked drop-off.
 * The fixture stages the car a few metres before each crossing (not a claim
 * of human driving all intervening miles). Save writes are isolated QA only.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';

const url = new URL(process.argv[2]);
const out = process.argv[3], touch = process.argv.includes('portrait'), xbox=process.argv.includes('xbox');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
assert.equal(process.env.VITE_TGG_FAMILY_HOUSE_QA,'1');
if (out) await mkdir(out,{recursive:true});

const initial = {x:-54,z:4.9,heading:0};
const created = createCareerSave({ profile:{id:'ride-along-qa',name:'Jordan',
  careerId:'music-producer',cash:3200}, stage:'chester', vehicleId:'family-sedan' }).save;
created.world.entry.starterGaragePending=false;
created.settings={...created.settings,displayProfile:'performance',touchControls:touch,sound:true,subtitles:true,reducedMotion:touch};
const save=withWorldPosition(created,{version:1,sceneId:'scene-neighborhood',mode:'vehicle',
  player:{...initial,y:0},vehicle:{...initial,id:'family-sedan'},seatId:'driver'});
const memory=new Map();
assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);

const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1120,height:690},
    hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:touch?'reduce':'no-preference'});
  await context.addInitScript(({data,xbox})=>{
    window.__TGG_GEO__=false;
    if(xbox){
      const pad={id:'Xbox standard QA',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
        buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};
      Object.defineProperty(navigator,'getGamepads',{ configurable:true,value:()=>[pad] });
      window.__ridePad=pad;
    }
    if(!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))localStorage.setItem('tgg-world:qa:family-house:saves:v1',data);
    localStorage.setItem('tgg-world:saves:v1','ordinary career untouched');
  },{data:memory.get(SAVE_KEY),xbox});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.setDefaultTimeout(65000);
  const ride=()=>page.evaluate(()=>window.__TGG_WORLD__.session.debugStreetPassenger());
  const shot=name=>out?page.screenshot({path:out+'/'+name+'.png'}):null;
  const place=pose=>page.evaluate(p=>window.__TGG_WORLD__.session.debugDrive(p),pose);
  const phase=key=>page.waitForFunction(key=>window.__TGG_WORLD__?.session?.debugStreetPassenger()?.phase===key,key);
  const e=async (re)=> {
    if (touch) await page.locator('.w-prompt:not(.hidden)').filter({hasText:re}).tap();
    else await page.keyboard.press('e');
  };
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
  await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.sceneId),'scene-neighborhood');
  const invite = page.locator('.w-road-tr .w-prompt').filter({hasText:/invite.*Rowan/i});
  await invite.waitFor();
  if (xbox) {
    await page.evaluate(()=>{window.__ridePad.buttons[2].pressed=true;window.__ridePad.buttons[2].value=1;});
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugStreetPassenger()?.phase==='approach');
    await page.evaluate(()=>{window.__ridePad.buttons[2].pressed=false;window.__ridePad.buttons[2].value=0;});
  } else await e(/invite.*Rowan/i);
  await phase('approach');
  await page.locator('.w-road-bl .w-road-ride-subtitle:not(.hidden)').filter({hasText:/Rowan/}).waitFor();
  console.log('RIDE_ALONG_WALK',await ride());
  await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugStreetPassenger()?.doorOpen>.10);
  if(out){
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve({x:-50.4,y:1.85,z:1.8,tx:-53.7,ty:.85,tz:4.9}));
    await shot('boarding');
    await page.evaluate(()=>window.__TGG_WORLD__.session.debugObserve());
  }
  await phase('riding');
  const seated=await ride();assert.equal(seated.id,'rowan-parent');assert.ok(seated.belted&&seated.beltVisible);
  console.log('RIDE_ALONG_BELTED',seated);
  if (!touch && !xbox) {
    await page.keyboard.press('r');
    const dial=page.getByRole('dialog',{name:'World Radio',exact:true});
    await dial.getByRole('button',{name:/I-77 Bass/i}).click();
    await dial.getByRole('button',{name:'Listen live',exact:true}).click();
    await dial.getByRole('button',{name:'Close World Radio',exact:true}).click();
    await page.waitForFunction(()=>{
      const s=window.__TGG_WORLD__.session;
      const radio=s.worldRadio();
      return radio.id==='i77-bass'&&radio.audible&&radio.audioState==='running'&&s.debugStreetPassenger()?.radioNod>.004;
    });
    console.log('RIDE_ALONG_RADIO_NOD_PASS');
  }

  async function cross(from, to, checkpoint) {
    assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugState.sceneId),from);
    await place(checkpoint);
    if (touch) {
      const gas=page.getByRole('button',{name:'Hold to accelerate'});
      const box=await gas.boundingBox();
      assert.ok(box);
      // Mouse held on the touch control invokes the same Pointer Events path.
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
    } else await page.keyboard.down('ArrowUp');
    try {
      await page.waitForFunction(scene=>window.__TGG_WORLD__.session.debugState.sceneId===scene,to);
    } finally {
      if (touch) await page.mouse.up(); else await page.keyboard.up('ArrowUp');
    }
    const live=await ride();
    assert.equal(live.id,seated.id);assert.equal(live.seat,seated.seat);
    assert.ok(live.belted&&live.beltVisible);
    console.log('RIDE_ALONG_HANDOFF',to,live.id,live.seat);
  }
  if (!xbox) {
  await cross('scene-neighborhood','scene-corridor',{
    x:TOWN_EXIT.triggerX-1.4,z:TOWN_EXIT.from.z-1.4,heading:Math.PI/2,speed:4,
  });
  await shot('i77');
  await cross('scene-corridor','scene-apartments',{x:7,z:906.8,heading:0,speed:4});
  await cross('scene-apartments','scene-corridor',{x:-26,z:24,heading:-Math.PI/2,speed:3});
  await page.evaluate(()=>window.__TGG_WORLD__.session.navigateTo('journey:chester'));
  await cross('scene-corridor','scene-neighborhood',{x:0,z:18,heading:Math.PI,speed:4});
  await place({x:15.4,z:32.6,heading:0,speed:0});
  // Explicit E can release anyone immediately; an automatic safe-parking
  // release may already be unbuckling while the input slot re-renders.
  const drop=page.locator('.w-road-tr .w-prompt').filter({hasText:/let .*Rowan.*out/i});
  try {
    await drop.waitFor({timeout:9000});
    await e(/let .*Rowan.*out/i);
  } catch(err) {
    if (!['unbelt','exit-door','exit','retreat','dropped'].includes((await ride())?.phase)) throw err;
  }
  await phase('dropped');
  const finish=await ride();assert.equal(finish.id,seated.id);assert.equal(finish.beltVisible,false);
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.session.debugDriveState().canDrive),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary career untouched');
  assert.deepEqual(errors,[]);
  console.log('RIDE_ALONG_DROPPED',finish);
  } else {
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary career untouched');
    assert.deepEqual(errors,[]);
    console.log('XBOX_X_BOARDING_PASS',seated.id);
  }
}finally{await browser.close();}
