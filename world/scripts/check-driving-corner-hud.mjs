/** Verify the actual world HUD's clear center using an isolated I-77 checkpoint. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const origin = new URL(process.argv[2]);
assert.ok(origin.protocol === 'http:' && ['127.0.0.1','localhost'].includes(origin.hostname));
const out = process.argv[3], only = process.argv[4];
assert.equal(process.env.VITE_TGG_FAMILY_HOUSE_QA,'1');
if (out) await mkdir(out,{recursive:true});
const browser = await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  for (const kind of only ? [only] : ['desktop','portrait','landscape']) {
    const mobile = kind !== 'desktop';
    const viewport = kind === 'desktop' ? {width:1280,height:760} :
      kind === 'portrait' ? {width:390,height:844} : {width:844,height:390};
    const ctx = await browser.newContext({ viewport, hasTouch:mobile, isMobile:mobile, serviceWorkers:'block' });
    const raw = createCareerSave({profile:{id:'clear-road-qa',name:'Road QA',careerId:'music-producer',cash:700},
      stage:'chester',vehicleId:'family-sedan'}).save;
    raw.world.entry.starterGaragePending=false;
    raw.settings={...raw.settings,displayProfile:'performance',touchControls:mobile,sound:true};
    const pose = {x:9.8,z:192,heading:0};
    const save = withWorldPosition(raw,{version:1,sceneId:'scene-corridor',mode:'vehicle',player:{...pose,y:0},
      vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
    const memory = new Map();
    assert.ok(writeSave(save,{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}).ok);
    await ctx.addInitScript(data=>{
      window.__TGG_GEO__=false;
      if(!localStorage.getItem('tgg-world:qa:family-house:saves:v1'))localStorage.setItem('tgg-world:qa:family-house:saves:v1',data);
      localStorage.setItem('tgg-world:saves:v1','normal career untouched');
    },memory.get(SAVE_KEY));
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(45000);
    await page.goto(origin.href,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
    await page.waitForFunction(()=>window.__TGG_WORLD__?.session?.debugDriveState()?.canDrive);
    await page.locator('.w-hud--road-corners .w-road-tr .w-prompt').waitFor({state:'visible'});
    console.log('CORNER_HUD_READY',kind);
    await page.keyboard.press('r');
    const radio=page.getByRole('dialog',{name:'World Radio',exact:true});
    await radio.getByRole('button',{name:/808 velvet/i}).click();
    await radio.getByRole('button',{name:'Listen live',exact:true}).click();
    await radio.getByRole('button',{name:'Close World Radio',exact:true}).click();
    await page.getByRole('group',{name:'World Radio now playing',exact:true}).filter({hasText:'808 Velvet'}).waitFor();
    const nitrous = await page.evaluate(()=>{
      const w=window.__TGG_WORLD__;
      w.hud.showTutorial('Route test · Keep right for the Richburg exit',12);
      w.hud.showToast('Drift combo · 120',12);
      // Main does not require a purchased nitrous package for this QA save;
      // exercise the live HUD adapter with the equipped vehicle's telemetry.
      w.hud.updateDrivingData({speed:23.4,fuel:73,street:{charge:1.5,boosting:true}});
      const bar=document.querySelector('.w-road-br .w-drive-nitrous:not([hidden])');
      return {charge:bar?.querySelector('meter')?.value,active:bar?.dataset.active};
    });
    assert.deepEqual(nitrous,{charge:1.5,active:'true'});
    const hud=page.locator('.w-hud--road-corners');
    const rects=await page.evaluate(()=>{
      const boxes=[...document.querySelectorAll('.w-road-corners .w-road-corner > *, .w-center-stack > *')]
        .filter(el=>el.getClientRects().length>0).map(el=>{
          const r=el.getBoundingClientRect();
          return {className:el.className,left:r.left,right:r.right,top:r.top,bottom:r.bottom};
        });
      const visibleTouch=[...document.querySelectorAll('.w-stick, .w-touch-btn')]
        .filter(el=>el.getClientRects().length>0).map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};});
      return {boxes,visibleTouch,width:innerWidth,height:innerHeight};
    });
    const {boxes,visibleTouch,width,height}=rects;
    for (const key of ['w-minimap-wrap','w-road-radio','w-prompt','w-drive-telemetry']) {
      assert.ok(boxes.some(b=>b.className.includes(key)),kind+': missing '+key);
    }
    for (const b of boxes) {
      assert.ok(b.left>=-1&&b.right<=width+1&&b.top>=-1&&b.bottom<=height+1,kind+JSON.stringify(b));
      assert.ok(b.right<=width*.415+1 || b.left>=width*.585-1,kind+': overlaps road center '+JSON.stringify(b));
      for(const t of visibleTouch)assert.ok(
        Math.min(b.right,t.right)-Math.max(b.left,t.left)<=1 ||
        Math.min(b.bottom,t.bottom)-Math.max(b.top,t.top)<=1,
        kind+': HUD overlaps touch control '+JSON.stringify([b,t]));
    }
    if(out)await page.screenshot({path:out+'/'+kind+'.png'});
    if (!mobile) {
      await page.getByRole('button',{name:'Enter full-screen driving camera view'}).click();
      await page.locator('.w-driving-view .w-road-bl .w-minimap-wrap').waitFor({state:'visible'});
      await page.locator('.w-driving-view .w-road-br .w-drive-telemetry').waitFor({state:'visible'});
      await page.getByRole('button',{name:'Exit full-screen driving camera view'}).click();
    }
    const exit = hud.locator('.w-road-tr .w-prompt').filter({hasText:/get out/i});
    await exit.click();
    await page.waitForFunction(()=>window.__TGG_WORLD__.session.debugDriveState().mode==='foot');
    await page.locator('.w-road-corners').waitFor({state:'hidden'});
    assert.equal(await page.locator('.w-center-stack > .w-prompt').count(),1);
    assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'normal career untouched');
    assert.deepEqual(errors,[]);
    console.log('CORNER_HUD_PASS',kind,boxes.length);
    await ctx.close();
  }
}finally{await browser.close();}
