/** Real phone destinations on desktop and mobile; disposable QA career only. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { signLease, collectKeys } from '../src/world/life/apartments.js';
import { withWorldPosition } from '../src/world/world-position.js';

const TILE_COUNT = 13;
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
      const base=createCareerSave({profile:{id:mode,name:'Phone Hub QA',careerId:'music-producer',cash:4000}}).save;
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
      console.log('PHONE_HUB_PAGE',mode);
      const play=page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first();
      await press(play);
      await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugPose()));
      await page.locator('#world-loading').waitFor({state:'detached'});
      console.log('PHONE_HUB_GAME_READY',mode);
      const phone=page.getByRole('dialog',{name:'Phone',exact:true});
      const hub=phone.getByRole('region',{name:'Quick apps'});
      async function home() {
        if (!await phone.isVisible()) {
          if (mobile) await press(page.getByRole('button',{name:/^Phone(?:,.*unread)?$/}));
          else await page.keyboard.press('p');
          await phone.waitFor();
        }
        if (!await hub.isVisible()) await press(phone.getByRole('button',{name:'Phone home',exact:true}));
        await hub.waitFor();
      }
      await home();
      const tiles=hub.locator('button[data-hub-app]');
      assert.equal(await tiles.count(),TILE_COUNT);
      assert.equal(await tiles.locator('svg').count(),TILE_COUNT);
      assert.ok(await phone.locator('.w-home-hero').evaluate(hero => hero.querySelector('.w-home-progress').getBoundingClientRect().bottom <= hero.getBoundingClientRect().bottom), 'Player summary must not clip below the grid');
      const rect=await hub.boundingBox();
      assert.ok(rect.x>=0&&rect.x+rect.width<=viewport.width&&rect.y+rect.height<=viewport.height,JSON.stringify(rect));
      for(const tile of await tiles.all()){
        const b=await tile.boundingBox();
        assert.ok(b.width>=44&&b.height>=44,JSON.stringify(b));
      }
      console.log('PHONE_HUB_GRID',mode);
      if(out) await page.screenshot({animations:"disabled",path:`${out}/${mode}-phone-hub.png`});
      for(const [key,section] of [['map','map'],['ride','ride'],['garage','garage'],['career','profile'],['contacts','contacts'],['missions','missions'],['wallet','wallet']]){
        await press(hub.locator(`[data-hub-app="${key}"]`));
        await phone.locator(`.w-phone-shell[data-app="${section}"] .w-phone-appbar`).waitFor();
        console.log('PHONE_HUB_APP',mode,key);
        await home();
      }
      for(const [key,name,close] of [['gram','TGG Gram','Close'],['stream','TGG Stream','Close live radio'],
        ['beats','TGG Studio console','Leave the console'],['radio','World Radio','Close World Radio']]){
        await press(hub.locator(`[data-hub-app="${key}"]`));
        const app=page.getByRole('dialog',{name,exact:true});
        await app.waitFor();
        assert.equal(await phone.isVisible(),false);
        await press(app.getByRole('button',{name:close,exact:true}));
        await app.waitFor({state:'hidden'});
        console.log('PHONE_HUB_APP',mode,key);
        await home();
      }
      await press(hub.locator('[data-hub-app="wardrobe"]'));
      const wardrobe=page.getByRole('dialog',{name:'Wardrobe / Outfits',exact:true});
      await wardrobe.waitFor();
      assert.equal(await phone.isVisible(),false);
      await press(wardrobe.getByRole('button',{name:'Close wardrobe',exact:true}));
      await wardrobe.waitFor({state:'hidden'});
      console.log('PHONE_HUB_APP',mode,'wardrobe');
      await home();
      await press(hub.locator('[data-hub-app="build"]'));
      const dock=page.getByRole('dialog',{name:/Build and Buy$/});
      await dock.waitFor();
      assert.equal(await phone.isVisible(),false);
      assert.equal(await dock.locator('#build-buy-floor-plan').isVisible(),false);
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),'ordinary career not touched');
      console.log('PHONE_HUB_PROOF',JSON.stringify({mode,tiles:TILE_COUNT,viewport,errors}));
    }finally{await context.close();}
  }
}finally{await browser.close();}
