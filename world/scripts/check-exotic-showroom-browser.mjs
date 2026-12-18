/** Real Phone → Garage → Uptown Showroom → purchase/style → Continue. QA save only. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { vehiclePrice } from '../src/world/dealership.js';
import { createCareerSave, SAVE_KEY, writeSave } from '../src/world/save.js';
import { withWorldPosition } from '../src/world/world-position.js';

const [entry,out,only]=process.argv.slice(2);
const url=new URL(entry);
assert.ok(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname),'loopback only');
assert.equal(process.env.VITE_TGG_FAMILY_HOUSE_QA,'1','Use an isolated family QA build');
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.TGG_CHROME||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--no-sandbox'],
});
const qaKey='tgg-world:qa:family-house:saves:v1',ordinary='ordinary career was not touched';
const desired={wrap:'chrome-pulse',neon:'hot-violet',camber:'show'};
try{
  for(const portrait of only==='portrait'?[true]:only==='desktop'?[false]:[false,true]){
    const viewport=portrait?{width:390,height:844}:{width:1100,height:800};
    const context=await browser.newContext({viewport,screen:viewport,hasTouch:portrait,isMobile:portrait,
      serviceWorkers:'block',reducedMotion:'reduce'});
    const name=portrait?'mobile-portrait':'desktop';
    try{
      const cash=100000;
      const base=createCareerSave({profile:{id:'exotic-'+name,name:'Showroom QA',careerId:'music-producer',cash},
        stage:'chester'}).save;
      base.world.entry.starterGaragePending=false;
      base.settings={...base.settings,displayProfile:'performance',profile:'mobile-low',touchControls:portrait};
      const seed=withWorldPosition(base,{version:1,sceneId:'scene-family-home',mode:'foot',
        player:{x:-1,z:4.55,y:0,heading:Math.PI},vehicle:null,seatId:null});
      const memory=new Map();
      const persisted=writeSave(seed,{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)});
      assert.ok(persisted.ok,persisted.message);
      await context.addInitScript(({key,data,sentinel})=>{
        window.__TGG_GEO__=false;
        localStorage.setItem('tgg-world:saves:v1',sentinel);
        if(!localStorage.getItem(key))localStorage.setItem(key,data);
      },{key:qaKey,data:memory.get(SAVE_KEY),sentinel:ordinary});
      const page=await context.newPage();
      page.setDefaultTimeout(85000);
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const press=node=>portrait?node.tap():node.click();
      const panel=page.getByRole('dialog',{name:'Exotic Showroom',exact:true});
      const phone=page.getByRole('dialog',{name:'Phone',exact:true});
      const hub=phone.getByRole('region',{name:'Quick apps'});
      async function play(){
        await press(page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first());
        await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session?.debugPose()));
        await page.locator('#world-loading').waitFor({state:'detached'});
      }
      async function showroom(){
        if(!await phone.isVisible()){
          if(portrait)await press(page.getByRole('button',{name:/^Phone(?:,.*unread)?$/}));
          else await page.keyboard.press('p');
          await phone.waitFor();
        }
        const open=phone.getByRole('button',{name:'Open Uptown Exotic Showroom',exact:true});
        if(!await open.isVisible()){
          if(!await hub.isVisible())await press(phone.getByRole('button',{name:'Phone home',exact:true}));
          await press(hub.locator('[data-hub-app="garage"]'));
        }
        await press(open);
        await panel.waitFor();
      }
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      await play();
      await showroom();
      const canvas=panel.locator('canvas');
      await canvas.waitFor({state:'visible'});
      await page.waitForFunction(()=>document.querySelector('.w-exotic-stage canvas')?.width!==300);
      const layout=await panel.evaluate(d=>({width:d.clientWidth,scrollWidth:d.scrollWidth,
        canvasWidth:d.querySelector('canvas').width,canvasHeight:d.querySelector('canvas').height}));
      assert.ok(layout.scrollWidth<=layout.width+1,'no horizontal clipping');
      if(portrait)assert.ok(layout.canvasWidth<=504&&layout.canvasHeight<=330,'Mobile renderer stays bounded');
      const before=await canvas.screenshot({animations:'disabled'});
      for(const [label,id] of [['Body wrap',desired.wrap],['Underbody neon',desired.neon],['Wheel camber',desired.camber]]){
        await panel.getByLabel(label).selectOption(id);
      }
      await press(panel.getByRole('button',{name:'Rotate car right'}));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const after=await canvas.screenshot({animations:'disabled'});
      assert.notDeepEqual(after,before,'model pixels must change after style and rotation');
      if(out)await panel.screenshot({path:`${out}/${name}-exotic-showroom.png`,animations:'disabled'});
      const expectedCash=cash-vehiclePrice('sonata-gt');
      await press(panel.getByRole('button',{name:'Buy Sonata GT'}));
      await page.waitForFunction(total=>window.__TGG_WORLD__.save.profile.cash===total,expectedCash);
      const apply=panel.getByRole('button',{name:'Save finish'});
      await apply.waitFor({state:'visible'});
      await press(apply);
      await page.waitForFunction(value=>{
        const style=window.__TGG_WORLD__.save.world.garage.vehicles.find(car=>car.id==='sonata-gt')?.exoticStyle;
        return style?.wrap===value.wrap&&style.neon===value.neon&&style.camber===value.camber;
      },desired);
      await press(panel.getByRole('button',{name:'Close',exact:true}));
      await panel.waitFor({state:'detached'});
      await page.reload({waitUntil:'domcontentloaded'});
      await play();
      await showroom();
      assert.ok(await apply.isVisible(),'Sonata remains owned after Continue');
      assert.deepEqual(await Promise.all([
        panel.getByLabel('Body wrap').inputValue(),
        panel.getByLabel('Underbody neon').inputValue(),
        panel.getByLabel('Wheel camber').inputValue(),
      ]),Object.values(desired));
      assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),expectedCash);
      assert.equal(await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1')),ordinary);
      assert.deepEqual(errors,[]);
      console.log('TGG_EXOTIC_SHOWROOM_PASS',name,JSON.stringify({
        ...layout,price:vehiclePrice('sonata-gt'),savedStyle:desired,pixelEvidence:!before.equals(after),errors,
      }));
    }finally{await context.close();}
  }
}finally{await browser.close();}
