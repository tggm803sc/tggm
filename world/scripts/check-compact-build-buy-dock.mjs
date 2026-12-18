/** Compact shared Build / Buy surface, with a disposable local career only. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { signLease, collectKeys } from '../src/world/life/apartments.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out,only] = process.argv.slice(2);
const url = new URL(entry);
assert.ok(url.protocol==='http:' && ['127.0.0.1','localhost'].includes(url.hostname));
if(out) await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  for(const mobile of only==='portrait'?[true]:only==='desktop'?[false]:[false,true]){
    const viewport=mobile?{width:390,height:844}:{width:960,height:650};
    const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:mobile?'reduce':'no-preference',serviceWorkers:'block'});
    try{
      const mode=mobile?'portrait-apartment':'desktop-chester';
      const base=createCareerSave({profile:{id:mode,name:'Furniture QA',careerId:'music-producer',cash:4000}}).save;
      const save=mobile?collectKeys(signLease(base,{unitId:'2b',firstKey:true}).save).save:base;
      assert.ok(save);
      save.settings={...save.settings,profile:'mobile-low',displayProfile:mobile?'mobile':'desktop',touchControls:mobile};

      const position={version:1,sceneId:mobile?'scene-apartments':'scene-family-home',mode:'foot',
        player:{x:mobile?12.5:-1,z:mobile?5.15:4.55,y:0,heading:Math.PI},vehicle:null,seatId:null};
      const mem=new Map();
      const r=writeSave(withWorldPosition(save,position),{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)});
      assert.ok(r.ok,r.message);
      await context.addInitScript(({key,data})=>{
        localStorage.setItem('tgg-world:saves:v1','ordinary career not touched');
        if(!localStorage.getItem(key))localStorage.setItem(key,data);
      },{key:'tgg-world:qa:family-house:saves:v1',data:mem.get(SAVE_KEY)});
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      page.setDefaultTimeout(105000);
      const press=button=>mobile?button.tap():button.click();
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      const play=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
      await press(play);
      await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugPose()));
      await page.locator('#world-loading').waitFor({state:'detached'});
      console.log('COMPACT_DOCK_GAME_READY',mode);
      const hud=page.getByRole('button',{name:'Decorate House: Build / Buy',exact:true});
      await press(hud);
      const dialog=page.getByRole('dialog',{name:/Build and Buy$/});
      await dialog.waitFor();
      console.log('COMPACT_DOCK_OPEN',mode);
      const box=await dialog.boundingBox();
      assert.ok(box.height<=viewport.height*.25+2,`Dock covers ${box.height}px of ${viewport.height}px`);
      const floor=dialog.locator('#build-buy-floor-plan');
      assert.equal(await floor.isVisible(),false);
      const floorToggle=dialog.getByRole('button',{name:/2D Floor Plan/i});
      await press(floorToggle);
      assert.equal(await floor.isVisible(),true);
      await press(floorToggle);
      assert.equal(await floor.isVisible(),false);
      const pictures=dialog.locator('[data-catalog-id] img');
      assert.ok(await pictures.count()>0);
      await pictures.first().scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>[...document.querySelectorAll('.w-build-buy-dock [data-catalog-id] img')]
        .some(img=>img.complete && img.naturalWidth>0));
      if(out) await page.screenshot({path:`${out}/${mode}-catalog.png`});
      for(const label of ['Undo','Redo','Eyedropper','Rotate 90°','Sledgehammer']) {
        assert.ok(await dialog.getByRole('button',{name:new RegExp(label,'i')}).first().isVisible(),label);
      }
      const select=dialog.getByLabel('Furniture catalog',{exact:true});
      const catalog=mobile?'warm-floor-lamp':'flat-screen-tv';
      await select.selectOption(catalog);
      const swatch=dialog.getByRole('button',{name:mobile?'Meridian teal':'Amber oak',exact:true});
      await press(swatch);
      assert.equal(await swatch.getAttribute('aria-pressed'),'true');
      const tone=await swatch.locator('.w-build-swatch-dot').evaluate(dot=>{
        const style=getComputedStyle(dot);return {color:style.backgroundColor,image:style.backgroundImage};
      });
      assert.deepEqual(tone,{color:mobile?'rgb(71, 143, 136)':'rgb(172, 121, 82)',image:'none'});
      if(out) await page.screenshot({path:`${out}/${mode}-compact.png`});
      await press(dialog.getByRole('button',{name:/Collapse Build .* Buy dock/i}));
      const small=await dialog.boundingBox();
      assert.ok(small.height<box.height,'Collapse must reveal more of the room');
      await press(dialog.getByRole('button',{name:/Expand Build .* Buy dock/i}));
      assert.equal(await select.inputValue(),catalog);
      assert.equal(await dialog.getByRole('button',{name:mobile?'Meridian teal':'Amber oak',exact:true}).getAttribute('aria-pressed'),'true');
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary career not touched');
      console.log('COMPACT_DOCK_PROOF',JSON.stringify({mode,height:box.height,viewportHeight:viewport.height,
        clearFraction:1-box.height/viewport.height,collapsed:small.height,thumbnails:await pictures.count()}));
    }finally{await context.close();}
  }
}finally{await browser.close();}
